# BoardRun

An open-source-intended virtual FPGA lab for running and verifying existing Verilog designs without a physical board.

## Development status

This first foundation provides real command-line RTL/testbench simulation with Icarus Verilog. The interactive 3D Nexys2 board, live input/output bridge, waveform UI and web interface are not implemented yet.

## Run locally (trusted designs)

Install Python 3.10+ and Icarus Verilog (including vvp). From the repository root:

```sh
python -m boardrun.simulate --top tb --output build/demo examples/design.v examples/tb.v
python -m unittest discover -s tests -v
```

The runner creates a new output directory, compiles all supplied Verilog sources and runs the chosen top module. The example writes a VCD waveform and checks behavioral, dataflow and structural implementations against one another.

For isolated local execution, build the supplied Docker image and follow docs/architecture.md. Do not expose the local runner as a public API.

## Compatibility

Target standard Verilog behavioral, dataflow, structural and mixed modeling, including multiple modules, hierarchical testbenches and simulation-only constructs. SystemVerilog support is limited to the selected engine's implementation. RTL simulation does not establish synthesis compatibility, electrical fidelity, FPGA timing or proprietary primitive support.

See [architecture and roadmap](docs/architecture.md).
