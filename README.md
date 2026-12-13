# BoardRun

An open-source-intended virtual FPGA lab for running and verifying existing Verilog designs without a physical board.

## Development status

BoardRun provides real command-line RTL/testbench simulation with Icarus Verilog and timestamped Nexys2 signal playback exported from VCD. A local browser-based 3D board viewer is available for recorded traces. Live input/output, a waveform UI and hosted execution are not implemented yet.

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

## Compatibility

Target standard Verilog behavioral, dataflow, structural and mixed modeling, including multiple modules, hierarchical testbenches and simulation-only constructs. SystemVerilog support is limited to the selected engine's implementation. RTL simulation does not establish synthesis compatibility, electrical fidelity, FPGA timing or proprietary primitive support.

See [architecture and roadmap](docs/architecture.md).
