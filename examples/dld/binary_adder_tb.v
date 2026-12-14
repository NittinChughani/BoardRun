`timescale 1ns/1ps
module binary_adder_tb;
reg [7:0] sw=0; wire [7:0] led; binary_adder dut(sw,led); integer i;
initial begin $dumpfile("wave.vcd"); $dumpvars(0,binary_adder_tb);
for(i=0;i<256;i=i+1) begin sw=i; #1;
if(led!==( (i%16)+(i/16) )) $fatal(1,"adder"); end $finish; end
endmodule
