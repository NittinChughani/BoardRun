import {browserRun} from "./engine.js";
import {parseUCF,liveUCFMapping} from "./constraints.js";
import {detectTestbench,compilerDiagnostics} from "./project-tools.js";
import {validateArchive,projectName,readCatalog,writeCatalog,MAX_PROJECTS,MAX_ARCHIVE,completionItems} from "./projects.js";
import {DLD_EXAMPLES} from "./examples.js";
const SAMPLE=[{"name":"nexys2_demo.v","content":"// A real RTL circuit, not a JavaScript board simulation.\nmodule nexys2_demo(input [7:0] sw, input [3:0] btn, input clk,\n                   output [7:0] led, output [7:0] seg, output [3:0] an);\n  assign led = btn[0] ? ~sw : sw;\n  assign an = 4'b1110;\n  // BTN0 selects the high nibble while held; releasing shows the low nibble.\n  assign seg = decode_hex(btn[0] ? sw[7:4] : sw[3:0]);\n  function [7:0] decode_hex;\n    input [3:0] digit;\n    begin\n    case (digit)\n      0: decode_hex = 8'b11000000;\n      1: decode_hex = 8'b11111001;\n      2: decode_hex = 8'b10100100;\n      3: decode_hex = 8'b10110000;\n      4: decode_hex = 8'h99;\n      5: decode_hex = 8'h92;\n      6: decode_hex = 8'h82;\n      7: decode_hex = 8'hF8;\n      8: decode_hex = 8'h80;\n      9: decode_hex = 8'h90;\n      10: decode_hex = 8'h88;\n      11: decode_hex = 8'h83;\n      12: decode_hex = 8'hC6;\n      13: decode_hex = 8'hA1;\n      14: decode_hex = 8'h86;\n      15: decode_hex = 8'h8E;\n      default: decode_hex = 8'b11111111;\n    endcase\n    end\n  endfunction\nendmodule\n"},{"name":"nexys2_tb.v","content":"`timescale 1ns/1ps\nmodule nexys2_tb;\n  reg [7:0] sw = 0;\n  reg [3:0] btn = 0;\n  reg clk = 0;\n  wire [7:0] led, seg;\n  wire [3:0] an;\n  nexys2_demo dut(sw, btn, clk, led, seg, an);\n  always #10 clk = ~clk;\n  initial begin\n    $dumpfile(\"wave.vcd\");\n    $dumpvars(0, nexys2_tb);\n    #20 sw = 8'h01;\n    #20 sw = 8'h02;\n    #20 btn = 1;\n    #20 sw = 8'h03;\n    #20;\n    if (led !== 8'hfc || seg !== 8'hc0 || an !== 4'he)\n      $fatal(1, \"Board output mismatch\");\n    $finish;\n  end\nendmodule\n"}];
// Migrate only the exact untouched previous starter files; never edit user HDL.
const PREVIOUS_SAMPLE=SAMPLE.map(f=>({...f,content:f.name==="nexys2_demo.v"?f.content.replace("  // BTN0 selects the high nibble while held; releasing shows the low nibble.\n  assign seg = decode_hex(btn[0] ? sw[7:4] : sw[3:0]);","  assign seg = decode_hex(sw[3:0]);"):f.content.replace("seg !== 8'hc0","seg !== 8'hb0")}));
const sameFiles=(files,preset)=>files.length===preset.length&&preset.every(p=>files.some(f=>f.name===p.name&&f.content===p.content));
const SWITCH_SAMPLE=[{"name":"switch_display.v","content":"// Switch-to-hex decoder. No counter, reset or clock required.\nmodule switch_display(\n    input [7:0] sw,\n    input [3:0] btn,\n    input clk,\n    output [7:0] led,\n    output [7:0] seg,\n    output [3:0] an\n);\n    // Each LED follows its corresponding switch.\n    assign led = sw;\n    assign an = 4'b1110;\n\n    // BTN0 selects the upper nibble; otherwise show SW3-SW0.\n    wire [3:0] digit = btn[0] ? sw[7:4] : sw[3:0];\n\n    // A continuous assignment also evaluates when all inputs start at zero.\n    assign seg = decode_hex(digit);\n\n    function [7:0] decode_hex;\n        input [3:0] value;\n        begin\n        case (value)\n            4'h0: decode_hex = 8'hC0;\n            4'h1: decode_hex = 8'hF9;\n            4'h2: decode_hex = 8'hA4;\n            4'h3: decode_hex = 8'hB0;\n            4'h4: decode_hex = 8'h99;\n            4'h5: decode_hex = 8'h92;\n            4'h6: decode_hex = 8'h82;\n            4'h7: decode_hex = 8'hF8;\n            4'h8: decode_hex = 8'h80;\n            4'h9: decode_hex = 8'h90;\n            4'hA: decode_hex = 8'h88;\n            4'hB: decode_hex = 8'h83;\n            4'hC: decode_hex = 8'hC6;\n            4'hD: decode_hex = 8'hA1;\n            4'hE: decode_hex = 8'h86;\n            4'hF: decode_hex = 8'h8E;\n            default: decode_hex = 8'hFF;\n        endcase\n        end\n    endfunction\nendmodule\n"},{"name":"switch_display_tb.v","content":"`timescale 1ns/1ps\nmodule switch_display_tb;\n    reg [7:0] sw = 0;\n    reg [3:0] btn = 0;\n    reg clk = 0;\n    wire [7:0] led, seg;\n    wire [3:0] an;\n    reg [7:0] expected [0:15];\n    integer i;\n    switch_display dut(sw, btn, clk, led, seg, an);\n\n    initial begin\n        $dumpfile(\"wave.vcd\");\n        $dumpvars(0, switch_display_tb);\n        expected[0] = 8'hC0;\n        expected[1] = 8'hF9;\n        expected[2] = 8'hA4;\n        expected[3] = 8'hB0;\n        expected[4] = 8'h99;\n        expected[5] = 8'h92;\n        expected[6] = 8'h82;\n        expected[7] = 8'hF8;\n        expected[8] = 8'h80;\n        expected[9] = 8'h90;\n        expected[10] = 8'h88;\n        expected[11] = 8'h83;\n        expected[12] = 8'hC6;\n        expected[13] = 8'hA1;\n        expected[14] = 8'h86;\n        expected[15] = 8'h8E;\n        // Exhaust every switch combination and both display selections.\n        for (i = 0; i < 256; i = i + 1) begin\n            sw = i;\n            btn = 0;\n            #1;\n            if (led !== sw || seg !== expected[sw[3:0]] || an !== 4'he)\n                $fatal(1, \"Lower digit mismatch at %h: led=%h seg=%h an=%h expected=%h\", sw, led, seg, an, expected[sw[3:0]]);\n            btn = 1;\n            #1;\n            if (led !== sw || seg !== expected[sw[7:4]] || an !== 4'he)\n                $fatal(1, \"Upper digit mismatch at %h: led=%h seg=%h an=%h expected=%h\", sw, led, seg, an, expected[sw[7:4]]);\n        end\n        $display(\"All 256 switch combinations passed.\");\n        $finish;\n    end\nendmodule\n"}];
const SWITCH_MAP={"switches":"switch_display_tb.sw","buttons":"switch_display_tb.btn","clock":"switch_display_tb.clk","leds":"switch_display_tb.led","segments":"switch_display_tb.seg","anodes":"switch_display_tb.an"};
const SWITCH_PORTS={"switches":"sw","buttons":"btn","clock":"clk","leds":"led","segments":"seg","anodes":"an"};
const MAPPING={"switches":"nexys2_tb.sw","buttons":"nexys2_tb.btn","clock":"nexys2_tb.clk","leds":"nexys2_tb.led","segments":"nexys2_tb.seg","anodes":"nexys2_tb.an"};
const $=id=>document.getElementById(id);
const validName=n=>/^[A-Za-z0-9_][A-Za-z0-9_.-]{0,79}\.(v|sv|vh|svh)$/i.test(n);
export function setupEditor({load,clear,onCompile=()=>{}}){
  let files=SAMPLE.map(f=>({...f})),active=0,busy=false,local=false,diagnostics=[];
  const settings=["editor-top","editor-generation","editor-wave","editor-map","ucf-scope","ucf-variant"];const key="boardrun.workspace.v1";
  function save(){try{localStorage.setItem(key,JSON.stringify({files,active,settings:Object.fromEntries(settings.map(k=>[k,$(k).value]))}));}catch{say("Local storage is full or unavailable. Export your project to keep a backup.");}}
  function highlight(){const pre=$("code-highlight"),g=$("line-gutter");g.textContent=code.value.split("\n").map((_,i)=>i+1).join("\n");pre.replaceChildren();const rx=/(\/\/[^\n]*|\/\*[\s\S]*?\*\/|"(?:\\.|[^"\\])*"|\b(?:module|endmodule|input|output|wire|reg|logic|assign|always|initial|begin|end|if|else|case|endcase|repeat|posedge|negedge|function|endfunction|parameter|localparam|generate|endgenerate)\b|\b\d+(?:\x27[bBoOdDhH][0-9a-fA-F_xXzZ]+)?\b)/g;let end=0;for(const m of code.value.matchAll(rx)){pre.append(document.createTextNode(code.value.slice(end,m.index)));const span=document.createElement("span");span.className=m[0].startsWith("/")?"hl-comment":m[0].startsWith("\"")?"hl-string":/^\d/.test(m[0])?"hl-number":"hl-keyword";span.textContent=m[0];pre.append(span);end=m.index+m[0].length;}pre.append(document.createTextNode(code.value.slice(end)+"\n"));syncScroll();}
  function syncScroll(){$("code-highlight").scrollTop=code.scrollTop;$("code-highlight").scrollLeft=code.scrollLeft;$("line-gutter").scrollTop=code.scrollTop;}
  const code=$("editor-code"),tabs=$("editor-tabs"),notice=$("editor-status"),run=$("editor-run");
  const say=s=>notice.textContent=s;
  function showDiagnostics(){const host=$("inline-diagnostics");host.replaceChildren();const current=diagnostics.filter(d=>d.file===files[active].name);host.hidden=!current.length;for(const d of current){const btn=document.createElement("button");btn.type="button";btn.className="source-diagnostic "+d.severity;btn.textContent="Line "+d.line+": "+d.message;btn.onclick=()=>{const rows=code.value.split("\n");const start=rows.slice(0,d.line-1).join("\n").length+(d.line>1?1:0);code.focus();code.setSelectionRange(start,start+(rows[d.line-1]||"").length);position();};host.append(btn);}}
  function refresh(){
    $("editor-completions").hidden=true;
    tabs.replaceChildren();const open=$("open-tabs");open.replaceChildren();
    files.forEach((f,i)=>{const b=document.createElement("button");b.textContent=f.name;b.dataset.fileIndex=String(i);b.dataset.extension=f.name.split(".").at(-1).toLowerCase();b.setAttribute("aria-label",f.name);b.type="button";b.setAttribute("aria-pressed",String(i===active));b.onclick=()=>{active=i;refresh();};tabs.append(b);const tab=b.cloneNode(true);tab.setAttribute("aria-label","Open tab "+f.name);tab.onclick=b.onclick;open.append(tab);});
    $("active-file").textContent=files[active].name;code.value=files[active].content;$("editor-name").value=files[active].name;$("editor-remove").disabled=files.length===1;position();showDiagnostics();save();
  }

  // Context actions operate on the clicked file, not implicitly on the active tab.
  const menu=$("file-context-menu"),explorer=$("explorer"),more=$("explorer-more"),collapse=$("project-collapse");
  let menuAnchor=null,renameInput=null;
  function closeMenu(restore=false){
    if(menu.hidden)return;
    menu.hidden=true;more.setAttribute("aria-expanded","false");
    const anchor=menuAnchor;menuAnchor=null;
    if(restore&&anchor?.isConnected)anchor.focus({preventScroll:true});
  }
  function selectFile(i){if(files[i]){active=i;refresh();}}
  function focusFile(i){tabs.querySelector('[data-file-index="'+i+'"]')?.focus({preventScroll:true});}
  function renameFile(i){
    if(busy||!files[i])return;
    if(tabs.hidden){tabs.hidden=false;collapse.setAttribute("aria-expanded","true");collapse.querySelector(".tree-chevron").textContent="▾";}
    const row=tabs.querySelector('[data-file-index="'+i+'"]');
    if(!row)return;
    const original=files[i].name,input=document.createElement("input");
    input.className="inline-rename";input.setAttribute("aria-label","Rename "+original);input.value=original;
    row.replaceWith(input);renameInput=input;
    let finished=false;
    function finish(commit){
      if(finished)return;
      const name=input.value.trim();
      if(commit&&(!validName(name)||files.some((f,j)=>j!==i&&f.name.toLowerCase()===name.toLowerCase()))){
        input.setAttribute("aria-invalid","true");input.title="Use a unique HDL filename (.v, .sv, .vh, .svh).";say(input.title);input.focus();return;
      }
      finished=true;renameInput=null;
      if(commit&&files[i]?.name===original)files[i].name=name;
      refresh();focusFile(i);
    }
    input.addEventListener("keydown",ev=>{if(ev.key==="Enter"||ev.key==="Escape"){ev.preventDefault();ev.stopPropagation();finish(ev.key==="Enter");}});
    input.addEventListener("blur",()=>{if(!finished){finished=true;renameInput=null;refresh();}});
    input.focus();input.setSelectionRange(0,original.lastIndexOf("."));
  }
  function duplicateFile(i){
    if(busy||!files[i])return;
    if(files.length>=24){say("Maximum 24 files.");return;}
    const f=files[i],dot=f.name.lastIndexOf("."),ext=f.name.slice(dot),stem=f.name.slice(0,dot).slice(0,65);
    let n=1,name;do{name=stem+"_copy"+(n===1?"":n)+ext;n++;}while(files.some(x=>x.name.toLowerCase()===name.toLowerCase()));
    files.splice(i+1,0,{name,content:f.content});active=i+1;refresh();focusFile(active);
    say("File duplicated. Rename its module before compiling if it duplicates an existing module.");
  }
  function removeFile(i){
    if(busy||!files[i]||files.length===1)return;
    if(!confirm("Remove "+files[i].name+" from this workspace?"))return;
    files.splice(i,1);if(active>i)active--;else if(active===i)active=Math.min(i,files.length-1);
    refresh();focusFile(active);
  }
  function downloadFile(i){
    const f=files[i];if(!f)return;
    const url=URL.createObjectURL(new Blob([f.content],{type:"text/plain"})),a=document.createElement("a");a.href=url;a.download=f.name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
  }
  async function copyName(i){
    if(!files[i])return;
    try{await navigator.clipboard.writeText(files[i].name);say("Copied "+files[i].name+".");}catch{say("Clipboard access is unavailable. The filename can be copied from the editor settings.");}
  }
  function openMenu(i,x,y,anchor,projectOnly=false){
    closeMenu();if(renameInput)renameInput.blur();
    menuAnchor=anchor;menu.replaceChildren();
    const item=(id,label,shortcut,action,disabled=false)=>{
      const b=document.createElement("button");b.type="button";b.setAttribute("role","menuitem");b.dataset.action=id;b.disabled=disabled;
      const name=document.createElement("span");name.textContent=label;b.append(name);
      if(shortcut){const hint=document.createElement("span");hint.className="menu-shortcut";hint.textContent=shortcut;b.append(hint);}
      b.onclick=()=>{closeMenu(true);action();};menu.append(b);
    };
    const separator=()=>{const hr=document.createElement("div");hr.setAttribute("role","separator");menu.append(hr);};
    if(!projectOnly&&files[i]){
      item("open","Open file","Enter",()=>{selectFile(i);code.focus();});
      item("rename","Rename…","F2",()=>renameFile(i),busy);
      item("duplicate","Duplicate file","",()=>duplicateFile(i),busy||files.length>=24);
      item("copy","Copy filename","",()=>copyName(i));
      item("download","Download file","",()=>downloadFile(i));
      separator();item("delete","Delete file","Del",()=>removeFile(i),busy||files.length===1);separator();
    }
    item("new","New file","",()=>$("editor-add").click(),busy||files.length>=24);
    item("import","Import files…","",()=>$("editor-import").click(),busy);
    item("settings","Project settings","",()=>{if(!$("mapping-settings").open)$("editor-setup").click();else $("mapping-settings").querySelector("summary").focus();});
    menu.hidden=false;menu.style.left="0px";menu.style.top="0px";
    const rect=menu.getBoundingClientRect();
    menu.style.left=Math.max(6,Math.min(x,innerWidth-rect.width-6))+"px";
    menu.style.top=Math.max(6,Math.min(y,innerHeight-rect.height-6))+"px";
    if(anchor===more)more.setAttribute("aria-expanded","true");
    menu.querySelector("button:not(:disabled)")?.focus({preventScroll:true});
  }
  function context(ev){
    const row=ev.target.closest("[data-file-index]");
    if(!row&&!explorer.contains(ev.target))return;
    if(ev.target.closest("input,textarea,select"))return;
    ev.preventDefault();openMenu(row?Number(row.dataset.fileIndex):active,ev.clientX,ev.clientY,row||more,!row);
  }
  explorer.addEventListener("contextmenu",context);$("open-tabs").addEventListener("contextmenu",context);
  more.onclick=()=>{if(!menu.hidden){closeMenu(true);return;}const b=more.getBoundingClientRect();openMenu(active,b.left,b.bottom+4,more);};
  collapse.onclick=()=>{tabs.hidden=!tabs.hidden;collapse.setAttribute("aria-expanded",String(!tabs.hidden));collapse.querySelector(".tree-chevron").textContent=tabs.hidden?"▸":"▾";};
  function fileKeys(ev){
    const row=ev.target.closest("[data-file-index]");if(!row)return;const i=Number(row.dataset.fileIndex);
    if(ev.key==="ContextMenu"||(ev.shiftKey&&ev.key==="F10")){ev.preventDefault();const b=row.getBoundingClientRect();openMenu(i,b.left,b.bottom,row);}
    else if(ev.key==="F2"){ev.preventDefault();renameFile(i);}
    else if(ev.key==="Delete"){ev.preventDefault();removeFile(i);}
  }
  tabs.addEventListener("keydown",fileKeys);$("open-tabs").addEventListener("keydown",fileKeys);
  menu.addEventListener("keydown",ev=>{
    const items=[...menu.querySelectorAll("button:not(:disabled)")],i=items.indexOf(document.activeElement);
    if(ev.key==="Escape"){ev.preventDefault();ev.stopPropagation();closeMenu(true);}
    else if(ev.key==="Tab"){ev.preventDefault();closeMenu(true);}
    else if(["ArrowDown","ArrowUp","Home","End"].includes(ev.key)){ev.preventDefault();items[ev.key==="Home"?0:ev.key==="End"?items.length-1:(i+(ev.key==="ArrowDown"?1:-1)+items.length)%items.length]?.focus();}
  });
  document.addEventListener("pointerdown",ev=>{if(!menu.hidden&&!menu.contains(ev.target)&&!more.contains(ev.target))closeMenu();});
  window.addEventListener("resize",()=>closeMenu());window.addEventListener("scroll",()=>closeMenu(),{passive:true});

  function position(){highlight();const before=code.value.slice(0,code.selectionStart).split("\n");$("editor-position").textContent="Line "+before.length+" · Column "+(before.at(-1).length+1);}
  code.oninput=()=>{files[active].content=code.value;diagnostics=diagnostics.filter(d=>d.file!==files[active].name);showDiagnostics();position();save();};code.onscroll=syncScroll;
  for(const event of ["click","keyup","select"])code.addEventListener(event,position);
  code.addEventListener("keydown",e=>{if(e.key==="Tab"&&!e.shiftKey){e.preventDefault();code.setRangeText("  ",code.selectionStart,code.selectionEnd,"end");files[active].content=code.value;position();save();}});
  $("editor-name").onchange=e=>{const n=e.target.value.trim();if(!validName(n)||files.some((f,i)=>i!==active&&f.name.toLowerCase()===n.toLowerCase())){say("Invalid or duplicate HDL filename.");refresh();return;}files[active].name=n;refresh();};
  $("editor-add").onclick=()=>{if(busy)return;if(files.length>=24){say("Maximum 24 files.");return;}let i=1;while(files.some(f=>f.name==="module"+i+".v"))i++;files.push({name:"module"+i+".v",content:"module example;\nendmodule\n"});active=files.length-1;refresh();};
  $("editor-remove").onclick=()=>removeFile(active);
  $("editor-import").onchange=async e=>{try{const incoming=[...e.target.files];if(files.length+incoming.length>24)throw Error("Maximum 24 files.");const next=[];for(const f of incoming){if(!validName(f.name)||f.size>65536||[...files,...next].some(x=>x.name.toLowerCase()===f.name.toLowerCase()))throw Error("Invalid, oversized or duplicate file: "+f.name);next.push({name:f.name,content:await f.text()});}files.push(...next);if(next.length)active=files.length-next.length;refresh();say("Imported "+next.length+" files.");}catch(err){say(err.message);}finally{e.target.value="";}};
  $("editor-download").onclick=()=>downloadFile(active);
  $("editor-reset").onclick=()=>{
    if(busy||!confirm("Replace this workspace with the starter demo? Download your current files first if you need them."))return;
    onCompile(true);clear("Starter demo loaded. Connecting board…");
    files=SAMPLE.map(f=>({...f}));active=0;$("editor-top").value="nexys2_tb";$("editor-generation").value="2012";$("editor-map").value=JSON.stringify(MAPPING,null,2);$("editor-wave").value="wave.vcd";
    $("live-top").value="nexys2_demo";$("live-map").value=JSON.stringify(SWITCH_PORTS,null,2);
    for(const id of ["live-top","live-map"])$(id).dispatchEvent(new Event("input",{bubbles:true}));
    refresh();onCompile(false);$("board-connect").click();document.dispatchEvent(new Event("boardrun:project-opened"));
  };
  $("editor-switch-demo").onclick=()=>{
    if(busy||!confirm("Replace this workspace with the switch demo? Download your current files first if you need them."))return;
    onCompile(true);
    clear("Switch demo loaded. Connecting board…");
    files=SWITCH_SAMPLE.map(f=>({...f}));active=0;
    $("editor-top").value="switch_display_tb";$("editor-generation").value="2012";
    $("editor-wave").value="wave.vcd";$("editor-map").value=JSON.stringify(SWITCH_MAP,null,2);
    $("live-top").value="switch_display";$("live-map").value=JSON.stringify(SWITCH_PORTS,null,2);
    for(const id of ["live-top","live-map"])$(id).dispatchEvent(new Event("input",{bubbles:true}));
    refresh();onCompile(false);say("Switch display loaded. SW3–SW0 show 0–F; BTN0 selects the upper four switches. Step clock is not needed.");
    $("board-connect").click();document.dispatchEvent(new Event("boardrun:project-opened"));
  };
  $("editor-map").value=JSON.stringify(MAPPING,null,2);
  try{const saved=JSON.parse(localStorage.getItem(key)||"null");if(saved&&Array.isArray(saved.files)&&saved.files.length&&saved.files.length<=24&&saved.files.every(f=>validName(f.name)&&typeof f.content==="string")){files=sameFiles(saved.files,PREVIOUS_SAMPLE)?SAMPLE.map(f=>({...f})):saved.files;active=Math.max(0,Math.min(files.length-1,Number(saved.active)||0));for(const k of settings)if(typeof saved.settings?.[k]==="string")$(k).value=saved.settings[k];}}catch{}
  for(const k of settings)$(k).addEventListener("input",save);

  // Active project retains the original workspace storage; archive snapshots
  // are written only when switching, not on every keystroke.
  let catalog=readCatalog(localStorage);
  const selector=$("project-select");
  const newId=()=>Array.from(crypto.getRandomValues(new Uint8Array(16)),n=>n.toString(16).padStart(2,"0")).join("");
  function catalogUI(){
   selector.replaceChildren();
   for(const p of catalog.projects){const o=document.createElement("option");o.value=p.id;o.textContent=p.name;selector.append(o);}
   selector.value=catalog.active;$("project-delete").disabled=catalog.projects.length===1;
  }
  function capture(){
   return validateArchive({version:1,name:catalog.projects.find(p=>p.id===catalog.active).name,files,active,settings:Object.fromEntries(settings.map(k=>[k,$(k).value])),live:{top:$("live-top").value,map:$("live-map").value}});
  }
  function defaultArchive(name){
   return validateArchive({version:1,name,files:SAMPLE,active:0,settings:{"editor-top":"nexys2_tb","editor-generation":"2012","editor-wave":"wave.vcd","editor-map":JSON.stringify(MAPPING,null,2),"ucf-scope":"nexys2_tb.dut","ucf-variant":"500"},live:{top:"nexys2_demo",map:JSON.stringify(SWITCH_PORTS,null,2)}});
  }
  function applyArchive(a){
   onCompile(true);clear("Project changed. Connect the live DUT or run its testbench.");
   files=a.files.map(f=>({...f}));active=a.active;diagnostics=[];
   const defaults=defaultArchive(a.name).settings;
   for(const k of settings)$(k).value=a.settings[k]??defaults[k];
   $("live-top").value=a.live.top;$("live-map").value=a.live.map;
   for(const id of ["live-top","live-map"])$(id).dispatchEvent(new Event("input",{bubbles:true}));
   refresh();onCompile(false);say("Opened "+a.name+".");
  }
  function switchProject(id,newEntry=null,discard=false){
   if(busy){catalogUI();say("Wait for the current compilation to finish.");return;}
   try{
    const current=capture(),next={active:id,projects:catalog.projects.map(p=>p.id===catalog.active?{...p,snapshot:current}:p)};
    if(discard)next.projects=next.projects.filter(p=>p.id!==catalog.active);
    if(newEntry)next.projects.push(newEntry);
    if(next.projects.length>MAX_PROJECTS)throw Error("Maximum "+MAX_PROJECTS+" local projects; export a backup first.");
    const target=next.projects.find(p=>p.id===id);
    if(!target?.snapshot)throw Error("Project not found.");
    writeCatalog(localStorage,next);catalog=next;applyArchive(target.snapshot);catalogUI();document.dispatchEvent(new Event("boardrun:project-opened"));
   }catch(e){catalogUI();say(e.message);}
  }
  selector.onchange=()=>{if(selector.value!==catalog.active)switchProject(selector.value);};
  $("project-new").onclick=()=>{if(busy)return;const name=prompt("New project name","New project");if(name===null)return;try{const a=defaultArchive(projectName(name)),id=newId();switchProject(id,{id,name:a.name,snapshot:a});}catch(e){say(e.message);}};
  $("project-rename").onclick=()=>{if(busy)return;const current=catalog.projects.find(p=>p.id===catalog.active),name=prompt("Rename project",current.name);if(name===null)return;try{const n=projectName(name),next={...catalog,projects:catalog.projects.map(p=>p.id===current.id?{...p,name:n}:p)};writeCatalog(localStorage,next);catalog=next;catalogUI();}catch(e){say(e.message);}};
  $("project-delete").onclick=()=>{if(busy||catalog.projects.length===1||!confirm("Delete this local project? Export a backup first if needed."))return;switchProject(catalog.projects.find(p=>p.id!==catalog.active).id,null,true);};
  $("project-export").onclick=()=>{try{const a=capture(),url=URL.createObjectURL(new Blob([JSON.stringify(a,null,2)],{type:"application/json"})),link=document.createElement("a");link.href=url;link.download=a.name.replace(/[^a-zA-Z0-9_-]/g,"_")+".boardrun.json";link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);say("Project backup exported.");}catch(e){say(e.message);}};
  $("project-import").onchange=async e=>{try{const f=e.target.files[0];if(!f||busy)return;if(f.size>MAX_ARCHIVE)throw Error("Project archive exceeds 512 KiB.");const a=validateArchive(JSON.parse(await f.text())),id=newId();switchProject(id,{id,name:a.name,snapshot:a});}catch(err){say(err.message);}finally{e.target.value="";}};
  catalogUI();
  const library=$("dld-example");
  for(const e of DLD_EXAMPLES){const option=document.createElement("option");option.value=e.key;option.textContent=e.name;library.append(option);}
  $("dld-load").onclick=()=>{if(busy)return;const e=DLD_EXAMPLES.find(x=>x.key===library.value);if(!e||!confirm("Replace current workspace with "+e.name+"? Export the current project first if needed."))return;applyArchive(validateArchive({version:1,name:catalog.projects.find(p=>p.id===catalog.active).name,files:e.files,settings:{"editor-top":e.tb,"editor-generation":"2012","editor-wave":"wave.vcd","editor-map":JSON.stringify(e.trace,null,2),"ucf-scope":e.tb+".dut","ucf-variant":"500"},live:{top:e.top,map:JSON.stringify(e.map,null,2)}}));say(e.tip);$("live-start").click();document.dispatchEvent(new Event("boardrun:project-opened"));};
  // Prefix completion, using DOM text only. Ctrl+Space or a typed prefix.
  const complete=$("editor-completions");
  let candidates=[],chosen=0,completionStart=0;
  function hideCompletion(){complete.hidden=true;candidates=[];}
  function showCompletion(){
   if(code.selectionStart!==code.selectionEnd){hideCompletion();return;}
   const prefix=code.value.slice(Math.max(0,code.selectionStart-128),code.selectionStart).match(/[A-Za-z_$][A-Za-z0-9_$]*$/)?.[0]||"";
   candidates=completionItems(files,prefix);chosen=0;completionStart=code.selectionStart-prefix.length;
   complete.replaceChildren();complete.hidden=!candidates.length;
   for(const [i,value] of candidates.entries()){
    const b=document.createElement("button");b.type="button";b.textContent=value;b.setAttribute("role","option");b.setAttribute("aria-selected",String(i===0));b.onmousedown=e=>e.preventDefault();b.onclick=()=>accept(i);complete.append(b);
   }
  }
  function accept(i){
   if(!candidates[i])return;
   code.setRangeText(candidates[i],completionStart,code.selectionStart,"end");files[active].content=code.value;hideCompletion();position();save();code.focus();
  }
  code.addEventListener("input",()=>{if(code.value.length<=65536)showCompletion();else hideCompletion();});
  code.addEventListener("blur",hideCompletion);
  code.addEventListener("click",hideCompletion);
  code.addEventListener("keydown",e=>{
   if(e.ctrlKey&&e.code==="Space"){e.preventDefault();showCompletion();return;}
   if(complete.hidden)return;
   if(e.key==="Escape"){e.preventDefault();hideCompletion();}
   else if(e.key==="ArrowDown"||e.key==="ArrowUp"){e.preventDefault();chosen=(chosen+(e.key==="ArrowDown"?1:-1)+candidates.length)%candidates.length;[...complete.children].forEach((b,i)=>b.setAttribute("aria-selected",String(i===chosen)));}
   else if(e.key==="Enter"||e.key==="Tab"){e.preventDefault();e.stopImmediatePropagation();accept(chosen);}
  },true);

  $("ucf-file").onchange=async e=>{try{const f=e.target.files[0];if(!f)return;if(f.size>65536)throw Error("UCF exceeds 64 KiB");const scope=$("ucf-scope").value.trim(),result=parseUCF(await f.text(),scope,$("ucf-variant").value);$("editor-map").value=JSON.stringify(result.mapping,null,2);save();let message="Mapped "+result.matched+" playback pins; "+result.ignored+" statements ignored.";try{const liveMap=liveUCFMapping(result.mapping,scope);if(confirm("Also apply these pin assignments to the current live DUT "+$("live-top").value+"?")){$("live-map").value=JSON.stringify(liveMap,null,2);$("live-map").dispatchEvent(new Event("input",{bubbles:true}));message+=" Live mapping updated; Apply mapping & connect to validate."}}catch(err){message+=" Playback only: "+err.message;}say(message);}catch(err){say(err.message);}finally{e.target.value="";}};
  $("detect-testbench").onclick=()=>{const top=detectTestbench(files);if(top){$("editor-top").value=top;save();say("Detected testbench: "+top);}else say("No unique testbench detected. Enter the simulation top manually.");};
  refresh();
  run.disabled=false;
  run.onclick=async()=>{if(busy)return;let map;try{map=JSON.parse($("editor-map").value||"{}");}catch{onCompile(true);clear("Invalid board mapping JSON. No current results.");say("Invalid board mapping JSON.");onCompile(false);return;}
    diagnostics=[];showDiagnostics();busy=true;run.disabled=true;onCompile(true);clear("Compiling new design…");say(local?"Compiling and running locally…":"Compiling and running in browser…");$("editor-console").textContent="";
    try{const project={files:files.map(f=>({...f})),top:$("editor-top").value.trim()||detectTestbench(files)||"",generation:$("editor-generation").value,mapping:map,wave:$("editor-wave").value.trim()};const autoMap=project.top!=="nexys2_tb"&&map&&typeof map==="object"&&!Array.isArray(map)&&Object.keys(map).length===Object.keys(MAPPING).length&&Object.entries(MAPPING).every(([k,v])=>map[k]===v);let data;if(local&&!autoMap&&map&&typeof map==="object"&&!Object.values(map).some(Array.isArray)){const r=await fetch("/api/workspace",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(project)});data=await r.json();if(!r.ok)throw Error(data.error||"Simulation request failed");}else data=await browserRun({...project,autoMap});
      diagnostics=compilerDiagnostics(data.compileLog,project.files);showDiagnostics();
      $("editor-console").textContent="COMPILER\n"+(data.compileLog||"(no messages)")+"\n\nSIMULATOR\n"+(data.runLog||"(no messages)");
      say((data.ok?"Simulation completed.":data.stage==="compile"?"Compilation failed.":"Simulation failed.")+(data.waveNotice?" "+data.waveNotice:""));if(data.trace){load(data.trace,false,data.signals||[]);if(data.autoMapping){$("editor-map").value=JSON.stringify(data.autoMapping,null,2);save();}if(data.waveNotice)document.getElementById("status").textContent=data.waveNotice;}else clear(data.waveNotice||(data.ok?"No board trace produced.":"Simulation failed. No current results."));
    }catch(e){clear("No current results: "+e.message);say(e.message);}finally{busy=false;run.disabled=false;onCompile(false);}
  };
  if(location.hostname==="127.0.0.1")fetch("/api/live",{cache:"no-store"}).then(r=>r.ok?r.json():null).then(d=>{if(d?.editor===true){local=true;run.disabled=false;say("Trusted local Icarus compiler connected.");}}).catch(()=>{});
  return {initialBoard:()=>sameFiles(files,SAMPLE)?"nexys2_demo":sameFiles(files,SWITCH_SAMPLE)?"switch_display":null,project:()=>({files:files.map(f=>({...f})),generation:$("editor-generation").value})};
}
