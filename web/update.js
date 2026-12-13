import {RELEASE} from "./release.js";
const card=document.getElementById("update-card"),title=document.getElementById("update-title"),body=document.getElementById("update-body"),action=document.getElementById("update-action");
let latest=RELEASE;
function seen(){try{return localStorage.getItem("boardrun.seenRelease");}catch{return null;}}
function remember(){try{localStorage.setItem("boardrun.seenRelease",latest.version);}catch{}}
function show(r,reload){latest=r;title.textContent=(reload?"Update available · ":"What's new · ")+r.version;body.textContent=r.summary;action.textContent=reload?"Refresh now":"Got it";action.onclick=()=>{remember();card.hidden=true;if(reload)location.reload();};card.hidden=false;}
document.getElementById("update-dismiss").onclick=()=>{remember();card.hidden=true;};
if(seen()!==RELEASE.version)show(RELEASE,false);
async function check(){try{const r=await fetch(new URL("./release.json",import.meta.url),{cache:"no-store"});if(!r.ok)return;const v=await r.json();if(typeof v.version==="string"&&typeof v.summary==="string"&&v.version!==RELEASE.version&&v.version!==seen())show(v,true);}catch{}}
window.addEventListener("focus",check);setInterval(check,60000);check();
