// End-to-end executable proof: compile once, keep the same VVP instance and
// scheduler alive across host commands; a large divider must really advance.
import assert from "node:assert/strict";
import {pathToFileURL} from "node:url";
import {resolve} from "node:path";
const root=resolve("build/persistent-engine");
const initIvl=(await import(pathToFileURL(resolve(root,"ivl.js")))).default;
const initVvp=(await import(pathToFileURL(resolve(root,"vvp.js")))).default;
const compiler=await initIvl({print:()=>{},printErr:s=>console.error(s)});
const source=[
 "module session;",
 "reg clk=0; reg direction=0; reg [23:0] count=0;",
 "integer command[0:0]; integer pulses;",
 "always @(posedge clk) if(direction) count<=count-1; else count<=count+1;",
 "initial begin",
 "forever begin",
 "  $display(\"BR_SAMPLE %0d %0d\",count,$time);",
 "  $stop;",
 "  $readmemh(\"/command.hex\",command);",
 "  direction=command[0][24]; pulses=command[0][23:0];",
 "  if(command[0][25]) $finish;",
 "  repeat(pulses) begin #10 clk=1; #10 clk=0; end",
 "  #1;",
 "end end endmodule"
].join("\n");
compiler.FS.writeFile("/design.v",source);
compiler.FS.writeFile("/ivl.conf",["basedir:/","module:system.vpi","generation:2012","generation:no-specify","root:session","out:/sim.vvp","iwidth:32","widthcap:65536","functor:cprop","functor:nodangle","flag:DLL=vvp.tgt"].join("\n")+"\n");
assert.equal(Number(compiler.callMain(["-C/ivl.conf","--","/design.v"])||0),0);
const program=compiler.FS.readFile("/sim.vvp");
let resume=null,waiting=null,last=null,pauses=0;
const nextPause=()=>new Promise(resolve=>{waiting=resolve;});
const runtime=await initVvp({
 print:line=>{const m=line.match(/^BR_SAMPLE (\d+) (\d+)$/);if(m)last={count:Number(m[1]),tick:Number(m[2])};},
 printErr:line=>console.error(line),
 boardrunPause:()=>new Promise(resolve=>{resume=resolve;pauses++;const notify=waiting;waiting=null;notify?.(last);})
});
runtime.FS.writeFile("/sim.vvp",program);
const first=nextPause();
const running=runtime.ccall("boardrun_start","number",[],[],{async:true});
assert.equal((await first).count,0);
async function command(pulses,down=false){
 assert.ok(resume);
 const done=nextPause();
 runtime.FS.writeFile("/command.hex",((down?1<<24:0)|pulses).toString(16).padStart(8,"0")+"\n");
 const release=resume;resume=null;release();
 return done;
}
assert.equal((await command(3)).count,3);
assert.equal((await command(0,true)).count,3);
assert.equal((await command(2,true)).count,1);
assert.equal((await command(1000000)).count,1000001);
assert.equal((await command(1,true)).count,1000000);
assert.equal(pauses,6);
runtime.FS.writeFile("/command.hex","02000000\n");
resume();assert.equal(await running,0);
console.log("Persistent VVP: six pauses, retained RTL state, one million real clock cycles passed");
