# BoardRun

An open-source-intended virtual FPGA lab for running and verifying existing Verilog designs without a physical board.

## Development status

BoardRun provides real command-line RTL/testbench simulation with Icarus Verilog and timestamped Nexys2 signal playback exported from VCD. A fixed top-view interactive Nexys2 illustration is available for live input stepping and recorded traces. Local stepped RTL input is available for trusted designs. GitHub Pages serves the browser application and a pinned Icarus Verilog WebAssembly engine. The browser also includes an HDL editor and mapped board waveform viewer. Compilation and simulation run inside a browser worker, not a hosted execution service.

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

Open http://127.0.0.1:8000/web/ and select Load demo trace. You can also open your own exported JSON file. Use a fresh output directory if the demo already exists. The fixed 2D illustration is a visual approximation rather than a dimensional replica, and the playback speed is frame-based, not real-time. Browser tests: install Chromium with `npx playwright install chromium`, generate the demo, then run `npm run test:browser` in a separate terminal without another server on port 8765.

## GitHub Pages

The website is published through the Publish website workflow. Enable GitHub Actions as the source in Settings → Pages, then run that workflow if it has not run automatically. The site is intended at https://nittinchughani.github.io/BoardRun/. The build includes a genuine Icarus-generated demo ; the browser runs Verilog in a WebAssembly worker on the user's device.

## Local board control

Install Python, Icarus Verilog and Node.js dependencies as above, then run:

```sh
python -m boardrun.local_server
```

Open http://127.0.0.1:8000/web/. The default demo supports changing switches, momentary button presses, stepping the 50 MHz virtual clock, and resetting the session. Switch and button changes settle for 20 ns without a clock edge. Step clock issues one 50 MHz virtual clock cycle. For your own trusted RTL:

```sh
python -m boardrun.local_server my_design.v --top my_top --mapping my_ports.json
```

The mapping JSON uses board keys switches, buttons, clock, leds, segments, anodes and values that are simple DUT port names. Unmapped outputs remain unknown. Map matching widths and directions yourself; the generated wrapper is not a synthesis or pin-direction validator. Input history is replayed from time zero on each request, preserving deterministic sequential state but not arbitrary external side effects or continuously running real-time simulation. Each session is bounded to 128 steps. Reset starts a fresh history. Only run trusted local HDL; never expose the loopback service to the public internet. Pushbuttons are momentary by default; an explicit debug latch is available in Accessible input controls.

## HDL workspace and waveforms

The public GitHub Pages site supports editing/importing/downloading multiple Verilog and SystemVerilog source files and viewing waveforms from imported or demo board traces. To compile and run your own trusted HDL from the browser, explicitly enable the local editor:

```sh
python -m boardrun.local_server --enable-editor
```

Open http://127.0.0.1:8000/web/, edit the project, select the testbench top and language generation, and click Compile & run locally. Compiler and runtime messages appear separately. A testbench can generate a VCD using $dumpfile and $dumpvars; provide a matching hierarchical board mapping to view board outputs and their waveforms. Leave mapping empty to run without board playback. The waveform viewer displays mapped board signals/bits, not all internal VCD nets. The cursor is synchronized with the board playback timeline. Each compilation clears previous results. If the untouched demo mapping remains when the top module is changed, the browser engine maps matching standard signals (sw, btn, led, seg, an, clk) of the correct widths within the selected top scope. Other mappings remain explicit; missing VCD or invalid mappings are reported instead of silently retaining old results.

Editor files and settings are saved locally in browser storage. The local compiler is opt-in, runs only on loopback, and is not a sandbox: HDL can access files and invoke simulator system tasks as the local user. Only run code you trust; never expose the service publicly. The project limit is 24 files and 256 KiB, compile and simulation each time out after 10 seconds, and returned diagnostics and mapped traces are bounded. Local board control still uses the separate startup-configured design.

## Browser simulation and update notices

