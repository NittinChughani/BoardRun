# BoardRun

An open-source-intended virtual FPGA lab for running and verifying existing Verilog designs without a physical board.

## Development status

BoardRun provides real command-line RTL/testbench simulation with Icarus Verilog and timestamped Nexys2 signal playback exported from VCD. A local browser-based 3D board viewer is available for recorded traces. Local stepped RTL input is available for trusted designs. GitHub Pages serves static playback only. The browser also includes an HDL editor and mapped board waveform viewer. Hosted code execution is not implemented yet.

## Run locally (trusted designs)

Install Python 3.10+ and Icarus Verilog (including vvp). From the repository root:

```sh
python -m boardrun.simulate --top tb --output build/demo examples/design.v examples/tb.v
python -m unittest discover -s tests -v
```

The runner creates a new output directory, compiles all supplied Verilog sources and runs the chosen top module. The example writes a VCD waveform and checks behavioral, dataflow and structural implementations against one another.

For isolated local execution, build the supplied Docker image and follow docs/architecture.md. Do not expose the local runner as a public API.

## Nexys2 playback

Run the [Nexys2 fixture and export a board trace](docs/playback.md). The playback contract preserves all four digital logic states, the VCD timescale and mapped board signals without recomputing the circuit.

## Browser board viewer

Install Node.js 20+ and run from the repository root:

```sh
npm install
python -m boardrun.simulate --top nexys2_tb --output build/board examples/nexys2_demo.v examples/nexys2_tb.v
python -m boardrun.playback build/board/wave.vcd --mapping examples/nexys2_mapping.json --output build/board/playback.json
python -m http.server 8000 --bind 127.0.0.1
```

Open http://127.0.0.1:8000/web/ and select Load demo trace. You can also open your own exported JSON file. Use a fresh output directory if the demo already exists. The 3D model is a procedural approximation rather than a dimensional replica, and the playback speed is frame-based, not real-time. Browser tests: install Chromium with `npx playwright install chromium`, generate the demo, then run `npm run test:browser` in a separate terminal without another server on port 8765.

## GitHub Pages

The website is published through the Publish website workflow. Enable GitHub Actions as the source in Settings → Pages, then run that workflow if it has not run automatically. The site is intended at https://nittinchughani.github.io/BoardRun/. The build includes a genuine Icarus-generated demo and bundled Three.js assets; no Verilog runs on GitHub Pages itself.

## Local board control

Install Python, Icarus Verilog and Node.js dependencies as above, then run:

```sh
python -m boardrun.local_server
```

Open http://127.0.0.1:8000/web/. The default demo supports changing switches, held button levels, stepping the 50 MHz virtual clock, and resetting the session. Every input change advances one clock cycle. For your own trusted RTL:

```sh
python -m boardrun.local_server my_design.v --top my_top --mapping my_ports.json
```

The mapping JSON uses board keys switches, buttons, clock, leds, segments, anodes and values that are simple DUT port names. Unmapped outputs remain unknown. Map matching widths and directions yourself; the generated wrapper is not a synthesis or pin-direction validator. Input history is replayed from time zero on each request, preserving deterministic sequential state but not arbitrary external side effects or continuously running real-time simulation. Each session is bounded to 128 steps. Reset starts a fresh history. Only run trusted local HDL; never expose the loopback service to the public internet. The GUI button controls are held levels rather than momentary hardware gestures.

## HDL workspace and waveforms

The public GitHub Pages site supports editing/importing/downloading multiple Verilog and SystemVerilog source files and viewing waveforms from imported or demo board traces. To compile and run your own trusted HDL from the browser, explicitly enable the local editor:

```sh
python -m boardrun.local_server --enable-editor
```

Open http://127.0.0.1:8000/web/, edit the project, select the testbench top and language generation, and click Compile & run locally. Compiler and runtime messages appear separately. A testbench can generate a VCD using $dumpfile and $dumpvars; provide a matching hierarchical board mapping to view board outputs and their waveforms. Leave mapping empty to run without board playback. The waveform viewer displays mapped board signals/bits, not all internal VCD nets. The cursor is synchronized with the board playback timeline.

Editor files are held in memory and lost on refresh unless downloaded. The local compiler is opt-in, runs only on loopback, and is not a sandbox: HDL can access files and invoke simulator system tasks as the local user. Only run code you trust; never expose the service publicly. The project limit is 24 files and 256 KiB, compile and simulation each time out after 10 seconds, and returned diagnostics and mapped traces are bounded. Local board control still uses the separate startup-configured design.

## Compatibility

Target standard Verilog behavioral, dataflow, structural and mixed modeling, including multiple modules, hierarchical testbenches and simulation-only constructs. SystemVerilog support is limited to the selected engine's implementation. RTL simulation does not establish synthesis compatibility, electrical fidelity, FPGA timing or proprietary primitive support.

See [architecture and roadmap](docs/architecture.md).
