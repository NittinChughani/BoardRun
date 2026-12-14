module sequence_detector(input clk,input [7:0] sw,input [3:0] btn,output [7:0] led);
reg [1:0] state; reg match;
always @(posedge clk or posedge btn[0]) begin
if(btn[0]) begin state<=0; match<=0; end else begin
match<=0;
case(state)
0: state<=sw[0]?1:0;
1: state<=sw[0]?1:2;
2: begin match<=sw[0]; state<=sw[0]?1:0; end
default: state<=0;
endcase
end end
assign led={5'b0,state,match};
endmodule
