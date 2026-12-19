#!/usr/bin/env python3
"""
The star field around the Sun from the HYG database (Hipparcos + Yale Bright Star + Gliese).

  python3 -I make_stars.py hygdata_v41.csv ../../assets/cosmic/hyg-stars.bin

Source: HYG v4.1, David Nash / astronexus, https://github.com/astronexus/HYG-Database
(hyg/CURRENT/hygdata_v41.csv; now also https://codeberg.org/astronexus/hyg). Licence CC BY-SA
4.0. HYG v4.x has the same data as v3.8 (the last v3; the major version changed for the
licence) and contains no Gaia data. The output file is a derived database and is likewise
CC BY-SA 4.0 (credit: "HYG database v4.1, astronexus, CC BY-SA 4.0").

Kept: every star with a measured distance (dist < 100000 pc), except the Sun (drawn as its own
node) and α Centauri A (HIP 71683, also its own node).

Output (little-endian):
  'HYG1', uint32 count, then per star, sorted by absolute magnitude (brightest first):
  float32 x, y, z  galactic cartesian, parsecs, from the Sun (x → Galactic Centre,
                   y → l = 90°, z → north galactic pole); the equatorial → galactic
                   rotation is the Hipparcos one (same matrix as engine/spike-graph.ts)
  int16  absmag × 100
  int16  B−V colour index × 1000 (missing → 0.65, a G star)
"""
import csv
import struct
import sys

EQ_TO_GAL = (
    (-0.0548755604, -0.8734370902, -0.4838350155),
    (0.4941094279, -0.4448296300, 0.7469822445),
    (-0.8676661490, -0.1980763734, 0.4559837762),
)


def main():
    src, out = sys.argv[1], sys.argv[2]
    rows = []
    with open(src, newline='', encoding='utf-8') as f:
        for r in csv.DictReader(f):
            try:
                dist = float(r['dist'])
            except ValueError:
                continue
            if not (0 < dist < 100000):
                continue
            if r['proper'] == 'Sol' or r['hip'] == '71683':
                continue
            x, y, z = float(r['x']), float(r['y']), float(r['z'])
            g = [sum(EQ_TO_GAL[i][j] * (x, y, z)[j] for j in range(3)) for i in range(3)]
            try:
                absmag = float(r['absmag'])
            except ValueError:
                continue
            try:
                ci = float(r['ci'])
            except ValueError:
                ci = 0.65
            rows.append((absmag, g, ci))
    rows.sort(key=lambda t: t[0])
    with open(out, 'wb') as f:
        f.write(b'HYG1')
        f.write(struct.pack('<I', len(rows)))
        for absmag, g, ci in rows:
            f.write(struct.pack('<fffhh', g[0], g[1], g[2], int(round(max(-327, min(327, absmag)) * 100)), int(round(max(-0.5, min(2.5, ci)) * 1000))))
    print('stars', len(rows))


if __name__ == '__main__':
    main()
