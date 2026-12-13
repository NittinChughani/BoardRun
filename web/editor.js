import {browserRun} from "./engine.js";
import {parseUCF} from "./constraints.js";
const SAMPLE=[{"name":"nexys2_demo.v","content":"// A real RTL circuit, not a JavaScript board simulation.\nmodule nexys2_demo(input [7:0] sw, input [3:0] btn, input clk,\n                   output [7:0] led, output reg [7:0] seg, output [3:0] an);\n  assign led = btn[0] ? ~sw : sw;\n  assign an = 4'b1110;\n  always @* begin\n    case (sw[3:0])\n      0: seg = 8'b11000000;\n      1: seg = 8'b11111001;\n      2: seg = 8'b10100100;\n      3: seg = 8'b10110000;\n      default: seg = 8'b11111111;\n    endcase\n  end\nendmodule\n"},{"name":"nexys2_tb.v","content":"`timescale 1ns/1ps\nmodule nexys2_tb;\n  reg [7:0] sw = 0;\n  reg [3:0] btn = 0;\n  reg clk = 0;\n  wire [7:0] led, seg;\n  wire [3:0] an;\n  nexys2_demo dut(sw, btn, clk, led, seg, an);\n  always #10 clk = ~clk;\n  initial begin\n    $dumpfile(\"wave.vcd\");\n    $dumpvars(0, nexys2_tb);\n    #20 sw = 8'h01;\n    #20 sw = 8'h02;\n    #20 btn = 1;\n    #20 sw = 8'h03;\n    #20;\n    if (led !== 8'hfc || seg !== 8'hb0 || an !== 4'he)\n      $fatal(1, \"Board output mismatch\");\n    $finish;\n  end\nendmodule\n"}];
const MAPPING={"switches":"nexys2_tb.sw","buttons":"nexys2_tb.btn","clock":"nexys2_tb.clk","leds":"nexys2_tb.led","segments":"nexys2_tb.seg","anodes":"nexys2_tb.an"};
const $=id=>document.getElementById(id);
const validName=n=>/^[A-Za-z0-9_][A-Za-z0-9_.-]{0,79}\.(v|sv|vh|svh)$/i.test(n);
export function setupEditor({load,clear}){
  let files=SAMPLE.map(f=>({...f})),active=0,busy=false,local=false;
  const settings=["editor-top","editor-generation","editor-wave","editor-map"];const key="boardrun.workspace.v1";
  function save(){try{localStorage.setItem(key,JSON.stringify({files,active,settings:Object.fromEntries(settings.map(k=>[k,$(k).value]))}));}catch{}}
  function highlight(){const pre=$("code-highlight"),g=$("line-gutter");g.textContent=code.value.split("\n").map((_,i)=>i+1).join("\n");pre.replaceChildren();const rx=/(\/\/[^\n]*|\/\*[\s\S]*?\*\/|"(?:\\.|[^"\\])*"|\b(?:module|endmodule|input|output|wire|reg|logic|assign|always|initial|begin|end|if|else|case|endcase|repeat|posedge|negedge|function|endfunction|parameter|localparam|generate|endgenerate)\b|\b\d+(?:\x27[bBoOdDhH][0-9a-fA-F_xXzZ]+)?\b)/g;let end=0;for(const m of code.value.matchAll(rx)){pre.append(document.createTextNode(code.value.slice(end,m.index)));const span=document.createElement("span");span.className=m[0].startsWith("/")?"hl-comment":m[0].startsWith("\"")?"hl-string":/^\d/.test(m[0])?"hl-number":"hl-keyword";span.textContent=m[0];pre.append(span);end=m.index+m[0].length;}pre.append(document.createTextNode(code.value.slice(end)+"\n"));syncScroll();}
  function syncScroll(){$("code-highlight").scrollTop=code.scrollTop;$("code-highlight").scrollLeft=code.scrollLeft;$("line-gutter").scrollTop=code.scrollTop;}
  const code=$("editor-code"),tabs=$("editor-tabs"),notice=$("editor-status"),run=$("editor-run");
  const say=s=>notice.textContent=s;
  function refresh(){
    tabs.replaceChildren();
    files.forEach((f,i)=>{const b=document.createElement("button");b.textContent=f.name;b.type="button";b.setAttribute("aria-pressed",String(i===active));b.onclick=()=>{active=i;refresh();};tabs.append(b);});
    code.value=files[active].content;$("editor-name").value=files[active].name;$("editor-remove").disabled=files.length===1;position();save();
  }
  function position(){highlight();const before=code.value.slice(0,code.selectionStart).split("\n");$("editor-position").textContent="Line "+before.length+" · Column "+(before.at(-1).length+1);}
  code.oninput=()=>{files[active].content=code.value;position();save();};code.onscroll=syncScroll;
  for(const event of ["click","keyup","select"])code.addEventListener(event,position);
  code.addEventListener("keydown",e=>{if(e.key==="Tab"&&!e.shiftKey){e.preventDefault();code.setRangeText("  ",code.selectionStart,code.selectionEnd,"end");files[active].content=code.value;position();save();}});
  $("editor-name").onchange=e=>{const n=e.target.value.trim();if(!validName(n)||files.some((f,i)=>i!==active&&f.name.toLowerCase()===n.toLowerCase())){say("Invalid or duplicate HDL filename.");refresh();return;}files[active].name=n;refresh();};
  $("editor-add").onclick=()=>{if(files.length>=24){say("Maximum 24 files.");return;}let i=1;while(files.some(f=>f.name==="module"+i+".v"))i++;files.push({name:"module"+i+".v",content:"module example;\nendmodule\n"});active=files.length-1;refresh();};
  $("editor-remove").onclick=()=>{if(files.length>1&&confirm("Remove "+files[active].name+" from this workspace?")){files.splice(active,1);active=Math.max(0,active-1);refresh();}};
  $("editor-import").onchange=async e=>{try{const incoming=[...e.target.files];if(files.length+incoming.length>24)throw Error("Maximum 24 files.");const next=[];for(const f of incoming){if(!validName(f.name)||f.size>65536||[...files,...next].some(x=>x.name.toLowerCase()===f.name.toLowerCase()))throw Error("Invalid, oversized or duplicate file: "+f.name);next.push({name:f.name,content:await f.text()});}files.push(...next);if(next.length)active=files.length-next.length;refresh();say("Imported "+next.length+" files.");}catch(err){say(err.message);}finally{e.target.value="";}};
  $("editor-download").onclick=()=>{const f=files[active],url=URL.createObjectURL(new Blob([f.content],{type:"text/plain"})),a=document.createElement("a");a.href=url;a.download=f.name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);};
  $("editor-reset").onclick=()=>{if(!confirm("Replace editor contents with the demo?"))return;files=SAMPLE.map(f=>({...f}));active=0;$("editor-top").value="nexys2_tb";$("editor-map").value=JSON.stringify(MAPPING,null,2);$("editor-wave").value="wave.vcd";refresh();};
  $("editor-map").value=JSON.stringify(MAPPING,null,2);
  try{const saved=JSON.parse(localStorage.getItem(key)||"null");if(saved&&Array.isArray(saved.files)&&saved.files.length&&saved.files.length<=24&&saved.files.every(f=>validName(f.name)&&typeof f.content==="string")){files=saved.files;active=Math.max(0,Math.min(files.length-1,Number(saved.active)||0));for(const k of settings)if(typeof saved.settings?.[k]==="string")$(k).value=saved.settings[k];}}catch{}
  for(const k of settings)$(k).addEventListener("input",save);
  $("ucf-file").onchange=async e=>{try{const f=e.target.files[0];if(!f)return;if(f.size>65536)throw Error("UCF exceeds 64 KiB");const result=parseUCF(await f.text(),$("ucf-scope").value.trim(),$("ucf-variant").value);$("editor-map").value=JSON.stringify(result.mapping,null,2);save();say("Mapped "+result.matched+" pins; "+result.ignored+" statements ignored. Browser engine supports per-bit mapping.");}catch(err){say(err.message);}finally{e.target.value="";}};
  refresh();
  run.disabled=false;
  run.onclick=async()=>{if(busy)return;let map;try{map=JSON.parse($("editor-map").value||"{}");}catch{clear("Invalid board mapping JSON. No current results.");say("Invalid board mapping JSON.");return;}
    busy=true;run.disabled=true;clear("Compiling new design…");say(local?"Compiling and running locally…":"Compiling and running in browser…");$("editor-console").textContent="";
    try{const project={files,top:$("editor-top").value.trim(),generation:$("editor-generation").value,mapping:map,wave:$("editor-wave").value.trim()};const autoMap=project.top!=="nexys2_tb"&&map&&typeof map==="object"&&!Array.isArray(map)&&Object.keys(map).length===Object.keys(MAPPING).length&&Object.entries(MAPPING).every(([k,v])=>map[k]===v);let data;if(local&&!autoMap&&map&&typeof map==="object"&&!Object.values(map).some(Array.isArray)){const r=await fetch("/api/workspace",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(project)});data=await r.json();if(!r.ok)throw Error(data.error||"Simulation request failed");}else data=await browserRun({...project,autoMap});
      $("editor-console").textContent="COMPILER\n"+(data.compileLog||"(no messages)")+"\n\nSIMULATOR\n"+(data.runLog||"(no messages)");
      say((data.ok?"Simulation completed.":data.stage==="compile"?"Compilation failed.":"Simulation failed.")+(data.waveNotice?" "+data.waveNotice:""));if(data.trace){load(data.trace,false,data.signals||[]);if(data.autoMapping){$("editor-map").value=JSON.stringify(data.autoMapping,null,2);save();}if(data.waveNotice)document.getElementById("status").textContent=data.waveNotice;}else clear(data.waveNotice||(data.ok?"No board trace produced.":"Simulation failed. No current results."));
    }catch(e){clear("No current results: "+e.message);say(e.message);}finally{busy=false;run.disabled=false;}
  };
  if(location.hostname==="127.0.0.1")fetch("/api/live",{cache:"no-store"}).then(r=>r.ok?r.json():null).then(d=>{if(d?.editor===true){local=true;run.disabled=false;say("Trusted local Icarus compiler connected.");}}).catch(()=>{});
  return {project:()=>({files:files.map(f=>({...f})),generation:$("editor-generation").value})};
}
