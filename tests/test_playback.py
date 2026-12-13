import io
import json
from pathlib import Path
import tempfile
import unittest
from boardrun.playback import playback
from boardrun.simulate import simulate

ROOT = Path(__file__).resolve().parents[1]
VCD = """$timescale 10 ns $end
$scope module tb $end
$var wire 8 ! led [7:0] $end
$scope module dut $end
$var wire 8 ! alias [7:0] $end
$upscope $end
$upscope $end
$enddefinitions $end
#0
$dumpvars
bx !
$end
#2
b1 !
b10 !
#2
b11 !
#3
bz !
#7
"""

class PlaybackTests(unittest.TestCase):
    def test_four_state_alias_and_timestamps(self):
        result = playback(io.StringIO(VCD), {"leds": "tb.dut.alias"})
        self.assertEqual(result["timescale"], "10ns")
        self.assertEqual(result["endTick"], "7")
        self.assertEqual([f["tick"] for f in result["frames"]], ["0", "2", "3"])
        self.assertEqual([f["signals"]["leds"] for f in result["frames"]],
                         ["xxxxxxxx", "00000011", "zzzzzzzz"])
        self.assertEqual(result["frames"][1]["signals"]["buttons"], "xxxx")

    def test_mapping_validation(self):
        for mapping in ({"leds": "missing"}, {"clock": "tb.led"}, {"bad": "tb.led"}, {}):
            with self.subTest(mapping=mapping), self.assertRaises(ValueError):
                playback(io.StringIO(VCD), mapping)

    def test_frame_limit(self):
        with self.assertRaises(ValueError):
            playback(io.StringIO(VCD), {"leds": "tb.led"}, max_frames=1)

    def test_real_nexys2_fixture(self):
        with tempfile.TemporaryDirectory() as temp:
            out = Path(temp) / "simulation"
            simulate([ROOT / "examples/nexys2_demo.v", ROOT / "examples/nexys2_tb.v"],
                     "nexys2_tb", out)
            mapping = json.loads((ROOT / "examples/nexys2_mapping.json").read_text())
            with (out / "wave.vcd").open() as stream:
                result = playback(stream, mapping)
            self.assertEqual(result["timescale"], "1ps")
            self.assertEqual(result["endTick"], "100000")
            frames = result["frames"]
            final = frames[-1]["signals"]
            self.assertEqual(final["switches"], "00000011")
            self.assertEqual(final["buttons"], "0001")
            self.assertEqual(final["leds"], "11111100")
            self.assertEqual(final["segments"], "10110000")
            self.assertEqual(final["anodes"], "1110")
            self.assertEqual({f["signals"]["clock"] for f in frames}, {"0", "1"})
