`timescale 1ns/1ps
module logic_gates_tb;
reg [7:0] sw=0; wire [7:0] led; logic_gates dut(sw,led); integer i;
initial begin $dumpfile("wave.vcd"); $dumpvars(0,logic_gates_tb);
for(i=0;i<4;i=i+1) begin sw=i; #10;
if(led!=={2'b00,~sw[0],sw[0]^sw[1],sw[0]|sw[1],sw[0]&sw[1],sw[1],sw[0]}) $fatal(1,"gates");
end $finish; end
endmodule
