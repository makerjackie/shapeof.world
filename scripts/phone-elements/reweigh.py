"""Fit the existing Blender layout to small revisions in the rock inventory."""
import json
import math
import struct
from pathlib import Path

world = Path(__file__).resolve().parents[2] / 'src/components/experiences/worlds/phone-elements'
target = json.loads((world / 'tools/rock-kg.json').read_text())
layout = json.loads((world / 'art/rocks.json').read_text())
path = world / 'art/rocks.bin'
blob = bytearray(path.read_bytes())
n = layout['count']
# tools/rocks.py writes column-major uint16 poses, radii in dm and group ids.
rows = list(struct.unpack_from(f'<{n * 16}H', blob))
for group, name in enumerate(layout['names']):
    stones = [i for i in range(n) if rows[15 * n + i] == group]
    kg = sum(2.7 * (4 / 3) * math.pi * (rows[14 * n + i] / 65535) ** 3 for i in stones)
    if abs(target[name] - kg) < 0.0005:
        continue
    scale = (target[name] / kg) ** (1 / 3)
    if abs(scale - 1) > 0.02:
        raise ValueError(f'Rebuild {name} in Blender for a change of this size.')
    for i in stones:
        rows[14 * n + i] = round(rows[14 * n + i] * scale)
        # Keep the mixed pile's landing sites. Scale each sorted heap about
        # its foot to keep neighbours touching and its base on the ground.
        for column, origin in enumerate([layout['at'][group], 0, 0], start=7):
            j = column * n + i
            anchor = (origin + 16) * 65535 / 32
            rows[j] = round(anchor + (rows[j] - anchor) * scale)
struct.pack_into(f'<{n * 16}H', blob, 0, *rows)
path.write_bytes(blob)
