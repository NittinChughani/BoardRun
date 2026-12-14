import {cp,mkdir,rm,writeFile,readFile,readdir,access} from "node:fs/promises";
await import("./fetch-engine.mjs");
await rm("dist",{recursive:true,force:true});
await mkdir("dist/build/board",{recursive:true});
await cp("web","dist/web",{recursive:true});
try{await access("build/persistent-engine/ready.json");await cp("build/persistent-engine","dist/web/persistent-engine",{recursive:true});}catch(e){if(process.argv.includes("--require-persistent"))throw Error("Verified persistent engine is required: "+e.message);console.warn("Persistent runtime not built; local browser uses bounded replay.");}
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
await writeFile("dist/index.html",'<!doctype html><html lang="en"><meta charset="utf-8"><meta http-equiv="refresh" content="0;url=./web/"><title>BoardRun | Virtual FPGA Board Simulator</title><link rel="icon" type="image/png" href="./web/favicon.png?v='+version+'"><a href="./web/">Open BoardRun</a></html>');
await writeFile("dist/.nojekyll","");
