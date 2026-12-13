from pathlib import Path
import tempfile
import unittest
from boardrun.live import DEFAULT_PORTS, make_testbench, run_steps
from boardrun.simulate import simulate

ROOT = Path(__file__).resolve().parents[1]


class LiveTests(unittest.TestCase):
    def test_demo_input(self):
        trace = run_steps([ROOT / "examples/nexys2_demo.v"], "nexys2_demo", DEFAULT_PORTS,
                          [{"switches": 3, "buttons": 1, "cycles": 1}])
        signals = trace["frames"][-1]["signals"]
        self.assertEqual(signals["leds"], "11111100")
        self.assertEqual(signals["segments"], "11000000")

    def test_demo_btn0_selects_digit_without_clock(self):
        trace = run_steps([ROOT / "examples/nexys2_demo.v"], "nexys2_demo", DEFAULT_PORTS,
                          [{"switches": 0x13, "buttons": 0, "cycles": 0},
                           {"switches": 0x13, "buttons": 1, "cycles": 0},
                           {"switches": 0x13, "buttons": 0, "cycles": 0}])
        states = [f["signals"] for f in trace["frames"]]
        self.assertTrue(any(s["buttons"] == "0001" and s["segments"] == "11111001" for s in states))
        self.assertEqual(states[-1]["segments"], "10110000")
        self.assertEqual(states[-1]["anodes"], "1110")

    def test_sequential_state(self):
        with tempfile.TemporaryDirectory() as temp:
            source = Path(temp) / "design.v"
            source.write_text("module counter(input clk, output reg [7:0] led = 0); always @(posedge clk) led <= led + 1; endmodule")
            trace = run_steps([source], "counter", {"clock": "clk", "leds": "led"},
                              [{"switches": 0, "buttons": 0, "cycles": 3},
                               {"switches": 1, "buttons": 0, "cycles": 2}])
            self.assertEqual(trace["frames"][-1]["signals"]["leds"], "00000101")
            self.assertEqual(trace["frames"][-1]["signals"]["segments"], "xxxxxxxx")

    def test_input_changes_do_not_clock_counter(self):
        trace = run_steps([ROOT / "examples/up_down_counter.v"], "up_down_counter", DEFAULT_PORTS,
                          [{"switches": 0, "buttons": 1, "cycles": 0},
                           {"switches": 0, "buttons": 0, "cycles": 0},
                           {"switches": 0, "buttons": 0, "cycles": 3},
                           {"switches": 1, "buttons": 0, "cycles": 0}])
        signals = trace["frames"][-1]["signals"]
        self.assertEqual(signals["leds"], "00000011")
        self.assertEqual(signals["segments"], "10110000")
        trace = run_steps([ROOT / "examples/up_down_counter.v"], "up_down_counter", DEFAULT_PORTS,
                          [{"switches": 0, "buttons": 1, "cycles": 0},
                           {"switches": 0, "buttons": 0, "cycles": 3},
                           {"switches": 1, "buttons": 0, "cycles": 2}])
        self.assertEqual(trace["frames"][-1]["signals"]["leds"], "00000001")

    def test_up_down_counter_testbench(self):
        with tempfile.TemporaryDirectory() as temp:
            simulate([ROOT / "examples/up_down_counter.v", ROOT / "examples/up_down_counter_tb.v"],
                     "up_down_counter_tb", Path(temp) / "out", generation="2012", timeout=10)

    def test_reject_invalid_input(self):
        for value in (256, -1, True, "1;"):
            with self.subTest(value=value), self.assertRaises(ValueError):
                make_testbench("demo", DEFAULT_PORTS, [{"switches": value, "buttons": 0, "cycles": 1}])
        with self.assertRaises(ValueError):
            make_testbench("demo; bad", DEFAULT_PORTS, [{"switches": 0, "buttons": 0, "cycles": 1}])