GitHub Pages includes a pinned WebAssembly build of Icarus Verilog, provided by VeriSim. Browser jobs are isolated from the UI in a worker and terminated after 30 seconds. The browser engine supports a subset of the upstream simulator; native plugins and physical device timing are not supported. The pinned WebAssembly runtime statically registers built-in system tasks. After successful compilation, BoardRun labels its exact native system.vpi dynamic-linking diagnostic as an informational note. Failed compilations retain their original diagnostics; custom native VPI plugins remain unsupported. The generated board wrapper replays input history, so this is stepped RTL, not a persistent real-time FPGA simulation. Use the separate DUT name and named port mapping, then click any switch or pushbutton on the board to begin; use Apply mapping & connect to capture edited HDL or a different DUT. The matching accessible controls sit immediately below the board. Physical input positions are independent of missing or unknown testbench signals; the signal monitor retains the actual four-state values. On each input event the current DUT and editor files are checked, and edited designs start a fresh history. Browser live sessions compile a fixed wrapper once, then replay ordered input history using a bounded stimulus file and the cached executable. Rapid clicks are queued instead of discarded; physical positions update immediately and completed RTL outputs catch up in order. Browser sessions support 512 input events; the local bridge remains capped at 128. Reset starts fresh history. Manual trace seeking exits the active live history. DUT settings are saved locally. This is not real-time continuous hardware emulation. If live compilation fails, inputs remain responsive and old RTL outputs are cleared. For the 4-bit counter with ports clk, reset and count, set the live DUT to counter and the named mapping to {"clock":"clk","buttons":"reset","leds":"count"}; BTN0 drives reset via the simulator's width truncation and the unsigned count is zero-extended into eight LEDs. Unmapped switches do not directly drive the counter. UCF import translates supported Nexys2 NET/LOC pins into per-bit **testbench waveform** mappings; it does not synthesize, set I/O voltage, validate direction or automatically derive live DUT ports. Select the correct 500K or 1200K pin variant. Unknown pins and unsupported constraints are ignored and counted. The waveform picker includes internal digital nets from browser-generated VCD files (bounded to 2048 signals and 300,000 changes).

Build downloads engine files at the pinned VeriSim revision from GitHub only. License, source links and build scripts are published under web/engine/. Icarus Verilog and the VeriSim port retain GPL v2 or later terms; BoardRun's own license selection remains separate. See https://github.com/senolgulgonul/verisim/tree/3006b77269aede691484a541d8673e8d2201ea0a and https://github.com/steveicarus/iverilog/tree/c7530db.

The small bottom-right update card appears only when a newer published version is detected on focus or during the minute-based check. Update now refreshes; Later dismisses the notification for the current page. Browser project data is not sent to an external server. Local opt-in compiler remains available for trusted projects.

## Compatibility

Target standard Verilog behavioral, dataflow, structural and mixed modeling, including multiple modules, hierarchical testbenches and simulation-only constructs. SystemVerilog support is limited to the selected engine's implementation. RTL simulation does not establish synthesis compatibility, electrical fidelity, FPGA timing or proprietary primitive support.

See [architecture and roadmap](docs/architecture.md).

### Counter with LED and seven-segment output

Use `examples/counter_display.v` and `examples/counter_display_tb.v` with top `counter_tb`, VCD `wave.vcd`, and `examples/counter_display_mapping.json`. For live stepping select DUT `counter` and named mapping `{"switches":"sw","buttons":"btn","clock":"clk","leds":"led","segments":"seg","anodes":"an"}`. BTN0 resets, SW0 enables counting, and only the Step clock action advances the clock. The rightmost display shows hexadecimal 0–F. Unknown or high-impedance display segments remain dark and are identified by a DISPLAY X / Z indicator; actual four-state values remain visible in the signal monitor.

## Workspace layouts

Workbench puts project files, the HDL editor, fixed board and controls, console, and signal analysis in one application workspace. Drag the separators or use their arrow keys to resize panels. Lab gives the board more space and provides a lower drawer with Code editor, Waveforms & trace, and Console tabs. Fullscreen expands the board and its controls to the viewport; Escape exits. On narrow displays use the Code, Board and Analyze navigation. The layout, panel sizes and explorer preference are saved on this device. The same RTL engine, editor files and mappings are used in both modes; switching layout does not restart simulation. No external hosting is required.

