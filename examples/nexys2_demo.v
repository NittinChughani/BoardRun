// A real RTL circuit, not a JavaScript board simulation.
module nexys2_demo(input [7:0] sw, input [3:0] btn, input clk,
                   output [7:0] led, output [7:0] seg, output [3:0] an);
  assign led = btn[0] ? ~sw : sw;
  assign an = 4'b1110;
  // BTN0 selects the high nibble while held; releasing shows the low nibble.
  assign seg = decode_hex(btn[0] ? sw[7:4] : sw[3:0]);
  function [7:0] decode_hex;
    input [3:0] digit;
    begin
    case (digit)
      0: decode_hex = 8'b11000000;
      1: decode_hex = 8'b11111001;
      2: decode_hex = 8'b10100100;
      3: decode_hex = 8'b10110000;
      4: decode_hex = 8'h99;
      5: decode_hex = 8'h92;
      6: decode_hex = 8'h82;
      7: decode_hex = 8'hF8;
      8: decode_hex = 8'h80;
      9: decode_hex = 8'h90;
      10: decode_hex = 8'h88;
      11: decode_hex = 8'h83;
      12: decode_hex = 8'hC6;
      13: decode_hex = 8'hA1;
      14: decode_hex = 8'h86;
      15: decode_hex = 8'h8E;
      default: decode_hex = 8'b11111111;
    endcase
    end
  endfunction
endmodule
