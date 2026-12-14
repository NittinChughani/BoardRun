`timescale 1ns/1ps
module logic_gates_tb;
reg [7:0] sw=0; wire [7:0] led; logic_gates dut(sw,led); integer i;
initial begin $dumpfile("wave.vcd"); $dumpvars(0,logic_gates_tb);
for(i=0;i<4;i=i+1) begin sw=i; #10;
case(i)
0:if(led!==8'h20) $fatal(1,"gates 00");
1:if(led!==8'h19) $fatal(1,"gates 01");
2:if(led!==8'h3a) $fatal(1,"gates 10");
3:if(led!==8'h0f) $fatal(1,"gates 11");
endcase
end $finish; end
endmodule
