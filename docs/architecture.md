# Architecture

## Foundation

- Icarus Verilog compiles multiple source files and runs a selected top module with vvp.
- Testbenches control stimulus, timing, assertions and waveform output. A VCD file is produced when the testbench requests it.
- Local CLI accepts explicit Verilog generation flags. No arbitrary compiler flags or shell interpolation.
- The optional Docker image runs with a non-root user. Example local isolated smoke test:

```sh
docker build -t boardrun-local .
docker run --rm --network none --read-only --cap-drop ALL --security-opt no-new-privileges --pids-limit 64 --memory 256m --cpus 1 --tmpfs /tmp:rw,nosuid,nodev,size=64m boardrun-local --top tb --output /tmp/demo /app/examples/design.v /app/examples/tb.v
```

This example is a local smoke test, not a public multi-tenant security boundary. A hosted execution service requires separate per-job isolation, output quotas, total wall-clock limits, cleanup, rate limits and a security review.

## Planned components

1. Browser workspace with multi-file editor, diagnostics and explicit top selection.
2. Board model based on Digilent Nexys2 documentation: eight switches, eight LEDs, four pushbuttons, four active-low common-anode digits and a 50 MHz virtual clock.
3. Three.js model with orbit, zoom, clickable controls and independently animated board components. The renderer must consume simulation signals rather than implement circuit logic.
4. Live simulator bridge (VPI or an equivalent event-driven integration), with timestamped input changes and outputs. Testbench playback and live board mode must be separate.
5. Explicit signal and UCF mapping, with direction/width validation, active-low handling, and unknown/high-impedance values preserved.
6. Waveform display and reproducible DLD lab fixtures: combinational decoder, sequence detector, counter, shift register.
7. Compatibility matrix and browser tests before any public deployment.

## Boundaries

Icarus supports common standard Verilog modeling styles and a subset of SystemVerilog. Additional simulator backends and vendor library models may extend coverage. No guarantee of every HDL construct, arbitrary foreign-language extensions, physical timing, actual bitstream generation or electrical behavior.

References:
- https://steveicarus.github.io/iverilog/
- https://digilent.com/reference/programmable-logic/nexys-2/start
