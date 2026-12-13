"""Local trusted-source RTL simulation using Icarus Verilog."""
import argparse
from pathlib import Path
import re
import shutil
import subprocess
import sys

GENERATIONS = ("1995", "2001", "2005", "2005-sv", "2009", "2012")

def simulate(sources, top, output, generation="2012", timeout=30):
    if generation not in GENERATIONS:
        raise ValueError("Unsupported language generation")
    if not re.fullmatch(r"[A-Za-z_][A-Za-z0-9_$]*", top):
        raise ValueError("Use a simple, valid top-level module name")
    if not 0 < timeout <= 120:
        raise ValueError("Timeout must be between 1 and 120 seconds")
    sources = [Path(p).resolve(strict=True) for p in sources]
    if not sources or any(not p.is_file() for p in sources):
        raise ValueError("Provide one or more source files")
    compiler, runtime = shutil.which("iverilog"), shutil.which("vvp")
    if not compiler or not runtime:
        raise RuntimeError("Install Icarus Verilog (iverilog and vvp)")
    output = Path(output).resolve()
    output.mkdir(parents=True, exist_ok=False)
    binary = output / "simulation.vvp"
    includes = sorted({str(p.parent) for p in sources})
    cmd = [compiler, "-g" + generation, "-s", top, "-o", str(binary)]
    for directory in includes:
        cmd.extend(["-I", directory])
    cmd.extend(str(p) for p in sources)
    subprocess.run(cmd, cwd=output, timeout=timeout, check=True)
    subprocess.run([runtime, "-n", str(binary)], cwd=output, timeout=timeout, check=True)
    return output

def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("sources", nargs="+")
    parser.add_argument("--top", required=True)
    parser.add_argument("--output", required=True)
    parser.add_argument("--generation", choices=GENERATIONS, default="2012")
    parser.add_argument("--timeout", type=int, default=30)
    args = parser.parse_args()
    try:
        simulate(args.sources, args.top, args.output, args.generation, args.timeout)
    except (OSError, ValueError, RuntimeError, subprocess.SubprocessError) as exc:
        print(f"BoardRun: {exc}", file=sys.stderr)
        return 1
    return 0

if __name__ == "__main__":
    sys.exit(main())
