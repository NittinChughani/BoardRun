`timescale 1ns/1ps
module up_down_counter_tb;
    reg clk = 0;
    reg [7:0] sw = 0;
    reg [3:0] btn = 0;
    wire [7:0] led, seg;
    wire [3:0] an;

    up_down_counter dut(clk, sw, btn, led, seg, an);

    task pulse;
        begin
            #10 clk = 1;
            #10 clk = 0;
        end
    endtask

    initial begin
        $dumpfile("wave.vcd");
        $dumpvars(0, up_down_counter_tb);

        #1 btn[0] = 1;
        #1 btn[0] = 0;
        #1;
        if (led !== 8'd0 || seg !== 8'hC0)
            $fatal(1, "Reset failed");

        repeat (3) pulse;
        if (led !== 8'd3 || seg !== 8'hB0)
            $fatal(1, "Up count failed");

        sw[0] = 1;
        #20;
        if (led !== 8'd3)
            $fatal(1, "Direction switch changed count without clock");

        repeat (2) pulse;
        if (led !== 8'd1 || seg !== 8'hF9)
            $fatal(1, "Down count failed");

        repeat (2) pulse;
        if (led !== 8'd15 || seg !== 8'h8E)
            $fatal(1, "Down wrap failed");

        sw[0] = 0;
        pulse;
        if (led !== 8'd0)
            $fatal(1, "Up wrap failed");

        $display("Up/down counter passed");
        $finish;
    end
endmodule
