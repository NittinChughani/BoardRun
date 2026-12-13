import {PORTS} from "./trace.js";
// Nexys2 Rev A, 500K/1200K packages. Different LD4–7 pins are accepted only for the selected variant.
export function parseUCF(text,scope,variant="500"){
 if(!/^[A-Za-z_][A-Za-z0-9_$]*(\.[A-Za-z_][A-Za-z0-9_$]*)*$/.test(scope))throw Error("Enter a hierarchical VCD scope, e.g. tb.dut");
 const pins={switches:["G18","H18","K18","K17","L14","L13","N17","R17"],buttons:["B18","D18","E18","H13"],leds:["J14","J15","K15","K14",...(variant==="1200"?["E16","P16","E4","P4"]:["E17","P15","F4","R4"])],segments:["L18","F18","D17","D16","G14","J17","H14","C17"],anodes:["F17","H17","C18","F15"],clock:["B8"]};
 const index=new Map(Object.entries(pins).flatMap(([key,values])=>values.map((pin,i)=>[pin,[key,i]])));
 const mapping={},seen=new Set();let ignored=0;
 for(const statement of text.replace(/#.*$/gm,"").replace(/\/\/.*$/gm,"").split(";")){
  const m=statement.match(/\bNET\s+"?([A-Za-z_][A-Za-z0-9_$]*(?:[<\[]\d+[>\]])?)"?\s+LOC\s*=\s*"?([A-Za-z]\d+)"?/i);
  if(!m){if(statement.trim())ignored++;continue;}
  const pin=m[2].toUpperCase(),ref=index.get(pin);if(!ref){ignored++;continue;}
  if(seen.has(pin))throw Error("Duplicate pin "+pin);seen.add(pin);
  const [key,bit]=ref;mapping[key]??=Array(PORTS[key]).fill(null);
  mapping[key][bit]=scope+"."+m[1].replace(/<(\d+)>/,"[$1]");
 }
 if(!seen.size)throw Error("No supported Nexys2 NET/LOC assignments");
 return {mapping,matched:seen.size,ignored};
}
