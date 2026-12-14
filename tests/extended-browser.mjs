import {waitForCondition} from "./wait-condition.mjs";
import assert from "node:assert/strict";
import {spawn} from "node:child_process";
import {readFile,mkdir} from "node:fs/promises";
import {chromium,firefox,webkit} from "playwright";
import {declaredDesigns} from "../web/ports.js";
import {standardDesigns,buildWrapper} from "../web/live.js";
import {validateArchive,completionItems,readCatalog,writeCatalog} from "../web/projects.js";
import {scanPreview,unknown} from "../web/trace.js";
import {parseVCD} from "../web/vcd.js";
const source=(content,name="design.v")=>[{name,content}];
const nonansi=source("module board(sw,btn0,CA,CB,CC,CD,CE,CF,CG,AN); input [3:0] sw; input btn0; output CA,CB,CC,CD,CE,CF,CG; output [3:0] AN; endmodule");
const legacy=standardDesigns(nonansi)[0];
assert.equal(legacy.map.switches,"sw");
assert.deepEqual(legacy.map.buttons,["btn0",null,null,null]);
assert.deepEqual(legacy.map.segments,["CA","CB","CC","CD","CE","CF","CG",null]);
assert.match(buildWrapper(legacy.top,legacy.map,legacy.ports),/assign segments\[7\] = 1'b1/);
const param=source("module d #(parameter integer N=8)(input [N-1:0] sw,output [N-1:0] led); assign led=sw; endmodule","d.sv");
assert.equal(declaredDesigns(param)[0].ports.get("led").width,8);
assert.deepEqual(standardDesigns(param)[0].map,{switches:"sw",leds:"led"});
assert.throws(()=>buildWrapper("d",{switches:"led"},declaredDesigns(param)[0].ports),/Wrong port direction/);
assert.throws(()=>buildWrapper("d",{leds:"not_present"},declaredDesigns(param)[0].ports),/not found/);
const archive={version:1,name:"Lab A",files:source("module d; endmodule"),settings:{"editor-generation":"2012"},live:{top:"d",map:"{}"}};
assert.equal(validateArchive(archive).name,"Lab A");
assert.throws(()=>validateArchive({...archive,files:[{name:"../bad.v",content:""}]}));
assert.throws(()=>validateArchive({...archive,files:[{name:"a.v",content:"é".repeat(32769)}]}));
assert.throws(()=>validateArchive({...archive,files:[{name:"A.v",content:""},{name:"a.v",content:""}]}));
assert.ok(completionItems(archive.files,"modu").includes("module"));
const mem=new Map(),storage={getItem:k=>mem.get(k),setItem:(k,v)=>mem.set(k,v)};
const catalog=readCatalog(storage);writeCatalog(storage,catalog);assert.deepEqual(readCatalog(storage),catalog);
const raw="$timescale 1ns $end $scope module d $end $var wire 8 ! bus [7:0] $end $upscope $end $enddefinitions $end #0 b00000001 ! #2";
assert.throws(()=>parseVCD(raw,{switches:["d.bus[8]",null,null,null,null,null,null,null]}),/Invalid bit/);
assert.throws(()=>parseVCD(raw,JSON.parse('{"constructor":"d.bus"}')),/Invalid board mapping/);

const origin="http://127.0.0.1:8767";
const server=spawn("python3",["-m","http.server","8767","--bind","127.0.0.1","--directory","dist"],{stdio:"ignore"});
const wait=(page,expression,arg)=>waitForCondition(page,expression,arg,{timeout:60000});
const idle=page=>wait(page,()=>document.querySelector("#live-info").textContent.startsWith("Browser RTL"));
let browser;
try{
 for(let i=0;i<100;i++){try{if((await fetch(origin+"/web/")).ok)break;}catch{}await new Promise(r=>setTimeout(r,100));}
 for(const [name,type] of [["chromium",chromium],["firefox",firefox],["webkit",webkit]]){
  browser=await type.launch(name==="chromium"?{args:["--use-angle=swiftshader","--enable-unsafe-swiftshader"]}:{});
  const page=await browser.newPage({viewport:{width:1280,height:900},serviceWorkers:"block"});
  const errors=[];page.on("pageerror",e=>errors.push(e.message));
  await page.goto(origin+"/web/");
  await idle(page);
  assert.match(await page.locator("#live-info").textContent(),/persistent state/);
  await page.locator("#board-switch-0").click();
  await wait(page,()=>document.querySelector("#signal-segments").textContent==="11111001");
  assert.equal(await page.locator("#button-latch").isChecked(),true);
  for(let i=0;i<4;i++){
   const b=page.locator("#board-button-"+i),v=(1<<i).toString(2).padStart(4,"0");
   await b.click();await wait(page,expected=>document.querySelector("#signal-buttons").textContent===expected, v);
   assert.equal(await b.getAttribute("aria-pressed"),"true");
   // The real SVG hit area must still receive pointer events after its cap moves.
   assert.equal(await b.evaluate(el=>{const hit=el.querySelector(".board-hit"),r=hit.getBoundingClientRect();return el.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));}),true);
   await b.click();await wait(page,()=>document.querySelector("#signal-buttons").textContent==="0000");
   assert.equal(await b.getAttribute("aria-pressed"),"false");
  }
  await page.locator("#button-latch").uncheck();
  await page.locator("#board-button-0").focus();await page.keyboard.down("Space");
  await wait(page,()=>document.querySelector("#signal-buttons").textContent==="0001"&&document.querySelector("#signal-segments").textContent==="11000000");
  await page.keyboard.up("Space");
  await wait(page,()=>document.querySelector("#signal-buttons").textContent==="0000"&&document.querySelector("#signal-segments").textContent==="11111001");
  // Sweep uses real switch stimuli and the mapped decoder, one step at a time.
  assert.equal(await page.locator("#clock-mode").inputValue(),"clock");
  await page.locator("#clock-mode").selectOption("up");
  await page.locator("#live-step").click();
  await wait(page,()=>document.querySelector("#live-info").textContent.startsWith("Browser RTL")&&document.querySelector("#signal-switches").textContent==="00000010"&&document.querySelector("#signal-leds").textContent==="00000010"&&document.querySelector("#signal-segments").textContent==="10100100");
  assert.equal(await page.locator("#board-switch-1").getAttribute("aria-pressed"),"true");
  assert.equal(await page.locator("#board-switch-0").getAttribute("aria-pressed"),"false");
  await page.locator("#clock-mode").selectOption("down");
  await page.locator("#live-step").click();
  await wait(page,()=>document.querySelector("#live-info").textContent.startsWith("Browser RTL")&&document.querySelector("#signal-switches").textContent==="00000001"&&document.querySelector("#signal-leds").textContent==="00000001"&&document.querySelector("#signal-segments").textContent==="11111001");
  await page.locator("#clock-mode").selectOption("up");
  await page.locator("#live-clock-run").click();
  await wait(page,()=>document.querySelector("#live-info").textContent.startsWith("Browser RTL")&&Number.parseInt(document.querySelector("#signal-switches").textContent,2)>=2);
  await page.locator("#live-clock-run").click();
  await idle(page);
  assert.equal(await page.locator("#signal-switches").textContent(),await page.locator("#signal-leds").textContent());
  await page.locator("#clock-mode").selectOption("clock");
  assert.equal(await page.locator("#board-clock-pulse").count(),1);
  if(name==="chromium"){
   // One scheduler, more than 512 commands and a million actual clock edges.
   const result=await page.evaluate(async()=>{
    const {persistentSession}=await import("./persistent.js?v=0.9.4");
    const {buildWrapper}=await import("./live.js?v=0.9.4");
    const {scanPreview}=await import("./trace.js?v=0.9.4");
    const token="a".repeat(32);
    const design={files:[{name:"divider.v",content:"module divider(input clk,input [7:0] sw,output [7:0] led); reg [20:0] n=0; always @(posedge clk) n<=n+1; assign led={6'b0,(n>=1000000),sw[0]}; endmodule"}],generation:"2012"};
    const session=persistentSession(design,buildWrapper("divider",{clock:"clk",switches:"sw",leds:"led"},null,token),token);
    try{
     let a=await session.step({switches:0,buttons:0,cycles:999999});
     if(a.trace.frames.at(-1).signals.leds!=="00000000")throw Error("Divider advanced too far");
     a=await session.step({switches:0,buttons:0,cycles:1});
     if(a.trace.frames.at(-1).signals.leds!=="00000010")throw Error("Divider state not retained");
     for(let i=0;i<520;i++)a=await session.step({switches:i%2,buttons:0,cycles:0});
     if(a.trace.frames.at(-1).signals.leds!=="00000011")throw Error("Lost state after 520 input commands");
     if(a.trace.frames.length>4098||!a.trace.sampled)throw Error("Capture limit or sampling metadata");
    }finally{session.close();}
    const scan={files:[{name:"scan.v",content:"module scan(input clk,output [7:0] seg,output [3:0] an); reg [1:0] d=0; always @(posedge clk) d<=d+1; assign an=~(4'b0001<<d); assign seg=d==0?8'hf9:d==1?8'ha4:d==2?8'hb0:8'h99; endmodule"}],generation:"2012"};
    const s=persistentSession(scan,buildWrapper("scan",{clock:"clk",segments:"seg",anodes:"an"},null,token),token);
    try{const a=await s.step({switches:0,buttons:0,cycles:1024});return scanPreview(a.trace,a.trace.frames.length-1);}finally{s.close();}
   });
   assert.deepEqual(result,["11111001","10100100","10110000","10011001"]);
   // Full project backup, import validation, switching, reload and completion.
   await page.locator(".project-manager summary").click();
   const dl=page.waitForEvent("download");await page.locator("#project-export").click();
   const backup=JSON.parse(await readFile(await (await dl).path(),"utf8"));
   assert.ok(backup.files.some(f=>f.name==="nexys2_demo.v"));assert.equal(backup.version,1);
   await page.locator("#project-import").setInputFiles({name:"lab.boardrun.json",mimeType:"application/json",buffer:Buffer.from(JSON.stringify({...archive,name:"<Lab B>"}))});
   await wait(page,()=>document.querySelector("#project-select").selectedOptions[0]?.textContent==="<Lab B>");
   assert.equal(await page.locator("#editor-code").inputValue(),"module d; endmodule");
   await page.locator("#editor-code").fill("modu");
   await page.locator("#editor-completions").waitFor({state:"visible"});
   await page.locator("#editor-code").press("Tab");
   assert.equal(await page.locator("#editor-code").inputValue(),"module");
   await page.locator("#project-select").selectOption("default");
   assert.match(await page.locator("#editor-code").inputValue(),/nexys2_demo/);
   await page.locator("#project-select").selectOption({label:"<Lab B>"});
   assert.equal(await page.locator("#editor-code").inputValue(),"module");
   await page.reload();assert.equal(await page.locator("#editor-code").inputValue(),"module");
   await page.locator(".project-manager summary").click();
   await page.locator("#project-import").setInputFiles({name:"invalid.json",mimeType:"application/json",buffer:Buffer.from(JSON.stringify({...archive,files:[{name:"../bad.v",content:""}]}))});
   await wait(page,()=>document.querySelector("#editor-status").textContent.includes("Invalid or duplicate"));
   assert.equal(await page.locator("#editor-code").inputValue(),"module");
   // Real SystemVerilog example loads and its testbench passes in WASM.
   await page.locator("#dld-example").selectOption("svcounter");
   page.once("dialog",d=>d.accept());await page.locator("#dld-load").click();
   await idle(page);
   await page.locator("#editor-run").click();
   await wait(page,()=>!document.querySelector("#editor-run").disabled);
   assert.match(await page.locator("#editor-status").textContent(),/^Simulation completed/,await page.locator("#editor-console").textContent());
  }
  assert.deepEqual(errors,[]);
  await mkdir("build/layout-checks",{recursive:true});await page.screenshot({path:"build/layout-checks/"+name+"-compatibility.png",fullPage:true});
  await browser.close();browser=null;console.log(name+" persistent controls and compatibility passed");
 }
 // Titanium routes share one hydrated workspace and retain the live scheduler.
 browser=await chromium.launch({args:["--use-angle=swiftshader","--enable-unsafe-swiftshader"]});
 {
  const page=await browser.newPage({viewport:{width:1440,height:900},serviceWorkers:"block"});
  const errors=[];page.on("pageerror",e=>errors.push(e.message));
  await page.goto(origin+"/");
  await page.waitForURL("**/web/#home");
  await page.locator("#page-home").waitFor({state:"visible"});
  assert.equal(await page.locator("#workbench").isHidden(),true);
  assert.equal(await page.locator("#home-projects .project-row").count(),1);
  assert.equal(await page.locator("#home-projects .project-row > span").count(),2);
  assert.equal(await page.locator("#home-projects .project-row").evaluate(e=>getComputedStyle(e).borderBottomWidth),"0px");
  assert.deepEqual(await page.locator("#page-home .product-section").evaluateAll(es=>es.map(e=>getComputedStyle(e).borderTopWidth)),["1px","1px"]);
  assert.equal(await page.locator("#home-projects").evaluate(e=>getComputedStyle(e).borderTopWidth),"1px");
  assert.ok(await page.evaluate(async()=>{const im=document.querySelector(".hero-figure img");await im.decode();return im.naturalWidth>0;}));
  await page.screenshot({path:"build/layout-checks/titanium-home.png",fullPage:true});
  await page.getByRole("link",{name:"Open workspace"}).click();
  await idle(page);
  assert.equal(await page.locator("#workbench").isVisible(),true);
  assert.equal(await page.locator("#editor-pane").evaluate(e=>getComputedStyle(e).borderRadius),"0px");
  assert.equal(await page.locator("#editor-run").evaluate(e=>getComputedStyle(e).backgroundColor),"rgb(216, 217, 220)");
  await page.locator("#board-switch-0").click();
  await wait(page,()=>document.querySelector("#signal-switches").textContent==="00000001");
  const marker=await page.evaluate(()=>{document.querySelector("#board-svg").dataset.testIdentity="retained";return document.querySelector("#live-info").textContent;});
  await page.screenshot({path:"build/layout-checks/titanium-workspace.png",fullPage:true});
  await page.locator('#site-navigation a[href="#board"]').click();
  await page.waitForURL("**/#board");
  assert.equal(await page.locator("#hardware-pane").isVisible(),true);
  assert.equal(await page.locator("#editor-pane").isHidden(),true);
  assert.equal(await page.locator("#analysis-pane").isHidden(),true);
  assert.equal(await page.locator("#board-svg").getAttribute("data-test-identity"),"retained");
  assert.equal(await page.locator("#signal-switches").textContent(),"00000001");
  assert.equal(await page.locator("#live-info").textContent(),marker);
  await page.screenshot({path:"build/layout-checks/titanium-hardware.png",fullPage:true});
  await page.locator('#site-navigation a[href="#waveforms"]').click();
  await page.waitForURL("**/#waveforms");
  assert.equal(await page.locator("#analysis-pane").isVisible(),true);
  assert.equal(await page.locator("#hardware-pane").isHidden(),true);
  assert.equal(await page.locator("#console-pane").isVisible(),true);
  await page.screenshot({path:"build/layout-checks/titanium-waveforms.png",fullPage:true});
  await page.goBack();await page.waitForURL("**/#board");
  assert.equal(await page.locator("#signal-switches").textContent(),"00000001");
  await page.locator('#site-navigation a[href="#projects"]').click();
  await page.waitForURL("**/#projects");
  assert.equal(await page.locator("#workbench").isHidden(),true);
  page.once("dialog",d=>d.accept("Titanium lab"));
  await page.locator("#directory-new").click();
  await page.waitForURL("**/#workspace");
  assert.equal(await page.locator("#project-select option:checked").textContent(),"Titanium lab");
  await page.locator('#site-navigation a[href="#projects"]').click();
  assert.equal(await page.locator("#directory-projects .project-row").count(),2);
  await page.screenshot({path:"build/layout-checks/titanium-projects.png",fullPage:true});
  await page.locator('#site-navigation a[href="#library"]').click();
  await page.locator("#library-filter").fill("shift");
  assert.equal(await page.locator(".library-row").count(),1);
  assert.equal(await page.locator(".library-number").count(),0);
  assert.equal(await page.locator(".library-row button").textContent(),"Open circuit");
  assert.equal(await page.locator(".library-row h2").textContent(),"Shift register");
  await page.locator("#library-filter").clear();
  await page.screenshot({path:"build/layout-checks/titanium-library.png",fullPage:true});
  await page.locator('#site-navigation a[href="#docs"]').click();
  await page.locator('a[href="#docs/local"]').click();
  assert.equal(await page.locator("#doc-local").isVisible(),true);
  await page.setViewportSize({width:320,height:740});
  for(const route of ["home","projects","library","docs","board","waveforms","workspace"]){
   await page.evaluate(route=>location.hash=route,route);
   await wait(page,route=>document.body.dataset.page===route,route);
   const overflow=await page.evaluate(()=>({
    width:innerWidth,scrollWidth:document.documentElement.scrollWidth,scrollX:window.scrollX,
    offenders:[...document.querySelectorAll("body *")].filter(e=>e.getClientRects().length&&!e.closest("#site-navigation")&&(e.getBoundingClientRect().right>innerWidth+1||e.scrollWidth>e.clientWidth+2&&getComputedStyle(e).overflowX==="visible")).slice(0,15).map(e=>({tag:e.tagName,id:e.id,cls:String(e.className),right:Math.round(e.getBoundingClientRect().right),client:e.clientWidth,scroll:e.scrollWidth,text:e.textContent.slice(0,60)}))
   }));
   assert.ok(overflow.scrollWidth<=overflow.width,"Horizontal overflow on "+route+": "+JSON.stringify(overflow));
   if(route==="docs"){assert.ok(await page.locator("#doc-local pre").evaluate(e=>e.getBoundingClientRect().right<=innerWidth&&e.getBoundingClientRect().left>=0),"Local setup command block must fit viewport");await page.screenshot({path:"build/layout-checks/titanium-mobile-docs.png",fullPage:true});}
   if(route==="home"||route==="board"||route==="workspace")await page.screenshot({path:"build/layout-checks/titanium-mobile-"+route+".png",fullPage:true});
  }
  assert.deepEqual(errors,[]);
  await page.close();
 }
 await browser.close();browser=null;
 console.log("Titanium navigation, live session retention, project directory and mobile routes passed");
 // Real service-worker install and offline engine execution, isolated from route tests.
 browser=await chromium.launch({args:["--use-angle=swiftshader","--enable-unsafe-swiftshader"]});
 const context=await browser.newContext({serviceWorkers:"allow",viewport:{width:1280,height:900}});
 const page=await context.newPage();await page.goto(origin+"/web/");
 await idle(page);
 await wait(page,()=>!!navigator.serviceWorker.controller);
 const manifest=await (await page.request.get(origin+"/web/manifest.webmanifest")).json();
 assert.equal(manifest.display,"standalone");
 for(const icon of manifest.icons){assert.equal((await page.request.get(origin+"/web/"+icon.src.replace("./",""))).status(),200);const width=await page.evaluate(async path=>{const image=new Image();image.src=path;await image.decode();return image.naturalWidth;},icon.src);assert.equal(width,Number(icon.sizes.split("x")[0]));}
 // Verify the online error page before disconnecting. An HTTP 404 is not
 // an offline failure; Chrome's page emulation may leave SW fetches online.
 const error=await context.newPage();await error.goto(origin+"/404.html");
 assert.equal(await error.title(),"404 | BoardRun");
 const onlineMissing=await error.goto(origin+"/web/online-missing");
 assert.equal(onlineMissing.status(),404);
 await error.close();
 // Terminate the origin server and wait for exit. This tests the actual
 // offline cache and service worker without relying on network emulation.
 const exited=new Promise((resolve,reject)=>{server.once("exit",resolve);server.once("error",reject);});
 server.kill();await exited;
 await assert.rejects(fetch(origin+"/web/",{signal:AbortSignal.timeout(5000)}));
 await context.setOffline(true);await page.reload();await idle(page);
 await page.locator("#board-switch-1").click();
 await wait(page,()=>document.querySelector("#signal-segments").textContent==="10100100");
 assert.match(await page.locator("#live-info").textContent(),/persistent state/);
 await page.locator("#editor-run").click();await wait(page,()=>!document.querySelector("#editor-run").disabled);
 assert.match(await page.locator("#editor-status").textContent(),/^Simulation completed/);
 const offline=await context.newPage();
 await offline.goto(origin+"/web/not-cached/deep/path");
 assert.equal(await offline.title(),"Offline | BoardRun");
 assert.equal(offline.url(),origin+"/web/offline.html");
 await offline.getByRole("link",{name:/Back to BoardRun/}).click();
 await idle(offline);
 assert.equal(offline.url(),origin+"/web/");
 await context.setOffline(false);
 console.log("PWA offline simulation, project isolation, mapping, accelerated clock and 404 passed");
}finally{await browser?.close();server.kill();}
