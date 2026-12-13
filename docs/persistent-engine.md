# Resumable Icarus runtime — verification gate

The stable Pages runtime invokes VVP synchronously and terminates it after each simulation. Reusing a worker alone cannot preserve the scheduler. Icarus provides an interactive stop boundary and library entry point; the pinned VeriSim build is therefore modified to compile an **independent** Asyncify-enabled VVP binary.

- `scripts/build-persistent.sh` retrieves the same upstream revision and GPL source used by BoardRun, applies the upstream patch and the repository's cooperative stop-hook patch, and builds a separate artifact. No production engine files are overwritten.
- `tests/persistent-runtime.mjs` compiles one real Verilog design, starts one VVP runtime, pauses its scheduler, passes input/clock commands through its virtual filesystem, resumes it and checks up/down counting and one million real clock pulses. The runtime is not restarted between commands.
- The dedicated GitHub Actions workflow must pass before the runtime artifact is available. It also includes corresponding source references, recipes, patches and license.
- Browser integration remains a separate step: a worker must implement the command queue, bounded VCD windows, error handling/timeouts, cancellation, reset, source snapshots, and deterministic output sampling. The persistent build/test is not yet connected to the production board or Pages publishing.
- The production engine retains ordered, bounded input replay. Its batched-clock mode is not a continuous 50 MHz wall-clock emulator and does not yet support arbitrary large divider circuits.

References: https://steveicarus.github.io/iverilog/usage/vvp_library.html ; https://steveicarus.github.io/iverilog/usage/vvp_debug.html ; https://emscripten.org/docs/porting/asyncify.html ; https://github.com/senolgulgonul/verisim/tree/3006b77269aede691484a541d8673e8d2201ea0a
