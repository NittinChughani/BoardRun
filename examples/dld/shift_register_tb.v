`timescale 1ns/1ps
module shift_register_tb;
reg clk=0; reg [7:0] sw=1; reg [3:0] btn=0; wire [7:0] led;
shift_register dut(clk,sw,btn,led);
task pulse; begin #5 clk=1; #5 clk=0; end endtask
initial begin $dumpfile("wave.vcd"); $dumpvars(0,shift_register_tb);
#1 btn=1; #1 btn=0; repeat(3) pulse;
if(led!==8'h07) $fatal(1,"shift"); sw=0; pulse;
if(led!==8'h0e) $fatal(1,"shift zero"); $finish; end
endmodule
