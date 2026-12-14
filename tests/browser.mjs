import {waitForCondition} from "./wait-condition.mjs";
import assert from "node:assert/strict";
import {spawn} from "node:child_process";
import {mkdir,readFile,writeFile} from "node:fs/promises";
import {chromium} from "playwright";
import {validateTrace,digitState,unknown,scanPreview} from "../web/trace.js";
import {detectTestbench,compilerDiagnostics,exportVCD} from "../web/project-tools.js";
import {parseVCD} from "../web/vcd.js";
import {parseUCF,liveUCFMapping} from "../web/constraints.js";
assert.equal(digitState(unknown(),0,0),"x");
assert.throws(()=>validateTrace({}));

// A real trace scan must repeat within the visual refresh window; no guessed digits.
const scanFrames=[0,1,2,3,0].map((d,i)=>({tick:String(i*1000),signals:{...unknown(),switches:"00000000",buttons:"0000",anodes:["1110","1101","1011","0111"][d],segments:["11111001","10100100","10110000","10011001"][d]}}));
const scanTrace={timescale:"1us",frames:scanFrames};
assert.deepEqual(scanPreview(scanTrace,4),["11111001","10100100","10110000","10011001"]);
assert.equal(scanPreview(scanTrace,2),null);
assert.equal(scanPreview({...scanTrace,timescale:"1ms"},4),null);
assert.equal(scanPreview({...scanTrace,frames:scanFrames.map((f,i)=>i===4?{...f,signals:{...f.signals,switches:"00000001"}}:f)},4),null);


const sampleFiles=[{name:"d.v",content:"module d(input a,output b); assign b=a; endmodule"},{name:"d_tb.v",content:"module d_tb; initial $finish; endmodule"}];
assert.equal(detectTestbench(sampleFiles),"d_tb");
assert.equal(detectTestbench([...sampleFiles,{name:"e_tb.v",content:"module e_tb; initial $finish; endmodule"}]),null);
assert.deepEqual(compilerDiagnostics("/d.v:1: syntax error\nmissing.v:2: error",sampleFiles),[{file:"d.v",line:1,message:"syntax error",severity:"error"}]);
const ucf=parseUCF('NET "a" LOC = "G18"; NET "b" LOC = "J14";',"tb.dut");
assert.deepEqual(liveUCFMapping(ucf.mapping,"tb.dut"),{switches:["a",null,null,null,null,null,null,null],leds:["b",null,null,null,null,null,null,null]});
const exported=exportVCD({timescale:"1ns",endTick:"20",frames:[{tick:"0",signals:unknown()},{tick:"20",signals:{...unknown(),leds:"00000011"}}]});
assert.equal(parseVCD(exported,{leds:"board.leds"}).trace.frames.at(-1).signals.leds,"00000011");

