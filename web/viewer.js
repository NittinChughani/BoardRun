import {createBoard} from "./board.js";
import {exportVCD} from "./project-tools.js";
import {setupEditor} from "./editor.js";
import {setupWaveform} from "./waveform.js";
import {setupLive} from "./live.js";
import {PORTS,unknown,validateTrace,scanPreview} from "./trace.js";
const $=id=>document.getElementById(id);
const status=$("status"), host=$("scene");
let board=null, trace=null, index=0, timer=null, liveControls=null, internalSignals=[],playbackBusy=false;
// Loading reflects pending work, not timers or unknown RTL values. Warm live
// updates leave the last completed signals visible.
const loadingReasons=new Set(["boot"]);
function setLoading(reason,value){
 if(value)loadingReasons.add(reason);else loadingReasons.delete(reason);
 const compile=loadingReasons.has("compile")||loadingReasons.has("boot"),results=compile||loadingReasons.has("live")||loadingReasons.has("trace");
 for(const [id,busy,content] of [["console-loading",compile,"editor-console"],["wave-loading",results,"wave-canvas"],["signals",results,"signals"],["trace-loading",results,"trace-loading"]]){
  const state=String(busy);if($(id).dataset.loading!==state)$(id).dataset.loading=state;if($(content).getAttribute("aria-busy")!==state)$(content).setAttribute("aria-busy",state);
 }
}
const signalMotion=new WeakMap(),activeSignalMotion=new Set(),reduced=matchMedia("(prefers-reduced-motion: reduce)");
reduced.addEventListener("change",()=>{if(reduced.matches){for(const a of activeSignalMotion)a.cancel();activeSignalMotion.clear();}});
function showSignal(k,value){const el=$("signal-"+k);if(el.textContent===value)return;el.textContent=value;signalMotion.get(el)?.cancel();if(k==="clock"||reduced.matches||!el.getClientRects().length||typeof el.animate!=="function")return;const a=el.animate([{backgroundColor:"rgba(185,239,128,.17)"},{backgroundColor:"transparent"}],{duration:240,easing:"ease-out"});signalMotion.set(el,a);activeSignalMotion.add(a);a.onfinish=a.oncancel=()=>activeSignalMotion.delete(a);}
const labels={switches:"Switches · SW7–0",buttons:"Buttons · BTN3–0",leds:"LEDs · LD7–0",segments:"Segments · DP–A",anodes:"Anodes · AN3–0",clock:"Clock"};
$("signals").replaceChildren();
for(const k of Object.keys(PORTS)){const dt=document.createElement("dt"),dd=document.createElement("dd");dt.textContent=labels[k];dd.id="signal-"+k;dd.textContent=unknown()[k];$("signals").append(dt,dd);}
board=createBoard(host,(kind,i,pressed)=>liveControls?.toggle(kind,i,pressed),()=> $("button-latch").checked);
function stop(){if(timer!==null){clearInterval(timer);timer=null;}$("play").textContent="Play";}
$("export-vcd").onclick=()=>{if(!trace)return;try{const data=exportVCD(trace,internalSignals),url=URL.createObjectURL(new Blob([data],{type:"text/plain"})),a=document.createElement("a");a.href=url;a.download="boardrun-wave.vcd";a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}catch(e){status.textContent=e.message;}};
function updatePlayback(){$("export-vcd").disabled=!trace||playbackBusy;for(const id of ["scrub","play","prev","next"])$(id).disabled=playbackBusy||!trace||(id==="prev"&&index===0)||(id==="next"&&index===trace.frames.length-1);$("demo").disabled=$("file").disabled=playbackBusy;}
function seek(i){if(playbackBusy||!trace)return;stop();liveControls?.leaveLive();index=Math.max(0,Math.min(trace.frames.length-1,i));render();}
const wave=setupWaveform(seek);
$("display-scan").addEventListener("change",()=>{if(trace)board.apply(trace.frames[index].signals,$("display-scan").checked?scanPreview(trace,index):null);});
function render(){if(!trace)return;wave.update(trace,index,internalSignals);const f=trace.frames[index];for(const k of Object.keys(PORTS))showSignal(k,f.signals[k]);board.apply(f.signals,$("display-scan").checked?scanPreview(trace,index):null);liveControls?.syncTrace(f.signals);$("scrub").value=index;$("time").textContent=f.tick+" ticks · "+trace.timescale+"/tick";$("frame").textContent="Frame "+(index+1)+" / "+trace.frames.length+" · end "+trace.endTick+" ticks";updatePlayback();}
function clear(message){stop();$("export-vcd").disabled=true;trace=null;internalSignals=[];index=0;const s=unknown();for(const k of Object.keys(PORTS)){const el=$("signal-"+k);signalMotion.get(el)?.cancel();el.textContent=s[k];}board.apply(s);liveControls?.refresh();wave.update(null,0,[]);$("scrub").value=0;$("scrub").max=0;for(const id of ["scrub","play","prev","next"])$(id).disabled=true;$("time").textContent="—";$("frame").textContent="No frames loaded";status.textContent=message;}
function load(data,atEnd=false,signals=[]){const validated=validateTrace(data);stop();trace=validated;internalSignals=signals;index=atEnd?trace.frames.length-1:0;$("scrub").max=trace.frames.length-1;$("scrub").disabled=false;$("play").disabled=false;status.textContent="Trace loaded · "+trace.frames.length+" changed states"+(trace.sampled?" · fast clock: sampled board transitions":"")+(trace.trimmed?" · older capture discarded":"");render();}
let request=0;const fail=e=>{status.textContent=e.message;};
$("demo").onclick=async()=>{const n=++request;setLoading("trace",true);try{const response=await fetch("../build/board/playback.json");if(!response.ok)throw Error("Generate the demo trace using the README instructions.");const data=await response.json();if(n===request&&!playbackBusy){const valid=validateTrace(data);liveControls?.invalidate();load(valid);}}catch(e){if(n===request)fail(e);}finally{if(n===request)setLoading("trace",false);}};
$("file").onchange=async e=>{const n=++request;const f=e.target.files[0];if(!f){setLoading("trace",false);return;}setLoading("trace",true);try{if(f.size>32*1024*1024)throw Error("Trace exceeds 32 MB");const data=JSON.parse(await f.text());if(n===request){const valid=validateTrace(data);liveControls?.invalidate();load(valid); }}catch(err){if(n===request)fail(err);}finally{if(n===request)setLoading("trace",false);e.target.value="";}};
$("scrub").oninput=e=>seek(Number(e.target.value));
$("prev").onclick=()=>seek(index-1);
$("next").onclick=()=>seek(index+1);
$("play").onclick=()=>{if(playbackBusy||!trace)return;if(timer!==null){stop();return;}liveControls?.leaveLive();if(index===trace.frames.length-1){index=0;render();}$("play").textContent="Pause";timer=setInterval(()=>{if(index>=trace.frames.length-1){stop();return;}index++;render();},250);};

const editor=setupEditor({load,clear,onCompile:value=>{if(value){request++;setLoading("trace",false);}setLoading("compile",value);liveControls?.setEditorBusy(value);}});
$("code-boot").remove();
setupLive({load,fail,stop,clearLive:clear,getProject:editor.project,setBoardEnabled:enabled=>board.setEnabled(enabled),setLoading:value=>setLoading("live",value),showInputs:(sw,btn)=>board.applyInputs(sw,btn),showClockPulse:()=>board.pulseClock(),setPlaybackBusy:value=>{playbackBusy=value;updatePlayback();}}).then(c=>{liveControls=c;if(trace)c.syncTrace(trace.frames[index].signals);else{c.refresh();c.initializePreset(editor.initialBoard());}}).catch(e=>{status.textContent="Board initialization failed: "+e.message;}).finally(()=>setLoading("boot",false));
