# BoardRun — Technical guide

**Write HDL. Connect a virtual board. See your circuit work.**

BoardRun is a browser-based digital logic and FPGA laboratory modeled on the Digilent Nexys2. It brings real Verilog simulation, an IDE-style editor, interactive board controls and signal analysis into one workspace—without requiring a physical FPGA or an installed simulator.

[**Open BoardRun**](https://nittinchughani.github.io/BoardRun/) · [Report an issue](https://github.com/NittinChughani/BoardRun/issues)

![BoardRun virtual Nexys2 FPGA board showing switches 0, 1 and 4 enabled and hexadecimal 3 on the seven-segment display](assets/nexys2-board.svg)

*The BoardRun virtual board, exported from the application's renderer. This illustration shows a known starter-circuit state, not a photograph of physical hardware.*

## Overview

Hardware description languages describe relationships between signals and hardware processes, rather than a sequence of software instructions. BoardRun makes those relationships visible: change an input, execute the actual RTL, and observe the resulting output on the board and waveform.

It is designed for digital logic laboratory exercises, combinational circuits, finite-state machines, counters and other introductory sequential designs. Testbenches remain the authoritative way to verify expected behavior.

## Features

| Feature | Purpose |
| :--- | :--- |
| HDL workspace | Edit, import, rename, duplicate and download multi-file Verilog and supported SystemVerilog projects. |
| Real RTL simulation | Compile and execute designs using Icarus Verilog in WebAssembly rather than approximating logic in JavaScript. |
| Virtual Nexys2 | Interact with eight switches, four buttons, eight LEDs and a four-digit seven-segment display. |
| Clock controls | Step a single cycle or run/pause batches of simulated cycles independently of input changes. |
| Port and pin mapping | Detect conventional interfaces, configure custom bus/scalar connections and import supported UCF constraints. |
| Testbench detection | Identify a unique conventional testbench or specify its top module explicitly. |
| Signal analysis | Inspect four-state signals and internal digital nets, navigate captured time and export VCD. |
| Compiler feedback | View compiler and runtime diagnostics, including recognized source-line errors. |
| Responsive workspace | Switch between Workbench, Lab and mobile views; resize panels or expand the board. |
| Loading feedback | Section-shaped skeletons and subtle motion reflect real loading and processing, with reduced-motion support. |

## Getting started

1. Open the [live application](https://nittinchughani.github.io/BoardRun/).
2. The untouched starter project automatically connects when its standard board mapping is selected.
3. Turn SW0 and SW1 on. The rightmost display shows **3**.
4. Turn SW4 on, then click BTN0. The display shows **1**, the upper four switch bits. Click BTN0 again to return to **3**.
5. Choose **Compile & run** to execute the testbench and inspect its recorded waveforms.
6. Edit or import HDL to experiment with a different circuit. Set the correct simulation top and DUT mapping.

The starter circuit inverts its LEDs while BTN0 is on. For a direct switch-to-LED demonstration without inversion, select **Switch display** from Examples. Loading an example replaces the workspace after confirmation, so download existing HDL first.

## How BoardRun works

> Current implementation: the published browser build uses the persistent VVP worker described in [persistent-engine.md](persistent-engine.md). The replay architecture below documents the optional fallback and the earlier engine. Fast live traces are sampled and bounded; full internal waveform capture is available via testbenches.

### 1. Two distinct simulation modes

**Testbench simulation** executes a chosen top module, including the stimulus, delays and assertions described by the testbench. It can produce a recorded VCD trace for playback and analysis.

**Live board simulation** connects the board inputs and outputs to a design under test (DUT). Switches, buttons and clock controls generate new input events. The simulator calculates the circuit's outputs, which are then rendered on the virtual board.

The simulation top is usually a testbench such as `nexys2_tb`; the live DUT is the circuit module, such as `nexys2_demo`. They are different settings. A testbench is not normally the module to connect to a physical board.

### 2. Browser compilation pipeline

```text
HDL source files + language generation + selected top
                         |
                 Web Worker
                         |
          Icarus preprocessor (ivlpp)
                         |
             Icarus compiler (ivl)
                         |
               VVP executable
                         |
               VVP RTL simulator
                         |
          Diagnostics + VCD transitions
                         |
          Signal mapping and trace parser
                         |
             Board + waveform viewer
```

The browser loads the pinned WebAssembly compiler and simulator on demand. The preprocessor resolves HDL source directives, the compiler elaborates the selected design and produces a VVP program, and the runtime executes HDL events according to simulation time.

A worker keeps the compiler away from the main interface thread. A browser job is terminated after 30 seconds if it has not completed. Source files and generated intermediate data are handled in the worker's virtual filesystem. No remote compilation server is required for the GitHub Pages application.

When simulation generates a VCD, BoardRun parses the recorded signal transitions and applies the configured mapping. The renderer is a consumer of those results: it does not independently calculate the circuit's logic.

### 3. Live inputs and sequential state

The live engine generates an HDL wrapper around the DUT. The wrapper exposes the virtual board buses, connects them to the selected module's ports and supplies the ordered input history.

For each interaction:

- A switch changes a maintained binary input. A latched button toggles between maintained high and low levels. In momentary mode, it is high only while held.
- The event is queued. Physical control positions respond immediately, while simulated outputs reflect completed execution.
- The published persistent worker compiles once and resumes the same scheduler. In the optional replay fallback, the cached compiled VVP program is reused while a fresh runtime replays the ordered history from the beginning.
- The resulting waveform is parsed, and the board is updated with the last completed signal state.

Replay preserves deterministic sequential behavior for ordinary HDL designs, but it is not a continuously running simulator and cannot guarantee reproduction of arbitrary nondeterministic side effects.

By default changing a switch or button **does not implicitly clock a counter**. Enable **Clock on input** to send one actual cycle per manual switch change or button activation while Run clock is paused. Momentary release does not send a second cycle. In normal Clock only mode, the switches stay at their actual input positions and the clock indicator pulses after completed execution. Choose **Sweep switches ↑/↓** to drive the real eight-bit switch value up or down once per clock step; this is useful for combinational decoders but can change direction or other control inputs in a sequential design. Input-only events allow 20 ns of simulated settling time without a clock edge. Step clock supplies one rising and one falling edge, corresponding to a 20 ns period (50 MHz simulated frequency). Run clock schedules batches of 1, 16, 64, 1,024, 16,384 or one million cycles with the persistent worker; the replay fallback supports 1, 16 or 64. Pause takes effect after an in-flight batch completes.

Reset session clears the event history and input levels. It does not invent reset behavior for arbitrary registers: the DUT must implement its own initialization or reset logic.

### 4. Board interface and electrical logic model

The virtual board is based on the Nexys2's digital I/O conventions.

| Board signal | Width | Direction (DUT) | Behavior |
| :--- | ---: | :--- | :--- |
| `switches` / SW7–SW0 | 8 | Input | Maintained binary levels |
| `buttons` / BTN3–BTN0 | 4 | Input | Active-high inputs, latch or momentary mode |
| `clock` | 1 | Input | Independent virtual clock |
| `leds` / LD7–LD0 | 8 | Output | Active high |
| `segments` / DP–A | 8 | Output | Active-low shared segment lines |
| `anodes` / AN3–AN0 | 4 | Output | Active-low digit enables |

The default **Latch buttons** mode keeps a clicked BTN on until clicked again. Uncheck the option for physical momentary pushbutton behavior. Latching is an inspection convenience, not physical hardware behavior.

The four seven-segment digits share segment lines. An individual segment is lit when both its segment line and its digit enable are low. For example, `an = 4'b1110` enables the rightmost digit, and `seg = 8'hB0` represents hexadecimal 3 in the standard DP–A order. Recognized seven-bit segment buses leave the decimal point off.

A multiplex scan preview combines actual repeated one-hot digit states observed within a 16 ms simulated-time window. It falls back to instantaneous signals when a valid scan cannot be established. The raw monitor and waveforms are unchanged. This preview is not an optical or electrical brightness model.

Unknown (X) and high-impedance (Z) outputs are preserved. Uninitialized or unmapped segment outputs are not replaced with fabricated digits.

### 5. Connecting your own design

Use **Detect & connect** for an unambiguous conventional interface, or open **Board setup** and supply the exact DUT module and port mapping.

A typical live mapping is:

```json
{
  "switches": "sw",
  "buttons": "btn",
  "clock": "clk",
  "leds": "led",
  "segments": "seg",
  "anodes": "an"
}
```

For separate scalar input and output ports, the browser supports arrays in bit-0-first order. The array must have the exact board bus width, with unused pins represented by `null`.

```json
{
  "switches": ["a", "b", null, null, null, null, null, null],
  "leds": ["y", null, null, null, null, null, null, null]
}
```

Port detection is conservative, based on conventional names and recognized widths and directions. It is not a complete HDL parser or synthesis constraint validator. Parameterized and nonstandard interfaces can require manual mapping.

UCF import recognizes a supported subset of Nexys2 NET/LOC constraints for the selected Spartan-3E variant. It builds playback mappings and can offer a live mapping for complete aligned buses or distinct scalar ports. Partial or reordered buses may require manual configuration. It does not program hardware or validate electrical standards.

### 6. Testbench verification and waveform analysis

Add a VCD dump to your testbench, for example:

```verilog
initial begin
    $dumpfile("wave.vcd");
    $dumpvars(0, my_testbench);
end
```

Set the simulation top to your testbench, select the matching VCD filename and configure hierarchical signal paths, such as `my_testbench.dut.led`.

The trace parser preserves the VCD timescale and four-state logic (0, 1, X, Z). Playback moves through recorded states; the waveform cursor, signal monitor and board refer to the selected frame. The internal signal picker also exposes bounded captured digital nets.

**Export VCD** writes the available captured transitions using flattened names. This is a new export of captured data, not a byte-for-byte copy of the original VCD.

## Example projects

| Design | RTL and testbench | Behavior |
| :--- | :--- | :--- |
| Nexys2 starter | [RTL](../examples/nexys2_demo.v) · [Testbench](../examples/nexys2_tb.v) | Switch-controlled hexadecimal digit; BTN0 selects the upper nibble and inverts LEDs. |
| Switch display | [RTL](../examples/switch_display.v) · [Testbench](../examples/switch_display_tb.v) | Direct LED mirroring and all 256 switch combinations verified with both nibble selections. |
| Counter display | [RTL](../examples/counter_display.v) · [Testbench](../examples/counter_display_tb.v) | SW0 enables counting; BTN0 resets. |
| Up/down counter | [RTL](../examples/up_down_counter.v) · [Testbench](../examples/up_down_counter_tb.v) | SW0 selects direction; BTN0 resets; count changes on clock edges. |

For the counter examples, use the corresponding mapping JSON and select the correct testbench top and DUT. BTN0 reset stays asserted in latch mode until clicked again; uncheck Latch buttons for momentary reset.

## Run locally

### Requirements

- Python 3.10 or newer.
- Icarus Verilog, including `iverilog` and `vvp`, on your PATH.
- Node.js 20 or newer, npm and Git.

### Browser application

Clone the repository and install the development dependencies:

```sh
git clone https://github.com/NittinChughani/BoardRun.git
cd BoardRun
npm install
```

Generate the example trace and build the same static application used on GitHub Pages:

```sh
python -m boardrun.simulate --top nexys2_tb --output build/board examples/nexys2_demo.v examples/nexys2_tb.v
python -m boardrun.playback build/board/wave.vcd --mapping examples/nexys2_mapping.json --output build/board/playback.json
npm run build:pages
python -m http.server 8000 --bind 127.0.0.1 --directory dist
```

Open [http://127.0.0.1:8000/](http://127.0.0.1:8000/). Use a fresh output directory for an individual CLI simulation if its previous output directory already exists. The Pages build fetches the pinned engine distribution.

### Native Icarus (optional, trusted designs only)

Run a standalone CLI simulation:

```sh
python -m boardrun.simulate --top tb --output build/demo examples/design.v examples/tb.v
```

Or start the optional local board bridge and editor:

```sh
python -m boardrun.local_server --enable-editor
```

Open [http://127.0.0.1:8000/web/](http://127.0.0.1:8000/web/). The native bridge uses its startup-configured DUT for local board stepping. Explicitly connecting a browser DUT uses the browser engine instead.

The local compiler is **not a sandbox**. Only execute trusted HDL. Keep the service bound to loopback and never expose it publicly. See [architecture](architecture.md) for the Docker-based local smoke test.

### Tests

```sh
python -m unittest discover -s tests -v
npx playwright install chromium
npm run test:browser
```

Build the Pages distribution before running browser tests. Ensure the test ports are not already occupied. GitHub Actions checks native simulation, container execution, browser workflows and deployment.

## Compatibility and current limits

BoardRun targets behavioral, dataflow, structural and mixed Verilog models, multiple modules and hierarchical testbenches. SystemVerilog support depends on the capabilities of the pinned Icarus build. It does not claim compatibility with every Verilog/SystemVerilog construct.

The persistent browser engine has no cumulative replay-event or pulse-history cap. Commands are limited to one million clock cycles, the pending queue is bounded, and recent live samples are capped. The optional replay fallback supports 512 input events and 4,096 total clock pulses; the local bridge supports 128 steps. The worker, HDL files, VCD sizes and parsed transition counts are also bounded. Large clock dividers can exceed these limits. Physical timing, electrical behavior, proprietary primitives, synthesis, Spartan-3E bitstreams, external memory, VGA and other peripheral interfaces are outside the current model.

### Persistent engine development

A separate Asyncify-enabled Icarus runtime has passed its dedicated state-retention test, including one million simulated clock cycles without restarting the runtime. This runtime is used by verified Pages builds.

The runtime is integrated into a dedicated browser worker with bounded sampled board capture and lifecycle controls. Continuous exact wall-clock FPGA timing and full incremental internal-net capture remain outside the current scope. See [persistent engine verification](persistent-engine.md).

## Project structure

```text
boardrun/       Python simulation, playback and optional local bridge
web/            Editor, board renderer, browser engine and waveforms
examples/       HDL designs, testbenches and mappings
scripts/        Static build and persistent runtime build tooling
tests/          Native, browser and runtime verification
docs/           Technical documentation and board illustration
```

## References and attribution

- [Digilent Nexys2 reference manual](https://digilent.com/reference/_media/nexys:nexys2:nexys2_rm.pdf) — board interface and digital I/O conventions.
- [Icarus Verilog](https://steveicarus.github.io/iverilog/) — RTL compilation and simulation.
- [VeriSim, pinned WebAssembly distribution](https://github.com/senolgulgonul/verisim/tree/3006b77269aede691484a541d8673e8d2201ea0a) — browser engine foundation.
- [Playback format](playback.md) · [Architecture notes](architecture.md) · [Persistent engine](persistent-engine.md)

The bundled Icarus and VeriSim components retain their respective GPL terms. Their license information, source references and build recipes are distributed with the engine. BoardRun's own license selection is separate. The project is independent of Digilent and is not an official hardware emulator.

---

Developed by [Nittin Chughani](https://github.com/NittinChughani).
