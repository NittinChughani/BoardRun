import assert from "node:assert/strict";
import {spawn} from "node:child_process";
import {chromium} from "playwright";
import {validateTrace,digitState,unknown} from "../web/trace.js";
assert.equal(digitState(unknown(),0,0),"x");
assert.throws(()=>validateTrace({}));
const server=spawn("python3",["-m","http.server","8765","--bind","127.0.0.1","--directory","dist"],{stdio:"ignore"});
let browser;
try{
  for(let i=0;i<50;i++){try{if((await fetch("http://127.0.0.1:8765/web/")).ok)break;}catch{}await new Promise(r=>setTimeout(r,100));}
  browser=await chromium.launch({args:["--use-angle=swiftshader","--enable-unsafe-swiftshader"]});
  const page=await browser.newPage({viewport:{width:1280,height:800}});
  const errors=[];page.on("pageerror",e=>errors.push(e.message));
  await page.goto("http://127.0.0.1:8765/web/");
  await page.locator("#scene canvas").waitFor();
  await page.locator("#demo").click();
  await page.waitForFunction(()=>document.querySelector("#status").textContent.startsWith("Trace loaded"));
  await page.locator("#scrub").evaluate(el=>{el.value=el.max;el.dispatchEvent(new Event("input"));});
  assert.equal(await page.locator("#signal-leds").textContent(),"11111100");
  assert.equal(await page.locator("#signal-segments").textContent(),"10110000");
  await page.locator("#prev").click();
  await page.locator("#next").click();
  await page.locator("#reset").click();
  const canvas=page.locator("#scene canvas"),b=await canvas.boundingBox();
  await page.mouse.move(b.x+b.width/2,b.y+b.height/2);await page.mouse.down();await page.mouse.move(b.x+b.width/2+100,b.y+b.height/2+30,{steps:5});await page.mouse.up();await page.mouse.wheel(0,-100);
  await page.locator("#file").setInputFiles({name:"invalid.json",mimeType:"application/json",buffer:Buffer.from("{}")});
  await page.waitForFunction(()=>document.querySelector("#status").textContent==="Invalid Nexys2 trace");
  assert.equal(await page.locator("#signal-leds").textContent(),"11111100");
  await page.setViewportSize({width:390,height:844});
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
  assert.deepEqual(errors,[]);
  console.log("Browser playback, WebGL, controls, input validation and mobile layout passed");
}finally{await browser?.close();server.kill();}
