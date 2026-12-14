export const PORTS = {switches:8,buttons:4,leds:8,segments:8,anodes:4,clock:1};
export const unknown = () => Object.fromEntries(Object.entries(PORTS).map(([k,n])=>[k,"x".repeat(n)]));
const tick = x => typeof x === "string" && /^(0|[1-9][0-9]{0,99})$/.test(x);
export function validateTrace(t){
  if(!t || t.version!==1 || t.board!=="nexys2" || !/^(1|10|100)(s|ms|us|ns|ps|fs)$/.test(t.timescale) || !tick(t.endTick) || !Array.isArray(t.frames) || !t.frames.length || t.frames.length>100000) throw Error("Invalid Nexys2 trace");
  let last=-1n;
  for(const f of t.frames){
    if(!f || !tick(f.tick) || BigInt(f.tick)<=last || BigInt(f.tick)>BigInt(t.endTick) || !f.signals) throw Error("Invalid frame timestamp");
    for(const [k,n] of Object.entries(PORTS)){const s=f.signals[k];if(typeof s!=="string" || s.length!==n || /[^01xz]/.test(s)) throw Error("Invalid "+k+" signal");}
    last=BigInt(f.tick);
  }
  if(t.frames[0].tick!=="0") throw Error("Trace must start at tick zero");
  return t;
}
export const bit = (value,i)=>value[value.length-1-i];
export function digitState(signals,digit,segment){
  const a=bit(signals.anodes,digit),s=bit(signals.segments,segment);
  if(a==="1"||s==="1") return "0";
  if(a==="0"&&s==="0") return "1";
  return a==="z"||s==="z"?"z":"x";
}

// Recover a recent repeated one-hot scan from actual trace samples, not switch values.
// Only show a completed rotation within the documented 16 ms refresh window.
// A changed input, unknown signal, simultaneous digit enables or expired scan
// falls back to instantaneous pins. This is a scan preview, not measured brightness.
export function scanPreview(trace,index){
 const frames=trace.frames,current=frames[index],scale=trace.timescale.match(/^(1|10|100)(s|ms|us|ns|ps|fs)$/);
 if(!current||!scale)return null;
 const units={s:1000000000000000n,ms:1000000000000n,us:1000000000n,ns:1000000n,ps:1000n,fs:1n};
 const tickFs=BigInt(scale[1])*units[scale[2]],windowFs=16000000000000n,now=BigInt(current.tick),base=current.signals;
 const seen=new Map();let anchor=-1,previous=-1;
 for(let i=index;i>=Math.max(0,index-8192);i--){
  const f=frames[i],s=f.signals;
  if((now-BigInt(f.tick))*tickFs>windowFs||s.switches!==base.switches||s.buttons!==base.buttons)break;
  if(!/^[01]{4}$/.test(s.anodes))return null;
  const active=[0,1,2,3].filter(d=>bit(s.anodes,d)==="0");
  if(active.length===0){if(i===index&&index>0&&now-BigInt(frames[i-1].tick)>windowFs/tickFs)return null;continue;}
  if(active.length!==1||!/^[01]{8}$/.test(s.segments))return null;
  const d=active[0];
  if(d===previous)continue;
  if(anchor===-1)anchor=d;
  else if(d===anchor&&seen.size>1)return Array.from({length:4},(_,i)=>seen.get(i)||null);
  else if(seen.has(d))return null;
  seen.set(d,s.segments);previous=d;
 }
 return null;
}
