module counter(
    input clk,
    input [7:0] sw,
    input [3:0] btn,
    output reg [3:0] count,
    output [7:0] led,
    output reg [7:0] seg,
    output [3:0] an
);
    always @(posedge clk or posedge btn[0]) begin
        if (btn[0])
            count <= 4'b0000;
        else if (sw[0])
            count <= count + 1'b1;
    end
    assign led = {4'b0000, count};
    assign an = 4'b1110;
    always @(*) begin
        case (count)
            4'h0: seg = 8'hC0;
            4'h1: seg = 8'hF9;
            4'h2: seg = 8'hA4;
            4'h3: seg = 8'hB0;
            4'h4: seg = 8'h99;
            4'h5: seg = 8'h92;
            4'h6: seg = 8'h82;
            4'h7: seg = 8'hF8;
            4'h8: seg = 8'h80;
            4'h9: seg = 8'h90;
            4'hA: seg = 8'h88;
            4'hB: seg = 8'h83;
            4'hC: seg = 8'hC6;
            4'hD: seg = 8'hA1;
            4'hE: seg = 8'h86;
            4'hF: seg = 8'h8E;
            default: seg = 8'hFF;
        endcase
    end
endmodule
