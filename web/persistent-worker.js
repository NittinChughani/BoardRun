import {PORTS,unknown} from "./trace.js";

const MAX_FRAMES=4096,MAX_BATCH=1000000;
let runtime=null,resume=null,waiting=null,token="",sample=null,frames=[],partial=false,trimmed=false,closed=false;
let diagnostic="";
function fail(message){
 if(closed)return;closed=true;
 if(waiting){self.postMessage({id:waiting,error:String(message).slice(0,2000)});waiting=null;}
}
function append(tick,signals){
 const last=frames.at(-1);
 if(last&&BigInt(tick)<BigInt(last.tick))return;
 if(last?.tick===tick){last.signals=signals;return;}
 if(last&&Object.keys(PORTS).every(k=>signals[k]===last.signals[k])&&tick!=="0")return;
 frames.push({tick,signals});
 // Drop in chunks, not a shift for every transition.
 if(frames.length>MAX_FRAMES+512){frames=frames.slice(-MAX_FRAMES);trimmed=true;}
}
function printed(line){
 line=String(line);
 const prefix="BR_"+token+" ";
 if(!line.startsWith(prefix)){
  if(diagnostic.length<4096)diagnostic+=(line+"\n").slice(0,4096-diagnostic.length);
  return;
 }
 const fields=line.slice(prefix.length).split(" "),kind=fields.shift(),tick=fields.shift();
 if(!["S","E"].includes(kind)||!/^\d{1,30}$/.test(tick)||fields.length!==6)return;
 const keys=["switches","buttons","leds","segments","anodes","clock"],signals={};
 for(let i=0;i<keys.length;i++){
  const key=keys[i],value=fields[i].toLowerCase();
  if(value.length!==PORTS[key]||!/^[01xz]+$/.test(value))return;
  signals[key]=value;
 }
 append(tick,signals);
 if(kind==="E")sample={tick,signals};
}
function snapshot(){
 if(!sample)throw Error("DUT stopped before the board command completed");
 let kept=frames.slice(-MAX_FRAMES);if(kept.length!==frames.length)trimmed=true;
 if(kept[0]?.tick!=="0")kept.unshift({tick:"0",signals:unknown()});
 if(kept.at(-1)?.tick===sample.tick)kept[kept.length-1]={...sample};
 else kept.push({...sample});
 return {version:1,board:"nexys2",timescale:"1ns",endTick:sample.tick,frames:kept,sampled:partial,trimmed};
}
function validCommand(c){
 return c&&Number.isInteger(c.switches)&&c.switches>=0&&c.switches<=255&&Number.isInteger(c.buttons)&&c.buttons>=0&&c.buttons<=15&&Number.isInteger(c.cycles)&&c.cycles>=0&&c.cycles<=MAX_BATCH;
}
self.onmessage=async({data:m})=>{
 if(closed)return;
 try{
  if(m.kind==="start"){
   if(runtime||waiting||!(/^[a-f0-9]{32}$/.test(m.token))||!(m.program instanceof Uint8Array)||m.program.length>8*1024*1024)throw Error("Invalid runtime initialization");
   if(!Array.isArray(m.files)||m.files.length>24||m.files.length<1)throw Error("Invalid source snapshot");
   const names=new Set(),encoder=new TextEncoder();let bytes=0;
   for(const f of m.files){if(!f||typeof f.name!=="string"||!/^[A-Za-z0-9_][A-Za-z0-9_.-]{0,79}\.(v|sv|vh|svh)$/i.test(f.name)||names.has(f.name.toLowerCase())||typeof f.content!=="string")throw Error("Invalid source snapshot");const n=encoder.encode(f.content).length;bytes+=n;if(n>65536||bytes>262144)throw Error("Source snapshot exceeds size limit");names.add(f.name.toLowerCase());}
   waiting=m.id;token=m.token;
   const factory=(await import("./persistent-engine/vvp.js")).default;
   runtime=await factory({print:printed,printErr:printed,boardrunPause:()=>new Promise(resolve=>{
    if(!waiting||!sample){fail("Unexpected HDL $stop");return;}
    resume=resolve;
    try{const trace=snapshot(),id=waiting;waiting=null;sample=null;self.postMessage({id,trace,signals:[]});}catch(e){fail(e.message);}
   })});
   runtime.FS.writeFile("/sim.vvp",m.program);
   for(const f of m.files)runtime.FS.writeFile("/"+f.name,f.content);
   Promise.resolve(runtime.ccall("boardrun_start","number",[],[],{async:true})).then(code=>fail("DUT finished instead of pausing ("+code+"). "+diagnostic),e=>fail(e.message||e));
  }else if(m.kind==="step"){
   if(!runtime||!resume||waiting||!validCommand(m.command))throw Error("Invalid or overlapping board command");
   waiting=m.id;sample=null;const {switches,buttons,cycles}=m.command;
   if(cycles>64){partial=true;const last=frames.at(-1);if(last)append(String(BigInt(last.tick)+1n),{...unknown(),switches:switches.toString(2).padStart(8,"0"),buttons:buttons.toString(2).padStart(4,"0")});}
   runtime.FS.writeFile("/boardrun_command.hex",((cycles*4096)+(buttons<<8)+switches).toString(16).padStart(8,"0")+"\n");
   const next=resume;resume=null;next();
  }else throw Error("Unknown runtime command");
 }catch(e){if(!waiting)waiting=m.id;fail(e.message||e);}
};
