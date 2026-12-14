`timescale 1ns/1ps
module sequence_detector_tb;
reg clk=0; reg [7:0] sw=0; reg [3:0] btn=0; wire [7:0] led;
sequence_detector dut(clk,sw,btn,led);
task pulse; begin #5 clk=1; #5 clk=0; end endtask
initial begin $dumpfile("wave.vcd"); $dumpvars(0,sequence_detector_tb);
#1 btn=1; #1 btn=0; sw=1; pulse; sw=0; pulse; sw=1; pulse;
if(led[0]!==1'b1) $fatal(1,"sequence"); sw=0; pulse;
if(led[0]!==1'b0) $fatal(1,"pulse"); $finish; end
endmodule
