import {browserRun} from "./engine.js";
import {hasPersistentRuntime,persistentSession,MAX_BATCH} from "./persistent.js";
import {PORTS} from "./trace.js";
import {bindBoardInput} from "./board.js";
import {declaredDesigns} from "./ports.js";
const INPUTS=new Set(["switches","buttons","clock"]);
const BROWSER_LIMIT=512,LOCAL_LIMIT=128,MAX_CLOCK_PULSES=4096;
const identifier=n=>typeof n==="string"&&/^[A-Za-z_][A-Za-z0-9_$]*$/.test(n);
export function buildWrapper(top,map,ports=null,token=null){
 if(!identifier(top)||top==="boardrun_live_wrapper"||!map||typeof map!=="object"||Array.isArray(map)||!Object.keys(map).length||Object.keys(map).some(k=>!Object.hasOwn(PORTS,k)))throw Error("Invalid DUT port mapping");
 const connections=[],names=new Set(),unused=[];
 function attach(port,signal){
  if(!identifier(port)||names.has(port))throw Error("Invalid or duplicate mapped DUT port: "+port);
  const p=ports?.get(port);if(ports&&!p)throw Error("Mapped port not found: "+port);
  const key=signal.split("[")[0];if(p&&p.direction!==(INPUTS.has(key)?"input":"output"))throw Error("Wrong port direction: "+port);
  names.add(port);connections.push("."+port+"("+signal+")");
 }
 for(const [key,value] of Object.entries(map)){
  if(Array.isArray(value)){
   if(value.length!==PORTS[key]||!value.some(v=>v!==null))throw Error(key+" requires "+PORTS[key]+" pin entries with at least one mapped port");
   value.forEach((port,bit)=>{
    const signal=PORTS[key]===1?key:key+"["+bit+"]";
    if(port!==null)attach(port,signal);
    else if(!INPUTS.has(key))unused.push("assign "+signal+" = "+(key==="segments"&&bit===7&&value.slice(0,7).every(Boolean)?"1'b1":"1'bx")+";");
   });
  }else if(key==="segments"&&ports?.get(value)?.direction==="output"&&ports.get(value).width===7){
   // Nexys2 CA–CG are active low. A seven-bit DUT omits DP; leave DP off.
   attach(value,"segments[6:0]");unused.push("assign segments[7] = 1'b1;");
  }else if(ports?.get(value)&&["switches","buttons","leds"].includes(key)&&ports.get(value).width<PORTS[key]&&/^(sw|switch|switches|dip|btn|button|buttons|led|leds|ld)$/i.test(value)){
   const width=ports.get(value).width;attach(value,key+"["+String(width-1)+":0]");
   if(!INPUTS.has(key))for(let i=width;i<PORTS[key];i++)unused.push("assign "+key+"["+i+"] = 1'bx;");
  }else attach(value,key);
 }
 const rows=["\x60timescale 1ns/1ps","module boardrun_live_wrapper;"];
 for(const [k,n] of Object.entries(PORTS))rows.push((INPUTS.has(k)?"reg ":"wire ")+(n>1?"["+String(n-1)+":0] ":"")+k+(INPUTS.has(k)?" = 0":"")+";");
 for(const [key,width] of Object.entries(PORTS))if(!INPUTS.has(key)&&!(key in map))unused.push("assign "+key+" = "+width+"'bx;");
 rows.push(...unused,top+" dut("+connections.join(",")+");");
 if(token){
  if(!/^[a-f0-9]{32}$/.test(token))throw Error("Invalid runtime token");
  const fmt=" %0d %b %b %b %b %b %b",prefix="BR_"+token+" ",args="$time,switches,buttons,leds,segments,anodes,clock";
  rows.push("reg [31:0] command_word[0:0]; integer pulses; reg fast=0; reg [7:0] oldseg; reg [3:0] oldan;",
   "always @(switches or buttons or leds or segments or anodes or clock) begin",
   ' if(!fast || segments !== oldseg || anodes !== oldan) $strobe("'+prefix+"S"+fmt+'",'+args+');',
   " oldseg=segments; oldan=anodes; end",
   "initial begin #1; forever begin",
   ' $display("'+prefix+"E"+fmt+'",'+args+'); $stop;',
   ' $readmemh("/boardrun_command.hex",command_word); pulses=command_word[0][31:12]; fast=(pulses>64);',
   " switches=command_word[0][7:0]; buttons=command_word[0][11:8];",
   " if(pulses!=0) repeat(pulses) begin #10 clock=1; #10 clock=0; end else #20;",
   " #1; end end endmodule");
  return rows.join("\n");
 }
 rows.push("reg [31:0] stimulus [0:"+BROWSER_LIMIT+"]; integer i;",
 "initial begin", '$readmemh("boardrun_stimulus.hex", stimulus);',
 '$dumpfile("wave.vcd");',"$dumpvars(0,boardrun_live_wrapper);",
 "for (i=1; i<=stimulus[0]; i=i+1) begin",
 "switches = stimulus[i][7:0]; buttons = stimulus[i][11:8]; if (stimulus[i][18:12] != 0) begin repeat (stimulus[i][18:12]) begin #10 clock = 1; #10 clock = 0; end end else begin #20; end",
 "end","#1; $finish;","end","endmodule");
 return rows.join("\n");
}
function encodeSteps(steps){
 const words=[steps.length,...steps.map(s=>s.switches|(s.buttons<<8)|(s.cycles<<12))];
 while(words.length<=BROWSER_LIMIT)words.push(0);
 return words.map(n=>n.toString(16).padStart(8,"0")).join("\n")+"\n";
}

