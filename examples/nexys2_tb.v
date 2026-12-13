`timescale 1ns/1ps
module nexys2_tb;
  reg [7:0] sw = 0;
  reg [3:0] btn = 0;
  reg clk = 0;
  wire [7:0] led, seg;
  wire [3:0] an;
  nexys2_demo dut(sw, btn, clk, led, seg, an);
  always #10 clk = ~clk;
  initial begin
    $dumpfile("wave.vcd");
    $dumpvars(0, nexys2_tb);
    #20 sw = 8'h01;
    #20 sw = 8'h02;
    #20 btn = 1;
    #20 sw = 8'h03;
    #20;
    if (led !== 8'hfc || seg !== 8'hb0 || an !== 4'he)
      $fatal(1, "Board output mismatch");
    $finish;
  end
endmodule
