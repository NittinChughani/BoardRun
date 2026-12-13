<p align="center">
  <img src="web/boardrun-logo.webp" alt="BoardRun logo" width="128">
</p>

<h1 align="center">BoardRun</h1>

<p align="center"><strong>Write HDL. Connect a virtual board. See your circuit work.</strong></p>

BoardRun is a browser-based FPGA laboratory inspired by the Digilent Nexys2. Write and simulate Verilog, interact with virtual hardware, and inspect digital signals without a physical FPGA.

[**Open BoardRun**](https://nittinchughani.github.io/BoardRun/) · [Virtual board preview](docs/assets/nexys2-board.svg) · [Report an issue](https://github.com/NittinChughani/BoardRun/issues)

## Features

- Real browser-side Verilog simulation with Icarus Verilog and WebAssembly.
- Interactive Nexys2 board: eight switches, four pushbuttons, eight LEDs and four seven-segment digits.
- Independent clock controls, testbench execution, port detection and supported UCF mapping.
- Multi-file HDL editor, source diagnostics, waveform analysis and VCD export.
- Responsive workspace, example circuits and local project storage.

## How it works

BoardRun compiles HDL and displays the actual simulation results. **Compile & run** executes a testbench and displays recorded waveforms; **Detect & connect** maps a circuit's inputs and outputs to the virtual board for interactive testing. Switches and buttons change input levels independently of the clock. The board renders the resulting signals rather than calculating its own circuit outputs.

Try the built-in **Switch display** example: turn on SW0 and SW1 to display hexadecimal 3. Add SW4 and hold BTN0 to display 1 from the upper four bits. Release BTN0 to return to 3.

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

Open **[http://127.0.0.1:8000/](http://127.0.0.1:8000/)** in your browser. Keep the server terminal open while using BoardRun. Press Ctrl+C to stop it. The first build downloads the pinned WebAssembly engine.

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
npx playwright install chromium
npm run test:browser
```

## Example circuits

| Example | Files |
| --- | --- |
| Nexys2 starter | [HDL](examples/nexys2_demo.v) · [Testbench](examples/nexys2_tb.v) |
| Switch display | [HDL](examples/switch_display.v) · [Testbench](examples/switch_display_tb.v) |
| Counter | [HDL](examples/counter_display.v) · [Testbench](examples/counter_display_tb.v) |
| Up/down counter | [HDL](examples/up_down_counter.v) · [Testbench](examples/up_down_counter_tb.v) |

## Notes

BoardRun supports standard Verilog modeling styles and a subset of SystemVerilog. Live simulation currently uses bounded input replay and a slowed virtual clock, not physical FPGA timing or bitstream generation. A verified persistent-runtime prototype is not yet integrated into the live board. See the [technical guide](docs/simulation-guide.md) for detailed workings, port mapping, limits and engine attribution.

---

Developed by [Nittin Chughani](https://github.com/NittinChughani).