// Detect only unambiguous conventional ANSI-style board interfaces.
// Parameterized or unusual declarations remain under manual mapping control.
const STANDARD={switches:"sw",buttons:"btn",clock:"clk",leds:"led",segments:"seg",anodes:"an"};
const LEGACY_COUNTER={clock:"clk",buttons:"reset",leds:"count"};
const sameMapping=(a,b)=>a&&typeof a==="object"&&!Array.isArray(a)&&Object.keys(a).length===Object.keys(b).length&&Object.entries(b).every(([k,v])=>a[k]===v);
export function standardDesigns(files){
 const found=[];
 for(const {top,ports} of declaredDesigns(files)){
   const map={};
   const aliases={switches:["sw","switch","switches","dip"],buttons:["btn","button","buttons"],clock:["clk","clock","clk50","clk_50mhz","mclk"],leds:["led","leds","ld"],segments:["seg","segments","cathodes","seven_seg"],anodes:["an","anodes","digit_en"]};
   for(const [key,names] of Object.entries(aliases)){
    const direction=INPUTS.has(key)?"input":"output";
    const matches=[...ports].filter(([name,p])=>names.includes(name.toLowerCase())&&p.direction===direction&&p.right===0&&p.left===p.width-1&&(p.width===PORTS[key]||key==="segments"&&p.width===7||["switches","buttons","leds"].includes(key)&&p.width>1&&p.width<PORTS[key]));
    if(matches.length===1){map[key]=matches[0][0];continue;}
    if(matches.length)continue;
    const bits=Array(PORTS[key]).fill(null);let ambiguous=false;
    for(const [name,p] of ports){
     if(p.direction!==direction||p.width!==1)continue;
     const lower=name.toLowerCase(),m=lower.match(/^([a-z_]+?)_?(\d+)$/);
     let bit=m&&names.includes(m[1])?Number(m[2]):-1;
     if(key==="segments"&&/^(c[a-g]|dp)$/.test(lower))bit=lower==="dp"?7:lower.charCodeAt(1)-97;
     if(bit<0||bit>=bits.length)continue;
     if(bits[bit]!==null)ambiguous=true;bits[bit]=name;
    }
    if(!ambiguous&&bits.some(Boolean))map[key]=bits;
    else if(!ambiguous&&key==="buttons"){
     const scalar=[...ports].filter(([name,p])=>[...names,"reset","rst"].includes(name.toLowerCase())&&p.direction==="input"&&p.width===1);
     if(scalar.length===1)map[key]=[scalar[0][0],null,null,null];
    }
   }
   if(Object.keys(map).some(k=>INPUTS.has(k))&&Object.keys(map).some(k=>!INPUTS.has(k)))found.push({top,map,ports});
 }
 return found;
}
function chooseDesign(project,preferred,requireComplete=false){
 const candidates=standardDesigns(project.files).filter(c=>!requireComplete||Object.keys(c.map).length===Object.keys(STANDARD).length);
 const matches=candidates.filter(c=>c.top===preferred);
 if(matches.length===1)return matches[0];
 if(candidates.length===1)return candidates[0];
 return null;
}

