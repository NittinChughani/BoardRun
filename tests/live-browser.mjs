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
  const page=await browser.newPage({viewport:{width:1280,height:900}});
  const errors=[];page.on("pageerror",e=>errors.push(e.message));
  await page.goto(base+"/web/");
  await page.locator("#live-panel").waitFor({state:"visible"});
  await page.locator("#board-switch-0").click();
  await page.waitForFunction(()=>document.querySelector("#signal-leds").textContent==="00000001");
  await page.locator("#board-button-0").click();
  await page.waitForFunction(()=>document.querySelector("#signal-leds").textContent==="11111110");
  await page.locator("#live-reset").click();
  await page.waitForFunction(()=>document.querySelector("#signal-leds").textContent==="00000000");
  await page.evaluate(()=>{for(const id of ["board-switch-0","board-switch-1","board-switch-2","board-switch-0"]){document.getElementById(id).dispatchEvent(new MouseEvent("click",{bubbles:true}));}});
  await page.waitForFunction(()=>document.querySelector("#live-info").textContent.startsWith("Local RTL")&&document.querySelector("#signal-leds").textContent==="00000110");
  assert.equal(await page.locator("#board-switch-2").getAttribute("aria-pressed"),"true");
  await page.locator("#editor-run").waitFor();
  await page.waitForFunction(()=>!document.querySelector("#editor-run").disabled);
  await page.locator("#editor-run").click();
  await page.waitForFunction(()=>document.querySelector("#editor-status").textContent.startsWith("Simulation completed."));
  await page.locator("#editor-code").fill("module bad; invalid syntax endmodule");
  await page.locator("#editor-run").click();
  await page.waitForFunction(()=>document.querySelector("#editor-status").textContent.startsWith("Compilation failed."));
  assert.match(await page.locator("#editor-console").textContent(),/syntax/i);
  assert.deepEqual(errors,[]);
  console.log("Local live inputs, Icarus outputs and same-origin checks passed");
}finally{await browser?.close();server.kill();}
