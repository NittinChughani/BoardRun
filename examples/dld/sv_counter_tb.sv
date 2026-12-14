`timescale 1ns/1ps
module sv_counter_tb;
logic clk=0;
logic [3:0] btn=0;
logic [7:0] sw=0;
wire [7:0] led;
sv_counter dut(clk,btn,sw,led);
task pulse; begin #5 clk=1; #5 clk=0; end endtask
initial begin
 $dumpfile("wave.vcd"); $dumpvars(0,sv_counter_tb);
 #1 btn=1; #1 btn=0; sw=1; repeat(3) pulse;
 assert(led==8'd3) else $fatal(1,"SystemVerilog count");
 sw=0; pulse; assert(led==8'd3) else $fatal(1,"enable");
 $finish;
end
endmodule
