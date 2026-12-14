const NAME=/^[A-Za-z0-9_][A-Za-z0-9_.-]{0,79}\.(v|sv|vh|svh)$/i;
const GENERATIONS=["1995","2001","2005","2005-sv","2009","2012"];
export const CATALOG_KEY="boardrun.projects.v1",MAX_PROJECTS=8,MAX_ARCHIVE=512*1024,MAX_CATALOG=2*1024*1024;
const encoder=new TextEncoder();
export function projectName(value){
 const n=String(value??"").trim();
 if(!n||n.length>64||/[\u0000-\u001f\u007f]/.test(n))throw Error("Use a project name of 1–64 characters.");
 return n;
}
export function validateArchive(raw){
 if(!raw||raw.version!==1||!Array.isArray(raw.files)||raw.files.length<1||raw.files.length>24)throw Error("Invalid BoardRun project.");
 const names=new Set();let total=0;
 const files=raw.files.map(f=>{
  if(!f||typeof f.name!=="string"||!NAME.test(f.name)||names.has(f.name.toLowerCase())||typeof f.content!=="string")throw Error("Invalid or duplicate HDL filename.");
  const size=encoder.encode(f.content).length;total+=size;if(size>65536||total>262144)throw Error("HDL project exceeds its size limit.");
  names.add(f.name.toLowerCase());return {name:f.name,content:f.content};
 });
 const s=raw.settings||{},live=raw.live||{},settings={};
 for(const k of ["editor-top","editor-generation","editor-wave","editor-map","ucf-scope","ucf-variant"]){
  if(s[k]!==undefined){if(typeof s[k]!=="string"||s[k].length>16384)throw Error("Invalid project settings.");settings[k]=s[k];}
 }
 if(settings["editor-generation"]&&!GENERATIONS.includes(settings["editor-generation"]))throw Error("Unsupported HDL language generation.");
 if(settings["ucf-variant"]&&!["500","1200"].includes(settings["ucf-variant"]))throw Error("Invalid board variant.");
 const top=live.top??"",map=live.map??"{}";
 if(typeof top!=="string"||top.length>256||typeof map!=="string"||map.length>16384)throw Error("Invalid live mapping.");
 const active=Number.isInteger(raw.active)?Math.max(0,Math.min(files.length-1,raw.active)):0;
 return {version:1,name:projectName(raw.name),files,active,settings,live:{top,map}};
}
export function readCatalog(storage){
 try{
  const raw=JSON.parse(storage.getItem(CATALOG_KEY)||"null");
  if(!raw||!Array.isArray(raw.projects)||raw.projects.length<1||raw.projects.length>MAX_PROJECTS)throw Error("Invalid catalog");
  const ids=new Set(),projects=raw.projects.map(p=>{
   if(!p||typeof p.id!=="string"||!/^[-a-z0-9]{1,64}$/.test(p.id)||ids.has(p.id))throw Error("Invalid project id");
   ids.add(p.id);return {id:p.id,name:projectName(p.name),snapshot:p.snapshot?validateArchive(p.snapshot):null};
  });
  if(!ids.has(raw.active)||projects.some(p=>p.id!==raw.active&&!p.snapshot))throw Error("Missing project");
  return {active:raw.active,projects};
 }catch{return {active:"default",projects:[{id:"default",name:"My project",snapshot:null}]};}
}
export function writeCatalog(storage,catalog){
 const data=JSON.stringify(catalog);
 if(encoder.encode(data).length>MAX_CATALOG)throw Error("Project storage limit reached. Export a backup before adding more.");
 storage.setItem(CATALOG_KEY,data);
}
export const COMPLETIONS=["module","endmodule","input","output","inout","wire","reg","logic","assign","always","always_comb","always_ff","always_latch","initial","begin","end","if","else","case","casez","endcase","default","for","while","repeat","posedge","negedge","function","endfunction","task","endtask","parameter","localparam","generate","endgenerate","integer","typedef","enum","struct","assert","$display","$dumpfile","$dumpvars","$finish","$fatal"];
export function completionItems(files,prefix){
 if(!/^[A-Za-z_$][A-Za-z0-9_$]*$/.test(prefix)||prefix.length<2)return [];
 const ids=new Set(COMPLETIONS);
 for(const f of files)for(const m of f.content.slice(0,65536).matchAll(/\b(?:module|wire|reg|logic|input|output|parameter|localparam)\s+(?:\[[^\]\n]{1,60}\]\s*)?([A-Za-z_][A-Za-z0-9_$]*)\b/g)){ids.add(m[1]);if(ids.size>500)break;}
 return [...ids].filter(n=>n.startsWith(prefix)&&n!==prefix).sort().slice(0,8);
}
