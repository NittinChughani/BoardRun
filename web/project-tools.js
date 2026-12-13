import {PORTS} from "./trace.js";
// Deliberately conservative source hints, never a substitute for Icarus elaboration.
export function moduleHints(files){
 const modules=[];
 for(const f of files){
  if(!/\.(v|sv)$/i.test(f.name))continue;
  const src=f.content.replace(/\/\*[\s\S]*?\*\/|\/\/[^\n]*|"(?:\\.|[^"\\])*"/g," ");
  for(const m of src.matchAll(/\bmodule\s+([A-Za-z_][A-Za-z0-9_$]*)\s*([^;]*);([\s\S]*?)\bendmodule\b/g)){
   const header=m[2].trim(),body=m[3],portless=!header||header==="()";
   modules.push({name:m[1],file:f.name,testbench:portless&&(/\$dumpvars\b|\$finish\b|\$fatal\b|\$stop\b/.test(body)||/\b(?:tb|testbench)_|_tb$|_testbench$/i.test(m[1]))});
  }
 }
 return modules;
}
export function detectTestbench(files){
 const candidates=moduleHints(files).filter(m=>m.testbench);
 return candidates.length===1?candidates[0].name:null;
}
export function compilerDiagnostics(log,files){
 const names=new Map(files.map(f=>[f.name,f]));
 const diagnostics=[];
 for(const line of String(log||"").split(/\r?\n/)){
  const match=line.match(/^\/?([A-Za-z0-9_][A-Za-z0-9_.-]*\.(?:v|sv|vh|svh)):(\d+):\s*(.*)$/i);
  if(!match||!names.has(match[1]))continue;
  const row=Number(match[2]),message=match[3].trim();
  if(row<1||row>names.get(match[1]).content.split("\n").length||!message)continue;
  diagnostics.push({file:match[1],line:row,message,severity:/warning/i.test(message)?"warning":"error"});
  if(diagnostics.length>=100)break;
 }
 return diagnostics;
}
export function exportVCD(trace,signals=[]){
 // Export observed data only; use flat names to avoid inventing a hierarchy.
 const rows=["$date BoardRun captured trace $end","$version BoardRun digital trace export $end","$timescale "+trace.timescale+" $end","$scope module board $end"];
 const entries=Object.entries(PORTS).map(([name,width],i)=>({name,width,id:"b"+i,changes:trace.frames.map(f=>[f.tick,f.signals[name]])}));
 rows.push(...entries.map(s=>"$var wire "+s.width+" "+s.id+" "+s.name+" $end"),"$upscope $end","$scope module captured $end");
 const names=new Set();
 for(const [i,s] of signals.entries()){
  if(!Number.isInteger(s.width)||s.width<1||s.width>256||!Array.isArray(s.changes))continue;
  const name="net_"+i+"_"+s.name.replace(/[^A-Za-z0-9_$]/g,"_").slice(0,120);
  if(names.has(name))continue;names.add(name);
  const entry={name,width:s.width,id:"n"+i,changes:s.changes};
  entries.push(entry);rows.push("$var wire "+entry.width+" "+entry.id+" "+entry.name+" $end");
 }
 rows.push("$upscope $end","$enddefinitions $end");
 const events=new Map([["0",[]]]);
 let count=0;
 for(const s of entries){
  let last=null;
  for(const [tick,value] of s.changes){
   if(!/^(0|[1-9][0-9]{0,99})$/.test(tick)||BigInt(tick)>BigInt(trace.endTick)||typeof value!=="string"||value.length!==s.width||!/^[01xz]+$/.test(value))throw Error("Invalid captured signal");
   if(value===last)continue;last=value;
   if(++count>500000)throw Error("Export exceeds transition limit");
   if(!events.has(tick))events.set(tick,[]);
   events.get(tick).push(s.width===1?value+s.id:"b"+value+" "+s.id);
  }
  if(!s.changes.length||s.changes[0][0]!=="0")events.get("0").push(s.width===1?"x"+s.id:"b"+"x".repeat(s.width)+" "+s.id);
 }
 for(const tick of [...events.keys()].sort((a,b)=>BigInt(a)<BigInt(b)?-1:BigInt(a)>BigInt(b)?1:0))rows.push("#"+tick,...events.get(tick));
 if(!events.has(trace.endTick))rows.push("#"+trace.endTick);
 return rows.join("\n")+"\n";
}
