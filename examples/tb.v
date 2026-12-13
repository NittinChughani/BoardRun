`timescale 1ns/1ps
module tb;
  reg [3:0] a, b;
  wire [3:0] y1, y2, y3, count;
  reg clk = 0, reset = 1;
  integer i, j;
  behavioral u1(a,b,y1);
  dataflow u2(a,b,y2);
  structural u3(a,b,y3);
  counter u4(clk,reset,count);
  initial begin
    $dumpfile("wave.vcd");
    $dumpvars(0,tb);
    for (i=0;i<16;i=i+1) begin
      for (j=0;j<16;j=j+1) begin
        a=i; b=j; #1;
        if (y1 !== (a ^ b) || y2 !== y1 || y3 !== y1)
          $fatal(1,"Model mismatch");
      end
    end
    #1 clk=1; #1 clk=0;
    if (count !== 0) $fatal(1,"Reset failed");
    reset=0;
    repeat (3) begin #5 clk=1; #5 clk=0; end
    if (count !== 3) $fatal(1,"Counter failed");
    $display("PASS: 256 vectors, three modeling styles, sequential counter");
    $finish;
  end
endmodule
