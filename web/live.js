// Local step simulation only. Static GitHub Pages never runs uploaded RTL.
export async function setupLive({load,fail,stop}){
  const panel=document.getElementById("live-panel"),info=document.getElementById("live-info");
  if(location.hostname!=="127.0.0.1"){info.textContent="Live inputs require the local BoardRun simulator. GitHub Pages supports trace playback.";return null;}
  try{const r=await fetch("/api/live",{cache:"no-store"});if(!r.ok)throw Error();const config=await r.json();if(config.available!==true)throw Error();info.textContent="Local simulator · "+config.top+" · 50 MHz stepped clock";}catch{info.textContent="Start python -m boardrun.local_server to enable local inputs.";return null;}
  let steps=[],sw=0,btn=0,busy=false;
  const inputs=[];
  const group=(id,count,kind)=>{
    const node=document.getElementById(id);
    for(let i=0;i<count;i++){const b=document.createElement("button");b.type="button";b.textContent=(kind==="switches"?"SW":"BTN")+i;b.setAttribute("aria-pressed","false");b.onclick=()=>toggle(kind,i);node.append(b);inputs.push({b,i,kind});}
  };
  group("live-switches",8,"switches");group("live-buttons",4,"buttons");
  const clock=document.getElementById("live-step"),reset=document.getElementById("live-reset");
  const update=()=>{for(const {b,i,kind} of inputs){b.disabled=busy;b.setAttribute("aria-pressed",String(Boolean((kind==="switches"?sw:btn)&(1<<i))));}clock.disabled=busy;reset.disabled=busy;};
  async function apply(nextSw,nextBtn,resetting=false){
    if(busy)return;const next=[...(resetting?[]:steps),{switches:nextSw,buttons:nextBtn,cycles:1}];
    if(next.length>128){fail(Error("Step limit reached. Reset live session."));return;}
    busy=true;update();stop();
    try{const r=await fetch("/api/live",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({steps:next})});const data=await r.json();if(!r.ok)throw Error(data.error||"Simulation failed");load(data,true);steps=next;sw=nextSw;btn=nextBtn;info.textContent="Local RTL · "+steps.length+"/128 cycles · deterministic replay";}
    catch(e){fail(e);}finally{busy=false;update();}
  }
  function toggle(kind,i){if(kind==="switches")return apply(sw^(1<<i),btn);if(kind==="buttons")return apply(sw,btn^(1<<i));}
  clock.onclick=()=>apply(sw,btn);reset.onclick=()=>apply(0,0,true);panel.hidden=false;update();
  return {toggle};
}
