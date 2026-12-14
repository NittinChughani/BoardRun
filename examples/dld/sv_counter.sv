module sv_counter #(parameter integer WIDTH=8)(
 input logic clk, input logic [3:0] btn, input logic [7:0] sw,
 output logic [WIDTH-1:0] led
);
logic [WIDTH-1:0] next_count;
always_comb begin
 next_count=led;
 if(sw[0]) next_count=led+1'b1;
end
always_ff @(posedge clk or posedge btn[0]) begin
 if(btn[0]) led<=0; else led<=next_count;
end
endmodule
