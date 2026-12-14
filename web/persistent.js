import {browserRun} from "./engine.js";

export const MAX_BATCH=1000000;
// The marker is emitted only after the standalone runtime passes verification.
export async function hasPersistentRuntime(){
 try{
  const response=await fetch(new URL("./persistent-engine/ready.json",import.meta.url),{cache:"no-store",signal:AbortSignal.timeout(8000)});
  if(!response.ok)return false;
  const info=await response.json();
  return info.protocol===1;
 }catch{return false;}
}
export function persistentSession(project,wrapper,token){
 const controller=new AbortController();
 let worker=null,pending=null,closed=false,sequence=0;
 function close(reason="Board session closed"){
  if(closed)return;closed=true;controller.abort();worker?.terminate();
  if(pending){const p=pending;pending=null;clearTimeout(p.timer);p.reject(Error(reason));}
 }
 function request(kind,data,transfer=[]){
  if(closed)return Promise.reject(Error("Board session closed"));
  if(pending)return Promise.reject(Error("Previous command has not completed"));
  return new Promise((resolve,reject)=>{
   const id=++sequence,timer=setTimeout(()=>close("Persistent simulation timed out; reset or reconnect the board."),30000);
   pending={id,timer,resolve,reject};
   try{worker.postMessage({kind,id,...data},transfer);}catch(e){close(e.message);}
  });
 }
 const ready=(async()=>{
  const compiled=await browserRun({...project,files:[...project.files,{name:"boardrun_wrapper.v",content:wrapper}],top:"boardrun_live_wrapper",wave:"wave.vcd",mapping:{},compileOnly:true},controller.signal);
  if(closed)throw Error("Board session closed");
  if(!compiled.ok||!(compiled.compiledProgram instanceof Uint8Array))throw Error(compiled.compileLog||"Persistent compilation failed");
  worker=new Worker(new URL("./persistent-worker.js",import.meta.url),{type:"module"});
  worker.onmessage=({data})=>{
   if(!pending||data.id!==pending.id)return;
   const p=pending;pending=null;clearTimeout(p.timer);
   if(data.error){p.reject(Error(data.error));close();}else p.resolve(data);
  };
  worker.onerror=e=>close(e.message||"Persistent runtime error");
  worker.onmessageerror=()=>close("Unreadable persistent runtime output");
  return request("start",{program:compiled.compiledProgram,files:project.files,token},[compiled.compiledProgram.buffer]);
 })();
 return {async step(command){await ready;return request("step",{command});},close};
}
