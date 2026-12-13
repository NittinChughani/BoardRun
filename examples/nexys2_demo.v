// A real RTL circuit, not a JavaScript board simulation.
module nexys2_demo(input [7:0] sw, input [3:0] btn, input clk,
                   output [7:0] led, output reg [7:0] seg, output [3:0] an);
  assign led = btn[0] ? ~sw : sw;
  assign an = 4'b1110;
  always @* begin
    case (sw[3:0])
      0: seg = 8'b11000000;
      1: seg = 8'b11111001;
      2: seg = 8'b10100100;
      3: seg = 8'b10110000;
      4: seg = 8'h99;
      5: seg = 8'h92;
      6: seg = 8'h82;
      7: seg = 8'hF8;
      8: seg = 8'h80;
      9: seg = 8'h90;
      10: seg = 8'h88;
      11: seg = 8'h83;
      12: seg = 8'hC6;
      13: seg = 8'hA1;
      14: seg = 8'h86;
      15: seg = 8'h8E;
      default: seg = 8'b11111111;
    endcase
  end
endmodule
