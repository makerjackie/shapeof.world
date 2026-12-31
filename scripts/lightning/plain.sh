#!/bin/sh
# Run from the project root. Requires C++17 and cwebp.
set -eu
work=out/lightning-map
dest=src/components/experiences/worlds/lightning/art
mkdir -p "$work" "$dest"
trap 'rm "$work"/draw "$work"/plain.ppm' EXIT
${CXX:-c++} -std=c++17 -O3 scripts/lightning/plain.cpp -o "$work"/draw
"$work"/draw "$work"/plain.ppm
cwebp -quiet -sharp_yuv -resize 1920 1920 -m 6 -q 68 "$work"/plain.ppm -o "$dest"/plain.webp
du -h "$dest"/plain.webp