export async function setupLive({load,fail,stop,clearLive,getProject,setBoardEnabled=()=>{},setLoading=()=>{},showInputs=()=>{},showClockPulse=()=>{},setPlaybackBusy=()=>{}}){
 const $=id=>document.getElementById(id),panel=$("live-panel"),info=$("live-info");
 let local=false,project=null,top=null,mapping=null,portInfo=null,signature=null,compiled=null,browserSelected=false;
 if(location.hostname==="127.0.0.1")try{const r=await fetch("/api/live",{cache:"no-store",signal:AbortSignal.timeout(5000)});if(r.ok&&(await r.json()).available===true)local=true;}catch{}
 const storageKey="boardrun.live.config.v1";
 try{const saved=JSON.parse(localStorage.getItem(storageKey)||"null");if(saved&&typeof saved.top==="string"&&typeof saved.map==="string"){$("live-top").value=saved.top;$("live-map").value=saved.map;}}catch{}
 function saveConfig(){try{localStorage.setItem(storageKey,JSON.stringify({top:$("live-top").value,map:$("live-map").value}));}catch{}}
 for(const id of ["live-top","live-map"])$(id).addEventListener("input",saveConfig);
 function setConfig(candidate){$("live-top").value=candidate.top;$("live-map").value=JSON.stringify(candidate.map,null,2);saveConfig();}
 const persistentAvailable=await hasPersistentRuntime();
 const isLocal=()=>local&&!browserSelected,isPersistent=()=>persistentAvailable&&!isLocal(),limit=()=>isLocal()?LOCAL_LIMIT:BROWSER_LIMIT;
 const speed=$("clock-batch");for(const option of speed.options)if(Number(option.value)>64)option.disabled=!persistentAvailable;
 const ready=()=>isLocal()?"Local simulator · 50 MHz stepped clock":"Ready · "+(persistentAvailable?"persistent runtime":"bounded replay fallback")+" · "+$("live-top").value+" · switches change inputs; Step clock advances the clock.";
 let session=null,eventCount=0,pulseCount=0;
 let steps=[],pending=[],inFlight=0,inFlightCycles=0,sw=0,btn=0,held=0,busy=false,editorBusy=false,epoch=0;
 const latch=$("button-latch"),runClock=$("live-clock-run"),manualClock=$("clock-on-input"),clockMode=$("clock-mode");
 let autoClock=false,autoTimer=null;
 function pauseClock(){autoClock=false;if(autoTimer!==null){clearTimeout(autoTimer);autoTimer=null;}runClock.setAttribute("aria-pressed","false");runClock.textContent="Run clock";}
 function clockStep(cycles=1){const mode=clockMode.value;const next=mode==="up"?(sw+1)&255:mode==="down"?(sw+255)&255:sw;enqueue(next,latch.checked?btn:held,false,false,mode==="clock"?cycles:1);}
 function scheduleClock(){if(!autoClock||autoTimer!==null||active()||editorBusy)return;autoTimer=setTimeout(()=>{autoTimer=null;if(autoClock&&!active()&&!editorBusy)clockStep(Number(speed.value)||1);},clockMode.value==="clock"&&isPersistent()&&Number(speed.value)>64?16:250);}
 document.addEventListener("visibilitychange",()=>{if(document.hidden){pauseClock();update();}});
 const inputs=[];
 function group(id,count,kind){
  for(let i=0;i<count;i++){const b=document.createElement("button");b.type="button";b.textContent=(kind==="switches"?"SW":"BTN")+i;b.setAttribute("aria-pressed","false");bindBoardInput(b,kind,pressed=>toggle(kind,i,pressed),()=>latch.checked);$(id).append(b);inputs.push({b,i,kind});}
 }
 group("live-switches",8,"switches");group("live-buttons",4,"buttons");
 const clock=$("live-step"),reset=$("live-reset"),start=$("live-start"),connect=$("board-connect");
 const boardInfo=$("board-connection");
 new MutationObserver(()=>{boardInfo.textContent=info.textContent;}).observe(info,{childList:true,subtree:true,characterData:true});
 boardInfo.textContent=info.textContent;
 const active=()=>busy||pending.length>0;
 function update(){
  for(const {b,i,kind} of inputs){if(b.disabled!==editorBusy)b.disabled=editorBusy;const pressed=String(Boolean((kind==="switches"?sw:btn)&(1<<i)));if(b.getAttribute("aria-pressed")!==pressed)b.setAttribute("aria-pressed",pressed);}
  for(const option of speed.options)if(Number(option.value)>64)option.disabled=!isPersistent();if(speed.selectedOptions[0]?.disabled)speed.value="1";
  clock.disabled=editorBusy||autoClock;runClock.disabled=editorBusy;manualClock.disabled=editorBusy||autoClock;clockMode.disabled=editorBusy||autoClock||active();speed.disabled=clockMode.value!=="clock";reset.disabled=start.disabled=connect.disabled=editorBusy||active();
  showInputs(sw.toString(2).padStart(8,"0"),btn.toString(2).padStart(4,"0"));
  setBoardEnabled(!editorBusy);setLoading(busy&&eventCount===0);setPlaybackBusy(editorBusy||active()||autoClock);
 }
 function syncTrace(s){
  if(!active()){
   const merge=(value,previous)=>[...value].reduce((n,b,i)=>{const bit=1<<(value.length-1-i);return b==="1"?n|bit:b==="0"?n&~bit:n;},previous);
   sw=merge(s.switches,sw);btn=merge(s.buttons,btn);
  }
  update();
 }
 function invalidate(resetInputs=true,keepClock=false){
  if(!keepClock)pauseClock();
  session?.close();session=null;eventCount=pulseCount=0;
  epoch++;busy=false;steps=[];pending=[];inFlight=0;inFlightCycles=0;project=null;signature=null;compiled=null;
  if(resetInputs)sw=btn=held=0;
  info.textContent=ready();update();
 }
 function setEditorBusy(value){editorBusy=value;if(value)invalidate();update();}
 function prepare(force=false){
  if(isLocal()&&!force)return;
  let nextTop=$("live-top").value.trim(),nextMap=JSON.parse($("live-map").value);const nextProject=getProject();
  // Recover the two historical built-in presets when they no longer match an
  // unambiguous full-width conventional DUT. Do not overwrite custom mappings.
  if(!force&&(sameMapping(nextMap,STANDARD)&&nextTop==="nexys2_demo"||sameMapping(nextMap,LEGACY_COUNTER)&&nextTop==="counter")){
   const complete=chooseDesign(nextProject,nextTop,true),partial=chooseDesign(nextProject,nextTop);
   const candidate=complete||(partial?.map.segments&&partial?.map.anodes?partial:null);
   if(candidate&&(candidate.top!==nextTop||!sameMapping(nextMap,candidate.map))){setConfig(candidate);nextTop=candidate.top;nextMap=candidate.map;}
  }
  const nextPorts=declaredDesigns(nextProject.files).find(c=>c.top===nextTop)?.ports||null;
  buildWrapper(nextTop,nextMap,nextPorts);
  if(nextProject.files.some(f=>f.name.toLowerCase()==="boardrun_wrapper.v"))throw Error("Reserved filename boardrun_wrapper.v");
  const nextSignature=JSON.stringify([nextTop,nextMap,nextProject]);
  if(force||nextSignature!==signature){
   invalidate(false,true);project=nextProject;top=nextTop;mapping=nextMap;portInfo=nextPorts;signature=nextSignature;
  }
 }
 function progress(){info.textContent="Simulating board…"+(pending.length?" "+pending.length+" queued input"+(pending.length===1?"":"s"):"")+" · outputs reflect completed steps";}
 function failed(e){
  pauseClock();
  session?.close();session=null;eventCount=pulseCount=0;
  pending=[];steps=[];compiled=null;signature=null;
  const message="Inputs changed, but no new RTL output. Check Browser board design (DUT module and port mapping). "+String(e.message||e).slice(0,600);
  clearLive(message);info.textContent="Inputs changed · circuit not simulated. Check DUT and mapping.";
  boardInfo.title=message;
 }
 async function pump(){
  if(busy||editorBusy||!pending.length)return;
  const token=epoch,batch=pending.splice(0),next=isPersistent()?null:[...steps,...batch];
  busy=true;inFlight=batch.length;inFlightCycles=batch.reduce((n,s)=>n+s.cycles,0);update();progress();
  try{
   let data,signals=[],reused=false;
   if(isLocal()){
    const r=await fetch("/api/live",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({steps:next})});
    data=await r.json();if(!r.ok)throw Error(data.error||"Simulation failed");
   }else if(isPersistent()){
    reused=!!session;
    if(!session){const id=Array.from(crypto.getRandomValues(new Uint8Array(16)),n=>n.toString(16).padStart(2,"0")).join("");session=persistentSession(project,buildWrapper(top,mapping,portInfo,id),id);}
    for(const command of batch){const result=await session.step(command);if(token!==epoch)return;data=result.trace;signals=result.signals;}
   }else{
    const result=await browserRun({files:[...project.files,{name:"boardrun_wrapper.v",content:buildWrapper(top,mapping,portInfo)}],top:"boardrun_live_wrapper",generation:project.generation,wave:"wave.vcd",mapping:Object.fromEntries(Object.keys(PORTS).filter(k=>INPUTS.has(k)||k in mapping).map(k=>[k,"boardrun_live_wrapper."+k])),stimulus:encodeSteps(next),compiledProgram:compiled,returnProgram:!compiled});
    if(!result.ok||!result.trace||result.waveNotice)throw Error(result.compileLog+" "+result.runLog+" "+result.waveNotice);
    if(token!==epoch)return;
    reused=!!compiled;if(result.compiledProgram)compiled=result.compiledProgram;
    data=result.trace;signals=result.signals;
   }
   if(token!==epoch)return;
   if(next)steps=next;eventCount+=batch.length;const completedCycles=batch.reduce((n,s)=>n+s.cycles,0);pulseCount+=completedCycles;load(data,true,signals);if(completedCycles)showClockPulse(completedCycles);
   const end=data.frames.at(-1).signals;
   const noKnownOutputs=["leds","segments","anodes"].every(k=>!/[01]/.test(end[k]));
   boardInfo.title=noKnownOutputs?"No mapped output has a known value. Verify DUT mapping and reset/initialization.":"Board displays completed RTL output.";
   if(pending.length)progress();else info.textContent=(isLocal()?"Local RTL":"Browser RTL")+" · "+(isLocal()?"":top+" · ")+eventCount+(isPersistent()?"":"/"+limit())+" events · "+pulseCount+" clock pulses · "+(isPersistent()?(reused?"persistent state · compiled design reused":"persistent state")+(data.sampled?" · sampled trace":"")+(data.trimmed?" · bounded trace":""):(reused?"compiled design reused":"deterministic replay"))+(noKnownOutputs?" · outputs X/Z: check mapping or reset":"");
  }catch(e){if(token===epoch)failed(e);}
  finally{if(token===epoch){busy=false;inFlight=0;inFlightCycles=0;update();if(pending.length)pump();else scheduleClock();}}
 }
 function enqueue(nextSw,nextBtn,resetting=false,forceBrowser=false,cycles=0){
  if(editorBusy||(resetting&&active()))return;
  stop();
  try{
   if(forceBrowser)browserSelected=true;
   prepare(forceBrowser);
   if(resetting){session?.close();session=null;eventCount=pulseCount=0;steps=[];pending=[];}
   if(isPersistent()?pending.length+inFlight>=512:steps.length+pending.length+inFlight>=limit()){pauseClock();info.textContent="Event limit reached · reset the session before more inputs.";update();return;}
   if(!Number.isInteger(cycles)||cycles<0||cycles>(isPersistent()?MAX_BATCH:64)||!isPersistent()&&steps.reduce((n,s)=>n+s.cycles,0)+pending.reduce((n,s)=>n+s.cycles,0)+inFlightCycles+cycles>MAX_CLOCK_PULSES){pauseClock();info.textContent="Clock history limit reached · reset session before more clock pulses.";update();return;}
   sw=nextSw;btn=nextBtn;
   pending.push({switches:sw,buttons:btn,cycles});update();
   if(busy)progress();else pump();
  }catch(e){sw=nextSw;btn=nextBtn;invalidate(false);failed(e);update();}
 }
 function toggle(kind,i,pressed){
  const manualCycle=manualClock.checked&&!autoClock?1:0;
  if(kind==="switches"){enqueue(sw^(1<<i),latch.checked?btn:held,false,false,manualCycle);return;}
  if(kind!=="buttons")return;
  if(latch.checked){if(pressed!==false)enqueue(sw,btn^(1<<i),false,false,manualCycle);return;}
  const next=pressed?held|(1<<i):held&~(1<<i);
  if(next===held)return;
  held=next;enqueue(sw,held,false,false,pressed?manualCycle:0);
 }
 function updateButtonMode(){$("button-mode-hint").textContent=latch.checked?"Click BTN to toggle on or off":"Hold BTN to press";}
 latch.onchange=()=>{held=0;updateButtonMode();if(!editorBusy&&btn!==0)enqueue(sw,0);};
 updateButtonMode();
 clockMode.onchange=()=>update();
 clock.onclick=()=>clockStep(1);
 runClock.onclick=()=>{if(autoClock){pauseClock();update();return;}stop();autoClock=true;runClock.setAttribute("aria-pressed","true");runClock.textContent="Pause clock";update();scheduleClock();};
 reset.onclick=()=>{pauseClock();held=0;enqueue(0,0,true);};
 start.onclick=()=>{pauseClock();held=0;enqueue(0,0,true,true);};
 connect.onclick=()=>{
  if(editorBusy||active())return;
  pauseClock();held=0;
  const candidate=chooseDesign(getProject(),$("live-top").value.trim());
  if(!candidate){info.textContent="No unique conventional DUT found. Open board setup and enter your module and port mapping.";boardInfo.title=info.textContent;$("live-map").closest("details").open=true;$("live-top").scrollIntoView({block:"nearest"});return;}
  setConfig(candidate);enqueue(0,0,true,true);
 };
 $("board-setup").onclick=()=>{const details=$("dut-settings");details.open=!details.open;if(details.open){const summary=details.querySelector("summary");summary.scrollIntoView({block:"start",inline:"nearest"});summary.focus({preventScroll:true});}};
 panel.hidden=false;info.textContent=ready();update();
 return {initializePreset:preset=>{
  if(!preset||editorBusy||active()||$("live-top").value.trim()!==preset)return;
  try{if(!sameMapping(JSON.parse($("live-map").value),STANDARD))return;}catch{return;}
  // Start the actual starter RTL immediately, without synthesizing a fake zero.
  enqueue(0,0,true);
 },toggle,syncTrace,refresh:update,invalidate,setEditorBusy,isBusy:()=>editorBusy||active(),leaveLive:()=>{pauseClock();if(!active()&&eventCount)invalidate(false);else update();}};
}
