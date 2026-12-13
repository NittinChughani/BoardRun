import {cp,mkdir,rm,writeFile} from "node:fs/promises";
await import("./fetch-engine.mjs");
await rm("dist",{recursive:true,force:true});
await mkdir("dist/build/board",{recursive:true});
await cp("web","dist/web",{recursive:true});
await cp("build/board/playback.json","dist/build/board/playback.json");
await writeFile("dist/index.html",'<!doctype html><html lang="en"><meta charset="utf-8"><meta http-equiv="refresh" content="0;url=./web/"><title>BoardRun | Virtual FPGA Lab</title><a href="./web/">Open BoardRun</a></html>');
await writeFile("dist/.nojekyll","");
