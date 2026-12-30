#!/bin/bash
# Tries the iOS file handler and the worlds in macOS WebKit. Needs only the command line tools.
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd); app=$(cd "$here/../../../.." && pwd); out=${SOW_CHECK_OUT:-$(mktemp -d)}
mkdir -p "$out"
swiftc -swift-version 5 -O -o "$out/check" "$here/../PageFiles.swift" "$here/main.swift" -framework AppKit -framework WebKit
"$out/check" "$app/runtime-dist/www" "$out" "${@:-lock}"
echo "Pictures: $out"
