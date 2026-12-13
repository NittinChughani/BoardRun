# BoardRun

An open-source-intended virtual FPGA lab for running and verifying existing Verilog designs without a physical board.

## Development status

BoardRun provides real command-line RTL/testbench simulation with Icarus Verilog and timestamped Nexys2 signal playback exported from VCD. The interactive 3D board, live input/output bridge, waveform UI and web interface are not implemented yet.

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

## Compatibility

Target standard Verilog behavioral, dataflow, structural and mixed modeling, including multiple modules, hierarchical testbenches and simulation-only constructs. SystemVerilog support is limited to the selected engine's implementation. RTL simulation does not establish synthesis compatibility, electrical fidelity, FPGA timing or proprietary primitive support.

See [architecture and roadmap](docs/architecture.md).
