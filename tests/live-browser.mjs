import {waitForCondition} from "./wait-condition.mjs";
import assert from "node:assert/strict";
import {spawn} from "node:child_process";
import {chromium} from "playwright";
const base="http://127.0.0.1:8766";
const server=spawn("python3",["-m","boardrun.local_server","--port","8766","--enable-editor"],{stdio:"ignore"});
let browser;
try{
  for(let i=0;i<100;i++){try{if((await fetch(base+"/api/live")).ok)break;}catch{}await new Promise(r=>setTimeout(r,100));}
  const invalid=await fetch(base+"/api/live",{method:"POST",headers:{"Content-Type":"application/json"},body:'{"steps":[]}'});
  assert.equal(invalid.status,403);
  const bad=await fetch(base+"/api/live",{method:"POST",headers:{"Content-Type":"application/json","Origin":base},body:'{"steps":[]}'});
  assert.equal(bad.status,400);
  assert.equal((await fetch(base+"/README.md")).status,404);
  browser=await chromium.launch({args:["--use-angle=swiftshader","--enable-unsafe-swiftshader"]});
  const page=await browser.newPage({viewport:{width:1280,height:900},serviceWorkers:"block"});
  const errors=[];page.on("pageerror",e=>errors.push(e.message));
  await page.goto(base+"/web/");
  await page.locator("#live-panel").waitFor({state:"visible"});
  assert.equal(await page.title(),"BoardRun | Virtual FPGA Board Simulator");
  assert.equal((await page.request.get(base+"/web/favicon.png")).status(),200);
  await page.locator("#board-switch-0").click();
  await waitForCondition(page,()=>document.querySelector("#signal-leds").textContent==="00000001");
  // Native Icarus must honor the default latched mode as well as momentary input.
  assert.equal(await page.locator("#button-latch").isChecked(),true);
  await page.locator("#board-button-0").click();
  await waitForCondition(page,()=>document.querySelector("#live-info").textContent.startsWith("Local RTL")&&document.querySelector("#signal-leds").textContent==="11111110"&&document.querySelector("#signal-buttons").textContent==="0001");
  assert.equal(await page.locator("#board-button-0").getAttribute("aria-pressed"),"true");
  assert.equal(await page.locator("#signal-segments").textContent(),"11000000");
  await page.locator("#board-button-0").click();
  await waitForCondition(page,()=>document.querySelector("#live-info").textContent.startsWith("Local RTL")&&document.querySelector("#signal-leds").textContent==="00000001"&&document.querySelector("#signal-buttons").textContent==="0000");
  assert.equal(await page.locator("#board-button-0").getAttribute("aria-pressed"),"false");
  assert.equal(await page.locator("#signal-segments").textContent(),"11111001");
  // Explicitly select physical momentary mode before checking key release.
  await page.locator("#button-latch").uncheck();
  assert.equal(await page.locator("#button-mode-hint").textContent(),"Hold BTN to press");
  await page.locator("#board-button-0").focus();
  await page.keyboard.down("Space");
  await waitForCondition(page,()=>document.querySelector("#signal-leds").textContent==="11111110");
  assert.equal(await page.locator("#signal-segments").textContent(),"11000000");
  await page.keyboard.up("Space");
  await waitForCondition(page,()=>document.querySelector("#signal-leds").textContent==="00000001");
  assert.equal(await page.locator("#signal-segments").textContent(),"11111001");
  await page.locator("#live-reset").click();
  await waitForCondition(page,()=>document.querySelector("#signal-leds").textContent==="00000000");
  await page.evaluate(()=>{for(const id of ["board-switch-0","board-switch-1","board-switch-2","board-switch-0"]){document.getElementById(id).dispatchEvent(new MouseEvent("click",{bubbles:true}));}});
  await waitForCondition(page,()=>document.querySelector("#live-info").textContent.startsWith("Local RTL")&&document.querySelector("#signal-leds").textContent==="00000110");
  assert.equal(await page.locator("#board-switch-2").getAttribute("aria-pressed"),"true");
  await page.locator("#editor-run").waitFor();
  await waitForCondition(page,()=>!document.querySelector("#editor-run").disabled);
  await page.locator("#editor-run").click();
  await waitForCondition(page,()=>document.querySelector("#editor-status").textContent.startsWith("Simulation completed."));
  await page.locator("#editor-code").fill("module bad; invalid syntax endmodule");
  await page.locator("#editor-run").click();
  await waitForCondition(page,()=>document.querySelector("#editor-status").textContent.startsWith("Compilation failed."));
  assert.match(await page.locator("#editor-console").textContent(),/syntax/i);
  assert.deepEqual(errors,[]);
  console.log("Local live inputs, Icarus outputs and same-origin checks passed");
}finally{await browser?.close();server.kill();}
