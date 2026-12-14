`timescale 1ns/1ps
module mux4_tb;
reg [7:0] sw=0; wire [7:0] led; mux4 dut(sw,led); integer i;
initial begin $dumpfile("wave.vcd"); $dumpvars(0,mux4_tb);
for(i=0;i<64;i=i+1) begin sw=i; #1;
if(led[0]!==sw[(i/16)]) $fatal(1,"mux"); end $finish; end
endmodule
