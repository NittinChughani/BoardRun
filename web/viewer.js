import * as THREE from "three";
import {OrbitControls} from "three/addons/controls/OrbitControls.js";
import {setupEditor} from "./editor.js";
import {setupWaveform} from "./waveform.js";
import {setupLive} from "./live.js";
import {PORTS,unknown,validateTrace,bit,digitState} from "./trace.js";
const $=id=>document.getElementById(id);
const status=$("status"), host=$("scene");
let board=null, trace=null, index=0, timer=null, liveControls=null, internalSignals=[];
const labels={switches:"Switches · SW7–0",buttons:"Buttons · BTN3–0",leds:"LEDs · LD7–0",segments:"Segments · DP–A",anodes:"Anodes · AN3–0",clock:"Clock"};
for(const k of Object.keys(PORTS)){const dt=document.createElement("dt"),dd=document.createElement("dd");dt.textContent=labels[k];dd.id="signal-"+k;dd.textContent=unknown()[k];$("signals").append(dt,dd);}
function createBoard(){
  const scene=new THREE.Scene();scene.background=new THREE.Color(0x171c18);
  const renderer=new THREE.WebGLRenderer({antialias:true});renderer.setPixelRatio(Math.min(devicePixelRatio,2));host.append(renderer.domElement);
  const camera=new THREE.PerspectiveCamera(40,1,.1,100);
  const controls=new OrbitControls(camera,renderer.domElement);controls.enableDamping=true;controls.minDistance=7;controls.maxDistance=30;
  const reset=()=>{camera.position.set(10,10,13);controls.target.set(0,0,0);controls.update();};reset();$("reset").addEventListener("click",reset);
  scene.add(new THREE.HemisphereLight(0xd9e9ff,0x56604c,2.4));const light=new THREE.DirectionalLight(0xffffff,3);light.position.set(5,10,4);scene.add(light);
  const group=new THREE.Group();scene.add(group);
  const mat=(color,metalness=0,roughness=.6)=>new THREE.MeshStandardMaterial({color,metalness,roughness});
  const green=mat(0x205b42),dark=mat(0x161b1c),metal=mat(0xa4aaa8,.85,.3),gold=mat(0xb79a57,.7,.4),white=mat(0xd4d7ca);
  const box=(w,h,d,x,y,z,m)=>{const mesh=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),m);mesh.position.set(x,y,z);group.add(mesh);return mesh;};
  const cylinder=(radius,h,x,y,z,m)=>{const mesh=new THREE.Mesh(new THREE.CylinderGeometry(radius,radius,h,24),m);mesh.position.set(x,y,z);group.add(mesh);return mesh;};
  box(10,.18,7,0,0,0,green);
  for(const x of [-4.6,4.6])for(const z of [-3.1,3.1]){cylinder(.18,.03,x,.105,z,gold);cylinder(.10,.04,x,.13,z,dark);cylinder(.18,.03,x,-.105,z,gold);}
  function label(text,x,z,w=1.5,size=40){const canvas=document.createElement("canvas");canvas.width=512;canvas.height=128;const ctx=canvas.getContext("2d");ctx.fillStyle="#dce5cb";ctx.font="bold "+size+"px monospace";ctx.textAlign="center";ctx.textBaseline="middle";ctx.fillText(text,256,64);const texture=new THREE.CanvasTexture(canvas);texture.colorSpace=THREE.SRGBColorSpace;const mesh=new THREE.Mesh(new THREE.PlaneGeometry(w,w/4),new THREE.MeshBasicMaterial({map:texture,transparent:true,depthWrite:false}));mesh.rotation.x=-Math.PI/2;mesh.position.set(x,.097,z);group.add(mesh);}
  label("DIGILENT / NEXYS2",-2.7,-2.75,3.4,54);label("SPARTAN-3E",0,1.15,2.5);label("VIRTUAL BOARD",2.8,-2.75,2.6);
  box(2,.25,2,0,.22,-.1,dark);box(1.4,.02,1.4,0,.36,-.1,mat(0x303637));
  for(let i=0;i<18;i++){let n=(i-8.5)*.1;box(.065,.05,.28,n,.13,-1.18,metal);box(.065,.05,.28,n,.13,.98,metal);box(.28,.05,.065,-1.08,.13,n-.1,metal);box(.28,.05,.065,1.08,.13,n-.1,metal);}
  box(1.35,.19,.8,-2,.18,-.5,dark);box(.9,.22,.7,2.1,.19,-.55,dark);box(.75,.19,.55,1.8,.18,1.25,metal);label("50 MHz",1.8,1.72,1.1);
  for(let i=0;i<4;i++){const x=-3.8+i*2.5;box(1.5,.35,.55,x,.27,-3.12,dark);for(let j=0;j<6;j++)for(let k=0;k<2;k++)box(.08,.22,.08,x-.5+j*.2,.47,-3.25+k*.25,gold);}
  box(1.2,.65,.95,-4.35,.42,-1.65,metal);box(.9,.38,.8,-4.35,.45,-1.99,dark);box(1.4,.5,.9,4.2,.34,-1.6,metal);box(1.2,.28,.1,4.2,.35,-2.08,mat(0x364f83));
  for(let i=0;i<30;i++){const x=-3.5+(i%10)*.7,z=-1.65+Math.floor(i/10)*1.1;if(Math.abs(x)<1.35&&Math.abs(z)<1.35)continue;box(.22,.11,.1,x,.145,z,i%3===0?gold:dark);}
  const signalMat=()=>mat(0x303c35);const lamps=[],switches=[],buttons=[],digits=[];
  for(let i=0;i<8;i++){const x=3.65-i*.62;box(.43,.18,.65,x,.18,2.8,dark);switches.push(box(.18,.24,.28,x,.34,2.8,white.clone()));label("SW"+i,x,3.2,.55);const m=signalMat();box(.3,.13,.21,x,.16,2.0,m);lamps.push(m);label("LD"+i,x,1.72,.55);}
  for(let i=0;i<4;i++){const x=-3.85+i*.67;box(.47,.12,.47,x,.15,2.65,metal);buttons.push(cylinder(.15,.18,x,.27,2.65,dark.clone()));label("B"+i,x,3.0,.6);}
  for(let i=0;i<4;i++){const x=-.6-i*.9,z=-1.9;box(.82,.19,1.13,x,.19,z,dark);const parts=[];for(const [dx,dz,w,d] of [[0,-.42,.43,.08],[.25,-.22,.08,.34],[.25,.22,.08,.34],[0,.42,.43,.08],[-.25,.22,.08,.34],[-.25,-.22,.08,.34],[0,0,.43,.08],[.34,.44,.09,.09]]){const m=signalMat();box(w,.035,d,x+dx,.31,z+dz,m);parts.push(m);}digits.push(parts);}
  const clock=signalMat();box(.23,.1,.2,2.35,.15,1.25,clock);
  const colors={"0":0x28362f,"1":0x9ffb53,x:0xf2b34d,z:0x8cb6fa};
  function paint(m,s,on=0x9ffb53){m.color.setHex(s==="1"?on:colors[s]);m.emissive.setHex(s==="1"?on:0x000000);m.emissiveIntensity=s==="1"?.65:0;}
  const apply=s=>{for(let i=0;i<8;i++){paint(lamps[i],bit(s.leds,i));const b=bit(s.switches,i);switches[i].position.z=2.8+(b==="1"?-.18:b==="0"?.18:0);switches[i].material.color.setHex(b==="x"?colors.x:b==="z"?colors.z:0xd4d7ca);}for(let i=0;i<4;i++){const b=bit(s.buttons,i);buttons[i].position.y=b==="1"?.21:.27;buttons[i].material.color.setHex(b==="x"?colors.x:b==="z"?colors.z:0x161b1c);for(let j=0;j<8;j++)paint(digits[i][j],digitState(s,i,j),0xff482c);}paint(clock,s.clock);};
  const resize=()=>{const w=host.clientWidth,h=host.clientHeight;if(w&&h){renderer.setSize(w,h,false);camera.aspect=w/h;camera.updateProjectionMatrix();}};new ResizeObserver(resize).observe(host);resize();
  const ray=new THREE.Raycaster(),pointer=new THREE.Vector2();let down=null;const canvas=renderer.domElement;canvas.addEventListener("pointerdown",e=>{down={x:e.clientX,y:e.clientY};});canvas.addEventListener("pointerup",e=>{if(!down||Math.hypot(e.clientX-down.x,e.clientY-down.y)>5||!liveControls)return;const rect=canvas.getBoundingClientRect();pointer.set((e.clientX-rect.left)/rect.width*2-1,-(e.clientY-rect.top)/rect.height*2+1);ray.setFromCamera(pointer,camera);const hit=ray.intersectObjects([...switches,...buttons],false)[0];if(hit){const i=switches.indexOf(hit.object);if(i>=0)liveControls.toggle("switches",i);else liveControls.toggle("buttons",buttons.indexOf(hit.object));}});renderer.setAnimationLoop(()=>{controls.update();renderer.render(scene,camera);});return {apply};
}
try{board=createBoard();board.apply(unknown());}catch(e){host.textContent="3D rendering unavailable. The signal monitor can still be used.";console.warn(e);}
function stop(){if(timer!==null){clearInterval(timer);timer=null;}$("play").textContent="Play";}
const wave=setupWaveform(i=>{stop();index=i;render();});
function render(){if(!trace)return;wave.update(trace,index,internalSignals);const f=trace.frames[index];for(const k of Object.keys(PORTS))$("signal-"+k).textContent=f.signals[k];board?.apply(f.signals);$("scrub").value=index;$("time").textContent=f.tick+" ticks · "+trace.timescale+"/tick";$("frame").textContent="Frame "+(index+1)+" / "+trace.frames.length+" · end "+trace.endTick+" ticks";$("prev").disabled=index===0;$("next").disabled=index===trace.frames.length-1;}
function load(data,atEnd=false,signals=[]){const validated=validateTrace(data);stop();trace=validated;internalSignals=signals;index=atEnd?trace.frames.length-1:0;$("scrub").max=trace.frames.length-1;$("scrub").disabled=false;$("play").disabled=false;status.textContent="Trace loaded · "+trace.frames.length+" changed states";render();}
let request=0;const fail=e=>{status.textContent=e.message;};
$("demo").onclick=async()=>{const n=++request;try{const response=await fetch("../build/board/playback.json");if(!response.ok)throw Error("Generate the demo trace using the README instructions.");const data=await response.json();if(n===request)load(data);}catch(e){if(n===request)fail(e);}};
$("file").onchange=async e=>{const n=++request;const f=e.target.files[0];try{if(!f)return;if(f.size>32*1024*1024)throw Error("Trace exceeds 32 MB");const data=JSON.parse(await f.text());if(n===request)load(data);}catch(err){if(n===request)fail(err);}finally{e.target.value="";}};
$("scrub").oninput=e=>{stop();index=Number(e.target.value);render();};
$("prev").onclick=()=>{stop();index=Math.max(0,index-1);render();};
$("next").onclick=()=>{stop();index=Math.min(trace.frames.length-1,index+1);render();};
$("play").onclick=()=>{if(timer!==null){stop();return;}if(index===trace.frames.length-1){index=0;render();}$("play").textContent="Pause";timer=setInterval(()=>{if(index>=trace.frames.length-1){stop();return;}index++;render();},250);};

const editor=setupEditor({load});
setupLive({load,fail,stop,getProject:editor.project}).then(c=>{liveControls=c;});
