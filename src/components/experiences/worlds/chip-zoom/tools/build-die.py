"""Build the whole-die textures for the opening shot from the real Caravel GDS.

Reads the pinned Caravel full-chip GDS (efabless/caravel, Apache-2.0) and writes,
for the whole die (3588 x 5188 um), one greyscale image per "what you see from
above" class: the exact area fraction of each texel where that layer is the top-most
conductor. Seen from above, met5 hides everything under it, met4 shows only where
there is no met5, and so on down to the front end (li1, poly, diffusion):

  m5  met5                      m4  met4 - met5               m3  met3 - (met4|met5)
  m2  met2 - (met3..met5)       m1  met1 - (met2..met5)       fe  (li1|poly|diff|tap) - (met1..met5)

The fractions come from KLayout's Region.rasterize (exact polygon area per pixel),
not from a screen renderer, so dense routing keeps its true density. The browser
mixes the classes in a shader; nothing is triangulated there. Pad openings (glass
cut, 76/20) are written as merged rectangles in um.

Usage (on the build machine, Python 3.12, KLayout and numpy; cwebp from libwebp):
  .venv/bin/python tools/build-die.py --gds <path>/caravel.gds.gz --out <dir> [--cwebp /opt/homebrew/bin/cwebp]

KLayout (GPL-3.0) is used only as an offline converter; none of its code is shipped.
"""
from __future__ import annotations

import argparse
import hashlib
import json
import subprocess
import time
from pathlib import Path

import numpy as np
import klayout.db as db

CARAVEL_COMMIT = '27cbe49c90ba5362ad52c9968dd98e035c30c74f'
CARAVEL_URL = f'https://raw.githubusercontent.com/efabless/caravel/{CARAVEL_COMMIT}/gds/caravel.gds.gz'
CARAVEL_GZ_SHA256 = '5d129edf0d68aa4d67438a6638c9a63e964b6f4d390968275cd525bd90b5f0ad'

# SKY130 GDS layer numbers (layer, datatype): skywater-pdk docs, rules/layers.
GDS = {
    'diff': (65, 20), 'tap': (65, 44), 'poly': (66, 20), 'li1': (67, 20),
    'met1': (68, 20), 'met2': (69, 20), 'met3': (70, 20), 'met4': (71, 20), 'met5': (72, 20), 'pad': (76, 20),
}
# Texel sizes in nm: desktop and phone versions of the same images.
SIZES = {'hi': 1752, 'lo': 3504}
CLASSES = ['m5', 'm4', 'm3', 'm2', 'm1', 'fe']


def region(layout: db.Layout, top: db.Cell, name: str) -> db.Region:
    layer = layout.find_layer(*GDS[name])
    r = db.Region(top.begin_shapes_rec(layer)) if layer is not None else db.Region()
    r.merge()
    return r


def classes(layout: db.Layout, top: db.Cell) -> dict[str, db.Region]:
    metals = {n: region(layout, top, n) for n in ('met5', 'met4', 'met3', 'met2', 'met1')}
    out: dict[str, db.Region] = {}
    above = db.Region()
    for n, key in (('met5', 'm5'), ('met4', 'm4'), ('met3', 'm3'), ('met2', 'm2'), ('met1', 'm1')):
        t = time.time()
        out[key] = metals[n] - above if not above.is_empty() else metals[n].dup()
        above = (above + metals[n]).merged()
        print(key, 'boolean', round(time.time() - t, 1), 's')
    t = time.time()
    fe = (region(layout, top, 'li1') + region(layout, top, 'poly') + region(layout, top, 'diff') + region(layout, top, 'tap')).merged()
    out['fe'] = fe - above
    print('fe boolean', round(time.time() - t, 1), 's')
    return out


def write_pgm(path: Path, img: np.ndarray) -> None:
    h, w = img.shape
    path.write_bytes(f'P5\n{w} {h}\n255\n'.encode() + img.tobytes())


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument('--gds', required=True)
    parser.add_argument('--out', required=True)
    parser.add_argument('--cwebp', default='/opt/homebrew/bin/cwebp')
    parser.add_argument('--quality', type=int, default=82)
    args = parser.parse_args()
    source = Path(args.gds).read_bytes()
    digest = hashlib.sha256(source).hexdigest()
    if digest != CARAVEL_GZ_SHA256:
        raise SystemExit(f'unexpected GDS checksum {digest}; download {CARAVEL_URL}')
    started = time.time()
    layout = db.Layout()
    layout.read(args.gds)
    top = layout.top_cell()
    if top.name != 'caravel' or layout.dbu != 0.001:
        raise SystemExit('expected top cell "caravel" with 1 nm database unit')
    die = top.bbox()
    out = Path(args.out)
    out.mkdir(parents=True, exist_ok=True)
    regions = classes(layout, top)
    manifest = {
        'schema': 1,
        'source': {'repository': 'https://github.com/efabless/caravel', 'commit': CARAVEL_COMMIT,
                   'file': 'gds/caravel.gds.gz', 'url': CARAVEL_URL, 'gzSha256': digest, 'license': 'Apache-2.0'},
        'tool': f'KLayout Python module {db.__version__} (offline only), cwebp',
        'dieUm': [die.left / 1000, die.bottom / 1000, die.right / 1000, die.top / 1000],
        'classes': CLASSES,
        'images': {},
    }
    for size_name, px in SIZES.items():
        nx = -(-die.width() // px)
        ny = -(-die.height() // px)
        info = {'texelUm': px / 1000, 'size': [nx, ny], 'originUm': [die.left / 1000, die.bottom / 1000], 'files': {}}
        for key in CLASSES:
            t = time.time()
            raw = regions[key].rasterize(db.Point(die.left, die.bottom), db.Vector(px, px), nx, ny)
            area = np.asarray(raw, dtype=np.float64) / float(px * px)
            # Rows come bottom-up (y = die bottom first); images are top-down.
            img = np.clip(np.round(np.flipud(area) * 255.0), 0, 255).astype(np.uint8)
            pgm = out / f'{key}-{size_name}.pgm'
            write_pgm(pgm, img)
            webp = out / f'{key}-{size_name}.webp'
            subprocess.run([args.cwebp, '-quiet', '-q', str(args.quality), '-m', '6', '-af', str(pgm), '-o', str(webp)], check=True)
            pgm.unlink()
            blob = webp.read_bytes()
            info['files'][key] = {'file': webp.name, 'bytes': len(blob), 'sha256': hashlib.sha256(blob).hexdigest(),
                                  'mean': round(float(area.mean()), 4)}
            print(size_name, key, nx, ny, len(blob), 'bytes', round(time.time() - t, 1), 's mean', round(float(area.mean()), 4))
        manifest['images'][size_name] = info
    pads = []
    for poly in region(layout, top, 'pad').each():
        b = poly.bbox()
        pads.append([b.left / 1000, b.bottom / 1000, b.right / 1000, b.top / 1000])
    pads.sort(key=lambda r: (r[1], r[0]))
    manifest['padsUm'] = pads
    (out / 'die.json').write_text(json.dumps(manifest, indent=1) + '\n')
    print('pads', len(pads), 'done in', round(time.time() - started, 1), 's')


if __name__ == '__main__':
    main()
