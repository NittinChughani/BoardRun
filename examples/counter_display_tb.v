`timescale 1ns/1ps
module counter_tb;
    reg clk = 0;
    reg [7:0] sw = 0;
    reg [3:0] btn = 1;
    wire [3:0] count;
    wire [7:0] led, seg;
    wire [3:0] an;
    counter dut(clk, sw, btn, count, led, seg, an);
    always #10 clk = ~clk;
    initial begin
        $dumpfile("wave.vcd");
        $dumpvars(0, counter_tb);
        $monitor("Count = %h", count);
        #20 btn = 0;
        sw = 1;
        #340;
        $finish;
    end
endmodule
