module behavioral(input [3:0] a, b, output reg [3:0] y);
  always @* y = a ^ b;
endmodule

module dataflow(input [3:0] a, b, output [3:0] y);
  assign y = a ^ b;
endmodule

module structural(input [3:0] a, b, output [3:0] y);
  genvar i;
  generate for (i = 0; i < 4; i = i + 1) begin : bits
    xor g(y[i], a[i], b[i]);
  end endgenerate
endmodule

module counter(input clk, reset, output reg [3:0] count);
  always @(posedge clk) begin
    if (reset) count <= 0;
    else count <= count + 1'b1;
  end
endmodule
