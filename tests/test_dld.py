from pathlib import Path
import tempfile
import unittest
from boardrun.simulate import simulate

ROOT = Path(__file__).resolve().parents[1]

class DLDExamples(unittest.TestCase):
    def test_library(self):
        for tb in sorted(p for p in (ROOT / "examples/dld").glob("*_tb.*") if p.suffix in (".v", ".sv")):
            with self.subTest(tb=tb.name), tempfile.TemporaryDirectory() as tmp:
                simulate([tb.with_name(tb.stem[:-3] + tb.suffix), tb], tb.stem,
                         Path(tmp) / "out", generation="2012", timeout=10)
