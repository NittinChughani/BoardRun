export const DLD_EXAMPLES=[
  {
    "key": "gates",
    "name": "Logic gates",
    "top": "logic_gates",
    "map": {
      "switches": "sw",
      "leds": "led"
    },
    "tip": "SW0/SW1 drive AND, OR, XOR and NOT outputs.",
    "files": [
      {
        "name": "logic_gates.v",
        "content": "module logic_gates(input [7:0] sw, output [7:0] led);\nassign led={2'b00,~sw[0],sw[0]^sw[1],sw[0]|sw[1],sw[0]&sw[1],sw[1],sw[0]};\nendmodule\n"
      },
      {
        "name": "logic_gates_tb.v",
        "content": "`timescale 1ns/1ps\nmodule logic_gates_tb;\nreg [7:0] sw=0; wire [7:0] led; logic_gates dut(sw,led); integer i;\ninitial begin $dumpfile(\"wave.vcd\"); $dumpvars(0,logic_gates_tb);\nfor(i=0;i<4;i=i+1) begin sw=i; #10;\ncase(i)\n0:if(led!==8'h20) $fatal(1,\"gates 00\");\n1:if(led!==8'h19) $fatal(1,\"gates 01\");\n2:if(led!==8'h3a) $fatal(1,\"gates 10\");\n3:if(led!==8'h0f) $fatal(1,\"gates 11\");\nendcase\nend $finish; end\nendmodule\n"
      }
    ],
    "tb": "logic_gates_tb",
    "trace": {
      "switches": "logic_gates_tb.sw",
      "leds": "logic_gates_tb.led"
    }
  },
  {
    "key": "adder",
    "name": "4-bit adder",
    "top": "binary_adder",
    "map": {
      "switches": "sw",
      "leds": "led"
    },
    "tip": "Two four-bit switch values are added; LD4 shows carry.",
    "files": [
      {
        "name": "binary_adder.v",
        "content": "module binary_adder(input [7:0] sw, output [7:0] led);\nwire [4:0] sum={1'b0,sw[3:0]}+{1'b0,sw[7:4]};\nassign led={3'b000,sum};\nendmodule\n"
      },
      {
        "name": "binary_adder_tb.v",
        "content": "`timescale 1ns/1ps\nmodule binary_adder_tb;\nreg [7:0] sw=0; wire [7:0] led; binary_adder dut(sw,led); integer i;\ninitial begin $dumpfile(\"wave.vcd\"); $dumpvars(0,binary_adder_tb);\nfor(i=0;i<256;i=i+1) begin sw=i; #1;\nif(led!==( (i%16)+(i/16) )) $fatal(1,\"adder\"); end $finish; end\nendmodule\n"
      }
    ],
    "tb": "binary_adder_tb",
    "trace": {
      "switches": "binary_adder_tb.sw",
      "leds": "binary_adder_tb.led"
    }
  },
  {
    "key": "mux",
    "name": "4-to-1 multiplexer",
    "top": "mux4",
    "map": {
      "switches": "sw",
      "leds": "led"
    },
    "tip": "SW5–SW4 select one of SW3–SW0.",
    "files": [
      {
        "name": "mux4.v",
        "content": "module mux4(input [7:0] sw, output [7:0] led);\nwire selected=sw[sw[5:4]];\nassign led={7'b0,selected};\nendmodule\n"
      },
      {
        "name": "mux4_tb.v",
        "content": "`timescale 1ns/1ps\nmodule mux4_tb;\nreg [7:0] sw=0; wire [7:0] led; mux4 dut(sw,led); integer i;\ninitial begin $dumpfile(\"wave.vcd\"); $dumpvars(0,mux4_tb);\nfor(i=0;i<64;i=i+1) begin sw=i; #1;\nif(led[0]!==sw[(i/16)]) $fatal(1,\"mux\"); end $finish; end\nendmodule\n"
      }
    ],
    "tb": "mux4_tb",
    "trace": {
      "switches": "mux4_tb.sw",
      "leds": "mux4_tb.led"
    }
  },
  {
    "key": "shift",
    "name": "Shift register",
    "top": "shift_register",
    "map": {
      "clock": "clk",
      "switches": "sw",
      "buttons": "btn",
      "leds": "led"
    },
    "tip": "BTN0 resets. SW0 is serial input; Step clock shifts.",
    "files": [
      {
        "name": "shift_register.v",
        "content": "module shift_register(input clk,input [7:0] sw,input [3:0] btn,output reg [7:0] led);\nalways @(posedge clk or posedge btn[0]) begin\nif(btn[0]) led<=0; else led<={led[6:0],sw[0]};\nend\nendmodule\n"
      },
      {
        "name": "shift_register_tb.v",
        "content": "`timescale 1ns/1ps\nmodule shift_register_tb;\nreg clk=0; reg [7:0] sw=1; reg [3:0] btn=0; wire [7:0] led;\nshift_register dut(clk,sw,btn,led);\ntask pulse; begin #5 clk=1; #5 clk=0; end endtask\ninitial begin $dumpfile(\"wave.vcd\"); $dumpvars(0,shift_register_tb);\n#1 btn=1; #1 btn=0; repeat(3) pulse;\nif(led!==8'h07) $fatal(1,\"shift\"); sw=0; pulse;\nif(led!==8'h0e) $fatal(1,\"shift zero\"); $finish; end\nendmodule\n"
      }
    ],
    "tb": "shift_register_tb",
    "trace": {
      "clock": "shift_register_tb.clk",
      "switches": "shift_register_tb.sw",
      "buttons": "shift_register_tb.btn",
      "leds": "shift_register_tb.led"
    }
  },
  {
    "key": "fsm",
    "name": "101 sequence detector",
    "top": "sequence_detector",
    "map": {
      "clock": "clk",
      "switches": "sw",
      "buttons": "btn",
      "leds": "led"
    },
    "tip": "Reset BTN0, enter 1,0,1 on SW0 with one clock each; LD0 pulses.",
    "files": [
      {
        "name": "sequence_detector.v",
        "content": "module sequence_detector(input clk,input [7:0] sw,input [3:0] btn,output [7:0] led);\nreg [1:0] state; reg match;\nalways @(posedge clk or posedge btn[0]) begin\nif(btn[0]) begin state<=0; match<=0; end else begin\nmatch<=0;\ncase(state)\n0: state<=sw[0]?1:0;\n1: state<=sw[0]?1:2;\n2: begin match<=sw[0]; state<=sw[0]?1:0; end\ndefault: state<=0;\nendcase\nend end\nassign led={5'b0,state,match};\nendmodule\n"
      },
      {
        "name": "sequence_detector_tb.v",
        "content": "`timescale 1ns/1ps\nmodule sequence_detector_tb;\nreg clk=0; reg [7:0] sw=0; reg [3:0] btn=0; wire [7:0] led;\nsequence_detector dut(clk,sw,btn,led);\ntask pulse; begin #5 clk=1; #5 clk=0; end endtask\ninitial begin $dumpfile(\"wave.vcd\"); $dumpvars(0,sequence_detector_tb);\n#1 btn=1; #1 btn=0; sw=1; pulse; sw=0; pulse; sw=1; pulse;\nif(led[0]!==1'b1) $fatal(1,\"sequence\"); sw=0; pulse;\nif(led[0]!==1'b0) $fatal(1,\"pulse\"); $finish; end\nendmodule\n"
      }
    ],
    "tb": "sequence_detector_tb",
    "trace": {
      "clock": "sequence_detector_tb.clk",
      "switches": "sequence_detector_tb.sw",
      "buttons": "sequence_detector_tb.btn",
      "leds": "sequence_detector_tb.led"
    }
  },
  {
    "key": "bcd",
    "name": "BCD display",
    "top": "bcd_display",
    "map": {
      "switches": "sw",
      "leds": "led",
      "segments": "seg",
      "anodes": "an"
    },
    "tip": "SW3–SW0 displays decimal 0–9. Values 10–15 blank the digit.",
    "files": [
      {
        "name": "bcd_display.v",
        "content": "module bcd_display(input [7:0] sw,output [7:0] led,output [7:0] seg,output [3:0] an);\nassign led=sw; assign an=4'b1110; assign seg=decode(sw[3:0]);\nfunction [7:0] decode; input [3:0] n; begin\ncase(n)\n0:decode=8'hc0;1:decode=8'hf9;2:decode=8'ha4;3:decode=8'hb0;4:decode=8'h99;\n5:decode=8'h92;6:decode=8'h82;7:decode=8'hf8;8:decode=8'h80;9:decode=8'h90;\ndefault:decode=8'hff; endcase end endfunction\nendmodule\n"
      },
      {
        "name": "bcd_display_tb.v",
        "content": "`timescale 1ns/1ps\nmodule bcd_display_tb;\nreg [7:0] sw=0; wire [7:0] led,seg; wire [3:0] an;\nbcd_display dut(sw,led,seg,an);\ninitial begin $dumpfile(\"wave.vcd\"); $dumpvars(0,bcd_display_tb);\n#1; if(seg!==8'hc0) $fatal(1,\"BCD 0\"); sw=3; #1;\nif(seg!==8'hb0 || an!==4'he) $fatal(1,\"BCD 3\");\nsw=10; #1; if(seg!==8'hff) $fatal(1,\"invalid BCD\"); $finish; end\nendmodule\n"
      }
    ],
    "tb": "bcd_display_tb",
    "trace": {
      "switches": "bcd_display_tb.sw",
      "leds": "bcd_display_tb.led",
      "segments": "bcd_display_tb.seg",
      "anodes": "bcd_display_tb.an"
    }
  },
  {
    "key": "counter",
    "name": "Counter",
    "top": "counter",
    "tb": "counter_tb",
    "tip": "BTN0 resets, SW0 enables counting.",
    "files": [
      {
        "name": "counter_display.v",
        "content": "module counter(\n    input clk,\n    input [7:0] sw,\n    input [3:0] btn,\n    output reg [3:0] count,\n    output [7:0] led,\n    output reg [7:0] seg,\n    output [3:0] an\n);\n    always @(posedge clk or posedge btn[0]) begin\n        if (btn[0])\n            count <= 4'b0000;\n        else if (sw[0])\n            count <= count + 1'b1;\n    end\n    assign led = {4'b0000, count};\n    assign an = 4'b1110;\n    always @(*) begin\n        case (count)\n            4'h0: seg = 8'hC0;\n            4'h1: seg = 8'hF9;\n            4'h2: seg = 8'hA4;\n            4'h3: seg = 8'hB0;\n            4'h4: seg = 8'h99;\n            4'h5: seg = 8'h92;\n            4'h6: seg = 8'h82;\n            4'h7: seg = 8'hF8;\n            4'h8: seg = 8'h80;\n            4'h9: seg = 8'h90;\n            4'hA: seg = 8'h88;\n            4'hB: seg = 8'h83;\n            4'hC: seg = 8'hC6;\n            4'hD: seg = 8'hA1;\n            4'hE: seg = 8'h86;\n            4'hF: seg = 8'h8E;\n            default: seg = 8'hFF;\n        endcase\n    end\nendmodule\n"
      },
      {
        "name": "counter_display_tb.v",
        "content": "`timescale 1ns/1ps\nmodule counter_tb;\n    reg clk = 0;\n    reg [7:0] sw = 0;\n    reg [3:0] btn = 1;\n    wire [3:0] count;\n    wire [7:0] led, seg;\n    wire [3:0] an;\n    counter dut(clk, sw, btn, count, led, seg, an);\n    always #10 clk = ~clk;\n    initial begin\n        $dumpfile(\"wave.vcd\");\n        $dumpvars(0, counter_tb);\n        $monitor(\"Count = %h\", count);\n        #20 btn = 0;\n        sw = 1;\n        #340;\n        $finish;\n    end\nendmodule\n"
      }
    ],
    "map": {
      "switches": "sw",
      "buttons": "btn",
      "clock": "clk",
      "leds": "led",
      "segments": "seg",
      "anodes": "an"
    },
    "trace": {
      "switches": "counter_tb.sw",
      "buttons": "counter_tb.btn",
      "clock": "counter_tb.clk",
      "leds": "counter_tb.led",
      "segments": "counter_tb.seg",
      "anodes": "counter_tb.an"
    }
  },
  {
    "key": "updown",
    "name": "Up/down counter",
    "top": "up_down_counter",
    "tb": "up_down_counter_tb",
    "tip": "BTN0 resets, SW0 selects direction.",
    "files": [
      {
        "name": "up_down_counter.v",
        "content": "module up_down_counter(\n    input clk,\n    input [7:0] sw,\n    input [3:0] btn,\n    output [7:0] led,\n    output [7:0] seg,\n    output [3:0] an\n);\n    reg [3:0] count;\n\n    always @(posedge clk or posedge btn[0]) begin\n        if (btn[0])\n            count <= 4'd0;\n        else if (sw[0])\n            count <= count - 4'd1;\n        else\n            count <= count + 4'd1;\n    end\n\n    assign led = {4'b0000, count};\n    assign an = 4'b1110;\n    assign seg = decode(count);\n\n    function [7:0] decode;\n        input [3:0] n;\n        begin\n            case (n)\n                4'h0: decode = 8'hC0;\n                4'h1: decode = 8'hF9;\n                4'h2: decode = 8'hA4;\n                4'h3: decode = 8'hB0;\n                4'h4: decode = 8'h99;\n                4'h5: decode = 8'h92;\n                4'h6: decode = 8'h82;\n                4'h7: decode = 8'hF8;\n                4'h8: decode = 8'h80;\n                4'h9: decode = 8'h90;\n                4'hA: decode = 8'h88;\n                4'hB: decode = 8'h83;\n                4'hC: decode = 8'hC6;\n                4'hD: decode = 8'hA1;\n                4'hE: decode = 8'h86;\n                4'hF: decode = 8'h8E;\n                default: decode = 8'hFF;\n            endcase\n        end\n    endfunction\nendmodule\n"
      },
      {
        "name": "up_down_counter_tb.v",
        "content": "`timescale 1ns/1ps\nmodule up_down_counter_tb;\n    reg clk = 0;\n    reg [7:0] sw = 0;\n    reg [3:0] btn = 0;\n    wire [7:0] led, seg;\n    wire [3:0] an;\n\n    up_down_counter dut(clk, sw, btn, led, seg, an);\n\n    task pulse;\n        begin\n            #10 clk = 1;\n            #10 clk = 0;\n        end\n    endtask\n\n    initial begin\n        $dumpfile(\"wave.vcd\");\n        $dumpvars(0, up_down_counter_tb);\n\n        #1 btn[0] = 1;\n        #1 btn[0] = 0;\n        #1;\n        if (led !== 8'd0 || seg !== 8'hC0)\n            $fatal(1, \"Reset failed\");\n\n        repeat (3) pulse;\n        if (led !== 8'd3 || seg !== 8'hB0)\n            $fatal(1, \"Up count failed\");\n\n        sw[0] = 1;\n        #20;\n        if (led !== 8'd3)\n            $fatal(1, \"Direction switch changed count without clock\");\n\n        repeat (2) pulse;\n        if (led !== 8'd1 || seg !== 8'hF9)\n            $fatal(1, \"Down count failed\");\n\n        repeat (2) pulse;\n        if (led !== 8'd15 || seg !== 8'h8E)\n            $fatal(1, \"Down wrap failed\");\n\n        sw[0] = 0;\n        pulse;\n        if (led !== 8'd0)\n            $fatal(1, \"Up wrap failed\");\n\n        $display(\"Up/down counter passed\");\n        $finish;\n    end\nendmodule\n"
      }
    ],
    "map": {
      "switches": "sw",
      "buttons": "btn",
      "clock": "clk",
      "leds": "led",
      "segments": "seg",
      "anodes": "an"
    },
    "trace": {
      "switches": "up_down_counter_tb.sw",
      "buttons": "up_down_counter_tb.btn",
      "clock": "up_down_counter_tb.clk",
      "leds": "up_down_counter_tb.led",
      "segments": "up_down_counter_tb.seg",
      "anodes": "up_down_counter_tb.an"
    }
  },
  {
    "key": "svcounter",
    "name": "SystemVerilog counter",
    "top": "sv_counter",
    "tb": "sv_counter_tb",
    "tip": "BTN0 resets; SW0 enables an always_ff counter.",
    "files": [
      {
        "name": "sv_counter.sv",
        "content": "module sv_counter #(parameter integer WIDTH=8)(\n input logic clk, input logic [3:0] btn, input logic [7:0] sw,\n output logic [WIDTH-1:0] led\n);\nlogic [WIDTH-1:0] next_count;\nalways_comb begin\n next_count=led;\n if(sw[0]) next_count=led+1'b1;\nend\nalways_ff @(posedge clk or posedge btn[0]) begin\n if(btn[0]) led<=0; else led<=next_count;\nend\nendmodule\n"
      },
      {
        "name": "sv_counter_tb.sv",
        "content": "`timescale 1ns/1ps\nmodule sv_counter_tb;\nlogic clk=0;\nlogic [3:0] btn=0;\nlogic [7:0] sw=0;\nwire [7:0] led;\nsv_counter dut(clk,btn,sw,led);\ntask pulse; begin #5 clk=1; #5 clk=0; end endtask\ninitial begin\n $dumpfile(\"wave.vcd\"); $dumpvars(0,sv_counter_tb);\n #1 btn=1; #1 btn=0; sw=1; repeat(3) pulse;\n assert(led==8'd3) else $fatal(1,\"SystemVerilog count\");\n sw=0; pulse; assert(led==8'd3) else $fatal(1,\"enable\");\n $finish;\nend\nendmodule\n"
      }
    ],
    "map": {
      "clock": "clk",
      "buttons": "btn",
      "switches": "sw",
      "leds": "led"
    },
    "trace": {
      "clock": "sv_counter_tb.clk",
      "buttons": "sv_counter_tb.btn",
      "switches": "sv_counter_tb.sw",
      "leds": "sv_counter_tb.led"
    }
  }
];
