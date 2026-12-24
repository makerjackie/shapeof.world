#!/bin/sh
# Compiles net.c to WebAssembly. Needs zig (python -m pip install ziglang), which brings its own clang.
# sh build.sh <zig command> <out folder>
set -e; cd "$(dirname "$0")"; ZIG=${1:-zig}; OUT=${2:-../art}
for v in "net simd128" "net-plain generic"; do set -- $v
  cpu=generic; [ $2 = simd128 ] && cpu=generic+simd128
  $ZIG cc -target wasm32-freestanding -mcpu=$cpu+bulk_memory+nontrapping_fptoint -O3 -ffp-contract=off -fno-builtin -nostdlib -Wl,--no-entry -Wl,--strip-all -Wl,-z,stack-size=16384 -o "$OUT/$1.wasm" net.c
done; ls -l "$OUT"/net*.wasm
