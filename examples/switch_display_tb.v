`timescale 1ns/1ps
module switch_display_tb;
    reg [7:0] sw = 0;
    reg [3:0] btn = 0;
    reg clk = 0;
    wire [7:0] led, seg;
    wire [3:0] an;
    reg [7:0] expected [0:15];
    integer i;
    switch_display dut(sw, btn, clk, led, seg, an);

    initial begin
        $dumpfile("wave.vcd");
        $dumpvars(0, switch_display_tb);
        expected[0] = 8'hC0;
        expected[1] = 8'hF9;
        expected[2] = 8'hA4;
        expected[3] = 8'hB0;
        expected[4] = 8'h99;
        expected[5] = 8'h92;
        expected[6] = 8'h82;
        expected[7] = 8'hF8;
        expected[8] = 8'h80;
        expected[9] = 8'h90;
        expected[10] = 8'h88;
        expected[11] = 8'h83;
        expected[12] = 8'hC6;
        expected[13] = 8'hA1;
        expected[14] = 8'h86;
        expected[15] = 8'h8E;
        // Exhaust every switch combination and both display selections.
        for (i = 0; i < 256; i = i + 1) begin
            sw = i;
            btn = 0;
            #1;
            if (led !== sw || seg !== expected[sw[3:0]] || an !== 4'he)
                $fatal(1, "Lower digit mismatch at %h: led=%h seg=%h an=%h expected=%h", sw, led, seg, an, expected[sw[3:0]]);
            btn = 1;
            #1;
            if (led !== sw || seg !== expected[sw[7:4]] || an !== 4'he)
                $fatal(1, "Upper digit mismatch at %h: led=%h seg=%h an=%h expected=%h", sw, led, seg, an, expected[sw[7:4]]);
        end
        $display("All 256 switch combinations passed.");
        $finish;
    end
endmodule
