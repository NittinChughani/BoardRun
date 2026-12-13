import {RELEASE} from "./release.js";
const card=document.getElementById("update-card"),body=document.getElementById("update-body"),action=document.getElementById("update-action"),retry=document.getElementById("update-retry");
const key="boardrun.update.v2",valid=v=>typeof v==="string"&&/^\d+\.\d+\.\d+$/.test(v);
function newer(version,current){if(!valid(version)||!valid(current))return false;const a=version.split(".").map(Number),b=current.split(".").map(Number);for(let i=0;i<3;i++)if(a[i]!==b[i])return a[i]>b[i];return false;}
let state={pending:null,dismissed:null},latest=null,checking=false,navigating=false;
try{const s=JSON.parse(sessionStorage.getItem(key)||"null");if(s&&typeof s==="object")for(const k of ["pending","dismissed"])if(valid(s[k]))state[k]=s[k];}catch{}
const requested=new URL(location.href).searchParams.get("release");
if(valid(requested)&&newer(requested,RELEASE.version)&&(!state.pending||newer(requested,state.pending)))state.pending=requested;
function save(){try{sessionStorage.setItem(key,JSON.stringify(state));}catch{}}
function settled(){if(state.pending&&!newer(state.pending,RELEASE.version)){state.pending=null;save();}retry.hidden=!state.pending;retry.title=state.pending?"Version "+state.pending+" has not loaded yet. Retry the refresh.":"";}
settled();
async function check(){
 if(checking||navigating)return;checking=true;
 try{
  const url=new URL("./release.json",import.meta.url);url.searchParams.set("check",String(Date.now()));
  const r=await fetch(url,{cache:"no-store"});if(!r.ok)return;
  const version=(await r.json()).version;if(!valid(version))return;
  latest=version;settled();
  const pendingSame=state.pending&&!newer(version,state.pending);
  const dismissedSame=state.dismissed&&!newer(version,state.dismissed);
  card.hidden=!newer(version,RELEASE.version)||!!pendingSame||!!dismissedSame;
  if(!card.hidden)body.textContent="Version "+version+" is ready. Refresh to use the latest version.";
 }catch{}finally{checking=false;}
}
function navigate(version){
 if(navigating||!valid(version)||!newer(version,RELEASE.version))return;
 navigating=true;state.pending=version;save();card.hidden=true;action.disabled=true;
 // A unique document URL avoids reusing the previous navigation. The Pages build
 // versions its entire application module graph, not only this document.
 const next=new URL(location.href);next.searchParams.set("release",version);next.searchParams.set("refresh",String(Date.now()));location.replace(next.href);
}
action.onclick=()=>navigate(latest);
retry.onclick=()=>navigate(state.pending);
document.getElementById("update-dismiss").onclick=()=>{if(valid(latest))state.dismissed=latest;save();card.hidden=true;};
window.addEventListener("focus",check);setInterval(check,60000);check();
