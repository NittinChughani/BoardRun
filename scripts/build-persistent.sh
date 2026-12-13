#!/usr/bin/env bash
# Rebuild the pinned GPL Icarus runtime with an asynchronous stop boundary.
# Never overwrite the stable browser runtime. Built/tested by a separate workflow.
set -euo pipefail
ROOT=$(cd "$(dirname "$0")/.." && pwd)
WORK=$(mktemp -d)
trap 'rm -rf "$WORK"' EXIT
REF=3006b77269aede691484a541d8673e8d2201ea0a
git init -q "$WORK/verisim"
git -C "$WORK/verisim" fetch --depth=1 https://github.com/senolgulgonul/verisim.git "$REF"
git -C "$WORK/verisim" checkout --detach FETCH_HEAD
mkdir -p "$WORK/build"
git init -q "$WORK/build/iverilog"
git -C "$WORK/build/iverilog" remote add origin https://github.com/steveicarus/iverilog.git
# The upstream recipe pins c7530db; fetch source and resolve that exact commit.
git -C "$WORK/build/iverilog" fetch --filter=blob:none origin
git -C "$WORK/build/iverilog" checkout --detach c7530db
git -C "$WORK/build/iverilog" apply "$WORK/verisim/build/iverilog-wasm.patch"
python3 "$ROOT/scripts/patch-persistent.py" "$WORK/build/iverilog/vvp/stop.cc" "$WORK/verisim/build/build.sh"
# Upstream smoke test uses the synchronous CLI; the added asynchronous test is separate.
WORK="$WORK/build" bash "$WORK/verisim/build/build.sh"
mkdir -p "$ROOT/build/persistent-engine/source"
for f in ivlpp.js ivlpp.wasm ivl.js ivl.wasm vvp.js vvp.wasm; do
  cp "$WORK/build/out/$f" "$ROOT/build/persistent-engine/$f"
done
cp "$WORK/verisim/LICENSE" "$ROOT/build/persistent-engine/LICENSE"
cp "$WORK/verisim/build/"{build.sh,iverilog-wasm.patch,test-e2e.mjs} "$ROOT/build/persistent-engine/source/"
cp "$ROOT/scripts/"{build-persistent.sh,patch-persistent.py} "$ROOT/build/persistent-engine/source/"
git -C "$WORK/build/iverilog" diff -- vvp/stop.cc > "$ROOT/build/persistent-engine/source/boardrun-stop.patch"
printf 'Icarus Verilog GPL-2.0-or-later; source https://github.com/steveicarus/iverilog/tree/c7530db\nVeriSim pinned source https://github.com/senolgulgonul/verisim/tree/%s\nModified build and patches included in source/.\n' "$REF" > "$ROOT/build/persistent-engine/SOURCE.txt"
