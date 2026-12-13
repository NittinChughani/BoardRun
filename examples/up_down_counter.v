module up_down_counter(
    input clk,
    input [7:0] sw,
    input [3:0] btn,
    output [7:0] led,
    output [7:0] seg,
    output [3:0] an
);
    reg [3:0] count;

    always @(posedge clk or posedge btn[0]) begin
        if (btn[0])
            count <= 4'd0;
        else if (sw[0])
            count <= count - 4'd1;
        else
            count <= count + 4'd1;
    end

    assign led = {4'b0000, count};
    assign an = 4'b1110;
    assign seg = decode(count);

    function [7:0] decode;
        input [3:0] n;
        begin
            case (n)
                4'h0: decode = 8'hC0;
                4'h1: decode = 8'hF9;
                4'h2: decode = 8'hA4;
                4'h3: decode = 8'hB0;
                4'h4: decode = 8'h99;
                4'h5: decode = 8'h92;
                4'h6: decode = 8'h82;
                4'h7: decode = 8'hF8;
                4'h8: decode = 8'h80;
                4'h9: decode = 8'h90;
                4'hA: decode = 8'h88;
                4'hB: decode = 8'h83;
                4'hC: decode = 8'hC6;
                4'hD: decode = 8'hA1;
                4'hE: decode = 8'h86;
                4'hF: decode = 8'h8E;
                default: decode = 8'hFF;
            endcase
        end
    endfunction
endmodule
