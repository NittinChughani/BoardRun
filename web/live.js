import {browserRun} from "./engine.js";
import {PORTS} from "./trace.js";
const INPUTS=new Set(["switches","buttons","clock"]);
const BROWSER_LIMIT=512,LOCAL_LIMIT=128;
const identifier=n=>typeof n==="string"&&/^[A-Za-z_][A-Za-z0-9_$]*$/.test(n);
function buildWrapper(top,map){
 if(!identifier(top)||top==="boardrun_live_wrapper"||!map||typeof map!=="object"||Array.isArray(map)||!Object.keys(map).length||Object.keys(map).some(k=>!Object.hasOwn(PORTS,k)||!identifier(map[k]))||new Set(Object.values(map)).size!==Object.values(map).length)throw Error("Invalid DUT port mapping");
 const rows=["\x60timescale 1ns/1ps","module boardrun_live_wrapper;"];
 for(const [k,n] of Object.entries(PORTS))rows.push((INPUTS.has(k)?"reg ":"wire ")+(n>1?"["+String(n-1)+":0] ":"")+k+(INPUTS.has(k)?" = 0":"")+";");
 rows.push(top+" dut("+Object.entries(map).map(([k,v])=>"."+v+"("+k+")").join(",")+");",
 "reg [15:0] stimulus [0:"+BROWSER_LIMIT+"]; integer i;",
 "initial begin", '$readmemh("boardrun_stimulus.hex", stimulus);',
 '$dumpfile("wave.vcd");',"$dumpvars(0,boardrun_live_wrapper);",
 "for (i=1; i<=stimulus[0]; i=i+1) begin",
 "switches = stimulus[i][7:0]; buttons = stimulus[i][11:8]; #10 clock = 1; #10 clock = 0;",
 "end","#1; $finish;","end","endmodule");
 return rows.join("\n");
}
function encodeSteps(steps){
 const words=[steps.length,...steps.map(s=>s.switches|(s.buttons<<8))];
 while(words.length<=BROWSER_LIMIT)words.push(0);
 return words.map(n=>n.toString(16).padStart(4,"0")).join("\n")+"\n";
}
export async function setupLive({load,fail,stop,clearLive,getProject,setBoardEnabled=()=>{},showInputs=()=>{},setPlaybackBusy=()=>{}}){
 const $=id=>document.getElementById(id),panel=$("live-panel"),info=$("live-info");
 let local=false,project=null,top=null,mapping=null,signature=null,compiled=null,browserSelected=false;
 if(location.hostname==="127.0.0.1")try{const r=await fetch("/api/live",{cache:"no-store"});if(r.ok&&(await r.json()).available===true)local=true;}catch{}
 const storageKey="boardrun.live.config.v1";
 try{const saved=JSON.parse(localStorage.getItem(storageKey)||"null");if(saved&&typeof saved.top==="string"&&typeof saved.map==="string"){$("live-top").value=saved.top;$("live-map").value=saved.map;}}catch{}
 for(const id of ["live-top","live-map"])$(id).addEventListener("input",()=>{try{localStorage.setItem(storageKey,JSON.stringify({top:$("live-top").value,map:$("live-map").value}));}catch{}});
 const isLocal=()=>local&&!browserSelected,limit=()=>isLocal()?LOCAL_LIMIT:BROWSER_LIMIT;
 const ready=()=>isLocal()?"Local simulator · 50 MHz stepped clock":"Ready · click a board input to simulate the configured DUT.";
 let steps=[],pending=[],inFlight=0,sw=0,btn=0,busy=false,editorBusy=false,epoch=0;
 const inputs=[];
 function group(id,count,kind){
  for(let i=0;i<count;i++){const b=document.createElement("button");b.type="button";b.textContent=(kind==="switches"?"SW":"BTN")+i;b.setAttribute("aria-pressed","false");b.onclick=()=>toggle(kind,i);$(id).append(b);inputs.push({b,i,kind});}
 }
 group("live-switches",8,"switches");group("live-buttons",4,"buttons");
 const clock=$("live-step"),reset=$("live-reset"),start=$("live-start");
 const active=()=>busy||pending.length>0;
 function update(){
  for(const {b,i,kind} of inputs){b.disabled=editorBusy;b.setAttribute("aria-pressed",String(Boolean((kind==="switches"?sw:btn)&(1<<i))));}
  clock.disabled=editorBusy;reset.disabled=start.disabled=editorBusy||active();
  showInputs(sw.toString(2).padStart(8,"0"),btn.toString(2).padStart(4,"0"));
  setBoardEnabled(!editorBusy);setPlaybackBusy(editorBusy||active());
 }
 function syncTrace(s){
  if(!active()){
   const merge=(value,previous)=>[...value].reduce((n,b,i)=>{const bit=1<<(value.length-1-i);return b==="1"?n|bit:b==="0"?n&~bit:n;},previous);
   sw=merge(s.switches,sw);btn=merge(s.buttons,btn);
  }
  update();
 }
 function invalidate(resetInputs=true){
  epoch++;busy=false;steps=[];pending=[];inFlight=0;project=null;signature=null;compiled=null;
  if(resetInputs)sw=btn=0;
  info.textContent=ready();update();
 }
 function setEditorBusy(value){editorBusy=value;if(value)invalidate();update();}
 function prepare(force=false){
  if(isLocal()&&!force)return;
  const nextTop=$("live-top").value.trim(),nextMap=JSON.parse($("live-map").value),nextProject=getProject();
  buildWrapper(nextTop,nextMap);
  if(nextProject.files.some(f=>f.name.toLowerCase()==="boardrun_wrapper.v"))throw Error("Reserved filename boardrun_wrapper.v");
  const nextSignature=JSON.stringify([nextTop,nextMap,nextProject]);
  if(force||nextSignature!==signature){
   invalidate(false);project=nextProject;top=nextTop;mapping=nextMap;signature=nextSignature;
  }
 }
 function progress(){info.textContent="Simulating board…"+(pending.length?" "+pending.length+" queued input"+(pending.length===1?"":"s"):"")+" · outputs reflect completed steps";}
 function failed(e){
  pending=[];steps=[];compiled=null;signature=null;
  const message="Inputs changed, but no new RTL output. Check Browser board design (DUT module and port mapping). "+String(e.message||e).slice(0,600);
  clearLive(message);info.textContent="Inputs changed · circuit not simulated. Check DUT and mapping.";
 }
 async function pump(){
  if(busy||editorBusy||!pending.length)return;
  const token=epoch,batch=pending.splice(0),next=[...steps,...batch];
  busy=true;inFlight=batch.length;update();progress();
  try{
   let data,signals=[],reused=false;
   if(isLocal()){
    const r=await fetch("/api/live",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({steps:next})});
    data=await r.json();if(!r.ok)throw Error(data.error||"Simulation failed");
   }else{
    const result=await browserRun({files:[...project.files,{name:"boardrun_wrapper.v",content:buildWrapper(top,mapping)}],top:"boardrun_live_wrapper",generation:project.generation,wave:"wave.vcd",mapping:Object.fromEntries(Object.keys(PORTS).filter(k=>INPUTS.has(k)||k in mapping).map(k=>[k,"boardrun_live_wrapper."+k])),stimulus:encodeSteps(next),compiledProgram:compiled,returnProgram:!compiled});
    if(!result.ok||!result.trace||result.waveNotice)throw Error(result.compileLog+" "+result.runLog+" "+result.waveNotice);
    if(token!==epoch)return;
    reused=!!compiled;if(result.compiledProgram)compiled=result.compiledProgram;
    data=result.trace;signals=result.signals;
   }
   if(token!==epoch)return;
   steps=next;load(data,true,signals);
   if(pending.length)progress();else info.textContent=(isLocal()?"Local RTL":"Browser RTL")+" · "+steps.length+"/"+limit()+" cycles · "+(reused?"compiled design reused":"deterministic replay");
  }catch(e){if(token===epoch)failed(e);}
  finally{if(token===epoch){busy=false;inFlight=0;update();if(pending.length)pump();}}
 }
 function enqueue(nextSw,nextBtn,resetting=false,forceBrowser=false){
  if(editorBusy||(resetting&&active()))return;
  stop();
  try{
   if(forceBrowser)browserSelected=true;
   prepare(forceBrowser);
   if(resetting){steps=[];pending=[];}
   if(steps.length+pending.length+inFlight>=limit()){info.textContent="Step limit reached · reset the session before more inputs.";return;}
   sw=nextSw;btn=nextBtn;
   pending.push({switches:sw,buttons:btn,cycles:1});update();
   if(busy)progress();else pump();
  }catch(e){sw=nextSw;btn=nextBtn;invalidate(false);failed(e);update();}
 }
 function toggle(kind,i){if(kind==="switches")enqueue(sw^(1<<i),btn);else if(kind==="buttons")enqueue(sw,btn^(1<<i));}
 clock.onclick=()=>enqueue(sw,btn);reset.onclick=()=>enqueue(0,0,true);
 start.onclick=()=>enqueue(0,0,true,true);
 panel.hidden=false;info.textContent=ready();update();
 return {toggle,syncTrace,refresh:update,invalidate,setEditorBusy,isBusy:()=>editorBusy||active(),leaveLive:()=>{if(!active()&&steps.length)invalidate(false);}};
}
