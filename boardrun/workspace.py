"""Compile and run explicitly trusted editor projects on the local machine."""
import json
from pathlib import Path
import re
import shutil
import subprocess
from tempfile import TemporaryDirectory
from boardrun.simulate import GENERATIONS
from boardrun.playback import playback, PORTS

NAME = re.compile(r"[A-Za-z0-9_][A-Za-z0-9_.-]{0,79}\.(?:v|sv|vh|svh)\Z", re.I)
IDENT = re.compile(r"[A-Za-z_][A-Za-z0-9_$]*\Z")
WAVE = re.compile(r"[A-Za-z0-9_][A-Za-z0-9_.-]{0,79}\.vcd\Z", re.I)


def run_project(data):
    if not isinstance(data, dict) or set(data) != {"files", "top", "generation", "mapping", "wave"}:
        raise ValueError("Expected files, top, generation, mapping and wave")
    files, top, generation, mapping, wave = (data[k] for k in ("files", "top", "generation", "mapping", "wave"))
    if not isinstance(top, str) or not IDENT.fullmatch(top):
        raise ValueError("Invalid top module")
    if generation not in GENERATIONS:
        raise ValueError("Unsupported language generation")
    if not isinstance(wave, str) or not WAVE.fullmatch(wave):
        raise ValueError("Use a simple .vcd filename")
    if not isinstance(mapping, dict) or set(mapping) - PORTS.keys() or any(not isinstance(v, str) for v in mapping.values()):
        raise ValueError("Invalid board signal mapping")
    if not isinstance(files, list) or not 1 <= len(files) <= 24:
        raise ValueError("Provide 1 to 24 files")
    seen = set()
    for entry in files:
        if not isinstance(entry, dict) or set(entry) != {"name", "content"}:
            raise ValueError("Invalid file")
        name, content = entry["name"], entry["content"]
        if not isinstance(name, str) or not NAME.fullmatch(name) or name.lower() in seen:
            raise ValueError("Invalid or duplicate filename")
        if not isinstance(content, str) or len(content.encode("utf-8")) > 65536:
            raise ValueError("File exceeds 64 KiB or is not text")
        seen.add(name.lower())
    if sum(len(f["content"].encode("utf-8")) for f in files) > 262144:
        raise ValueError("Project exceeds 256 KiB")
    compiler, runtime = shutil.which("iverilog"), shutil.which("vvp")
    if not compiler or not runtime:
        raise RuntimeError("Install Icarus Verilog (iverilog and vvp)")
    with TemporaryDirectory(prefix="boardrun-editor-") as temp:
        root = Path(temp)
        src = root / "src"
        src.mkdir()
        sources = []
        for f in files:
            path = src / f["name"]
            path.write_text(f["content"], encoding="utf-8")
            if path.suffix.lower() in (".v", ".sv"):
                sources.append(str(path))
        if not sources:
            raise ValueError("Add at least one .v or .sv source")

        def execute(command, label):
            log = root / (label + ".log")
            code = None
            with log.open("wb") as output:
                try:
                    code = subprocess.run(command, cwd=root, stdout=output,
                                          stderr=subprocess.STDOUT, timeout=10).returncode
                except subprocess.TimeoutExpired:
                    pass
            with log.open("rb") as stream:
                raw = stream.read(65537)
            text = raw[:65536].decode("utf-8", errors="replace").replace(str(src) + str(Path("/")), "").replace(str(root), "<workdir>")
            if len(raw) > 65536:
                text += "\n[Diagnostics truncated]"
            if code is None:
                text += "\n[Execution timed out]"
            return code == 0, text

        binary = root / "simulation.vvp"
        ok, compile_log = execute([compiler, "-g" + generation, "-s", top, "-I", str(src), "-o", str(binary), *sources], "compile")
        result = {"ok": ok, "stage": "compile", "compileLog": compile_log, "runLog": "", "trace": None, "waveNotice": ""}
        if not ok:
            return result
        ok, run_log = execute([runtime, "-n", str(binary)], "run")
        result.update(ok=ok, stage="run", runLog=run_log)
        if not ok:
            return result
        path = root / wave
        if not mapping:
            result["waveNotice"] = "No board mapping selected. Simulation completed without board playback."
        elif not path.is_file():
            result["waveNotice"] = "No VCD found; add $dumpfile and $dumpvars in your testbench."
        elif path.stat().st_size > 16 * 1024 * 1024:
            result["waveNotice"] = "VCD exceeds 16 MiB playback limit."
        else:
            try:
                with path.open(encoding="utf-8") as stream:
                    result["trace"] = playback(stream, mapping, max_frames=20000)
            except (ValueError, OSError) as exc:
                result["waveNotice"] = "Playback unavailable: " + str(exc)
        return result
