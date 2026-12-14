// Conservative HDL port discovery; Icarus elaboration is authoritative.
// Accept literal numeric parameters and simple +/- offsets, never evaluate HDL.
const ID="[A-Za-z_][A-Za-z0-9_$]*";
const DECL=new RegExp("^(?:(input|output|inout)\\s+)?(?:(?:wire|reg|logic|signed|unsigned|tri)\\s+)*(?:\\[\\s*([^\\]:]+)\\s*:\\s*([^\\]]+)\\]\\s*)?("+ID+")$");
const strip=s=>s.replace(/\/\*[\s\S]*?\*\/|\/\/[^\n]*|"(?:\\.|[^"\\])*"/g," ");
function integer(s,params){
 const m=s.trim().match(/^(\d+|[A-Za-z_][A-Za-z0-9_$]*)(?:\s*([+-])\s*(\d+))?$/);
 if(!m)return null;const a=/^\d+$/.test(m[1])?Number(m[1]):params.get(m[1]);
 if(!Number.isSafeInteger(a))return null;const n=a+(m[2]==="-"?-1:1)*Number(m[3]||0);
 return Number.isSafeInteger(n)&&n>=0&&n<=255?n:null;
}
function parameters(header,body){
 const params=new Map();
 for(const s of [header,...[...body.matchAll(/\b(?:parameter|localparam)\s+([^;]+);/g)].map(m=>m[1])]){
  for(const item of s.split(",")){const m=item.trim().match(/^(?:(?:parameter|localparam|integer|int|unsigned|signed)\s+)*([A-Za-z_][A-Za-z0-9_$]*)\s*=\s*(.+)$/);if(m){const v=integer(m[2],params);if(v!==null)params.set(m[1],v);}}
 }
 return params;
}
export function declaredDesigns(files){
 const designs=[];
 for(const f of files){
  if(!/\.(v|sv)$/i.test(f.name))continue;
  for(const m of strip(f.content).matchAll(/\bmodule\s+([A-Za-z_][A-Za-z0-9_$]*)\s*([^;]*);([\s\S]*?)\bendmodule\b/g)){
   let header=m[2].trim(),paramText="";
   if(header.startsWith("#")){const p=header.match(/^#\s*\(([^()]*)\)\s*/);if(!p)continue;paramText=p[1];header=header.slice(p[0].length);}
   if(!header.startsWith("(")||!header.endsWith(")"))continue;
   const parts=header.slice(1,-1).split(",").map(s=>s.trim());
   if(parts.length===1&&!parts[0])continue;
   const params=parameters(paramText,m[3]),ports=new Map();
   function parse(list,filter=null){
    let direction=null,left=0,right=0;
    for(const part of list){
     const d=part.trim().match(DECL);if(!d)return false;
     if(d[1]){direction=d[1];left=right=0;}
     if(d[2]!==undefined){left=integer(d[2],params);right=integer(d[3],params);if(left===null||right===null)return false;}
     if(!direction)return false;
     if(filter&&!filter.has(d[4]))continue;
     if(ports.has(d[4]))return false;
     ports.set(d[4],{direction,width:Math.abs(left-right)+1,left,right});
    }
    return true;
   }
   let valid;
   if(parts.every(p=>new RegExp("^"+ID+"$").test(p))){
    const names=new Set(parts);valid=names.size===parts.length;
    for(const decl of m[3].matchAll(/\b(input|output|inout)\s+([^;]+);/g)){
     // Only module port declarations; ignore unrelated function/task arguments.
     if(!parse((decl[1]+" "+decl[2]).split(","),names)){valid=false;break;}
    }
    valid=valid&&ports.size===names.size;
   }else valid=parse(parts);
   if(valid)designs.push({top:m[1],ports});
  }
 }
 return designs;
}
