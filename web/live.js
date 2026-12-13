import {browserRun} from "./engine.js";
import {PORTS} from "./trace.js";
const INPUTS=new Set(["switches","buttons","clock"]);
const identifier=n=>typeof n==="string"&&/^[A-Za-z_][A-Za-z0-9_$]*$/.test(n);
function buildWrapper(top,map,steps){if(!identifier(top)||top==="boardrun_live_wrapper"||!map||typeof map!=="object"||Array.isArray(map)||!Object.keys(map).length||Object.keys(map).some(k=>!(k in PORTS)||!identifier(map[k]))||new Set(Object.values(map)).size!==Object.values(map).length)throw Error("Invalid DUT port mapping");const rows=["`timescale 1ns/1ps","module boardrun_live_wrapper;"];for(const [k,n] of Object.entries(PORTS))rows.push((INPUTS.has(k)?"reg ":"wire ")+(n>1?"["+String(n-1)+":0] ":"")+k+(INPUTS.has(k)?" = 0":"")+";");rows.push(top+" dut("+Object.entries(map).map(([k,v])=>"."+v+"("+k+")").join(",")+");","initial begin",'$dumpfile("wave.vcd");',"$dumpvars(0,boardrun_live_wrapper);");for(const s of steps)rows.push("switches = 8\x27d"+s.switches+"; buttons = 4\x27d"+s.buttons+"; #10 clock = 1; #10 clock = 0;");rows.push("#1; $finish;","end","endmodule");return rows.join("\n");}
export async function setupLive({load,fail,stop,getProject,setBoardEnabled=()=>{}}){
  const panel=document.getElementById("live-panel"),info=document.getElementById("live-info");
  let local=false,project=null,top=null,mapping=null;
  if(location.hostname==="127.0.0.1")try{const r=await fetch("/api/live",{cache:"no-store"});if(r.ok&&(await r.json()).available===true)local=true;}catch{}
  info.textContent=local?"Local simulator · 50 MHz stepped clock":"Ready · click a board switch or button to start your current design.";
  let steps=[],sw=0,btn=0,busy=false;
  const inputs=[];
  const group=(id,count,kind)=>{
    const node=document.getElementById(id);
    for(let i=0;i<count;i++){const b=document.createElement("button");b.type="button";b.textContent=(kind==="switches"?"SW":"BTN")+i;b.setAttribute("aria-pressed","false");b.onclick=()=>toggle(kind,i);node.append(b);inputs.push({b,i,kind});}
  };
  group("live-switches",8,"switches");group("live-buttons",4,"buttons");
  const clock=document.getElementById("live-step"),reset=document.getElementById("live-reset");
  const update=()=>{for(const {b,i,kind} of inputs){b.disabled=busy;b.setAttribute("aria-pressed",String(Boolean((kind==="switches"?sw:btn)&(1<<i))));}clock.disabled=busy;reset.disabled=busy;document.getElementById("live-start").disabled=busy;setBoardEnabled(!busy);};
  async function apply(nextSw,nextBtn,resetting=false){
    if(busy)return;const next=[...(resetting?[]:steps),{switches:nextSw,buttons:nextBtn,cycles:1}];
    if(next.length>128){fail(Error("Step limit reached. Reset live session."));return;}
    busy=true;update();stop();info.textContent="Simulating board…";
    try{let data,signals=[];if(local&&!project){const r=await fetch("/api/live",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({steps:next})});data=await r.json();if(!r.ok)throw Error(data.error||"Simulation failed");}else{const source=buildWrapper(top,mapping,next);const result=await browserRun({files:[...project.files,{name:"boardrun_wrapper.v",content:source}],top:"boardrun_live_wrapper",generation:project.generation,wave:"wave.vcd",mapping:Object.fromEntries(Object.keys(PORTS).filter(k=>INPUTS.has(k)||k in mapping).map(k=>[k,"boardrun_live_wrapper."+k]))});if(!result.ok||!result.trace)throw Error(result.compileLog+" "+result.runLog+" "+result.waveNotice);data=result.trace;signals=result.signals;}load(data,true,signals);steps=next;sw=nextSw;btn=nextBtn;info.textContent=(project?"Browser RTL":"Local RTL")+" · "+steps.length+"/128 cycles · deterministic replay";}
    catch(e){fail(e);info.textContent="Simulation failed · check the board status.";}finally{busy=false;update();}
  }
  function configure(){const nextTop=document.getElementById("live-top").value.trim(),nextMap=JSON.parse(document.getElementById("live-map").value);buildWrapper(nextTop,nextMap,[{switches:0,buttons:0,cycles:1}]);const nextProject=getProject();if(nextProject.files.some(f=>f.name.toLowerCase()==="boardrun_wrapper.v"))throw Error("Reserved filename boardrun_wrapper.v");project=nextProject;top=nextTop;mapping=nextMap;steps=[];sw=btn=0;}
  function prepare(){if(!local&&!project)configure();}
  function toggle(kind,i){if(busy)return;try{prepare();if(kind==="switches")return apply(sw^(1<<i),btn);if(kind==="buttons")return apply(sw,btn^(1<<i));}catch(e){fail(e);}}
  clock.onclick=()=>{try{prepare();return apply(sw,btn);}catch(e){fail(e);}};
  reset.onclick=()=>{try{prepare();return apply(0,0,true);}catch(e){fail(e);}};
  panel.hidden=false;update();
  document.getElementById("live-start").onclick=async()=>{if(busy)return;try{configure();await apply(0,0,true);}catch(e){fail(e);}};
  return {toggle};
}