const server=spawn("python3",["-m","http.server","8765","--bind","127.0.0.1","--directory","dist"],{stdio:"ignore"});
let browser;
try{
  for(let i=0;i<50;i++){try{if((await fetch("http://127.0.0.1:8765/web/")).ok)break;}catch{}await new Promise(r=>setTimeout(r,100));}
  browser=await chromium.launch({args:["--use-angle=swiftshader","--enable-unsafe-swiftshader"]});
  const page=await browser.newPage({viewport:{width:1280,height:800},serviceWorkers:"block"});
  const errors=[];page.on("pageerror",e=>errors.push(e.message));
  // Gate the real startup module to inspect static placeholders before hydration.
  let releaseBoot;
  const bootGate=new Promise(resolve=>{releaseBoot=resolve;});
  const holdViewer=async route=>{await bootGate;await route.continue();};
  await page.route("**/viewer.js*",holdViewer);
  try{
    await page.goto("http://127.0.0.1:8765/web/",{waitUntil:"commit"});
    await page.locator("#board-boot").waitFor({state:"visible"});
    await page.locator("#code-boot").waitFor({state:"visible"});
    assert.equal(await page.locator("#editor-tabs .boot-file").count(),2);
    assert.equal(await page.locator("#open-tabs .boot-tab").count(),2);
    assert.equal(await page.locator("#wave-loading .skeleton-wave").isVisible(),true);
    assert.equal(await page.locator("#trace-loading .sk-scrub").isVisible(),true);
    await mkdir("build/layout-checks",{recursive:true});
    // Playwright screenshot waits for document.fonts.ready, which can depend
    // on the deliberately gated startup module. Capture the already-rendered
    // loading layout through Chromium instead, without releasing that gate.
    const cdp=await page.context().newCDPSession(page);
    try{
      const {cssContentSize}=await cdp.send("Page.getLayoutMetrics");
      const {data}=await cdp.send("Page.captureScreenshot",{
        format:"png",fromSurface:true,captureBeyondViewport:true,
        clip:{x:0,y:0,width:Math.ceil(cssContentSize.width),height:Math.ceil(cssContentSize.height),scale:1}
      });
      await writeFile("build/layout-checks/section-loading.png",Buffer.from(data,"base64"));
    }finally{await cdp.detach();}
  }finally{releaseBoot();}
  await page.locator("#board-svg").waitFor();
  assert.equal(await page.title(),"BoardRun | Virtual FPGA Board Simulator");
  assert.equal(await page.locator(".site-footer .creator-credit strong").textContent(),"Created by Nittin Chughani");
  assert.equal(await page.locator("#workspace-version").isHidden(),true);
  assert.equal(await page.locator(".section-index,.motion-arrow").count(),0);
  assert.equal(await page.locator('link[rel="icon"]').getAttribute("href"),"./boardrun-mark.svg?v=0.9.4");
  assert.equal(await page.evaluate(async()=>{const image=new Image();image.src=document.querySelector('link[rel="icon"]').href;await image.decode();return image.naturalWidth;}),128);
  assert.equal(await page.evaluate(async()=>{const image=new Image();image.src="./boardrun-logo.webp";await image.decode();return image.naturalWidth;}),128);
  await page.unroute("**/viewer.js*",holdViewer);
  // Startup includes a bounded compiler request, runtime initialization and
  // first command. Each has its own 30s production watchdog; the test's
  // observation window must cover the complete sequence, not just one stage.
  await waitForCondition(page,()=>document.querySelector("#wave-loading").dataset.loading==="false",{},{timeout:100000}).catch(async e=>{
   throw Error(e.message+"; live="+await page.locator("#live-info").textContent()+"; board="+await page.locator("#status").textContent()+"; errors="+JSON.stringify(errors));
  });
  assert.equal(await page.locator("#board-boot,#code-boot,.boot-file,.boot-tab").count(),0);
  assert.equal(await page.locator("#wave-loading .skeleton-wave").isHidden(),true);
  // A fresh starter must drive a real zero before any interaction.
  await waitForCondition(page,()=>document.querySelector("#live-info").textContent.startsWith("Browser RTL")&&document.querySelector("#signal-segments").textContent==="11000000",{},{timeout:45000});
  assert.equal(await page.locator("#board-segment-0-0").getAttribute("data-state"),"1");
  assert.equal(await page.locator("#board-segment-0-6").getAttribute("data-state"),"0");
  assert.equal(await page.locator("#board-display-status").getAttribute("visibility"),"hidden");
  assert.match(await page.locator("#live-info").textContent(),/persistent state/);
  // Verify default latch mode, then exercise real pointer holds separately.
  assert.equal(await page.locator("#button-latch").isChecked(),true);
  for(let i=0;i<4;i++){
   const target=page.locator("#board-button-"+i),expected=(1<<i).toString(2).padStart(4,"0");
   await target.click();assert.equal(await target.getAttribute("aria-pressed"),"true");
   await waitForCondition(page,v=>document.querySelector("#live-info").textContent.startsWith("Browser RTL")&&document.querySelector("#signal-buttons").textContent===v,expected,{timeout:45000});
   assert.equal(await target.getAttribute("aria-pressed"),"true");
   await target.click();assert.equal(await target.getAttribute("aria-pressed"),"false");
   await waitForCondition(page,()=>document.querySelector("#live-info").textContent.startsWith("Browser RTL")&&document.querySelector("#signal-buttons").textContent==="0000",{},{timeout:45000});
  }
  await page.locator("#button-latch").uncheck();
  assert.match(await page.locator("#button-mode-hint").textContent(),/Hold BTN/);
  // Use real pointer input (including labels) in momentary mode.
  await page.locator("#board-switch-0 text").click();
  await page.locator("#board-switch-1 text").click();
  await page.locator("#board-switch-4 text").click();
  await waitForCondition(page,()=>document.querySelector("#live-info").textContent.startsWith("Browser RTL")&&document.querySelector("#signal-switches").textContent==="00010011",{},{timeout:45000});
  assert.equal(await page.locator("#signal-segments").textContent(),"10110000");
  assert.equal(await page.locator("#board-segment-0-6").getAttribute("data-state"),"1");
  const btnLabel=page.locator("#board-button-0 text");
  await btnLabel.scrollIntoViewIfNeeded();
  const pt=await btnLabel.boundingBox();await page.mouse.move(pt.x+pt.width/2,pt.y+pt.height/2);
  await page.mouse.down();
  try{
    await waitForCondition(page,()=>document.querySelector("#live-info").textContent.startsWith("Browser RTL")&&document.querySelector("#signal-buttons").textContent==="0001",{},{timeout:45000});
    assert.equal(await page.locator("#signal-segments").textContent(),"11111001");
    assert.equal(await page.locator("#board-segment-0-0").getAttribute("data-state"),"0");
    assert.equal(await page.locator("#board-segment-0-1").getAttribute("data-state"),"1");
  }finally{await page.mouse.up();}
  await waitForCondition(page,()=>document.querySelector("#live-info").textContent.startsWith("Browser RTL")&&document.querySelector("#signal-buttons").textContent==="0000",{},{timeout:45000});
  assert.equal(await page.locator("#signal-segments").textContent(),"10110000");
  await page.locator("#button-latch").check();
  await page.locator("#live-reset").click();
  await waitForCondition(page,()=>document.querySelector("#live-info").textContent.startsWith("Browser RTL")&&document.querySelector("#signal-leds").textContent==="00000000",{},{timeout:45000});
  assert.equal(await page.locator("#editor-name").isVisible(),false);
  assert.equal(await page.locator("#manual-inputs").evaluate(e=>e.open),false);
  assert.equal(await page.locator("#live-switches").isVisible(),false);
  assert.equal(await page.locator("#toolbar-step,#toolbar-reset").count(),0);
  assert.equal(await page.locator("#live-step").isVisible(),true);
  assert.equal(await page.locator("#live-reset").isVisible(),true);
  assert.equal(await page.locator("html").evaluate(e=>getComputedStyle(e).backgroundColor),"rgb(16, 16, 16)");
  assert.equal(await page.locator("#editor-pane").evaluate(e=>getComputedStyle(e).backgroundColor),"rgb(32, 32, 34)");
  assert.equal(await page.locator(".code-shell").evaluate(e=>getComputedStyle(e).backgroundColor),"rgb(25, 26, 28)");
  assert.equal(await page.locator("#editor-run").evaluate(e=>getComputedStyle(e).backgroundColor),"rgb(216, 217, 220)");
  assert.equal(await page.locator("body").getAttribute("data-layout"),"workbench");
  assert.equal(await page.locator("#editor-pane").isVisible(),true);
  assert.equal(await page.locator("#hardware-pane").isVisible(),true);
  assert.equal(await page.locator("#console-pane").isVisible(),true);
  await mkdir("build/layout-checks",{recursive:true});
  await page.screenshot({path:"build/layout-checks/workbench.png",fullPage:true});
  const waveHeight=(await page.locator("#wave-canvas").boundingBox()).height;
  await page.locator("#resize-dock").press("ArrowUp");
  assert.ok((await page.locator("#wave-canvas").boundingBox()).height>waveHeight);
  await page.locator("#resize-main").press("ArrowRight");
  assert.equal(await page.locator("#resize-main").getAttribute("aria-valuenow"),"53");
  await page.locator("#explorer-toggle").click();
  assert.equal(await page.locator("#explorer").isHidden(),true);
  await page.locator("#explorer-toggle").click();
  await page.locator("#mode-lab").click();
  await page.screenshot({path:"build/layout-checks/lab.png",fullPage:true});
  assert.equal(await page.locator("#editor-pane").isHidden(),true);
  assert.equal(await page.locator("#hardware-pane").isVisible(),true);
  await page.locator("#explorer-toggle").click();
  assert.equal(await page.locator("#editor-pane").isVisible(),true);
  assert.equal(await page.locator("#explorer").isVisible(),true);
  await page.locator("#toolbar-status").click();
  assert.equal(await page.locator("#console-pane").isVisible(),true);
  await page.locator("#dock-analysis").click();
  assert.equal(await page.locator("#analysis-pane").isVisible(),true);
  await page.locator("#board-fullscreen").click();
  assert.equal(await page.locator("body").evaluate(el=>el.classList.contains("board-expanded")),true);
  await page.keyboard.press("Escape");
  assert.equal(await page.locator("body").evaluate(el=>el.classList.contains("board-expanded")),false);
  await page.locator("#mode-workbench").click();
  // Settings must be genuinely operable, not merely present in the DOM.
  await page.locator("#editor-setup").click();
  assert.equal(await page.locator("#mapping-settings").evaluate(e=>e.open),true);
  assert.equal(await page.locator("#mapping-settings .settings-description").evaluate(e=>getComputedStyle(e).animationName),"br-reveal");
  await page.locator("#editor-wave").click();
  await page.locator("#editor-map").click();
  assert.equal(await page.locator("#editor-map").evaluate(e=>document.activeElement===e),true);
  await page.locator("#editor-setup").click();
  assert.equal(await page.locator("#mapping-settings").evaluate(e=>e.open),false);
  await page.locator("#board-setup").click();
  assert.equal(await page.locator("#dut-settings").evaluate(e=>e.open),true);
  await page.locator("#live-top").click();
  await page.locator("#live-map").click();
  assert.equal(await page.locator("#live-map").evaluate(e=>document.activeElement===e),true);
  await page.locator("#board-setup").click();
  assert.equal(await page.locator("#dut-settings").evaluate(e=>e.open),false);
  await page.locator("#layout-reset").click();
  assert.equal(await page.locator("#resize-main").getAttribute("aria-valuenow"),"50");
  assert.equal(await page.locator("#resize-dock").getAttribute("aria-valuenow"),"33");
  await page.setViewportSize({width:1366,height:768});
  assert.ok((await page.locator("#editor-pane").boundingBox()).width>=300);
  assert.ok((await page.locator("#hardware-pane").boundingBox()).width>=300);
  assert.ok((await page.locator("#analysis-pane").boundingBox()).height>=270);
  await page.setViewportSize({width:1024,height:600});
  await page.locator("#mobile-code").click();
  assert.equal(await page.locator("#editor-pane").isVisible(),true);
  await page.locator("#editor-setup").click();
  await page.locator("#editor-map").click();
  await page.locator("#editor-setup").click();
  await page.locator("#mobile-board").click();
  await page.locator("#board-setup").click();
  await page.locator("#live-map").click();
  await page.locator("#board-setup").click();
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
  await page.setViewportSize({width:1280,height:800});
  assert.equal(await page.locator("#update-card").isHidden(),true);
  await page.route("**/release.json*",route=>route.fulfill({json:{version:"0.9.5",summary:"Test update"}}));
  await page.evaluate(()=>window.dispatchEvent(new Event("focus")));
  await page.locator("#update-card").waitFor({state:"visible"});
  assert.equal(await page.locator("#update-title").textContent(),"BoardRun update available");
  assert.equal(await page.locator("#update-action").textContent(),"Update now");
  const toast=await page.locator("#update-card").boundingBox();assert.ok(toast.width<=360&&Math.abs(toast.x+toast.width-1260)<2&&Math.abs(toast.y+toast.height-780)<2);
  // Click the real refresh action. The mock server still serves this build,
  // so the requested version is pending rather than falsely marked installed.
  await Promise.all([page.waitForURL(/release=0\.9\.5.*refresh=/),page.locator("#update-action").click()]);
  await page.locator("#board-svg").waitFor();
  await page.locator("#update-retry").waitFor({state:"visible"});
  assert.equal(await page.locator("#workspace-version").textContent(),"v0.9.4");
  await page.evaluate(()=>window.dispatchEvent(new Event("focus")));
  assert.equal(await page.locator("#update-card").isHidden(),true);
  await page.reload();
  await page.locator("#update-retry").waitFor({state:"visible"});
  assert.equal(await page.locator("#update-card").isHidden(),true);
  await page.unroute("**/release.json*");
  await page.route("**/release.json*",route=>route.fulfill({json:{version:"0.9.6",summary:"Next release"}}));
  await page.evaluate(()=>window.dispatchEvent(new Event("focus")));
  await page.locator("#update-card").waitFor({state:"visible"});
  await page.locator("#update-dismiss").click();
  assert.equal(await page.locator("#update-card").isHidden(),true);
  await page.unroute("**/release.json*");
  assert.ok(await page.evaluate(()=>[...document.scripts].filter(s=>s.type==="module").every(s=>s.src.includes("?v=0.9.4"))));
  assert.ok(await page.evaluate(()=>performance.getEntriesByType("resource").some(e=>e.name.includes("/release.js?v=0.9.4"))));
  await page.evaluate(()=>sessionStorage.setItem("boardrun.update.v2",JSON.stringify({pending:"0.9.4",dismissed:null})));
  await page.goto("http://127.0.0.1:8765/web/?release=0.9.4");
  await page.locator("#board-svg").waitFor();
  assert.equal(await page.locator("#update-retry").isHidden(),true);
  assert.equal(await page.locator("#update-card").isHidden(),true);
  assert.equal(await page.locator("#editor-run").isDisabled(),false);
  await page.locator("#detect-testbench").click();
  assert.equal(await page.locator("#editor-top").inputValue(),"nexys2_tb");
  // Hold the real worker runtime request briefly to observe genuine loading.
  const slowEngine=async route=>{await new Promise(resolve=>setTimeout(resolve,850));await route.continue();};
  await page.context().route("**/engine/*.wasm",slowEngine);
  await page.locator("#editor-run").click();
  await waitForCondition(page,()=>document.querySelector("#console-loading").dataset.loading==="true");
  assert.equal(await page.locator("#signals").getAttribute("aria-busy"),"true");
  assert.equal(await page.locator("#wave-loading").getAttribute("data-loading"),"true");
  assert.equal(await page.locator("#wave-loading .sk-wave-lane").count(),3);
  assert.equal(await page.locator("#trace-loading .sk-scrub").isVisible(),true);
  assert.equal(await page.locator("#board-svg").isVisible(),true);
  assert.equal(await page.locator("#code-boot").count(),0);
  assert.equal(await page.locator("#console-loading .skeleton-lines i").first().evaluate(e=>getComputedStyle(e).animationName),"br-skeleton-shimmer");
  assert.equal(await page.locator("#editor-code").isVisible(),true);
  await page.emulateMedia({reducedMotion:"reduce"});
  assert.equal(await page.locator("#console-loading .skeleton-lines i").first().evaluate(e=>getComputedStyle(e).animationName),"none");
  await page.emulateMedia({reducedMotion:"no-preference"});
  await waitForCondition(page,()=>!document.querySelector("#editor-run").disabled,{},{timeout:45000});
  await page.context().unroute("**/engine/*.wasm",slowEngine);
  assert.equal(await page.locator("#console-loading").getAttribute("data-loading"),"false");
  assert.equal(await page.locator("#signals").getAttribute("aria-busy"),"false");
  assert.equal(await page.locator("#wave-loading .skeleton-wave").isHidden(),true);
  assert.match(await page.locator("#editor-status").textContent(),/^Simulation completed\./,await page.locator("#editor-console").textContent());
  assert.doesNotMatch(await page.locator("#editor-console").textContent(),/error: Failed to open [\x27"]system\.vpi/);
  assert.match(await page.locator("#editor-console").textContent(),/VCD info: dumpfile wave.vcd opened/);
  const dl=page.waitForEvent("download");await page.locator("#export-vcd").click();assert.equal((await dl).suggestedFilename(),"boardrun-wave.vcd");
  // A real elaboration failure must remain an error, not a successful run.
  await page.locator("#editor-top").fill("missing_boardrun_root");
  await page.locator("#editor-run").click();
  await waitForCondition(page,()=>!document.querySelector("#editor-run").disabled,{},{timeout:45000});
  assert.match(await page.locator("#editor-status").textContent(),/^Compilation failed/);
  assert.match(await page.locator("#editor-console").textContent(),/Unable to find the root module/);
  assert.equal(await page.locator("#console-loading .skeleton-lines").isHidden(),true);
  assert.equal(await page.locator("#wave-loading").getAttribute("data-loading"),"false");
  await page.locator("#editor-top").fill("nexys2_tb");
  await page.locator("#editor-run").click();
  await waitForCondition(page,()=>!document.querySelector("#editor-run").disabled,{},{timeout:45000});
  assert.match(await page.locator("#editor-status").textContent(),/^Simulation completed\./);
  await page.locator("#scrub").evaluate(el=>{el.value=el.max;el.dispatchEvent(new Event("input"));});
  assert.equal(await page.locator("#signal-leds").textContent(),"11111100");
  await page.locator("#wave-signal").selectOption({label:"nexys2_tb.dut.led"});
  assert.match(await page.locator("#wave-value").textContent(),/11111100/);
  assert.equal(await page.locator("#board-switch-0").getAttribute("aria-pressed"),"true");
  assert.equal(await page.locator("#live-switches button").first().getAttribute("aria-pressed"),"true");
  await page.locator("#live-reset").click();
  await waitForCondition(page,()=>document.querySelector("#signal-leds").textContent==="00000000",{},{timeout:45000});
  assert.equal(await page.locator("#signal-segments").textContent(),"11000000");
  await page.locator("#board-switch-0").click();
  await waitForCondition(page,()=>document.querySelector("#signal-leds").textContent==="00000001",{},{timeout:45000});
  assert.equal(await page.locator("#board-led-0").getAttribute("data-state"),"1");
  await page.locator("#manual-inputs summary").click();
  await page.locator("#button-latch").check();
  await page.locator("#manual-inputs summary").click();
  await page.locator("#board-button-0").press("Enter");
  await waitForCondition(page,()=>document.querySelector("#signal-leds").textContent==="11111110",{},{timeout:45000});
  assert.equal(await page.locator("#board-button-0").getAttribute("aria-pressed"),"true");
  assert.equal(await page.locator("#board-led-0").getAttribute("data-state"),"0");
  assert.equal(await page.evaluate(()=>document.querySelector(".workspace").nextElementSibling.id),"board-controls");
  // Real context-menu interactions on a non-active file, not just DOM checks.
  await page.locator("#project-collapse").click();
  assert.equal(await page.locator("#editor-tabs").isHidden(),true);
  await page.locator("#project-collapse").click();
  await page.getByRole("button",{name:"nexys2_tb.v",exact:true}).click({button:"right"});
  assert.equal(await page.locator("#file-context-menu").isVisible(),true);
  assert.equal(await page.locator("#file-context-menu").evaluate(e=>getComputedStyle(e).animationName),"br-menu-reveal");
  await page.getByRole("menuitem",{name:"Duplicate file",exact:true}).click();
  await page.getByRole("button",{name:"nexys2_tb_copy.v",exact:true}).click({button:"right"});
  await page.getByRole("menuitem",{name:/Rename/}).click();
  await page.locator(".inline-rename").fill("temporary.v");
  await page.locator(".inline-rename").press("Enter");
  assert.equal(await page.getByRole("button",{name:"temporary.v",exact:true}).count(),1);
  await page.getByRole("button",{name:"temporary.v",exact:true}).press("F2");
  await page.locator(".inline-rename").fill("nexys2_demo.v");
  await page.locator(".inline-rename").press("Enter");
  assert.equal(await page.locator(".inline-rename").getAttribute("aria-invalid"),"true");
  await page.locator(".inline-rename").press("Escape");
  assert.equal(await page.getByRole("button",{name:"temporary.v",exact:true}).count(),1);
  await page.getByRole("button",{name:"temporary.v",exact:true}).press("Shift+F10");
  await page.locator("#file-context-menu button").first().press("ArrowDown");
  await page.keyboard.press("Escape");
  assert.equal(await page.locator("#file-context-menu").isHidden(),true);
  await page.getByRole("button",{name:"Open tab temporary.v",exact:true}).click({button:"right"});
  page.once("dialog",d=>d.accept());
  await page.getByRole("menuitem",{name:/Delete file/}).click();
  assert.equal(await page.getByRole("button",{name:"temporary.v",exact:true}).count(),0);
  await page.locator("#explorer-more").click();
  assert.equal(await page.getByRole("menuitem",{name:"Project settings",exact:true}).isVisible(),true);
  await page.getByRole("menuitem",{name:"Project settings",exact:true}).click();
  assert.equal(await page.locator("#mapping-settings").evaluate(e=>e.open),true);
  await page.locator("#editor-setup").click();
  await page.locator("#editor-add").click();
  await page.locator("#editor-setup").click();
  await page.locator("#editor-name").fill("custom.sv");
  await page.locator("#editor-name").press("Tab");
  await page.locator("#editor-setup").click();
  await page.locator("#editor-code").fill("module custom; endmodule");
  await page.getByRole("button",{name:"nexys2_demo.v",exact:true}).click();
  await page.getByRole("button",{name:"custom.sv",exact:true}).click();
  assert.equal(await page.locator("#editor-code").inputValue(),"module custom; endmodule");
  await page.reload();
  await page.getByRole("button",{name:"custom.sv",exact:true}).click();
  assert.equal(await page.locator("#editor-code").inputValue(),"module custom; endmodule");
  await page.locator("#demo").click();
  await waitForCondition(page,()=>document.querySelector("#status").textContent.startsWith("Trace loaded"));
  await page.locator("#scrub").evaluate(el=>{el.value=el.max;el.dispatchEvent(new Event("input"));});
  assert.equal(await page.locator("#signal-leds").textContent(),"11111100");
  assert.equal(await page.locator("#signal-segments").textContent(),"11000000");
  await page.locator("#wave-signal").selectOption("leds");
  assert.match(await page.locator("#wave-value").textContent(),/11111100/);
  await page.locator("#prev").click();
  await page.locator("#next").click();
  assert.equal(await page.locator("#reset").count(),0);
  assert.equal(await page.locator("#scene canvas").count(),0);
  assert.equal(await page.locator("#board-svg").getAttribute("viewBox"),"0 0 472 325");
  await page.locator("#file").setInputFiles({name:"invalid.json",mimeType:"application/json",buffer:Buffer.from("{}")});
  await waitForCondition(page,()=>document.querySelector("#status").textContent==="Invalid Nexys2 trace");
  assert.equal(await page.locator("#signal-leds").textContent(),"11111100");
  await page.getByRole("button",{name:"nexys2_demo.v",exact:true}).click();
  await page.locator("#editor-code").fill("module counter(input clk,input reset,output reg [3:0] count);\nalways @(posedge clk or posedge reset) if(reset) count<=0; else count<=count+1'b1;\nendmodule");
  await page.getByRole("button",{name:"nexys2_tb.v",exact:true}).click();
  await page.locator("#editor-code").fill("`timescale 1ns/1ps\nmodule counter_tb;\nreg clk=0; reg reset=1; wire [3:0] count; wire [7:0] led={4'b0000,count};\ncounter dut(clk,reset,count);\nalways #10 clk=~clk;\ninitial begin $dumpfile(\"wave.vcd\"); $dumpvars(0,counter_tb); #20 reset=0; #340; $finish; end\nendmodule");
  await page.locator("#editor-top").fill("counter_tb");
  await page.locator("#editor-run").click();
  await waitForCondition(page,()=>!document.querySelector("#editor-run").disabled,{},{timeout:45000});
  assert.match(await page.locator("#editor-status").textContent(),/Auto-mapped/);
  assert.deepEqual(JSON.parse(await page.locator("#editor-map").inputValue()),{leds:"counter_tb.led",clock:"counter_tb.clk"});
  await page.locator("#scrub").evaluate(el=>{el.value=el.max;el.dispatchEvent(new Event("input"));});
  assert.equal(await page.locator("#signal-leds").textContent(),"00000001");
  assert.equal(await page.locator("#board-led-0").getAttribute("data-state"),"1");
  await page.locator("#scrub").evaluate(el=>{el.value=31;el.dispatchEvent(new Event("input"));});
  assert.equal(await page.locator("#signal-leds").textContent(),"00001111");
  // Counter testbench has no physical switch signal: inputs start off, not unknown.
  assert.equal(await page.locator("#board-switch-0").getAttribute("aria-pressed"),"false");
  assert.equal(await page.locator("#signal-switches").textContent(),"xxxxxxxx");
  // The old demo DUT no longer exists. A failed live simulation must not freeze inputs.
  await page.locator("#board-switch-0").click();
  assert.equal(await page.locator("#board-switch-0").getAttribute("aria-pressed"),"true");
  await waitForCondition(page,()=>document.querySelector("#live-info").textContent.includes("circuit not simulated"),{},{timeout:45000});
  assert.equal(await page.locator("#signal-leds").textContent(),"xxxxxxxx");
  assert.match(await page.locator("#board-connection").textContent(),/circuit not simulated/);
  assert.equal(await page.locator("#live-switches button").first().getAttribute("aria-pressed"),"true");
  await page.locator("#board-switch-0").click();
  await waitForCondition(page,()=>document.querySelector("#board-switch-0").getAttribute("aria-disabled")==="false",{},{timeout:45000});
  assert.equal(await page.locator("#board-switch-0").getAttribute("aria-pressed"),"false");
  // Configure the actual counter DUT. BTN0 drives reset; the four output bits are zero-extended.
  await page.getByText("Browser board design",{exact:true}).click();
  await page.locator("#live-top").fill("counter");
  await page.locator("#live-map").fill(JSON.stringify({clock:"clk",buttons:"reset",leds:"count"}));
  await page.locator("#live-start").click();
  await waitForCondition(page,()=>document.querySelector("#live-info").textContent.startsWith("Browser RTL"),{},{timeout:45000});
  await page.locator("#board-button-0").click();
  await waitForCondition(page,()=>document.querySelector("#signal-leds").textContent==="00000000",{},{timeout:45000});
  await page.locator("#board-button-0").click();
  await waitForCondition(page,()=>document.querySelector("#live-info").textContent.startsWith("Browser RTL")&&document.querySelector("#signal-buttons").textContent==="0000",{},{timeout:45000});
  assert.equal(await page.locator("#signal-leds").textContent(),"00000000");
  await page.locator("#board-switch-0").click();
  await waitForCondition(page,()=>document.querySelector("#live-info").textContent.startsWith("Browser RTL")&&document.querySelector("#signal-switches").textContent==="00000001",{},{timeout:45000});
  assert.equal(await page.locator("#signal-leds").textContent(),"00000000");
  await page.locator("#live-step").click();
  await waitForCondition(page,()=>document.querySelector("#signal-leds").textContent==="00000001",{},{timeout:45000});
  assert.equal(await page.locator("#board-switch-0").getAttribute("aria-pressed"),"true");
  await page.getByText("Project settings",{exact:true}).click();
  await page.locator("#editor-wave").fill("missing.vcd");
  await page.locator("#editor-run").click();
  await waitForCondition(page,()=>!document.querySelector("#editor-run").disabled,{},{timeout:45000});
  assert.equal(await page.locator("#signal-leds").textContent(),"xxxxxxxx");
  assert.equal(await page.locator("#board-led-0").getAttribute("data-state"),"x");
  assert.equal(await page.locator("#play").isDisabled(),true);
  assert.match(await page.locator("#status").textContent(),/No readable VCD/);
  assert.equal(await page.locator("#board-segment-0-0").getAttribute("fill"),"#3c4843");
  assert.equal(await page.locator("#board-segment-0-0").getAttribute("data-state"),"x");
  assert.equal(await page.locator("#board-display-status").getAttribute("visibility"),"visible");
  // Full-width counter drives both the LEDs and the active-low seven-segment display.
  await page.getByRole("button",{name:"nexys2_demo.v",exact:true}).click();
  await page.locator("#editor-code").fill("module counter(\n    input clk,\n    input [7:0] sw,\n    input [3:0] btn,\n    output reg [3:0] count,\n    output [7:0] led,\n    output reg [7:0] seg,\n    output [3:0] an\n);\n    always @(posedge clk or posedge btn[0]) begin\n        if (btn[0])\n            count <= 4'b0000;\n        else if (sw[0])\n            count <= count + 1'b1;\n    end\n    assign led = {4'b0000, count};\n    assign an = 4'b1110;\n    always @(*) begin\n        case (count)\n            4'h0: seg = 8'hC0;\n            4'h1: seg = 8'hF9;\n            4'h2: seg = 8'hA4;\n            4'h3: seg = 8'hB0;\n            4'h4: seg = 8'h99;\n            4'h5: seg = 8'h92;\n            4'h6: seg = 8'h82;\n            4'h7: seg = 8'hF8;\n            4'h8: seg = 8'h80;\n            4'h9: seg = 8'h90;\n            4'hA: seg = 8'h88;\n            4'hB: seg = 8'h83;\n            4'hC: seg = 8'hC6;\n            4'hD: seg = 8'hA1;\n            4'hE: seg = 8'h86;\n            4'hF: seg = 8'h8E;\n            default: seg = 8'hFF;\n        endcase\n    end\nendmodule\n");
  await page.getByRole("button",{name:"nexys2_tb.v",exact:true}).click();
  await page.locator("#editor-code").fill("`timescale 1ns/1ps\nmodule counter_tb;\n    reg clk = 0;\n    reg [7:0] sw = 0;\n    reg [3:0] btn = 1;\n    wire [3:0] count;\n    wire [7:0] led, seg;\n    wire [3:0] an;\n    counter dut(clk, sw, btn, count, led, seg, an);\n    always #10 clk = ~clk;\n    initial begin\n        $dumpfile(\"wave.vcd\");\n        $dumpvars(0, counter_tb);\n        $monitor(\"Count = %h\", count);\n        #20 btn = 0;\n        sw = 1;\n        #340;\n        $finish;\n    end\nendmodule\n");
  await page.locator("#editor-wave").fill("wave.vcd");
  await page.locator("#editor-map").fill("{\"switches\":\"counter_tb.sw\",\"buttons\":\"counter_tb.btn\",\"clock\":\"counter_tb.clk\",\"leds\":\"counter_tb.led\",\"segments\":\"counter_tb.seg\",\"anodes\":\"counter_tb.an\"}");
  await page.locator("#editor-run").click();
  await waitForCondition(page,()=>!document.querySelector("#editor-run").disabled,{},{timeout:45000});
  assert.match(await page.locator("#editor-status").textContent(),/^Simulation completed/,await page.locator("#editor-console").textContent());
  await page.locator("#scrub").evaluate(el=>{el.value=31;el.dispatchEvent(new Event("input"));});
  assert.equal(await page.locator("#signal-leds").textContent(),"00001111");
  assert.equal(await page.locator("#signal-segments").textContent(),"10001110");
  assert.equal(await page.locator("#board-display-status").getAttribute("visibility"),"hidden");
  assert.equal(await page.locator("#board-segment-0-0").getAttribute("data-state"),"1");
  assert.equal(await page.locator("#board-segment-0-1").getAttribute("data-state"),"0");
  assert.equal(await page.locator("#board-segment-1-0").getAttribute("data-state"),"0");
  // A saved scalar-counter configuration must recover when the full board design replaces it.
  await page.locator("#live-map").fill(JSON.stringify({clock:"clk",buttons:"reset",leds:"count"}));
  await page.locator("#live-reset").click();
  await waitForCondition(page,()=>document.querySelector("#live-info").textContent.startsWith("Browser RTL"),{},{timeout:45000});
  assert.equal(JSON.parse(await page.locator("#live-map").inputValue()).segments,"seg");
  await page.locator("#board-connect").click();
  await waitForCondition(page,()=>document.querySelector("#live-info").textContent.startsWith("Browser RTL"),{},{timeout:45000});
  await page.locator("#board-button-0").click();
  await waitForCondition(page,()=>document.querySelector("#signal-leds").textContent==="00000000",{},{timeout:45000});
  await page.locator("#board-button-0").click();
  await waitForCondition(page,()=>document.querySelector("#board-button-0").getAttribute("aria-disabled")==="false",{},{timeout:45000});
  await page.locator("#board-switch-0").click();
  await waitForCondition(page,()=>document.querySelector("#live-info").textContent.startsWith("Browser RTL")&&document.querySelector("#signal-switches").textContent==="00000001",{},{timeout:45000});
  assert.equal(await page.locator("#signal-leds").textContent(),"00000000");
  await page.locator("#live-step").click();
  await waitForCondition(page,()=>document.querySelector("#signal-leds").textContent==="00000001",{},{timeout:45000});
  assert.equal(await page.locator("#signal-segments").textContent(),"11111001");
  assert.match(await page.locator("#board-connection").textContent(),/Browser RTL/);
  assert.equal(await page.locator("#board-segment-0-0").getAttribute("data-state"),"0");
  assert.equal(await page.locator("#board-segment-0-1").getAttribute("data-state"),"1");
  // Rapid inputs must remain enabled while the previous simulation is in flight.
  await page.evaluate(()=>{for(const id of ["board-switch-1","board-switch-2","board-switch-0","board-switch-0","board-switch-1"]){document.getElementById(id).dispatchEvent(new MouseEvent("click",{bubbles:true}));}});
  assert.equal(await page.locator("#board-switch-2").getAttribute("aria-pressed"),"true");
  assert.equal(await page.locator("#board-switch-1").getAttribute("aria-pressed"),"false");
  assert.equal(await page.locator("#board-switch-0").getAttribute("aria-disabled"),"false");
  await waitForCondition(page,()=>document.querySelector("#live-info").textContent.startsWith("Browser RTL")&&document.querySelector("#signal-switches").textContent==="00000101",{},{timeout:45000});
  assert.equal(await page.locator("#signal-leds").textContent(),"00000001"); // switch changes do not clock the counter
  assert.equal(await page.locator("#signal-segments").textContent(),"11111001"); // hex 1
  assert.match(await page.locator("#live-info").textContent(),/compiled design reused/);
  // Rapid repeated clock clicks are not dropped.
  await page.evaluate(()=>{for(let i=0;i<20;i++)document.getElementById("live-step").click();});
  await waitForCondition(page,()=>document.querySelector("#live-info").textContent.startsWith("Browser RTL"),{},{timeout:45000});
  assert.equal(await page.locator("#signal-leds").textContent(),"00000101"); // (1 + 20) mod 16
  assert.equal(await page.locator("#signal-segments").textContent(),"10010010"); // hex 5
  await page.reload();
  await page.getByText("Browser board design",{exact:true}).click();
  assert.equal(await page.locator("#live-top").inputValue(),"counter");
  assert.equal(JSON.parse(await page.locator("#live-map").inputValue()).segments,"seg");
  await page.locator("#manual-inputs summary").click();
  await page.locator("#button-latch").check();
  await page.locator("#manual-inputs summary").click();
  // Load the new switch-driven example without changing the earlier counter tests.
  page.once("dialog",d=>d.accept());
  await page.locator("#editor-switch-demo").click();
  await waitForCondition(page,()=>document.querySelector("#live-info").textContent.startsWith("Browser RTL")&&document.querySelector("#signal-leds").textContent==="00000000",{},{timeout:45000});
  assert.equal(await page.locator("#live-top").inputValue(),"switch_display");
  const decoder=["11000000","11111001","10100100","10110000","10011001","10010010","10000010","11111000","10000000","10010000","10001000","10000011","11000110","10100001","10000110","10001110"];
  assert.equal(await page.locator("#signal-segments").textContent(),decoder[0]);
  // Exact reported regression: toggle SW0 repeatedly and then form 0011.
  for(const value of [1,0,1,3,2,0]){
    const old=Number.parseInt(await page.locator("#signal-switches").textContent(),2);
    await page.locator("#board-switch-"+Math.log2(old^value)).click();
    await waitForCondition(page,value=>document.querySelector("#live-info").textContent.startsWith("Browser RTL")&&document.querySelector("#signal-switches").textContent===value.toString(2).padStart(8,"0"),value,{timeout:45000});
    assert.equal(await page.locator("#signal-leds").textContent(),value.toString(2).padStart(8,"0"));
    assert.equal(await page.locator("#signal-segments").textContent(),decoder[value]);
    assert.match(await page.locator("#live-info").textContent(),/0 clock pulses/);
  }
  let previous=0;
  for(let i=1;i<16;i++){
    const value=i^(i>>1),bit=Math.log2(previous^value);
    await page.locator("#board-switch-"+bit).click();
    await waitForCondition(page,value=>document.querySelector("#live-info").textContent.startsWith("Browser RTL")&&document.querySelector("#signal-leds").textContent===value.toString(2).padStart(8,"0"),value,{timeout:45000});
    assert.equal(await page.locator("#signal-segments").textContent(),decoder[value]);
    previous=value;
  }
  // All eight ON: FF on LEDs, F on the selected nibble.
  await page.evaluate(()=>{for(let i=0;i<8;i++){const sw=document.getElementById("board-switch-"+i);if(sw.getAttribute("aria-pressed")==="false")sw.dispatchEvent(new MouseEvent("click",{bubbles:true}));}});
  await waitForCondition(page,()=>document.querySelector("#live-info").textContent.startsWith("Browser RTL")&&document.querySelector("#signal-leds").textContent==="11111111",{},{timeout:45000});
  assert.equal(await page.locator("#signal-segments").textContent(),decoder[15]);
  await page.locator("#board-switch-0").click();
  await waitForCondition(page,()=>document.querySelector("#signal-leds").textContent==="11111110",{},{timeout:45000});
  assert.equal(await page.locator("#signal-segments").textContent(),decoder[14]);
  await page.locator("#board-button-0").click();
  await waitForCondition(page,()=>document.querySelector("#signal-buttons").textContent==="0001",{},{timeout:45000});
  assert.equal(await page.locator("#signal-segments").textContent(),decoder[15]);
  await page.locator("#board-switch-7").click();
  await waitForCondition(page,()=>document.querySelector("#signal-leds").textContent==="01111110",{},{timeout:45000});
  assert.equal(await page.locator("#signal-segments").textContent(),decoder[7]);
  await page.locator("#live-step").click();
  await waitForCondition(page,()=>document.querySelector("#live-info").textContent.startsWith("Browser RTL"),{},{timeout:45000});
  assert.equal(await page.locator("#signal-leds").textContent(),"01111110");
  assert.equal(await page.locator("#signal-segments").textContent(),decoder[7]);
  await page.locator("#editor-run").click();
  await waitForCondition(page,()=>!document.querySelector("#editor-run").disabled,{},{timeout:45000});
  assert.match(await page.locator("#editor-status").textContent(),/^Simulation completed/);
  assert.match(await page.locator("#editor-console").textContent(),/All 256 switch combinations passed/);
  await page.locator("#mode-lab").click();
  await page.reload();
  assert.equal(await page.locator("body").getAttribute("data-layout"),"lab");
  await page.locator("#mode-workbench").click();
  await page.setViewportSize({width:390,height:844});
  await page.locator("#explorer-toggle").click();
  assert.equal(await page.locator("#editor-pane").isVisible(),true);
  assert.equal(await page.locator("#hardware-pane").isHidden(),true);
  // The Explorer belongs to Code view; exercise its touch-accessible menu there.
  await page.locator("#explorer-more").click();
  assert.equal(await page.locator("#file-context-menu").isVisible(),true);
  assert.ok(await page.locator("#file-context-menu").evaluate(e=>{const r=e.getBoundingClientRect();return r.left>=0&&r.right<=innerWidth&&r.bottom<=innerHeight;}));
  await page.keyboard.press("Escape");
  await page.locator("#mobile-analysis").click();
  assert.equal(await page.locator("#analysis-pane").isVisible(),true);
  assert.equal(await page.locator("#explorer").isHidden(),true);
  await page.locator("#mobile-board").click();
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
  await page.locator("#board-setup").click();
  await page.locator("#live-map").click();
  await page.locator("#board-setup").click();
  await page.screenshot({path:"build/layout-checks/mobile.png",fullPage:true});
  await page.setViewportSize({width:320,height:640});
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
  await page.locator("#board-switch-0").scrollIntoViewIfNeeded();
  assert.equal(await page.locator("#board-switch-0").isVisible(),true);
  // A DLD circuit with individual scalar pins, not conventional bus names.
  await page.setViewportSize({width:1280,height:800});
  await page.locator("#mode-workbench").click();
  await page.locator("#editor-add").click();
  await page.locator("#editor-code").fill("module pin_example(input a,input b,output y,output z); assign y=a&b; assign z=a^b; endmodule");
  await page.locator("#board-setup").click();
  await page.locator("#live-top").fill("pin_example");
  await page.locator("#live-map").fill(JSON.stringify({switches:["a","b",null,null,null,null,null,null],leds:["y","z",null,null,null,null,null,null]}));
  await page.locator("#live-start").click();
  await waitForCondition(page,()=>document.querySelector("#signal-leds").textContent==="xxxxxx00",{},{timeout:45000});
  await page.locator("#board-switch-0").click();
  await waitForCondition(page,()=>document.querySelector("#signal-leds").textContent==="xxxxxx10",{},{timeout:45000});
  await page.locator("#board-switch-1").click();
  await waitForCondition(page,()=>document.querySelector("#signal-leds").textContent==="xxxxxx01",{},{timeout:45000});
  // Restore mobile viewport and verify keyboard access to the optional input group.
  await page.setViewportSize({width:320,height:640});
  await page.locator("#mobile-board").click();
  await page.locator("#manual-inputs summary").click();
  assert.equal(await page.getByRole("button",{name:"SW0",exact:true}).isVisible(),true);
  await page.getByRole("button",{name:"SW0",exact:true}).click();
  await waitForCondition(page,()=>document.querySelector("#signal-leds").textContent==="xxxxxx10",{},{timeout:45000});
  await page.locator("#manual-inputs summary").click();
  // User verification circuit: actual asynchronous reset, up/down direction and explicit clock pulses.
  await page.setViewportSize({width:1280,height:800});
  await page.locator("#mode-workbench").click();
  await page.locator("#manual-inputs summary").click();
  await page.locator("#button-latch").check();
  await page.locator("#manual-inputs summary").click();
  await page.locator("#editor-code").fill(await readFile("examples/up_down_counter.v","utf8"));
  if(!await page.locator("#dut-settings").evaluate(e=>e.open))await page.locator("#board-setup").click();
  await page.locator("#live-top").fill("up_down_counter");
  await page.locator("#live-map").fill(JSON.stringify({switches:"sw",buttons:"btn",clock:"clk",leds:"led",segments:"seg",anodes:"an"}));
  await page.locator("#live-start").click();
  await waitForCondition(page,()=>document.querySelector("#live-info").textContent.startsWith("Browser RTL"),{},{timeout:45000});
  await page.locator("#board-button-0").click();
  await waitForCondition(page,()=>document.querySelector("#signal-leds").textContent==="00000000",{},{timeout:45000});
  await page.locator("#board-button-0").click();
  await waitForCondition(page,()=>document.querySelector("#live-info").textContent.startsWith("Browser RTL")&&document.querySelector("#signal-buttons").textContent==="0000",{},{timeout:45000});
  for(let i=1;i<=3;i++){
    await page.locator("#live-step").click();
    await waitForCondition(page,i=>document.querySelector("#signal-leds").textContent===i.toString(2).padStart(8,"0"),i,{timeout:45000});
  }
  assert.equal(await page.locator("#signal-segments").textContent(),"10110000");
  await page.locator("#board-switch-0").click();
  await waitForCondition(page,()=>document.querySelector("#live-info").textContent.startsWith("Browser RTL")&&document.querySelector("#signal-switches").textContent==="00000001",{},{timeout:45000});
  assert.equal(await page.locator("#signal-leds").textContent(),"00000011");
  await page.locator("#live-step").click();
  await waitForCondition(page,()=>document.querySelector("#signal-leds").textContent==="00000010",{},{timeout:45000});
  await page.locator("#live-step").click();
  await waitForCondition(page,()=>document.querySelector("#signal-leds").textContent==="00000001",{},{timeout:45000});
  // Manual clock drives actual RTL, not an independent display counter.
  assert.equal(await page.locator("#clock-on-input").isChecked(),false);
  await page.locator("#clock-on-input").check();
  await page.locator("#board-button-1").click();
  await waitForCondition(page,()=>document.querySelector("#live-info").textContent.startsWith("Browser RTL")&&document.querySelector("#signal-leds").textContent==="00000000"&&document.querySelector("#signal-buttons").textContent==="0010",{},{timeout:45000});
  await page.locator("#board-button-1").click();
  await waitForCondition(page,()=>document.querySelector("#live-info").textContent.startsWith("Browser RTL")&&document.querySelector("#signal-leds").textContent==="00001111"&&document.querySelector("#signal-buttons").textContent==="0000",{},{timeout:45000});
  await page.locator("#board-switch-0").click();
  await waitForCondition(page,()=>document.querySelector("#live-info").textContent.startsWith("Browser RTL")&&document.querySelector("#signal-leds").textContent==="00000000"&&document.querySelector("#signal-switches").textContent==="00000000",{},{timeout:45000});
  await page.locator("#board-switch-0").click();
  await waitForCondition(page,()=>document.querySelector("#live-info").textContent.startsWith("Browser RTL")&&document.querySelector("#signal-leds").textContent==="00001111"&&document.querySelector("#signal-switches").textContent==="00000001",{},{timeout:45000});
  await page.locator("#clock-on-input").uncheck();
  await page.locator("#manual-inputs summary").click();
  await page.locator("#button-latch").uncheck();
  await page.locator("#manual-inputs summary").click();
  const button=page.locator("#board-button-0");
  await button.focus();
  await page.keyboard.down("Space");
  await waitForCondition(page,()=>document.querySelector("#live-info").textContent.startsWith("Browser RTL")&&document.querySelector("#signal-buttons").textContent==="0001",{},{timeout:45000});
  assert.equal(await page.locator("#signal-leds").textContent(),"00000000");
  await page.keyboard.up("Space");
  await waitForCondition(page,()=>document.querySelector("#live-info").textContent.startsWith("Browser RTL")&&document.querySelector("#signal-buttons").textContent==="0000",{},{timeout:45000});
  assert.equal(await button.getAttribute("aria-pressed"),"false");
  await page.locator("#live-clock-run").click();
  await waitForCondition(page,()=>document.querySelector("#signal-leds").textContent!=="00000000",{},{timeout:45000});
  await page.locator("#live-clock-run").click();
  assert.equal(await page.locator("#live-clock-run").getAttribute("aria-pressed"),"false");
  await waitForCondition(page,()=>document.querySelector("#live-info").textContent.startsWith("Browser RTL"),{},{timeout:45000});
  const paused=await page.locator("#signal-leds").textContent();
  await page.waitForTimeout(600);
  assert.equal(await page.locator("#signal-leds").textContent(),paused);
  assert.equal(await page.locator("#signal-switches").textContent(),"00000001");
  await page.setViewportSize({width:320,height:640});
  await page.locator("#mobile-board").click();
  // A Verilog-generated multiplex trace displays 4321 without altering raw anodes.
  await page.setViewportSize({width:1280,height:800});
  await page.locator("#mode-workbench").click();
  await page.locator("#editor-add").click();
  await page.locator("#editor-code").fill("`timescale 1us/1ns\nmodule scan_tb;\nreg [7:0] sw=0,led=0,seg=8'hF9; reg [3:0] btn=0,an=4'hE; reg clk=0;\ninitial begin $dumpfile(\"wave.vcd\"); $dumpvars(0,scan_tb); #1000 an=4'hD;seg=8'hA4; #1000 an=4'hB;seg=8'hB0; #1000 an=4'h7;seg=8'h99; #1000 an=4'hE;seg=8'hF9; #1000; $finish; end\nendmodule\n");
  await page.locator("#editor-top").fill("scan_tb");
  if(!await page.locator("#mapping-settings").evaluate(e=>e.open))await page.locator("#editor-setup").click();
  await page.locator("#editor-wave").fill("wave.vcd");
  await page.locator("#editor-map").fill(JSON.stringify({switches:"scan_tb.sw",buttons:"scan_tb.btn",clock:"scan_tb.clk",leds:"scan_tb.led",segments:"scan_tb.seg",anodes:"scan_tb.an"}));
  await page.locator("#editor-run").click();
  await waitForCondition(page,()=>!document.querySelector("#editor-run").disabled,{},{timeout:45000});
  assert.match(await page.locator("#editor-status").textContent(),/^Simulation completed/);
  await page.locator("#scrub").evaluate(el=>{el.value=el.max;el.dispatchEvent(new Event("input"));});
  assert.equal(await page.locator("#board-svg").getAttribute("data-display-mode"),"scan");
  assert.equal(await page.locator("#signal-anodes").textContent(),"1110");
  assert.equal(await page.locator("#board-segment-3-5").getAttribute("data-state"),"1");
  if(!await page.locator("#dut-settings").evaluate(e=>e.open))await page.locator("#board-setup").click();
  await page.locator("#display-scan").uncheck();
  assert.equal(await page.locator("#board-svg").getAttribute("data-display-mode"),"instant");
  assert.equal(await page.locator("#board-segment-3-5").getAttribute("data-state"),"0");
  await page.locator("#display-scan").check();
  // A real seven-bit decoder with separate BTN0 is a common lab interface.
  await page.locator("#editor-code").fill("module short_display(input [7:0] sw,input btn0,output [6:0] seg,output [3:0] an); assign seg=btn0?7'h79:7'h30; assign an=4'b1110; endmodule");
  await page.locator("#live-top").fill("short_display");
  await page.locator("#board-connect").click();
  await waitForCondition(page,()=>document.querySelector("#live-info").textContent.startsWith("Browser RTL")&&document.querySelector("#signal-segments").textContent==="10110000",{},{timeout:45000});
  assert.equal(await page.locator("#board-segment-0-7").getAttribute("data-state"),"0");
  assert.equal(await page.locator("#board-segment-0-6").getAttribute("data-state"),"1");
  await page.locator("#board-button-0").focus();
  await page.keyboard.down("Space");
  try{
    await waitForCondition(page,()=>document.querySelector("#live-info").textContent.startsWith("Browser RTL")&&document.querySelector("#signal-segments").textContent==="11111001",{},{timeout:45000});
    assert.equal(await page.locator("#board-segment-0-7").getAttribute("data-state"),"0");
  }finally{await page.keyboard.up("Space");}
  await waitForCondition(page,()=>document.querySelector("#live-info").textContent.startsWith("Browser RTL")&&document.querySelector("#signal-segments").textContent==="10110000",{},{timeout:45000});
  await page.setViewportSize({width:320,height:640});
  await page.locator("#mobile-board").click();
  // The reduced-motion preference disables decorative motion without disabling controls.
  await page.emulateMedia({reducedMotion:"reduce"});
  await page.locator("#mobile-code").click();
  await page.locator("#explorer-more").click();
  assert.equal(await page.locator("#file-context-menu").evaluate(e=>getComputedStyle(e).animationName),"none");
  assert.equal(await page.locator("#file-context-menu").isVisible(),true);
  await page.keyboard.press("Escape");
  await page.locator("#mobile-board").click();
  assert.equal(await page.locator("#board-svg").isVisible(),true);
  assert.equal(await page.locator("#board-svg").evaluate(e=>getComputedStyle(e).transitionDuration),"0s");
  assert.equal(await page.locator(".board-lever").first().evaluate(e=>getComputedStyle(e).transitionDuration),"0s");
  assert.deepEqual(errors,[]);
  console.log("Browser playback, fixed board, controls, input validation and mobile layout passed");
}finally{await browser?.close();server.kill();}
