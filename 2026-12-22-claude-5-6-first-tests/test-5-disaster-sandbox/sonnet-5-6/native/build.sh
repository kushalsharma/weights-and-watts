#!/usr/bin/env bash
# Rebuilds public/sim.wasm. Only needed if you change the C++; a built copy ships with the project.
# Needs zig:  pip install ziglang   (or set ZIG="/path/to/zig")
set -euo pipefail
cd "$(dirname "$0")"
ZIG=${ZIG:-"python3 -m ziglang"}
$ZIG c++ -target wasm32-freestanding -O3 -msimd128 -mbulk-memory -ffast-math -fno-finite-math-only \
  -fno-exceptions -fno-rtti -fno-threadsafe-statics -nostdlib -Wall -Wno-unused-function -Wno-unused-variable \
  -Wl,--no-entry -Wl,--export-dynamic -Wl,--initial-memory=201326592 -Wl,-z,stack-size=1048576 -Wl,--strip-all \
  -o ../public/sim.wasm sim.cpp
ls -la ../public/sim.wasm
