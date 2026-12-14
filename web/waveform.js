import {PORTS,bit} from "./trace.js";
import {valueAt} from "./vcd.js";
const $=id=>document.getElementById(id);
export function setupWaveform(onSeek){
  const canvas=$("wave-canvas"),ctx=canvas.getContext("2d"),selector=$("wave-signal");
  let trace=null,index=0,internal=[],previousSignals=null,signalNames="",cache=null;
  const plot=document.createElement("canvas"),plotCtx=plot.getContext("2d");
  for(const [key,width] of Object.entries(PORTS)){const o=document.createElement("option");o.value=key;o.textContent=key+" (bus)";selector.append(o);if(width>1)for(let i=0;i<width;i++){const b=document.createElement("option");b.value=key+":"+i;b.textContent=key+"["+i+"]";selector.append(b);}}
  selector.value="leds:0";
  function draw(){
    const w=canvas.clientWidth,h=canvas.clientHeight;if(!w||!h||!ctx)return;
    const dpr=Math.min(devicePixelRatio,2),pw=Math.round(w*dpr),ph=Math.round(h*dpr);if(canvas.width!==pw)canvas.width=pw;if(canvas.height!==ph)canvas.height=ph;ctx.setTransform(dpr,0,0,dpr,0,0);
    if(!trace){cache=null;ctx.fillStyle="#111114";ctx.fillRect(0,0,w,h);ctx.font="12px monospace";ctx.fillStyle="#a3a3ad";$("wave-value").textContent="No trace loaded";ctx.fillText("Load a trace to inspect its signals.",16,28);return;}
    const start=28,end=Math.max(29,w-20),den=BigInt(trace.endTick)||1n;
    const x=t=>start+Number((BigInt(t)*1000000n)/den)/1000000*(end-start);
    const [key,b]=selector.value.split(":"),signal=key==="internal"?internal[Number(b)]:null,isBit=signal?signal.width===1:b!==undefined||PORTS[key]===1;
    const val=f=>signal?valueAt(signal,f.tick):b===undefined?f.signals[key]:bit(f.signals[key],Number(b));
    // Cache the exact waveform plot; moving the cursor does not rebuild the trace.
    if(!cache||cache.trace!==trace||cache.selection!==selector.value||cache.signal!==signal||cache.w!==w||cache.h!==h||cache.dpr!==dpr){
    if(plot.width!==pw)plot.width=pw;if(plot.height!==ph)plot.height=ph;
    const ctx=plotCtx;ctx.setTransform(dpr,0,0,dpr,0,0);ctx.fillStyle="#111114";ctx.fillRect(0,0,w,h);ctx.font="12px monospace";ctx.fillStyle="#a3a3ad";ctx.lineWidth=1;
    ctx.strokeStyle="#303034";for(let i=0;i<=4;i++){const gx=start+(end-start)*i/4;ctx.beginPath();ctx.moveTo(gx,16);ctx.lineTo(gx,h-28);ctx.stroke();ctx.fillStyle="#a3a3ad";ctx.fillText(String(den*BigInt(i)/4n),Math.min(gx,w-65),h-10);}
    const frames=signal?[{tick:"0"},...signal.changes.filter(c=>c[0]!=="0").map(c=>({tick:c[0]}))]:trace.frames;let previous=null;
    for(let i=0;i<frames.length;){const f=frames[i],v=val(f);let j=i+1;while(j<frames.length&&val(frames[j])===v)j++;
      const a=x(f.tick),z=j<frames.length?x(frames[j].tick):end;
      const color=/x/.test(v)?"#f2b34d":/z/.test(v)?"#8cb6fa":"#b9ef80";ctx.strokeStyle=color;ctx.fillStyle=color;ctx.lineWidth=1.5;
      if(isBit){const y=v==="1"?36:v==="0"?h-43:h/2;ctx.beginPath();if(previous!==null){ctx.moveTo(a,previous);ctx.lineTo(a,y);}else ctx.moveTo(a,y);ctx.lineTo(z,y);ctx.stroke();previous=y;}
      else{ctx.strokeRect(a,36,Math.max(1,z-a),h-80);if(z-a>v.length*7+8)ctx.fillText(v,a+4,h/2+3);}
      i=j;
    }
    cache={trace,selection:selector.value,signal,w,h,dpr};
    }
    ctx.drawImage(plot,0,0,w,h);
    const cursor=x(trace.frames[index].tick);ctx.strokeStyle="#ffffff";ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(cursor,12);ctx.lineTo(cursor,h-27);ctx.stroke();
    $("wave-value").textContent=selector.options[selector.selectedIndex].text+" = "+val(trace.frames[index])+" · "+trace.frames[index].tick+" ticks · "+trace.timescale+"/tick";
  }
  selector.onchange=draw;
  canvas.onclick=e=>{if(!trace)return;const r=canvas.getBoundingClientRect(),ratio=Math.max(0,Math.min(1,(e.clientX-r.left-28)/Math.max(1,r.width-48))),target=BigInt(trace.endTick)*BigInt(Math.round(ratio*1000000))/1000000n;let lo=0,hi=trace.frames.length-1;while(lo<hi){const mid=Math.ceil((lo+hi)/2);if(BigInt(trace.frames[mid].tick)<=target)lo=mid;else hi=mid-1;}onSeek(lo);};
  new ResizeObserver(draw).observe(canvas);
  return {update(t,i,signals=[]){trace=t;index=i;if(previousSignals!==signals){internal=signals;const names=JSON.stringify(signals.map(s=>s.name));if(names!==signalNames){const prior=selector.value;for(const option of [...selector.options])if(option.value.startsWith("internal:"))option.remove();signals.forEach((s,i)=>{const o=document.createElement("option");o.value="internal:"+i;o.textContent=s.name;selector.append(o);});if(![...selector.options].some(o=>o.value===prior))selector.value="leds:0";signalNames=names;}previousSignals=signals;}draw();}};
}
