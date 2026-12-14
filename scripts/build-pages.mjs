import {cp,mkdir,rm,writeFile,readFile,readdir,access} from "node:fs/promises";
await import("./fetch-engine.mjs");
await rm("dist",{recursive:true,force:true});
await mkdir("dist/build/board",{recursive:true});
await cp("web","dist/web",{recursive:true});
await cp("docs/assets/nexys2-board.svg","dist/web/board-preview.svg");
let persistent=false;
try{await access("build/persistent-engine/ready.json");await cp("build/persistent-engine","dist/web/persistent-engine",{recursive:true});persistent=true;}catch(e){if(process.argv.includes("--require-persistent"))throw Error("Verified persistent engine is required: "+e.message);console.warn("Persistent runtime not built; local browser uses bounded replay.");}
// Version all first-party assets, including nested module imports and the worker.
// Engine binaries are separately pinned and do not change with each UI release.
const {version}=JSON.parse(await readFile("web/release.json","utf8"));
if(!/^\d+\.\d+\.\d+$/.test(version))throw Error("Invalid release version");
const stamp=url=>url+"?v="+version;
const indexPath="dist/web/index.html";
await writeFile(indexPath,(await readFile(indexPath,"utf8")).replace(/((?:src|href)=")(\.\/(?:[\w-]+\.js|style\.css|favicon\.png))"/g,(_,prefix,url)=>prefix+stamp(url)+'"'));
for(const name of await readdir("dist/web")){
 if(!name.endsWith(".js"))continue;
 const path="dist/web/"+name,source=await readFile(path,"utf8");
 await writeFile(path,source.replace(/((?:from\s+|new URL\(\s*|import\(\s*)["'])(\.\/[\w-]+\.js)(["'])/g,(_,prefix,url,quote)=>prefix+stamp(url)+quote));
}
await cp("build/board/playback.json","dist/build/board/playback.json");
await writeFile("dist/index.html",'<!doctype html><html lang="en"><meta charset="utf-8"><meta http-equiv="refresh" content="0;url=./web/#home"><title>BoardRun | Virtual FPGA Board Simulator</title><link rel="icon" type="image/png" href="./web/favicon.png?v='+version+'"><a href="./web/#home">Open BoardRun</a></html>');
await writeFile("dist/.nojekyll","");

// Use the approved raster mark in self-contained, sized SVG install icons.
const logo=(await readFile("web/boardrun-logo.webp")).toString("base64");
const mark=(await readFile("web/boardrun-mark.svg","utf8")).trim();
for(const size of [192,512])await writeFile("dist/web/icon-"+size+".svg",mark.replace('width="128" height="128" viewBox','width="'+size+'" height="'+size+'" viewBox'));
const errorPage=(await readFile("web/404.html","utf8")).replace("__LOGO_DATA__","data:image/svg+xml;base64,"+Buffer.from(mark).toString("base64"));
await writeFile("dist/404.html",errorPage);
await writeFile("dist/web/404.html",errorPage);
const offline=(await readFile("web/offline.html","utf8")).replace("__LOGO_DATA__","data:image/svg+xml;base64,"+Buffer.from(mark).toString("base64"));
await writeFile("dist/web/offline.html",offline);
await writeFile("dist/web/pwa-ready.json",'{"protocol":1}\n');
const appAssets=["./index.html","./boardrun-mark.svg","./board-preview.svg","./offline.html","./manifest.webmanifest","./favicon.png","./favicon.png?v="+version,"./boardrun-logo.webp","./icon-192.svg","./icon-512.svg","./pwa-ready.json","./style.css?v="+version,"../build/board/playback.json"];
for(const name of await readdir("dist/web"))if(name.endsWith(".js"))appAssets.push("./"+name+"?v="+version);
for(const n of ["ivlpp.js","ivlpp.wasm","ivl.js","ivl.wasm","vvp.js","vvp.wasm"])appAssets.push("./engine/"+n);
if(persistent)appAssets.push("./persistent-engine/ready.json","./persistent-engine/vvp.js","./persistent-engine/vvp.wasm");
const sw=(await readFile("scripts/service-worker.js","utf8")).replace("__BOARDRUN_CONFIG__",JSON.stringify({version,assets:appAssets}));
await writeFile("dist/web/sw.js",sw);
