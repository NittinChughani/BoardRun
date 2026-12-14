import {bit,digitState,unknown} from "./trace.js";
// Shared ideal contact model for SVG and accessible controls.
// Buttons latch on activation or use physical momentary contact behavior.
export function bindBoardInput(el,kind,send,isLatched=()=>false){
 const enabled=()=>!el.disabled&&el.getAttribute("aria-disabled")!=="true";
 if(kind==="switches"){
  el.addEventListener("click",()=>{if(enabled())send();});
  // Native HTML buttons already synthesize click on keyboard activation.
  if(el.namespaceURI==="http://www.w3.org/2000/svg")el.addEventListener("keydown",e=>{if((e.key===" "||e.key==="Enter")&&!e.repeat){e.preventDefault();if(enabled())send();}});
  return;
 }
 let source=null;
 const begin=id=>{if(source!==null||!enabled())return;source=id;send(true);};
 const end=id=>{if(source===null||(id!==undefined&&source!==id))return;source=null;send(false);};
 el.addEventListener("pointerdown",e=>{if(e.button!==0||!enabled()||isLatched())return;e.preventDefault();el.focus({preventScroll:true});begin(e.pointerId);try{el.setPointerCapture(e.pointerId);}catch{}});
 for(const name of ["pointerup","pointercancel","lostpointercapture"])el.addEventListener(name,e=>end(e.pointerId));
 for(const name of ["pointerup","pointercancel"])window.addEventListener(name,e=>end(e.pointerId));
 el.addEventListener("keydown",e=>{if(e.key===" "||e.key==="Enter"){e.preventDefault();if(e.repeat||!enabled())return;if(isLatched())send(true);else begin("key");}});
 el.addEventListener("keyup",e=>{if(e.key===" "||e.key==="Enter"){e.preventDefault();end("key");}});
 el.addEventListener("blur",()=>end("key"));
 window.addEventListener("blur",()=>end());
 document.addEventListener("visibilitychange",()=>{if(document.hidden)end();});
 // Assistive-technology or scripted activation without a physical hold is a short pulse.
 el.addEventListener("click",e=>{if(!enabled()||source!==null)return;if(isLatched()){send(true);return;}if(e.detail===0){send(true);send(false);}});
}

