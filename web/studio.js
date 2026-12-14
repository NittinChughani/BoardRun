import {DLD_EXAMPLES} from "./examples.js";
import {readCatalog} from "./projects.js";
const $=id=>document.getElementById(id);
const body=document.body,allowed=new Set(["home","projects","workspace","board","waveforms","library","docs"]);
const product=new Set(["home","projects","library","docs"]);
const links=[...document.querySelectorAll("#site-navigation a")],workbench=$("workbench"),pages=$("product-pages");
let current="workspace";
const reduced=matchMedia("(prefers-reduced-motion: reduce)");
let routeMotion=[];
function cancelRouteMotion(){for(const animation of routeMotion)animation.cancel();routeMotion=[];}
reduced.addEventListener("change",()=>{if(reduced.matches)cancelRouteMotion();});
function animateRoute(name){
 cancelRouteMotion();
 if(reduced.matches)return;
 const targets=product.has(name)?[$("page-"+name)]:[...workbench.querySelectorAll(".pane")].filter(el=>el.getClientRects().length);
 for(const [i,el] of targets.entries()){
  if(!el||!el.animate)continue;
  const frames=product.has(name)?[{opacity:.1,transform:"translateY(10px)"},{opacity:1,transform:"translateY(0)"}]:[{opacity:.18},{opacity:1}];
  routeMotion.push(el.animate(frames,{duration:320,delay:Math.min(i*25,75),easing:"cubic-bezier(.22,1,.36,1)",fill:"backwards",id:"boardrun-route"}));
 }
}
function route(){
 const raw=location.hash.slice(1).split("/"),name=allowed.has(raw[0])?raw[0]:"workspace";
 const previous=current;current=name;body.dataset.page=name;
 workbench.hidden=product.has(name);pages.hidden=!product.has(name);
 for(const p of pages.children)p.hidden=p.id!=="page-"+name;
 for(const a of links){if(a.hash==="#"+name)a.setAttribute("aria-current","page");else a.removeAttribute("aria-current");}
 if(name==="board"){
  // Keep the original live DOM and worker; only change layout.
  $("mode-lab").click();$("mobile-board").click();
 }else if(name==="waveforms")$("mobile-analysis").click();
 else if(name==="workspace"&&raw[0]){
  $("mode-workbench").click();if(matchMedia("(max-width:1180px)").matches)$("mobile-code").click();
 }
 if(name==="home"||name==="projects")renderProjects();
 if(name==="workspace"&&raw[0]&&body.classList.contains("explorer-collapsed"))$("explorer-toggle").click();
 if(name==="library")renderLibrary();
 if(name!==previous)animateRoute(name);
 window.scrollTo({top:0,behavior:"instant"});
 if(name==="docs"&&["start","mapping","clock","local","privacy"].includes(raw[1]))requestAnimationFrame(()=>{const section=$("doc-"+raw[1]);window.scrollTo({top:Math.max(0,section.getBoundingClientRect().top+window.scrollY-document.querySelector(".app-header").offsetHeight-12),left:0,behavior:"instant"});});
}
function openProject(id){
 const s=$("project-select");
 if(![...s.options].some(o=>o.value===id))return;
 if(s.value===id){location.hash="workspace";return;}
 s.value=id;s.dispatchEvent(new Event("change",{bubbles:true}));
}
function rows(host,entries,catalog){
 host.replaceChildren();
 for(const p of entries){
  const b=document.createElement("button");b.type="button";b.className="project-row";b.dataset.projectId=p.id;
  const name=document.createElement("span"),status=document.createElement("span");
  name.textContent=p.name;status.textContent=p.id===catalog.active?"Active workspace":(p.snapshot?.files?.length??0)+" HDL files";
  b.append(name,status);b.onclick=()=>openProject(p.id);host.append(b);
 }
}
function renderProjects(){
 const cat=readCatalog(localStorage),active=cat.projects.find(p=>p.id===cat.active);
 rows($("home-projects"),[...cat.projects].sort((a,b)=>Number(b.id===cat.active)-Number(a.id===cat.active)).slice(0,3),cat);
 rows($("directory-projects"),cat.projects,cat);
 $("directory-active").textContent="Active: "+active.name;$("directory-delete").disabled=cat.projects.length===1;
}
for(const [id,target] of [["directory-new","project-new"],["directory-import","project-import"],["directory-rename","project-rename"],["directory-export","project-export"],["directory-delete","project-delete"]]){
 $(id).onclick=()=>{$(target).click();renderProjects();};
}
const builtins=[{key:"starter",name:"Nexys2 starter",tip:"Switch-controlled hexadecimal display and momentary button input.",files:[{name:"nexys2_demo.v"},{name:"nexys2_tb.v"}]},{key:"switch",name:"Switch display",tip:"Direct LED mirroring and hexadecimal decoding.",files:[{name:"switch_display.v"},{name:"switch_display_tb.v"}]},...DLD_EXAMPLES];
function renderLibrary(){
 const search=$("library-filter").value.trim().toLowerCase(),host=$("library-list");host.replaceChildren();
 for(const e of builtins){
  if(![e.name,e.tip,...e.files.map(f=>f.name)].join(" ").toLowerCase().includes(search))continue;
  const row=document.createElement("section");row.className="library-row";
  const text=document.createElement("div"),title=document.createElement("h2"),desc=document.createElement("p"),meta=document.createElement("small");
  title.textContent=e.name;desc.textContent=e.tip;meta.textContent=e.files.map(f=>f.name).join(" · ");text.append(title,desc,meta);
  const button=document.createElement("button");button.type="button";button.textContent="Open circuit";button.dataset.circuit=e.key;button.onclick=()=>{
   if(e.key==="starter")$("editor-reset").click();else if(e.key==="switch")$("editor-switch-demo").click();else{$("dld-example").value=e.key;$("dld-load").click();}
  };row.append(text,button);host.append(row);
 }
 if(!host.children.length){const p=document.createElement("p");p.textContent="No circuits match your search.";host.append(p);}
}
$("library-filter").addEventListener("input",renderLibrary);
new MutationObserver(()=>{if(current==="home"||current==="projects")renderProjects();}).observe($("project-select"),{childList:true,subtree:true});
new MutationObserver(()=>{if(current==="projects")$("directory-message").textContent=$("editor-status").textContent;}).observe($("editor-status"),{childList:true,subtree:true,characterData:true});
document.addEventListener("boardrun:project-opened",()=>{if(product.has(current))location.hash="workspace";});
// Dedicated hardware view still exposes the compiler console through the analysis route.
$("toolbar-status").addEventListener("click",e=>{
 if(current!=="board")return;
 e.stopImmediatePropagation();location.hash="waveforms";
},true);
$("footer-year").textContent=String(new Date().getFullYear());
window.addEventListener("hashchange",route);
route();
