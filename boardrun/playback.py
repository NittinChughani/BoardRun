"""Export a digital VCD trace as timestamped Nexys2 playback frames."""
import argparse
import json
from pathlib import Path
import re

PORTS = {"switches": 8, "buttons": 4, "leds": 8, "segments": 8, "anodes": 4, "clock": 1}
DIGITAL = {"wire", "reg", "logic", "bit", "integer", "parameter", "tri", "tri0", "tri1", "wand", "wor", "supply0", "supply1", "time", "event"}


def tokens(stream):
    for line in stream:
        yield from line.split()


def directive(items):
    result = []
    for item in items:
        if item == "$end":
            return result
        result.append(item)
    raise ValueError("Unterminated VCD directive")


def normalize(value, width):
    value = value.lower()
    if not value or any(c not in "01xz" for c in value) or len(value) > width:
        raise ValueError("Invalid digital value")
    return value.rjust(width, value[0] if value[0] in "xz" else "0")


def playback(stream, mapping, max_frames=100000):
    if not isinstance(mapping, dict) or not mapping or set(mapping) - PORTS.keys():
        raise ValueError("Use a nonempty mapping with supported board port names")
    if max_frames < 1:
        raise ValueError("max_frames must be positive")
    items = iter(tokens(stream))
    scopes, signals = [], {}
    timescale = None
    for item in items:
        if not item.startswith("$"):
            raise ValueError("Invalid VCD header")
        parts = directive(items)
        if item == "$scope":
            if len(parts) != 2:
                raise ValueError("Invalid scope")
            scopes.append(parts[1])
        elif item == "$upscope":
            if not scopes:
                raise ValueError("Invalid scope hierarchy")
            scopes.pop()
        elif item == "$timescale":
            timescale = "".join(parts)
        elif item == "$var":
            if len(parts) < 4:
                raise ValueError("Invalid signal declaration")
            kind, width, code, name = parts[:4]
            path = ".".join(scopes + [name])
            if path in signals:
                raise ValueError(f"Ambiguous signal: {path}")
            signals[path] = (kind, int(width), code)
        elif item == "$enddefinitions":
            break
    else:
        raise ValueError("Missing VCD enddefinitions")
    if not timescale or not re.fullmatch(r"(1|10|100)(s|ms|us|ns|ps|fs)", timescale):
        raise ValueError("Missing or invalid VCD timescale")
    by_code = {}
    for port, path in mapping.items():
        if not isinstance(path, str) or path not in signals:
            raise ValueError(f"Unknown signal for {port}: {path}")
        kind, width, code = signals[path]
        if kind not in DIGITAL or width != PORTS[port]:
            raise ValueError(f"{port} requires a {PORTS[port]}-bit digital signal")
        by_code.setdefault(code, []).append(port)

    state = {port: "x" * width for port, width in PORTS.items()}
    frames = []
    time = 0
    last = None

    def flush():
        nonlocal last
        if last != state:
            if len(frames) >= max_frames:
                raise ValueError("Playback frame limit exceeded")
            frames.append({"tick": str(time), "signals": dict(state)})
            last = dict(state)

    for item in items:
        if item.startswith("#"):
            new_time = int(item[1:])
            if new_time < time:
                raise ValueError("VCD timestamps must be nondecreasing")
            if new_time != time:
                flush()
                time = new_time
        elif item in ("$dumpvars", "$dumpall", "$dumpon", "$dumpoff", "$end"):
            continue
        elif item.startswith("$"):
            directive(items)
        elif item[0].lower() in "brs":
            code = next(items, None)
            if code is None:
                raise ValueError("Missing VCD identifier")
            if code in by_code:
                if item[0].lower() != "b":
                    raise ValueError("Non-digital board value")
                for port in by_code[code]:
                    state[port] = normalize(item[1:], PORTS[port])
        elif item[0].lower() in "01xz":
            for port in by_code.get(item[1:], []):
                state[port] = normalize(item[0], PORTS[port])
        else:
            raise ValueError(f"Unsupported VCD record: {item[:40]}")
    flush()
    return {"version": 1, "board": "nexys2", "timescale": timescale,
            "endTick": str(time), "mapping": mapping, "frames": frames}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("vcd", type=Path)
    parser.add_argument("--mapping", type=Path, required=True)
    parser.add_argument("--output", type=Path, required=True)
    args = parser.parse_args()
    try:
        mapping = json.loads(args.mapping.read_text(encoding="utf-8"))
        with args.vcd.open(encoding="utf-8") as stream:
            result = playback(stream, mapping)
        with args.output.open("x", encoding="utf-8") as output:
            json.dump(result, output, separators=(",", ":"))
            output.write("\n")
    except (OSError, ValueError) as exc:
        parser.exit(1, f"BoardRun: {exc}\n")


if __name__ == "__main__":
    main()
