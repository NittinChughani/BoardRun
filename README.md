<p align="center">
  <img src="web/boardrun-mark.svg" alt="BoardRun logo" width="128">
</p>

<h1 align="center">BoardRun</h1>

<p align="center"><strong>Write HDL. Connect a virtual board. See your circuit work.</strong></p>

BoardRun is a browser-based FPGA laboratory inspired by the Digilent Nexys2. Write and simulate Verilog, interact with virtual hardware, and inspect digital signals without a physical FPGA.

[**Open BoardRun**](https://nittinchughani.github.io/BoardRun/) · [Virtual board preview](docs/assets/nexys2-board.svg) · [Report an issue](https://github.com/NittinChughani/BoardRun/issues)

<p align="center">
  <img src="docs/assets/nexys2-board.svg" width="420" alt="Interactive Nexys2 FPGA board with switches, LEDs and seven-segment displays">
</p>

Use **Clock on input** for manual counter stepping, or select **Sweep switches ↑/↓** to cycle real input values through a decoder. Clock-only operation leaves switch positions unchanged.

## Features

- Real browser-side Verilog simulation with Icarus Verilog and WebAssembly.
- Interactive Nexys2 board: eight switches, four pushbuttons, eight LEDs and four seven-segment digits.
- Independent clock controls, testbench execution, port detection and supported UCF mapping.
- Multi-file HDL editor, source diagnostics, waveform analysis and VCD export.
- Responsive workspace, DLD example library, HDL completion and multiple local projects with import/export.
- Installable PWA with offline operation after the static assets have been cached.

## How it works

BoardRun compiles HDL and displays the actual simulation results. **Compile & run** executes a testbench and displays recorded waveforms; **Detect & connect** maps a circuit's inputs and outputs to the virtual board for interactive testing. Switches and buttons change input levels independently of the clock. The published app retains the RTL scheduler between commands; fast clock batches advance actual HDL without replaying previous input history. The board renders the resulting signals rather than calculating its own circuit outputs.

Try the built-in **Switch display** example: turn on SW0 and SW1 to display hexadecimal 3. Add SW4 and click BTN0 to display 1 from the upper four bits. Click again to return to 3. Uncheck **Latch buttons** for physical press-and-hold operation.

## Run locally

### Prerequisites

| Tool | Requirement |
| --- | --- |
| Python | 3.10 or newer |
| Node.js | 20 or newer (includes npm) |
| Icarus Verilog | Both `iverilog` and `vvp` available on PATH |
| Git | To clone the repository |

Verify the installations in your terminal:

```sh
python --version
node --version
npm --version
iverilog -V
vvp -V
git --version
```

On Windows, use `py` instead of `python` if required. Install Icarus Verilog for your operating system and add its executable directory to PATH. See [Icarus Verilog documentation](https://steveicarus.github.io/iverilog/) for installation information.

### 1. Clone and install

```sh
git clone https://github.com/NittinChughani/BoardRun.git
cd BoardRun
npm install
```

### 2. Generate the example waveform

```sh
python -m boardrun.simulate --top nexys2_tb --output build/board examples/nexys2_demo.v examples/nexys2_tb.v
python -m boardrun.playback build/board/wave.vcd --mapping examples/nexys2_mapping.json --output build/board/playback.json
```

Run these from the repository root on a fresh checkout. The simulation command requires a new output directory; if rebuilding after changes, remove or rename the old generated `build/board` directory first.

### 3. Build and launch

```sh
npm run build:pages
python -m http.server 8000 --bind 127.0.0.1 --directory dist
```

Open **[http://127.0.0.1:8000/](http://127.0.0.1:8000/)** in your browser. Keep the server terminal open while using BoardRun. Press Ctrl+C to stop it. The first build downloads the pinned WebAssembly engine. A standard local build works with bounded replay; to build the same persistent runtime as the published app, use the [persistent-engine guide](docs/persistent-engine.md).

### Optional: native local simulation

For trusted HDL only, run the local compiler and board bridge from the repository root:

```sh
python -m boardrun.local_server --enable-editor
```

Open [http://127.0.0.1:8000/web/](http://127.0.0.1:8000/web/). Stop the static server first if it is using port 8000. The native compiler is not a sandbox; never expose it publicly.

### Run tests

After generating the demo and building the website:

```sh
python -m unittest discover -s tests -v
npx playwright install chromium firefox webkit
npm run test:browser
npm run test:extended # requires the verified persistent runtime
```

## Navigate BoardRun

The homepage opens into a project directory. Use **Workspace** for the connected editor and board, **Hardware** for focused instrument controls, **Waveforms** for captured signals, **Library** for example circuits and **Docs** for help. These views share the active project and RTL session.

## Project tools

Open **Projects** in the Explorer to create, switch, rename or back up projects. Import a `.boardrun.json` archive as a separate project. In Examples, select a DLD circuit and load it after confirmation. Press Ctrl+Space for keyword and local-identifier suggestions. Use your browser's Install option (where supported) after loading the online app to install BoardRun.

## Example circuits

| Example | Files |
| --- | --- |
| Nexys2 starter | [HDL](examples/nexys2_demo.v) · [Testbench](examples/nexys2_tb.v) |
| Switch display | [HDL](examples/switch_display.v) · [Testbench](examples/switch_display_tb.v) |
| Counter | [HDL](examples/counter_display.v) · [Testbench](examples/counter_display_tb.v) |
| Up/down counter | [HDL](examples/up_down_counter.v) · [Testbench](examples/up_down_counter_tb.v) |

## Notes

BoardRun supports standard Verilog modeling styles and a subset of SystemVerilog. The published app retains circuit state in a persistent worker and supports batches up to one million simulated clock cycles, with bounded sampled live waveforms. This is not physical FPGA timing or bitstream generation. Optional native and standard local builds without the persistent runtime retain bounded replay. See the [technical guide](docs/simulation-guide.md) for detailed workings, port mapping, limits and engine attribution, and the [security and performance review](docs/security-performance.md) for safeguards and residual risks.

---

Developed by [Nittin Chughani](https://github.com/NittinChughani).