The board's Detect & connect action identifies a unique conventional ANSI-style DUT with standard port names and matching widths, then starts a live session. Ambiguous or nonstandard interfaces require explicit configuration under Board setup. The historical demo and scalar counter presets are repaired automatically only when a full conventional interface is identified. The board connection strip reports live progress and failures next to the board, and unknown outputs remain unknown until the actual HDL produces known values (often after reset).

Workspace sizing now uses minimum usable panel dimensions and a scrollable desktop workspace when the window is too short. Settings and Board setup expand or collapse their respective sections, and Reset layout restores the balanced panel sizes without altering HDL files or simulation data. Narrow windows use separate Code, Board and Analyze views rather than squeezing three columns together.

The workspace uses natural page scrolling and generous panel spacing instead of fixed-height nested scrolling. The compiler, board and analysis panels remain accessible without compressing the interface. Published HTML references versioned application assets, including the worker and nested imports. Update now records the requested version for the current tab and reloads a unique document URL; if the host still serves an older release, a manual Retry update control is available without repeatedly showing the same update card. The displayed version always reflects the loaded application.

### Switch-driven hexadecimal display

Select **Switch display** in the project explorer and confirm replacing the current workspace (download existing HDL first). It loads `examples/switch_display.v` and its exhaustive testbench, configures the mappings, and connects the browser board. The eight LEDs mirror SW7–SW0 directly. With BTN0 OFF, the rightmost seven-segment digit displays SW3–SW0 in hexadecimal; holding BTN0 selects SW7–SW4. No clock steps are needed for this combinational circuit. The original counter example remains separate and retains its clocked behavior. The testbench checks all 256 switch combinations with both nibble selections.

The workspace uses neutral charcoal panels and a cool blue-gray HDL editor with VS Code-inspired syntax highlighting. Green is reserved for primary actions, active inputs and meaningful signal/status accents; the board illustration retains its hardware colors.

### IDE-style file explorer

The Explorer shows the current flat HDL project in a collapsible file tree. Right-click a file or its editor tab to open, rename, duplicate, copy its filename, download or delete it. Use F2 to rename, Delete to remove (confirmation required), or Shift+F10 to open the menu. The Explorer ellipsis exposes the same actions on touch screens. Right-click the project background for new/import/settings actions. Duplicate files may contain duplicate HDL module names; rename the module before compiling. BoardRun still stores a flat project rather than a filesystem with folders. Settings retain their existing functionality with compact IDE-style controls.

### Motion and feedback

BoardRun uses short, interruptible motion to indicate state changes: arrow shift and fast-forward on simulation actions, confirmation pulses on input and compiler feedback, reveal transitions for settings, menus and update cards, and subtle stage emphasis on completed or failed compilation. Workspace transitions replay when panels reappear. The waveform and all real HDL outputs update immediately; no animation modifies simulated time, signal values or hit targets. CSS and the Web Animations API are sufficient, with no additional dependency. The operating system's reduced-motion preference disables decorative motion.

### Essential workspace

The main editor shows only the simulation top and HDL. File rename/remove, language generation, VCD and UCF mapping are available in project settings or file context actions. Board clock/reset controls appear once alongside connection controls; alternate accessible switch/button controls are collapsed until needed; the two starter examples remain visible. The default demo supports every hexadecimal digit. Existing saved HDL is not replaced automatically.

Browser live mapping supports whole-port bus names and bit-0-first arrays of scalar DUT port names (exact board bus length, null for unused pins), for example `{"switches":["a","b",null,null,null,null,null,null],"leds":["y",null,null,null,null,null,null,null]}`. Unmapped output bits are X. This is RTL simulation, not pin-level synthesis; UCF import remains a playback mapping feature, and custom scalar-port configurations use the browser engine via Apply mapping & connect. The native local simulator retains its original mapping interface.

### Independent inputs and clock