// Fixed overhead illustration, matching the reference layout. No WebGL or camera.
export function createBoard(host,onToggle,isLatched=()=>false){
 const NS="http://www.w3.org/2000/svg";
 const svg=document.createElementNS(NS,"svg");svg.setAttribute("viewBox","0 0 472 325");svg.setAttribute("role","group");svg.setAttribute("aria-label","Nexys2 fixed board, switches and pushbuttons");svg.id="board-svg";
 const make=(name,attrs={},parent=svg)=>{const el=document.createElementNS(NS,name);for(const [key,value] of Object.entries(attrs))el.setAttribute(key,String(value));parent.append(el);return el;};
 const rect=(x,y,width,height,fill,parent=svg,more={})=>make("rect",{x,y,width,height,fill,...more},parent);
 const circle=(cx,cy,r,fill,parent=svg,more={})=>make("circle",{cx,cy,r,fill,...more},parent);
 const text=(x,y,value,size=6,parent=svg)=>{const el=make("text",{x,y,fill:"#d9e3cc","font-size":size,"font-family":"ui-monospace, monospace","text-anchor":"middle"},parent);el.textContent=value;return el;};
 const line=(x1,y1,x2,y2,stroke="#82978a",parent=svg)=>make("line",{x1,y1,x2,y2,stroke,"stroke-width":1},parent);
 const defs=make("defs");const gradient=make("linearGradient",{id:"pcb",x1:"0%",y1:"0%",x2:"100%",y2:"100%"},defs);make("stop",{offset:"0%","stop-color":"#28634c"},gradient);make("stop",{offset:"100%","stop-color":"#457261"},gradient);
 make("polygon",{points:"18,17 434,11 456,312 4,319",fill:"url(#pcb)",stroke:"#254c3e","stroke-width":1});
 for(const [x,y] of [[32,32],[420,27],[22,298],[438,294]]){circle(x,y,8,"#b79a57");circle(x,y,4.5,"#17211b");}
 text(114,48,"DIGILENT / NEXYS2",12);text(344,44,"VIRTUAL BOARD",7);
 for(const x of [31,138,245,350]){
   rect(x,14,67,26,"#171d1e",svg,{rx:2});rect(x+5,15,57,18,"#303536",svg,{rx:1});
   for(let j=0;j<6;j++)for(let k=0;k<2;k++)rect(x+8+j*9,17+k*8,4,4,"#a88c4b",svg,{rx:.5});
 }
 // USB and VGA-like connectors, processor and passive components.
 rect(5,62,58,48,"#303536");rect(7,62,51,41,"#555b5c");rect(376,62,69,45,"#292f31");rect(382,62,60,40,"#62686b");
 rect(382,60,58,3,"#435e84");rect(111,120,61,35,"#303637");rect(299,117,40,31,"#303637");rect(292,199,34,24,"#8f9694");
 for(const [x,y] of [[71,134],[102,133],[222,85],[252,85],[282,85],[312,84],[342,84],[284,130],[344,130],[70,181],[101,181],[132,181],[162,181],[286,178],[316,178],[346,178]])rect(x,y,10,5,(x===101||x===342||x===286)?"#b09a59":"#343e3c");
 for(let i=0;i<21;i++){line(190+i*3.6,101,190+i*3.6,109);line(190+i*3.6,197,190+i*3.6,205);line(176,111+i*3.9,185,111+i*3.9);line(272,111+i*3.9,282,111+i*3.9);}
 rect(184,109,89,89,"#242a2b");rect(198,122,62,61,"#41484a");text(230,211,"SPARTAN-3E",7);text(309,232,"50 MHz",5);
 const lights=[],switches=[],buttons=[],digits=[];
 for(let i=0;i<4;i++){const x=202-i*38,y=78;rect(x-17,y-25,34,49,"#22292a");rect(x-14,y-22,28,43,"#303a36");
  const segments=[];for(const [dx,dy,w,h] of [[-9,-19,18,4],[9,-16,4,14],[9,2,4,14],[-9,15,18,4],[-13,2,4,14],[-13,-16,4,14],[-9,-2,18,4],[13,17,3,3]])segments.push(rect(x+dx,y+dy,w,h,"#3c4843",svg,{rx:.7}));digits.push(segments);segments.forEach((el,j)=>el.id="board-segment-"+i+"-"+j);}
 const displayStatus=text(126,111,"DISPLAY X / Z",6);displayStatus.id="board-display-status";displayStatus.setAttribute("fill","#dca950");
 function control(kind,i,x,y,w,h){const g=make("g",{id:"board-"+(kind==="switches"?"switch":"button")+"-"+i,role:"button",tabindex:0,"aria-label":"Board "+(kind==="switches"?"SW":"BTN")+i,"aria-pressed":"false","aria-disabled":"true",class:"board-input"},svg);
  const title=make("title",{},g);title.textContent=(kind==="switches"?"Switch ":"Pushbutton ")+i;
  // Explicit SVG hit testing, independent of alpha and animated surface geometry.
  rect(x-3,y-3,w+6,h+15,"#000",g,{class:"board-hit",rx:2,"fill-opacity":0,"pointer-events":"all"});
  bindBoardInput(g,kind,pressed=>onToggle(kind,i,pressed),isLatched);return g;}
 for(let i=0;i<8;i++){const x=392-i*28;
  lights[i]=rect(x-7,240,14,10,"#35483c",svg,{id:"board-led-"+i,rx:.5});text(x,236,"LD"+i,5);
  const g=control("switches",i,x-10,265,20,33);rect(x-10,265,20,33,"#2b3734",g,{rx:1});rect(x-6,269,12,24,"#46524d",g,{rx:1});const lever=rect(x-4,283,8,12,"#e1e8de",g,{rx:1,class:"board-lever"});text(x,307,"SW"+i,6,g);switches[i]={g,lever};
 }
 for(let i=0;i<4;i++){const x=54+i*31,g=control("buttons",i,x-11,267,22,22);rect(x-11,267,22,22,"#56615c",g,{rx:1});const cap=circle(x,278,7.5,"#293330",g,{stroke:"#252d2a","stroke-width":1,class:"board-cap"});text(x,300,"BTN"+i,6,g);buttons[i]={g,cap};}
 const clock=rect(330,206,8,8,"#35483c",svg,{id:"board-clock",rx:.7});
 const pulse=rect(327,203,14,14,"none",svg,{id:"board-clock-pulse",rx:2,stroke:"#c7fa79","stroke-width":1.7,opacity:0,"pointer-events":"none","aria-hidden":"true"});
 let pulseAnimation=null;const reduced=matchMedia("(prefers-reduced-motion: reduce)");
 reduced.addEventListener("change",()=>{if(reduced.matches)pulseAnimation?.cancel();});
 function pulseClock(){pulseAnimation?.cancel();if(!reduced.matches&&typeof pulse.animate==="function")pulseAnimation=pulse.animate([{opacity:1},{opacity:0}],{duration:220,easing:"ease-out"});}
 const colors={"0":"#35483c","1":"#c7fa79",x:"#dca950",z:"#82b4ed"};
 function attr(el,key,value){if(el.getAttribute(key)!==String(value))el.setAttribute(key,String(value));}
 function fill(el,value,on=colors["1"],off=colors["0"],unknownColor=null){attr(el,"fill",value==="1"?on:value==="0"?off:unknownColor||colors[value]);attr(el,"data-state",value);}
 function inputState(g,v){attr(g,"data-state",v);attr(g,"aria-pressed",v==="1");}
 let lastSw=null,lastBtn=null;
 function applyInputs(sw,btn){
  if(sw!==lastSw){for(let i=0;i<8;i++){const v=bit(sw,i),{g,lever}=switches[i];inputState(g,v);attr(lever,"y",v==="1"?268:283);fill(lever,v,"#c7fa79","#e1e8de");}lastSw=sw;}
  if(btn!==lastBtn){for(let i=0;i<4;i++){const v=bit(btn,i),{g,cap}=buttons[i];inputState(g,v);attr(cap,"r",v==="1"?6.2:7.5);fill(cap,v,"#a6dc68","#293330");}lastBtn=btn;}
 }
 function apply(s,scan=null){attr(svg,"data-display-mode",scan?"scan":"instant");for(let i=0;i<8;i++)fill(lights[i],bit(s.leds,i));let uncertain=false;for(let i=0;i<4;i++)for(let j=0;j<8;j++){const v=scan?(scan[i]?digitState({anodes:["1110","1101","1011","0111"][i],segments:scan[i]},i,j):"0"):digitState(s,i,j),el=digits[i][j];fill(el,v,"#ff583f","#3c4843","#3c4843");if(v==="x"||v==="z")uncertain=true;}const label=uncertain?"DISPLAY X / Z":scan?"SCAN PREVIEW":"";if(displayStatus.textContent!==label)displayStatus.textContent=label;attr(displayStatus,"fill",uncertain?"#dca950":"#d9e3cc");attr(displayStatus,"visibility",uncertain||scan?"visible":"hidden");fill(clock,s.clock);}
 let wasEnabled=null;
 function setEnabled(enabled){if(wasEnabled===enabled)return;wasEnabled=enabled;for(const {g} of [...switches,...buttons])attr(g,"aria-disabled",!enabled);attr(svg,"aria-busy",!enabled);}
 host.replaceChildren(svg);apply(unknown());applyInputs("00000000","0000");return {apply,applyInputs,setEnabled,pulseClock};
}
