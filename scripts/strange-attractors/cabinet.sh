#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/../.."
src=scripts/strange-attractors
dest=${1:-src/components/experiences/worlds/strange-attractors/art}
mkdir -p "$dest"
tmp=$(mktemp -d "${TMPDIR:-/tmp}/drawers.XXXXXX")
trap 'rm "$tmp"/*; rmdir "$tmp"' EXIT
"${CXX:-c++}" -std=c++17 -O3 -ffast-math -pthread "$src/cabinet.cpp" -o "$tmp/cabinet"
for item in cabinet drawers; do
  "$tmp/cabinet" "$item" "$tmp/$item.pam"
  cwebp -quiet -m 6 -sharp_yuv -metadata none -size 53000 -pass 8 "$tmp/$item.pam" -o "$dest/$item.webp"
done
