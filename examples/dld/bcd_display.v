module bcd_display(input [7:0] sw,output [7:0] led,output [7:0] seg,output [3:0] an);
assign led=sw; assign an=4'b1110; assign seg=decode(sw[3:0]);
function [7:0] decode; input [3:0] n; begin
case(n)
0:decode=8'hc0;1:decode=8'hf9;2:decode=8'ha4;3:decode=8'hb0;4:decode=8'h99;
5:decode=8'h92;6:decode=8'h82;7:decode=8'hf8;8:decode=8'h80;9:decode=8'h90;
default:decode=8'hff; endcase end endfunction
endmodule
