export function browserRun(project){
 return new Promise((resolve,reject)=>{
  const worker=new Worker(new URL("./engine-worker.js",import.meta.url),{type:"module"});
  const finish=()=>{clearTimeout(timeout);worker.terminate();};
  const timeout=setTimeout(()=>{finish();reject(Error("Browser simulation timed out (30 seconds)."));},30000);
  worker.onmessage=e=>{finish();resolve(e.data);};
  worker.onerror=e=>{finish();reject(Error(e.message||"Browser simulator unavailable"));};
  worker.onmessageerror=()=>{finish();reject(Error("Browser simulator returned unreadable data"));};
  try{worker.postMessage(project);}catch(e){finish();reject(e);}
 });
}
