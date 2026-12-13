# Nexys2 testbench playback

Run from the repository root with Python and Icarus Verilog installed:

```sh
python -m boardrun.simulate --top nexys2_tb --output build/board examples/nexys2_demo.v examples/nexys2_tb.v
python -m boardrun.playback build/board/wave.vcd --mapping examples/nexys2_mapping.json --output build/board/playback.json
```

The JSON is a versioned renderer contract, not a separate logic simulator. Each frame contains the settled digital values at one VCD timestamp. Ticks are decimal strings (avoiding JavaScript integer rounding) and use the original VCD timescale. Unmapped or unknown values remain x, high impedance remains z. No arbitrary timing is invented. A final endTick records the end of the trace even if no board output changes.

Mapping keys: switches (8), buttons (4), LEDs (key: leds, 8), segments (8 including decimal point), anodes (4), clock (1). Supply full hierarchical VCD signal names, as in the example. Each bus is interpreted rightmost bit first (board bit 0). The segments use bit 0=a through bit 6=g, bit 7=decimal point; segments and anodes are active low. LED and switch logic is active high. VCD does not establish HDL port direction or UCF pin assignments. Mapping those belongs to live board mode.

Playback is read-only. It coalesces changes at the same timestamp and intentionally does not reproduce intra-timestamp delta cycles. It is limited to digital signals and 100,000 changed board frames. Live input injection, 3D rendering, multiplexed digit persistence and full waveform UI are subsequent work.
