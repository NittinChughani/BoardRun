"""Add a cooperative Asyncify stop hook to the pinned Icarus source."""
from pathlib import Path
import sys

stop, recipe = (Path(p) for p in sys.argv[1:])
text = stop.read_text()
anchor = "void stop_handler(int rc)\n{"
if text.count(anchor) != 1:
    raise RuntimeError("Unexpected Icarus stop handler")
# A stop requested by the live wrapper pauses the actual VVP scheduler.
# The host supplies one command and resolves the Promise to resume execution.
# No hook: leave normal interactive mode untouched.
text = text.replace(anchor, """#include <emscripten.h>
#include "libvvp.h"

EM_ASYNC_JS(int, boardrun_pause, (), {
    if (typeof Module['boardrunPause'] !== 'function') return 0;
    await Module['boardrunPause']();
    return 1;
});

extern "C" EMSCRIPTEN_KEEPALIVE int boardrun_start()
{
    char path[] = "/sim.vvp";
    char* argv[] = {path, nullptr};
    vvp_init(nullptr, 1, argv);
    return vvp_run(path);
}

""" + anchor)
needle = '      vpi_mcd_printf(1,"** VVP Stop(%d) **\\n", rc);'
if text.count(needle) != 1:
    raise RuntimeError("Unexpected stop hook position")
text = text.replace(needle, "      if (boardrun_pause()) return;\n\n" + needle)
stop.write_text(text)
build = recipe.read_text()
# Match the upstream link line, not the compiler or preprocessor links.
needle = '-o "$OUT/vvp.js" "' + '${LINK_FLAGS[@]}' + '"'
if build.count(needle) != 1:
    raise RuntimeError("Unexpected VVP link recipe")
build = build.replace(needle, needle + " -sASYNCIFY=1 -sASYNCIFY_STACK_SIZE=131072")
build = build.replace("-sEXPORTED_RUNTIME_METHODS=callMain,FS", "-sEXPORTED_RUNTIME_METHODS=callMain,FS,ccall")
# The upstream recipe assumes version_tag.h already exists. A clean checkout
# needs the root Makefile's generated version header before subdirectory builds.
configure = "emconfigure ./configure --host=wasm32-unknown-emscripten"
if build.count(configure) != 1:
    raise RuntimeError("Unexpected Icarus configure recipe")
build = build.replace(configure, configure + "\nmake version_tag.h\ntest -s version_tag.h")
recipe.write_text(build)
