import {execFileSync} from "node:child_process";
import {mkdir,copyFile,rm,writeFile} from "node:fs/promises";
import {mkdtemp} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
const ref="3006b77269aede691484a541d8673e8d2201ea0a";
const dir=await mkdtemp(join(tmpdir(),"boardrun-engine-"));
try{
  execFileSync("git",["init","-q",dir]);
  execFileSync("git",["-C",dir,"fetch","--depth=1","https://github.com/senolgulgonul/verisim.git",ref],{stdio:"inherit"});
  execFileSync("git",["-C",dir,"checkout","--detach","FETCH_HEAD"],{stdio:"inherit"});
  if(execFileSync("git",["-C",dir,"rev-parse","HEAD"],{encoding:"utf8"}).trim()!==ref)throw Error("Unexpected engine revision");
  await mkdir("web/engine",{recursive:true});
  for(const f of ["ivlpp.js","ivlpp.wasm","ivl.js","ivl.wasm","vvp.js","vvp.wasm","LICENSE"])await copyFile(join(dir,f),join("web/engine",f));
  await mkdir("web/engine/source",{recursive:true});
  for(const f of ["build.sh","iverilog-wasm.patch","test-e2e.mjs"])await copyFile(join(dir,"build",f),join("web/engine/source",f));
  await writeFile("web/engine/SOURCE.txt","Icarus Verilog by Stephen Williams and contributors; WASM port by Senol Gulgonul (VeriSim), GPL v2 or later.\nPinned port: https://github.com/senolgulgonul/verisim/tree/"+ref+"\nCorresponding Icarus source: https://github.com/steveicarus/iverilog/tree/c7530db\nBuild scripts and patch are in source/. See LICENSE.\n");
}finally{await rm(dir,{recursive:true,force:true});}
