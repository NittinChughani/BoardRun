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
      default: seg = 8'b11111111;
    endcase
  end
endmodule
