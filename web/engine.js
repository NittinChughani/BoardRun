export function browserRun(project,signal){
 return new Promise((resolve,reject)=>{
  if(signal?.aborted){reject(Error("Simulation cancelled"));return;}
  const worker=new Worker(new URL("./engine-worker.js",import.meta.url),{type:"module"});
  const abort=()=>{finish();reject(Error("Simulation cancelled"));};
  const finish=()=>{clearTimeout(timeout);worker.terminate();signal?.removeEventListener("abort",abort);};
  const timeout=setTimeout(()=>{finish();reject(Error("Browser simulation timed out (30 seconds)."));},30000);
  signal?.addEventListener("abort",abort,{once:true});
  worker.onmessage=e=>{finish();resolve(e.data);};
  worker.onerror=e=>{finish();reject(Error(e.message||"Browser simulator unavailable"));};
  worker.onmessageerror=()=>{finish();reject(Error("Browser simulator returned unreadable data"));};
  try{worker.postMessage(project);}catch(e){finish();reject(e);}
 });
}
