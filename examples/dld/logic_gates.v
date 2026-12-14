module logic_gates(input [7:0] sw, output [7:0] led);
assign led={2'b00,~sw[0],sw[0]^sw[1],sw[0]|sw[1],sw[0]&sw[1],sw[1],sw[0]};
endmodule
