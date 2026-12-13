"""Bounded, deterministic step simulation for trusted local RTL."""
import re
from pathlib import Path
from tempfile import TemporaryDirectory
from boardrun.simulate import simulate
from boardrun.playback import playback, PORTS

INPUTS = {"switches", "buttons", "clock"}
DEFAULT_PORTS = {"switches": "sw", "buttons": "btn", "clock": "clk",
                 "leds": "led", "segments": "seg", "anodes": "an"}
MAX_STEPS = 128
WRAPPER = "boardrun_live_wrapper"
IDENT = re.compile(r"[A-Za-z_][A-Za-z0-9_$]*\Z")


def make_testbench(top, mapping, steps):
    if not isinstance(top, str) or not IDENT.fullmatch(top) or top == WRAPPER:
        raise ValueError("Invalid top module")
    if not isinstance(mapping, dict) or not mapping or set(mapping) - PORTS.keys():
        raise ValueError("Invalid board mapping")
    if any(not isinstance(v, str) or not IDENT.fullmatch(v) for v in mapping.values()):
        raise ValueError("Use simple Verilog port identifiers")
    if len(set(mapping.values())) != len(mapping):
        raise ValueError("A DUT port cannot be mapped twice")
    if not isinstance(steps, list) or not 1 <= len(steps) <= MAX_STEPS:
        raise ValueError(f"Provide 1 to {MAX_STEPS} input steps")
    lines = ["\x60timescale 1ns/1ps", f"module {WRAPPER};"]
    for key, width in PORTS.items():
        kind = "reg" if key in INPUTS else "wire"
        bits = f"[{width-1}:0] " if width > 1 else ""
        init = f" = {width}'d0" if key in INPUTS else ""
        lines.append(f"  {kind} {bits}{key}{init};")
    connections = ", ".join(f".{name}({key})" for key, name in mapping.items())
    lines.extend([f"  {top} dut({connections});", "  initial begin",
                  '    $dumpfile("wave.vcd");', f"    $dumpvars(1, {WRAPPER});"])
    for step in steps:
        if not isinstance(step, dict) or set(step) != {"switches", "buttons", "cycles"}:
            raise ValueError("Each step needs switches, buttons and cycles")
        for key, limit in (("switches", 255), ("buttons", 15), ("cycles", 64)):
            value = step[key]
            if type(value) is not int or not 0 <= value <= limit:
                raise ValueError(f"Invalid {key}")
        lines.extend([f"    switches = 8'd{step['switches']};",
                      f"    buttons = 4'd{step['buttons']};",
                      (f"    repeat ({step['cycles']}) begin #10 clock = 1; #10 clock = 0; end"
                       if step["cycles"] else "    #20;")])
    lines.extend(["    #1; $finish;", "  end", "endmodule"])
    return "\n".join(lines) + "\n"


def run_steps(sources, top, mapping, steps, generation="2012"):
    code = make_testbench(top, mapping, steps)
    with TemporaryDirectory(prefix="boardrun-") as tmp:
        root = Path(tmp)
        tb = root / "wrapper.v"
        tb.write_text(code, encoding="utf-8")
        out = simulate([*sources, tb], WRAPPER, root / "out", generation=generation, timeout=10)
        trace_mapping = {key: f"{WRAPPER}.{key}" for key in PORTS
                         if key in INPUTS or key in mapping}
        with (out / "wave.vcd").open(encoding="utf-8") as stream:
            return playback(stream, trace_mapping)
