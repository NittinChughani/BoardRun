import {browserRun} from "./engine.js";
import {PORTS} from "./trace.js";
const INPUTS=new Set(["switches","buttons","clock"]);
const identifier=n=>typeof n==="string"&&/^[A-Za-z_][A-Za-z0-9_$]*$/.test(n);
function buildWrapper(top,map,steps){if(!identifier(top)||top==="boardrun_live_wrapper"||!map||typeof map!=="object"||Array.isArray(map)||!Object.keys(map).length||Object.keys(map).some(k=>!(k in PORTS)||!identifier(map[k]))||new Set(Object.values(map)).size!==Object.values(map).length)throw Error("Invalid DUT port mapping");const rows=["`timescale 1ns/1ps","module boardrun_live_wrapper;"];for(const [k,n] of Object.entries(PORTS))rows.push((INPUTS.has(k)?"reg ":"wire ")+(n>1?"["+String(n-1)+":0] ":"")+k+(INPUTS.has(k)?" = 0":"")+";");rows.push(top+" dut("+Object.entries(map).map(([k,v])=>"."+v+"("+k+")").join(",")+");","initial begin",'$dumpfile("wave.vcd");',"$dumpvars(0,boardrun_live_wrapper);");for(const s of steps)rows.push("switches = 8\x27d"+s.switches+"; buttons = 4\x27d"+s.buttons+"; #10 clock = 1; #10 clock = 0;");rows.push("#1; $finish;","end","endmodule");return rows.join("\n");}
export async function setupLive({load,fail,stop,clearLive,getProject,setBoardEnabled=()=>{},showInputs=()=>{}}){
  const $=id=>document.getElementById(id),panel=$("live-panel"),info=$("live-info");
  let local=false,project=null,top=null,mapping=null,signature=null,browserSelected=false;
  if(location.hostname==="127.0.0.1")try{const r=await fetch("/api/live",{cache:"no-store"});if(r.ok&&(await r.json()).available===true)local=true;}catch{}
  const ready=()=>local&&!browserSelected?"Local simulator · 50 MHz stepped clock":"Ready · click a board input to simulate the configured DUT.";
  info.textContent=ready();
  let steps=[],sw=0,btn=0,busy=false,editorBusy=false,epoch=0;
  const inputs=[];
  function group(id,count,kind){
    for(let i=0;i<count;i++){const b=document.createElement("button");b.type="button";b.textContent=(kind==="switches"?"SW":"BTN")+i;b.setAttribute("aria-pressed","false");b.onclick=()=>toggle(kind,i);$(id).append(b);inputs.push({b,i,kind});}
  }
  group("live-switches",8,"switches");group("live-buttons",4,"buttons");
  const clock=$("live-step"),reset=$("live-reset"),start=$("live-start");
  const blocked=()=>busy||editorBusy;
  function update(){
    for(const {b,i,kind} of inputs){b.disabled=blocked();b.setAttribute("aria-pressed",String(Boolean((kind==="switches"?sw:btn)&(1<<i))));}
    clock.disabled=reset.disabled=start.disabled=blocked();
    showInputs(sw.toString(2).padStart(8,"0"),btn.toString(2).padStart(4,"0"));
    setBoardEnabled(!blocked());
  }
  function syncTrace(s){
    if(!busy){
      // Recorded input signals may be absent or X/Z. Physical switches still have a definite position.
      const merge=(value,previous)=>[...value].reduce((n,b,i)=>{const bit=1<<(value.length-1-i);return b==="1"?n|bit:b==="0"?n&~bit:n;},previous);
      sw=merge(s.switches,sw);btn=merge(s.buttons,btn);
    }
    update();
  }
  function invalidate(){
    epoch++;busy=false;steps=[];project=null;signature=null;sw=btn=0;
    info.textContent=ready();update();
  }
  function setEditorBusy(value){editorBusy=value;if(value)invalidate();update();}
  function prepare(force=false){
    if(local&&!browserSelected&&!force)return;
    const nextTop=$("live-top").value.trim(),nextMap=JSON.parse($("live-map").value),nextProject=getProject();
    buildWrapper(nextTop,nextMap,[{switches:0,buttons:0,cycles:1}]);
    if(nextProject.files.some(f=>f.name.toLowerCase()==="boardrun_wrapper.v"))throw Error("Reserved filename boardrun_wrapper.v");
    const nextSignature=JSON.stringify([nextTop,nextMap,nextProject]);
    if(force||nextSignature!==signature){steps=[];project=nextProject;top=nextTop;mapping=nextMap;signature=nextSignature;}
  }
  async function apply(nextSw,nextBtn,resetting=false,forceBrowser=false){
    if(blocked())return;
    // Physical input positions respond immediately, even if the DUT is disconnected or invalid.
    sw=nextSw;btn=nextBtn;update();stop();
    const token=++epoch;
    busy=true;update();info.textContent="Simulating board…";
    try{
      if(forceBrowser)browserSelected=true;
      prepare(forceBrowser);
      const next=[...(resetting?[]:steps),{switches:sw,buttons:btn,cycles:1}];
      if(next.length>128)throw Error("Step limit reached. Reset the board session.");
      let data,signals=[];
      if(local&&!browserSelected){
        const r=await fetch("/api/live",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({steps:next})});
        data=await r.json();if(!r.ok)throw Error(data.error||"Simulation failed");
      }else{
        const source=buildWrapper(top,mapping,next);
        const result=await browserRun({files:[...project.files,{name:"boardrun_wrapper.v",content:source}],top:"boardrun_live_wrapper",generation:project.generation,wave:"wave.vcd",mapping:Object.fromEntries(Object.keys(PORTS).filter(k=>INPUTS.has(k)||k in mapping).map(k=>[k,"boardrun_live_wrapper."+k]))});
        if(!result.ok||!result.trace)throw Error(result.compileLog+" "+result.runLog+" "+result.waveNotice);
        data=result.trace;signals=result.signals;
      }
      if(token!==epoch)return;
      steps=next;load(data,true,signals);
      info.textContent=(browserSelected||!local?"Browser RTL":"Local RTL")+" · "+steps.length+"/128 cycles · deterministic replay";
    }catch(e){
      if(token!==epoch)return;
      const message="Inputs changed, but no new RTL output. Check Browser board design (DUT module and port mapping). "+String(e.message||e).slice(0,600);
      clearLive(message);info.textContent="Inputs changed · circuit not simulated. Check DUT and mapping.";
    }finally{if(token===epoch){busy=false;update();}}
  }
  function toggle(kind,i){if(blocked())return;if(kind==="switches")return apply(sw^(1<<i),btn);if(kind==="buttons")return apply(sw,btn^(1<<i));}
  clock.onclick=()=>apply(sw,btn);reset.onclick=()=>apply(0,0,true);
  start.onclick=()=>apply(0,0,true,true);
  panel.hidden=false;update();
  return {toggle,syncTrace,refresh:update,invalidate,setEditorBusy};
}
