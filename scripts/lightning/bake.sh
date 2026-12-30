#!/bin/sh
# Run from the project root with a C++17 compiler and libwebp.
set -eu
work=out/lightning-volume
dest=src/components/experiences/worlds/lightning/art
mkdir -p "$work" "$dest"
trap 'rm -f "$work"/integrate "$work"/layer.pam' EXIT
${CXX:-c++} -std=c++17 -O3 scripts/lightning/storm.cpp -o "$work"/integrate
for layer in 0 1 2; do
  "$work"/integrate "$layer" "${WIDTH:-2040}" "$work"/layer.pam
  cwebp -quiet -m 6 -q 92 -alpha_q 91 "$work"/layer.pam -o "$dest"/cloud-field-"$layer".webp
  du -h "$dest"/cloud-field-"$layer".webp
done
