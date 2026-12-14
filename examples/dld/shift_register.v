module shift_register(input clk,input [7:0] sw,input [3:0] btn,output reg [7:0] led);
always @(posedge clk or posedge btn[0]) begin
if(btn[0]) led<=0; else led<={led[6:0],sw[0]};
end
endmodule
