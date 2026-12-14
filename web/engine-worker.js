import {parseVCD} from "./vcd.js";
import {PORTS} from "./trace.js";
const nameOK=n=>typeof n==="string"&&/^[A-Za-z0-9_][A-Za-z0-9_.-]{0,79}\.(v|sv|vh|svh)$/i.test(n);
const ident=n=>typeof n==="string"&&/^[A-Za-z_][A-Za-z0-9_$]*$/.test(n);
function collector(limit){let str="",overflow=false;return {push:s=>{const line=String(s)+"\n";if(line.length>limit-str.length)overflow=true;if(str.length<limit)str+=line.slice(0,limit-str.length);},get:()=>str,overflow:()=>overflow};}
function call(module,args){try{return Number(module.callMain(args)||0);}catch(e){if(typeof e?.status==="number")return e.status;throw e;}}
self.onmessage=async({data:p})=>{
 let stage="compile",compileLog="",runLog="";
 try{
  if(!Array.isArray(p.files)||p.files.length<1||p.files.length>25||!ident(p.top)||!["1995","2001","2005","2005-sv","2009","2012"].includes(p.generation)||!(/^[A-Za-z0-9_][A-Za-z0-9_.-]{0,79}\.vcd$/i.test(p.wave)))throw Error("Invalid project settings");
  const names=new Set(),encoder=new TextEncoder();let size=0;
  for(const f of p.files){if(!nameOK(f.name)||typeof f.content!=="string"||names.has(f.name.toLowerCase())||encoder.encode(f.content).length>65536)throw Error("Invalid or duplicate HDL file");names.add(f.name.toLowerCase());size+=encoder.encode(f.content).length;}
  if(size>262144)throw Error("Project exceeds 256 KiB");
  const vvpFactory=p.compileOnly===true?null:(await import("./engine/vvp.js")).default;
  const pre=collector(4*1024*1024),errors=collector(65536),logs=collector(65536);
  if(p.stimulus!==undefined&&(p.top!=="boardrun_live_wrapper"||typeof p.stimulus!=="string"||!/^(?:[0-9a-f]{8}\n){513}$/.test(p.stimulus)))throw Error("Invalid live stimulus");
  let program;
  if(p.compiledProgram!==null&&p.compiledProgram!==undefined){if(p.top!=="boardrun_live_wrapper"||p.stimulus===undefined||!(p.compiledProgram instanceof Uint8Array)||!p.compiledProgram.length||p.compiledProgram.length>8*1024*1024)throw Error("Invalid live compiled program");program=p.compiledProgram;}else{
  const [ppFactory,ivlFactory]=await Promise.all(["ivlpp","ivl"].map(async n=>(await import("./engine/"+n+".js")).default));
  const pp=await ppFactory({print:pre.push,printErr:errors.push});
  const sources=[];
  for(const f of p.files){pp.FS.writeFile("/"+f.name,f.content+"\n");if(/\.(v|sv)$/i.test(f.name))sources.push("/"+f.name);}
  if(!sources.length)throw Error("No Verilog source files");
  const pr=call(pp,["-L",...sources]);compileLog=errors.get();
  if(pr!==0)throw Error("Preprocessing failed");
  if(pre.overflow())throw Error("Preprocessed source exceeds 4 MiB");
  const ivl=await ivlFactory({print:errors.push,printErr:errors.push});
  const conf=["basedir:/","module:system.vpi","generation:"+p.generation,"generation:no-specify","root:"+p.top,"out:/out.vvp","iwidth:32","widthcap:65536","functor:cprop","functor:nodangle","flag:DLL=vvp.tgt"].join("\n")+"\n";
  ivl.FS.writeFile("/ivl.conf",conf);ivl.FS.writeFile("/src.v",pre.get());
  const cr=call(ivl,["-C/ivl.conf","--","/src.v"]);compileLog=errors.get();
  if(cr!==0)throw Error("Compilation failed");
  // The pinned WASM runtime statically registers system.vpi tasks. Its compiler
  // still attempts a native dynamic load for compile-time metadata. Reclassify
  // only this exact diagnostic after a successful compiler exit.
  compileLog=compileLog.replace(/^error: Failed to open [\x27"]system\.vpi[\x27"] because:[ \t]*\r?\n[ \t]*:[ \t]*dynamic linking not enabled[ \t]*(?:\r?\n|$)/gm,"Note: browser engine uses built-in system tasks; native VPI dynamic linking is unavailable.\n");
  try{program=ivl.FS.readFile("/out.vvp");}catch{throw Error("Compilation produced no executable");}
  }
  if(p.compileOnly===true){if(p.top!=="boardrun_live_wrapper"||!program.length||program.length>8*1024*1024)throw Error("Invalid persistent executable");self.postMessage({ok:true,stage,compileLog,compiledProgram:program});return;}
  stage="run";const vvp=await vvpFactory({print:logs.push,printErr:logs.push});
  vvp.FS.writeFile("/sim.vvp",program);for(const f of p.files)vvp.FS.writeFile("/"+f.name,f.content);
  if(p.stimulus!==undefined)vvp.FS.writeFile("/boardrun_stimulus.hex",p.stimulus);
  const rr=call(vvp,["-n","/sim.vvp"]);runLog=logs.get();
  if(rr!==0||/(^|\n)FATAL:/i.test(runLog))throw Error("Simulation failed");
  let vcd=null;try{if(vvp.FS.stat("/"+p.wave).size<=16*1024*1024)vcd=vvp.FS.readFile("/"+p.wave,{encoding:"utf8"});}catch{}
  let trace=null,signals=[],waveNotice="",autoMapping=null;
  if(vcd){try{let mapping=p.mapping;if(p.autoMap){const raw=parseVCD(vcd,{});const names={switches:"sw",buttons:"btn",leds:"led",segments:"seg",anodes:"an",clock:"clk"};mapping=Object.fromEntries(Object.entries(names).filter(([k,n])=>raw.signals.some(s=>s.name===p.top+"."+n&&s.width===PORTS[k])).map(([k,n])=>[k,p.top+"."+n]));if(Object.keys(mapping).length){autoMapping=mapping;waveNotice="Auto-mapped "+Object.keys(mapping).join(", ")+" from "+p.top+". Unmapped signals are unknown.";}else waveNotice="No standard board signals found in "+p.top+". Set the board mapping manually.";}const parsed=parseVCD(vcd,mapping);trace=parsed.trace;signals=parsed.signals;if(!Object.keys(mapping).length&&!waveNotice)waveNotice="No board signals mapped. Set the board mapping to display results.";}catch(e){waveNotice="Board mapping unavailable: "+e.message+". Check Board mapping and VCD settings.";try{const parsed=parseVCD(vcd,{});trace=parsed.trace;signals=parsed.signals;}catch{}}}
  else waveNotice="No readable VCD found; use $dumpfile and $dumpvars.";
  self.postMessage({ok:true,stage,compileLog,runLog,trace,signals,waveNotice,autoMapping,compiledProgram:p.returnProgram&&p.stimulus!==undefined&&program.length<=8*1024*1024?program:null});
 }catch(e){self.postMessage({ok:false,stage,compileLog:compileLog+(stage==="compile"?String(e.message||e):""),runLog:runLog+(stage==="run"?String(e.message||e):""),trace:null,signals:[],waveNotice:""});}
};
