`timescale 1ns/1ps
module bcd_display_tb;
reg [7:0] sw=0; wire [7:0] led,seg; wire [3:0] an;
bcd_display dut(sw,led,seg,an);
initial begin $dumpfile("wave.vcd"); $dumpvars(0,bcd_display_tb);
#1; if(seg!==8'hc0) $fatal(1,"BCD 0"); sw=3; #1;
if(seg!==8'hb0 || an!==4'he) $fatal(1,"BCD 3");
sw=10; #1; if(seg!==8'hff) $fatal(1,"invalid BCD"); $finish; end
endmodule
