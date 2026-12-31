#!/usr/bin/env bash
# Render all the still parts of the room. No input assets or network access.
# Requirements: a C++17 compiler with threads, and the WebP command line tools.
set -euo pipefail
cd "$(dirname "$0")/../.."
source_dir=scripts/strange-attractors
dest=${1:-src/components/experiences/worlds/strange-attractors/art}
mkdir -p "$dest"
tmp=$(mktemp -d "${TMPDIR:-/tmp}/rotunda.XXXXXX")
trap 'rm -rf "$tmp"' EXIT
for model in observatory brass; do
  "${CXX:-c++}" -std=c++17 -O3 -ffast-math -pthread "$source_dir/$model.cpp" -o "$tmp/$model"
done
encode() {
  cwebp -quiet -m 6 -sharp_yuv -metadata none -q "$3" "$tmp/$1" -o "$dest/$2.webp"
}
"$tmp/observatory" wide 1920 14 "$tmp/wide.ppm"
# Reserve detail in the engraved wood and brass while keeping the large plate small.
cwebp -quiet -m 6 -sharp_yuv -metadata none -size 57600 -pass 8 "$tmp/wide.ppm" -o "$dest/rotunda.webp"
"$tmp/observatory" tall 896 14 "$tmp/tall.ppm"
encode tall.ppm dome 82
"$tmp/brass" "$tmp/knobs.ppm"
encode knobs.ppm brass 80
"$tmp/brass" post "$tmp/stand.pam"
encode stand.pam post 80
bash "$source_dir/cabinet.sh" "$dest"
