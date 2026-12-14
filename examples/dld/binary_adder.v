module binary_adder(input [7:0] sw, output [7:0] led);
wire [4:0] sum={1'b0,sw[3:0]}+{1'b0,sw[7:4]};
assign led={3'b000,sum};
endmodule
