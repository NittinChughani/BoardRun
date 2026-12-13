import pathlib
import shutil
import subprocess
import tempfile
import unittest
from boardrun.simulate import simulate

ROOT = pathlib.Path(__file__).resolve().parents[1]

class SimulationTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        if not shutil.which("iverilog") or not shutil.which("vvp"):
            raise RuntimeError("Icarus Verilog is required for these tests")

    def test_models_and_testbench(self):
        with tempfile.TemporaryDirectory() as d:
            output = pathlib.Path(d) / "out"
            simulate([ROOT / "examples/design.v", ROOT / "examples/tb.v"], "tb", output)
            self.assertTrue((output / "wave.vcd").stat().st_size > 0)

    def test_switch_display_all_combinations(self):
        with tempfile.TemporaryDirectory() as d:
            output = pathlib.Path(d) / "out"
            simulate([ROOT / "examples/switch_display.v", ROOT / "examples/switch_display_tb.v"], "switch_display_tb", output)
            self.assertTrue((output / "wave.vcd").stat().st_size > 0)

    def test_invalid_source_fails(self):
        with tempfile.TemporaryDirectory() as d:
            source = pathlib.Path(d) / "broken.v"
            source.write_text("module tb; invalid syntax endmodule")
            with self.assertRaises(subprocess.CalledProcessError):
                simulate([source], "tb", pathlib.Path(d) / "out")

    def test_failing_testbench_fails(self):
        with tempfile.TemporaryDirectory() as d:
            source = pathlib.Path(d) / "tb.v"
            source.write_text('module tb; initial $fatal(1,"expected failure"); endmodule')
            with self.assertRaises(subprocess.CalledProcessError):
                simulate([source], "tb", pathlib.Path(d) / "out")

    def test_existing_output_rejected(self):
        with tempfile.TemporaryDirectory() as d:
            with self.assertRaises(FileExistsError):
                simulate([ROOT / "examples/design.v"], "counter", d)

if __name__ == "__main__":
    unittest.main()
