# Resumable Icarus runtime — verification gate

The original bounded-replay runtime invokes VVP synchronously and terminates it after each simulation. Reusing a worker alone cannot preserve the scheduler. Icarus provides an interactive stop boundary and library entry point; the pinned VeriSim build is therefore modified to compile an **independent** Asyncify-enabled VVP binary.

- `scripts/build-persistent.sh` retrieves the same upstream revision and GPL source used by BoardRun, applies the upstream patch and the repository's cooperative stop-hook patch, and builds a separate artifact. No production engine files are overwritten.
- `tests/persistent-runtime.mjs` compiles one real Verilog design, starts one VVP runtime, pauses its scheduler, passes input/clock commands through its virtual filesystem, resumes it and checks up/down counting and one million real clock pulses. The runtime is not restarted between commands.
- The dedicated GitHub Actions workflow must pass before the runtime artifact is available. It also includes corresponding source references, recipes, patches and license.
- The integration uses a dedicated worker and bounded sampled board trace; Pages builds require a successfully verified runtime.
- The browser uses persistent scheduler commands when the verified runtime is present. Optional local builds without it and the native local bridge retain bounded replay. Accelerated commands execute up to one million actual clock cycles, not an exact 50 MHz wall-clock emulator. Live waveform capture retains a bounded recent set of board samples; use a testbench for full internal transitions.

References: https://steveicarus.github.io/iverilog/usage/vvp_library.html ; https://steveicarus.github.io/iverilog/usage/vvp_debug.html ; https://emscripten.org/docs/porting/asyncify.html ; https://github.com/senolgulgonul/verisim/tree/3006b77269aede691484a541d8673e8d2201ea0a

## Build and verify locally

On Ubuntu 24.04 or WSL with Ubuntu, install Node.js 20+ and the host build dependencies, then run from the repository root:

```sh
sudo apt-get update
sudo apt-get install -y git make autoconf gperf bison flex python3 iverilog
bash scripts/build-persistent.sh
node tests/persistent-runtime.mjs
printf '{"protocol":1}\n' > build/persistent-engine/ready.json
```

Only create the marker after the verification succeeds. The pinned upstream recipe downloads Emscripten 6.0.0 and builds the compiler/runtime. Follow the README's example trace generation steps before running:

```sh
npm install
npm run build:pages -- --require-persistent
python -m http.server 8000 --bind 127.0.0.1 --directory dist
```

Open the browser workspace. The live connection strip identifies persistent state after connecting a circuit. Without this build, the local static version explicitly uses bounded replay. The optional native loopback bridge keeps its own trusted Icarus simulation path. GitHub Pages builds require the verified runtime and retain the corresponding source recipes.
