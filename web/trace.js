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
