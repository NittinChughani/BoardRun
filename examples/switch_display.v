// Switch-to-hex decoder. No counter, reset or clock required.
module switch_display(
    input [7:0] sw,
    input [3:0] btn,
    input clk,
    output [7:0] led,
    output [7:0] seg,
    output [3:0] an
);
    // Each LED follows its corresponding switch.
    assign led = sw;
    assign an = 4'b1110;

    // BTN0 selects the upper nibble; otherwise show SW3-SW0.
    wire [3:0] digit = btn[0] ? sw[7:4] : sw[3:0];

    // A continuous assignment also evaluates when all inputs start at zero.
    assign seg = decode_hex(digit);

    function [7:0] decode_hex;
        input [3:0] value;
        begin
        case (value)
            4'h0: decode_hex = 8'hC0;
            4'h1: decode_hex = 8'hF9;
            4'h2: decode_hex = 8'hA4;
            4'h3: decode_hex = 8'hB0;
            4'h4: decode_hex = 8'h99;
            4'h5: decode_hex = 8'h92;
            4'h6: decode_hex = 8'h82;
            4'h7: decode_hex = 8'hF8;
            4'h8: decode_hex = 8'h80;
            4'h9: decode_hex = 8'h90;
            4'hA: decode_hex = 8'h88;
            4'hB: decode_hex = 8'h83;
            4'hC: decode_hex = 8'hC6;
            4'hD: decode_hex = 8'hA1;
            4'hE: decode_hex = 8'h86;
            4'hF: decode_hex = 8'h8E;
            default: decode_hex = 8'hFF;
        endcase
        end
    endfunction
endmodule