Switches/buttons update the actual DUT inputs without generating a clock edge. Step clock issues exactly one rising and falling edge; an asynchronous reset still reacts immediately. Reset session clears history and switch/button levels, not arbitrary DUT registers. The status identifies the browser DUT and counts input events separately from clock pulses. Existing saved custom HDL is preserved; load Switch display explicitly for a combinational switch-to-hex example. For a 4-bit up/down counter, use `examples/up_down_counter.v`, `examples/up_down_counter_tb.v`, and `examples/up_down_counter_mapping.json`. SW0 OFF counts up, ON counts down; BTN0 is active-high asynchronous reset. Testbench top `up_down_counter_tb`, live DUT `up_down_counter`, conventional board port mapping. A direction change must not increment or decrement the counter until Step clock is pressed.

### Nexys2 hardware behavior

Based on Digilent Nexys2 reference manual, January 2012, pp. 4–6: https://digilent.com/reference/_media/reference/programmable-logic/nexys-2/nexys2_rm.pdf . Eight maintained switches, four active-high momentary buttons, eight active-high LEDs, four common-anode digits and shared active-low cathodes. The 50 MHz oscillator has a 20 ns period. BoardRun starts with a paused clock for deterministic teaching; Step clock issues one real simulated cycle, while Run clock repeats one cycle per completed batch at a slowed wall-clock rate. It is not a continuous 50 MHz wall-clock simulation. The event replay cap still applies. Button press/release events are queued in order, and the optional latch is explicitly for debugging only. A scan preview uses recent repeated one-hot anode/cathode states within a 16 ms simulated-time window; disable it for instantaneous pin rendering. It is not optical duty-cycle or electrical timing simulation. The raw monitor/waveforms are never replaced by the scan preview. Unknown outputs remain unknown. Memory, USB configuration, VGA, PS/2, expansion connectors, DCMs, physical timing and Spartan-3E bitstreams are outside the current model.

### Engine foundation (v0.8.1)

Detect top selects a unique portless testbench using conservative HDL source hints (empty Simulation top also detects automatically). Explicit tops remain authoritative. Detect & connect recognizes conventional bus aliases and unambiguous numbered scalar pins. UCF import offers an explicit live-map conversion for complete aligned buses or distinct scalar ports; unsupported partial/reordered buses retain playback mapping only. Run clock can batch 1/16/64 cycles in one real RTL execution, with a 4096-pulse history cap; Step clock remains exactly one pulse. Long divider runs are still limited by the replay backend and VCD quotas. Compiler messages with a known source filename and line appear alongside the editor. Export VCD serializes captured four-state board and available internal signal transitions (flattened net names, not the original raw VCD). See docs/persistent-engine.md for the separate resumable runtime build and verification gate.

Loading feedback: neutral skeleton shimmer appears only while compiling, awaiting initial live results, or loading trace files. It preserves panel sizes and leaves the editor/board controls unobscured. Subsequent live steps retain the last completed output, and reduced-motion mode uses static placeholders. Loading ends on success or failure.

Section-specific skeletons reserve the initial Nexys2 silhouette, file rows, editor tabs and code rows during module startup; the waveform uses plotting lanes and axis slots, and the timeline shows a scrubber placeholder during real loading. Ready content replaces placeholders immediately. Existing code and board controls remain visible while simulation runs; no artificial delay or simulated output is added. Reduced motion keeps the placeholders static.

Board startup and BTN0 (v0.8.4): the untouched starter or Switch display project connects automatically when its standard live mapping is selected, and displays actual HDL output before interaction. The starter now displays SW3–SW0 when BTN0 is released and SW7–SW4 while BTN0 is pressed, retaining its LED inversion behavior. Only exact untouched previous starter source pairs migrate; custom HDL stays unchanged. Click labels as well as physical controls. Hold BTN to press, or enable Latch buttons for inspection. A recognized seven-bit segment output connects CA–CG and leaves DP high/off; scalar BTN0/reset inputs map to BTN0 when unambiguous. No missing anodes or uninitialized registers are fabricated. Clocked designs still require clock pulses and appropriate reset.
