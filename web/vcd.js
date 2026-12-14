import {PORTS,unknown} from "./trace.js";
// Bounded digital VCD parser. Each signal stores transitions independently.
export function parseVCD(text,mapping={}){
 if(typeof text!=="string"||text.length>16*1024*1024)throw Error("VCD exceeds size limit");
 if(!mapping||typeof mapping!=="object"||Array.isArray(mapping)||Object.keys(mapping).some(k=>!Object.hasOwn(PORTS,k)))throw Error("Invalid board mapping");
 const tokens=text.match(/\S+/g)||[],scope=[],vars=new Map(),codes=new Map();
 if(tokens.length>2000000)throw Error("VCD token limit exceeded");
 let i=0,scale="",ended=false;
 const section=()=>{const start=i;while(i<tokens.length&&tokens[i]!=="$end")i++;if(i===tokens.length)throw Error("Incomplete VCD header");return tokens.slice(start,i++);};
 while(i<tokens.length){const cmd=tokens[i++],p=section();
  if(cmd==="$scope")scope.push(p[1]);
  else if(cmd==="$upscope")scope.pop();
  else if(cmd==="$timescale")scale=p.join("");
  else if(cmd==="$var"){
   const [kind,widthStr,code,name,range]=p,width=Number(widthStr);
   if(["real","realtime","string"].includes(kind)||!Number.isInteger(width)||width<1||width>256)continue;
   const path=[...scope,name].join(".");
   if(vars.has(path))continue;
   if(vars.size>=2048)throw Error("VCD signal limit exceeded");
   const m=range?.match(/^\[(-?\d+):(-?\d+)\]$/);
   const entry={name:path,width,left:m?Number(m[1]):width-1,right:m?Number(m[2]):0,code,changes:[]};
   vars.set(path,entry);if(!codes.has(code))codes.set(code,[]);codes.get(code).push(entry);
  }else if(cmd==="$enddefinitions"){ended=true;break;}
 }
 if(!ended||!/^(1|10|100)(s|ms|us|ns|ps|fs)$/.test(scale))throw Error("Invalid VCD header or timescale");
 let tick=0n,count=0;const state=unknown(),frames=[],byCode=new Map();
 const val=(s,width)=>{s=s.toLowerCase();if(!/^[01xz]+$/.test(s)||s.length>width)throw Error("Invalid VCD value");return s.padStart(width,/^[xz]/.test(s)?s[0]:"0");};
 for(const [key,spec] of Object.entries(mapping)){
  if(typeof spec==="string"){const entry=vars.get(spec);if(!entry||entry.width!==PORTS[key])throw Error("Wrong width or unknown signal: "+spec);const list=byCode.get(entry.code)||[];list.push({key,entry,bit:null});byCode.set(entry.code,list);}
  else if(Array.isArray(spec)&&spec.length===PORTS[key]){
   spec.forEach((path,bit)=>{if(path===null)return;if(typeof path!=="string")throw Error("Invalid bit mapping");const m=path.match(/^(.*)\[(-?\d+)\]$/),entry=vars.get(path)||vars.get(m?.[1]);if(!entry)throw Error("Unknown signal "+path);const requested=m?Number(m[2]):NaN;const n=vars.has(path)?(entry.width===1?0:-1):requested>=Math.min(entry.left,entry.right)&&requested<=Math.max(entry.left,entry.right)?Math.abs(requested-entry.left):-1;if(n<0||n>=entry.width)throw Error("Invalid bit "+path);const list=byCode.get(entry.code)||[];list.push({key,entry,bit,n});byCode.set(entry.code,list);});
  }else throw Error("Invalid mapping for "+key);
 }
 function flush(){if(frames.length===0||Object.keys(PORTS).some(k=>frames.at(-1).signals[k]!==state[k])){if(frames.length>=20000)throw Error("Board frame limit exceeded");frames.push({tick:String(tick),signals:{...state}});}}
 while(i<tokens.length){const t=tokens[i++];if(t.startsWith("#")){const next=BigInt(t.slice(1));if(next<tick)throw Error("Invalid VCD timestamp");if(next!==tick){flush();tick=next;}continue;}
  if(["$dumpvars","$dumpall","$dumpon","$dumpoff","$end"].includes(t))continue;
  if(t.startsWith("$")){section();continue;}
  let code,value;
  if(/^[bBrRsS]/.test(t)){code=tokens[i++];if(!/^[bB]/.test(t))continue;value=t.slice(1);}
  else if(/^[01xXzZ]/.test(t)){code=t.slice(1);value=t[0];}
  else continue;
  for(const entry of codes.get(code)||[]){const v=val(value,entry.width),last=entry.changes.at(-1);if(last?.[0]===String(tick))last[1]=v;else if(last?.[1]!==v){if(++count>300000)throw Error("VCD transition limit exceeded");entry.changes.push([String(tick),v]);}}
  for(const m of byCode.get(code)||[]){const v=val(value,m.entry.width);if(m.bit===null)state[m.key]=v;else{const arr=state[m.key].split("");arr[arr.length-1-m.bit]=v[m.n];state[m.key]=arr.join("");}}
 }
 flush();const signals=[...vars.values()].map(({name,width,changes})=>({name,width,changes}));
 return {trace:{version:1,board:"nexys2",timescale:scale,endTick:String(tick),mapping,frames},signals};
}
export function valueAt(signal,tick){let lo=0,hi=signal.changes.length;while(lo<hi){const m=(lo+hi)>>1;if(BigInt(signal.changes[m][0])<=BigInt(tick))lo=m+1;else hi=m;}return lo?signal.changes[lo-1][1]:"x".repeat(signal.width);}
