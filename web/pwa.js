// Register only the generated static distribution, never the trusted native bridge.
const install=document.getElementById("install-app");
let promptEvent=null;
window.addEventListener("beforeinstallprompt",e=>{e.preventDefault();promptEvent=e;if(install)install.hidden=false;});
window.addEventListener("appinstalled",()=>{promptEvent=null;if(install)install.hidden=true;});
if(install)install.onclick=async()=>{
 const event=promptEvent;if(!event)return;
 promptEvent=null;install.hidden=true;
 try{await event.prompt();await event.userChoice;}catch{}
};
if("serviceWorker" in navigator&&window.isSecureContext){
 fetch(new URL("./pwa-ready.json",import.meta.url),{cache:"no-store"}).then(async r=>{
  if(!r.ok||(await r.json()).protocol!==1)return;
  await navigator.serviceWorker.register(new URL("./sw.js",import.meta.url),{scope:"./",updateViaCache:"none"});
 }).catch(()=>{}); // The online app remains usable if storage/offline is disabled.
}
