import unittest
from pathlib import Path
from boardrun.workspace import run_project

ROOT = Path(__file__).resolve().parents[1]


class WorkspaceTests(unittest.TestCase):
    def project(self):
        return {"files": [{"name": n, "content": (ROOT / "examples" / n).read_text()}
                          for n in ("nexys2_demo.v", "nexys2_tb.v")],
                "top": "nexys2_tb", "generation": "2012",
                "wave": "wave.vcd", "mapping": {"leds": "nexys2_tb.led"}}

    def test_compile_run_and_trace(self):
        result = run_project(self.project())
        self.assertTrue(result["ok"])
        self.assertEqual(result["trace"]["frames"][-1]["signals"]["leds"], "11111100")

    def test_compile_diagnostics(self):
        project = self.project()
        project["files"][0]["content"] = "module broken; invalid syntax endmodule"
        result = run_project(project)
        self.assertFalse(result["ok"])
        self.assertEqual(result["stage"], "compile")
        self.assertIn("syntax", result["compileLog"].lower())

    def test_runtime_failure(self):
        project = self.project()
        project["files"] = [{"name": "test.v", "content": 'module nexys2_tb; initial $fatal(1,"test failure"); endmodule'}]
        result = run_project(project)
        self.assertFalse(result["ok"])
        self.assertEqual(result["stage"], "run")
        self.assertIn("test failure", result["runLog"])

    def test_validation(self):
        project = self.project()
        project["files"][0]["name"] = "../bad.v"
        with self.assertRaises(ValueError):
            run_project(project)
