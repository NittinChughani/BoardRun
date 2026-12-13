import {RELEASE} from "./release.js";
const $=id=>document.getElementById(id),body=document.body,root=$("workbench"),key="boardrun.layout.v3";
const defaults={layout:"workbench",dock:"analysis",mobile:"board",explorer:true,explorerWidth:184,editorShare:50,dockHeight:33};
const state={...defaults};
try{const s=JSON.parse(localStorage.getItem(key)||"null");if(s&&typeof s==="object"){if(["workbench","lab"].includes(s.layout))state.layout=s.layout;if(["code","analysis","console"].includes(s.dock))state.dock=s.dock;if(typeof s.explorer==="boolean")state.explorer=s.explorer;for(const [k,lo,hi] of [["explorerWidth",156,260],["editorShare",35,65],["dockHeight",26,50]])if(Number.isFinite(s[k]))state[k]=Math.max(lo,Math.min(hi,s[k]));}}catch{}
function save(){try{localStorage.setItem(key,JSON.stringify(state));}catch{}}
function render(){
 body.dataset.layout=state.layout;body.dataset.dock=state.dock;body.dataset.mobile=state.mobile;
 body.classList.toggle("explorer-collapsed",!state.explorer);
 root.style.setProperty("--explorer-width",state.explorerWidth+"px");
 root.style.setProperty("--editor-share",state.editorShare+"fr");
 root.style.setProperty("--board-share",(100-state.editorShare)+"fr");
 root.style.setProperty("--dock-height",(state.dockHeight*3)+"px");
 root.style.setProperty("--wave-height",(state.dockHeight*5+30)+"px");
 root.style.setProperty("--lab-code-height",(state.dockHeight*5+260)+"px");
 $("resize-explorer").setAttribute("aria-valuenow",String(state.explorerWidth));$("resize-main").setAttribute("aria-valuenow",String(state.editorShare));$("resize-dock").setAttribute("aria-valuenow",String(state.dockHeight));
 for(const id of ["workbench","lab"])$("mode-"+id).setAttribute("aria-pressed",String(state.layout===id));
 for(const id of ["code","analysis","console"])$("dock-"+id).setAttribute("aria-pressed",String(state.dock===id));
 for(const id of ["code","board","analysis"])$("mobile-"+id).setAttribute("aria-pressed",String(state.mobile===id));
 $("explorer-toggle").setAttribute("aria-expanded",String(state.explorer));
 $("workspace-version").textContent="v"+RELEASE.version;
}
function change(k,v){state[k]=v;render();save();}
$("layout-reset").onclick=()=>{Object.assign(state,{explorer:true,explorerWidth:defaults.explorerWidth,editorShare:defaults.editorShare,dockHeight:defaults.dockHeight});render();save();};
for(const id of ["workbench","lab"])$("mode-"+id).onclick=()=>{change("layout",id);window.scrollTo({top:0,behavior:"instant"});};
for(const id of ["code","analysis","console"])$("dock-"+id).onclick=()=>{change("dock",id);document.querySelector(".dock-tabs").scrollIntoView({block:"start"});};
for(const id of ["code","board","analysis"])$("mobile-"+id).onclick=()=>{state.mobile=id;render();window.scrollTo({top:0,behavior:"instant"});};
const narrow=()=>matchMedia("(max-width:1180px)").matches;
$("explorer-toggle").onclick=()=>{
 if(narrow()&&state.mobile!=="code"){state.mobile="code";state.explorer=true;render();save();window.scrollTo({top:0,behavior:"instant"});return;}
 if(!narrow()&&state.layout==="lab"&&state.dock!=="code"){state.dock="code";state.explorer=true;render();save();$("editor-pane").scrollIntoView({block:"start"});return;}
 change("explorer",!state.explorer);
};
const mapping=$("mapping-settings"),dut=$("dut-settings");
function syncDetails(){ $("editor-setup").setAttribute("aria-expanded",String(mapping.open));$("board-setup").setAttribute("aria-expanded",String(dut.open)); }
for(const detail of [mapping,dut])detail.addEventListener("toggle",syncDetails);
$("editor-setup").onclick=()=>{mapping.open=!mapping.open;syncDetails();if(mapping.open){mapping.querySelector("summary").scrollIntoView({block:"start",inline:"nearest"});mapping.querySelector("summary").focus({preventScroll:true});}};
syncDetails();
const header=document.querySelector(".app-header");
new ResizeObserver(()=>document.documentElement.style.setProperty("--header-height",header.offsetHeight+"px")).observe(header);
const toolbarStatus=$("toolbar-status"),compilerStatus=$("editor-status");
function statusSync(){
 const message=compilerStatus.textContent;
 const phase=/failed|invalid|error|timed out/i.test(message)?"error":/compiling and running/i.test(message)?"busy":/simulation completed/i.test(message)?"done":"idle";
 toolbarStatus.dataset.phase=phase;toolbarStatus.textContent=phase==="error"?"Check console":phase==="busy"?"Running…":phase==="done"?"Run complete":"Console";
 toolbarStatus.title=message;toolbarStatus.setAttribute("aria-label","Open compiler console · "+toolbarStatus.textContent);
}
toolbarStatus.onclick=()=>{if(narrow()){state.mobile="analysis";render();}else if(state.layout==="lab")change("dock","console");$("console-pane").scrollIntoView({block:"nearest"});$("editor-console").focus({preventScroll:true});};
new MutationObserver(statusSync).observe(compilerStatus,{childList:true,characterData:true,subtree:true});statusSync();
// Pointer capture and keyboard operation share the same bounded sizing values.
function resize(id,k,lo,hi,axis,delta){
 const el=$(id);let origin=null;
 const set=v=>{state[k]=Math.round(Math.max(lo,Math.min(hi,v)));render();};
 el.addEventListener("pointerdown",e=>{if(e.button!==0)return;e.preventDefault();origin={coordinate:axis==="x"?e.clientX:e.clientY,value:state[k]};el.setPointerCapture(e.pointerId);body.classList.add("resizing");});
 el.addEventListener("pointermove",e=>{if(origin)set(origin.value+delta((axis==="x"?e.clientX:e.clientY)-origin.coordinate));});
 function end(){if(origin){origin=null;body.classList.remove("resizing");save();}}
 el.addEventListener("pointerup",end);el.addEventListener("pointercancel",end);el.addEventListener("lostpointercapture",end);
 el.addEventListener("keydown",e=>{const forward=axis==="x"?"ArrowRight":"ArrowDown",back=axis==="x"?"ArrowLeft":"ArrowUp";if(![forward,back,"Home","End"].includes(e.key))return;e.preventDefault();set(e.key==="Home"?lo:e.key==="End"?hi:state[k]+(e.key===forward?1:-1)*(k==="dockHeight"?-2:k==="explorerWidth"?12:3));save();});
}
resize("resize-explorer","explorerWidth",156,260,"x",d=>d);
resize("resize-main","editorShare",35,65,"x",d=>d/Math.max(1,root.clientWidth-(state.explorer?state.explorerWidth:0))*100);
resize("resize-dock","dockHeight",26,50,"y",d=>-d/3);
for(const [proxy,target] of [["toolbar-step","live-step"],["toolbar-reset","live-reset"]]){
 const from=$(proxy),to=$(target),sync=()=>{from.disabled=to.disabled||$("live-panel").hidden;};
 from.onclick=()=>{if(narrow()&&state.mobile!=="board"){state.mobile="board";render();}window.scrollTo({top:0,behavior:"instant"});to.click();};new MutationObserver(sync).observe(to,{attributes:true,attributeFilter:["disabled"]});new MutationObserver(sync).observe($("live-panel"),{attributes:true,attributeFilter:["hidden"]});sync();
}
const expand=$("board-fullscreen"),hardware=$("hardware-pane");let expanded=false;
function setExpanded(value){
 if(expanded===value)return;expanded=value;body.classList.toggle("board-expanded",value);
 expand.setAttribute("aria-pressed",String(value));expand.textContent=value?"Exit fullscreen ↙":"Fullscreen ↗";
 for(const el of [document.querySelector(".app-header"),document.querySelector(".mobile-nav"),document.querySelector(".statusbar"),...root.children])if(el!==hardware)el.inert=value;
 expand.focus({preventScroll:true});
}
expand.onclick=()=>setExpanded(!expanded);
document.addEventListener("keydown",e=>{if(e.key==="Escape"&&expanded){e.preventDefault();setExpanded(false);}});
render();
