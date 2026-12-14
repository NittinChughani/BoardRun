# Security and performance review

Scope: the static Pages build, browser HDL execution, live scheduler, local project storage, VCD ingestion, optional trusted native bridge and offline caching. This is a source review and automated regression plan, not an independent penetration test.

## Controls reviewed and strengthened

| Area | Controls |
| --- | --- |
| Source execution | Separate workers; 30-second compile/command watchdog; explicit generation, top and filename allowlists; bounded project and preprocessor output; persistent worker termination on reset/edit/error. |
| State and clock | One scheduler per connected DUT; ordered command queue; bounded backlog; up to one million real pulses per command; no accumulated input replay on the persistent path. |
| Trace memory | Fixed recent-frame retention; accelerated clock mode captures selected real transitions plus command endpoints; explicit sampled/trimmed metadata; VCD size, token, signal and transition caps; bit-index bounds. |
| Project import | Versioned JSON with explicit field allowlists, filename and UTF-8 size validation, duplicate rejection, local quotas; no automatic execution upon import. |
| UI | HDL, project names and diagnostics rendered as text; same-origin static CSP with no remote scripts, object embeds or form submissions; referrer restricted. |
| PWA | Precache only versioned first-party static resources; no request-body, user-HDL, API or release-check caching; scope-specific cache cleanup. |
| Native bridge | Loopback-only, exact Host/Origin checks, JSON content type, request bounds, explicit file allowlist; removed unused dependency path access. Trusted code only. |
| Distribution | Pinned upstream compiler source, build verification, source attribution and reproducible Pages build; no external execution server. |

## Residual risks and limits

Arbitrary HDL is executable simulator input. It can contain infinite loops, very large arrays, simulator system tasks or pathological event patterns. Worker timeouts and quotas reduce resource abuse but cannot guarantee protection from memory exhaustion or browser/runtime vulnerabilities. Native Icarus can access the local user's resources and is not sandboxed. Static GitHub Pages does not provide configurable per-response security headers; the HTML CSP is not a substitute for a server-level policy or worker sandbox audit.

The fast clock is simulated time, not a 50 MHz wall-clock guarantee. For high-frequency output-changing designs, performance depends on the circuit and device. Live waveform history is bounded and sampled during accelerated bursts. Testbench VCD remains available for detailed internal traces within parser limits. Multiple projects are stored on this device; exported backups are recommended. Offline operation requires a successful initial cache installation and browser support.

## Verification

Native self-checking HDL and Docker smoke tests, existing Chromium regression suite, and extended Chromium/Firefox/WebKit tests cover persistent state, a million actual clock cycles, more than 512 input commands, scanned output, project backups, completion, SystemVerilog examples, offline execution and the branded 404 page. Check the exact release commit's GitHub Actions results before deployment. Physical board comparison, iOS/Android hardware testing and independent security assessment remain separate verification activities.
