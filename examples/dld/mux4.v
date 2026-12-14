module mux4(input [7:0] sw, output [7:0] led);
wire selected=sw[sw[5:4]];
assign led={7'b0,selected};
endmodule
