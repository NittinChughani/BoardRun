import {RELEASE} from "./release.js";
const card=document.getElementById("update-card"),body=document.getElementById("update-body"),action=document.getElementById("update-action");
let latest=null,dismissed=null,checking=false;
function newer(version,current){if(!/^\d+\.\d+\.\d+$/.test(version)||!/^\d+\.\d+\.\d+$/.test(current))return false;const a=version.split(".").map(Number),b=current.split(".").map(Number);for(let i=0;i<3;i++){if(a[i]!==b[i])return a[i]>b[i];}return false;}
async function check(){if(checking)return;checking=true;try{const r=await fetch(new URL("./release.json",import.meta.url),{cache:"no-store"});if(!r.ok)return;const version=(await r.json()).version;if(typeof version==="string"&&newer(version,RELEASE.version)&&version!==dismissed){latest=version;body.textContent="Version "+version+" is ready. Refresh to use the latest version.";card.hidden=false;}else if(!newer(version,RELEASE.version)){card.hidden=true;}}catch{}finally{checking=false;}}
action.onclick=()=>{if(!latest)return;const next=new URL(location.href);next.searchParams.set("release",latest);location.replace(next.href);};
document.getElementById("update-dismiss").onclick=()=>{dismissed=latest;card.hidden=true;};
window.addEventListener("focus",check);setInterval(check,60000);check();
