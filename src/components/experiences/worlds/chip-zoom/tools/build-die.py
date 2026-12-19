"""Build the whole-die textures for the opening shot from the real Caravel GDS.

Reads the pinned Caravel full-chip GDS (efabless/caravel, Apache-2.0) and writes,
for the whole die (3588 x 5188 um), one greyscale image per "what you see from
above" class: the exact area fraction of each texel where that layer is the top-most
conductor. Seen from above, met5 hides everything under it, met4 shows only where
there is no met5, and so on down to the front end (li1, poly, diffusion):

  m5  met5                      m4  met4 - met5               m3  met3 - (met4|met5)
  m2  met2 - (met3..met5)       m1  met1 - (met2..met5)       fe  (li1|poly|diff|tap) - (met1..met5)

Two more images hold the shoulders of the glass where it drapes over the met5 lines
(the levels below are polished flat): rx, the area fraction where the top glass slopes
across x (a 1 um band outside every met5 edge facing +x or -x), and ry the same across y.
The browser lights each texel as a mix of flat glass and these two slopes, so the glints
along the met5 lines are a filtered quantity, never a per-pixel normal.

The fractions come from KLayout's Region.rasterize (exact polygon area per pixel),
not from a screen renderer, so dense routing keeps its true density. Every image is
also written as a mip pyramid made offline by exact 2 x 2 area averaging (a coverage
fraction is linear in area, so this is the correct minification); the grid is padded
to 2048 x 3072 so that every level halves exactly:

  <key>-0.webp  level 0, 1.752 um texels (desktop base)
  <key>-1.webp  level 1, 3.504 um texels (phone base, desktop level 1)
  <key>-t.webp  levels 2 to 11 in one atlas (see `tail` in die.json)

The browser mixes the classes in a shader; nothing is triangulated there. Pad openings
(glass cut, 76/20) are written as merged rectangles in um, and the boxes of the big
blocks (user project area, RAM128 macros, housekeeping, the core) from the hierarchy.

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
# Level-0 texel (nm) and the padded grid: 2048 x 3072 halves exactly down to 2 x 3.
TEXEL_NM = 1752
GRID = (2048, 3072)
CLASSES = ['m5', 'm4', 'm3', 'm2', 'm1', 'fe']
RIDGES = ['rx', 'ry']
# Width of the glass shoulder beside a met5 edge (nm). Illustrative: the passivation is
# about as thick as met5 is tall, so it drapes over each line with a shoulder about this wide.
RIDGE_NM = 1000
# Tail atlas: levels 2.. placed in one image; level 2 at the left, the rest in a column,
# each on a 16-pixel boundary with a gap, so the codec's blocks never mix two levels.
TAIL_FIRST = 2


def region(layout: db.Layout, top: db.Cell, name: str) -> db.Region:
    layer = layout.find_layer(*GDS[name])
    r = db.Region(top.begin_shapes_rec(layer)) if layer is not None else db.Region()
    r.merge()
    return r


def classes(layout: db.Layout, top: db.Cell) -> tuple[dict[str, db.Region], db.Region]:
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
    return out, metals['met5']


def ridges(m5: db.Region, w: int) -> dict[str, db.Region]:
    """Bands of width w just outside the met5 edges, split by the direction the glass slopes."""
    t = time.time()
    rx = ((m5.moved(w, 0) - m5) + (m5.moved(-w, 0) - m5)).merged()
    ry = ((m5.moved(0, w) - m5) + (m5.moved(0, -w) - m5)).merged()
    print('ridges', round(time.time() - t, 1), 's')
    return {'rx': rx, 'ry': ry}


def blocks(layout: db.Layout, top: db.Cell) -> dict[str, list]:
    """Boxes (um) of the big blocks: the core, the user project area, the RAM128 macros, housekeeping."""
    out: dict[str, list] = {'core': [], 'user': [], 'ram': [], 'housekeeping': []}
    for inst in top.each_inst():
        cell = layout.cell(inst.cell_index)
        if cell.name != 'caravel_core':
            continue
        box = inst.dcplx_trans * cell.dbbox()
        out['core'].append([round(box.left, 3), round(box.bottom, 3), round(box.right, 3), round(box.top, 3)])
        for child in cell.each_inst():
            c = layout.cell(child.cell_index)
            b = (inst.dcplx_trans * child.dcplx_trans) * c.dbbox()
            r = [round(b.left, 3), round(b.bottom, 3), round(b.right, 3), round(b.top, 3)]
            if c.name == 'user_project_wrapper':
                out['user'].append(r)
            elif c.name == 'RAM128':
                out['ram'].append(r)
            elif c.name == 'housekeeping':
                out['housekeeping'].append(r)
    for key in out:
        out[key].sort()
    return out


def write_pgm(path: Path, img: np.ndarray) -> None:
    h, w = img.shape
    path.write_bytes(f'P5\n{w} {h}\n255\n'.encode() + img.tobytes())


def halve(a: np.ndarray) -> np.ndarray:
    h, w = a.shape
    if h % 2 or w % 2:
        # Only the very last level (2 x 3 -> 1 x 1): the plain mean.
        return np.array([[a.mean()]])
    return 0.25 * (a[0::2, 0::2] + a[1::2, 0::2] + a[0::2, 1::2] + a[1::2, 1::2])


def tail_layout(levels: list[tuple[int, int]]) -> tuple[list[list[int]], tuple[int, int]]:
    """Place levels (w, h) in an atlas: the first at the left, the rest in a column to its right,
    each starting on a 16-pixel row with 16 pixels of gap. Returns [x, y, w, h] per level and the size."""
    places = []
    w0, h0 = levels[0]
    x = -(-w0 // 16) * 16 + 16
    y = 0
    width = x
    for i, (w, h) in enumerate(levels):
        if i == 0:
            places.append([0, 0, w, h])
            continue
        places.append([x, y, w, h])
        y += -(-h // 16) * 16 + 16
        width = max(width, x + -(-w // 16) * 16)
    height = max(h0, y)
    return places, (-(-width // 16) * 16, -(-height // 16) * 16)


def encode(out: Path, name: str, img: np.ndarray, cwebp: str, quality: int) -> dict:
    pgm = out / f'{name}.pgm'
    write_pgm(pgm, img)
    webp = out / f'{name}.webp'
    subprocess.run([cwebp, '-quiet', '-q', str(quality), '-m', '6', '-af', str(pgm), '-o', str(webp)], check=True)
    pgm.unlink()
    blob = webp.read_bytes()
    return {'file': webp.name, 'bytes': len(blob), 'sha256': hashlib.sha256(blob).hexdigest()}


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
    nx, ny = GRID
    if nx * TEXEL_NM < die.width() or ny * TEXEL_NM < die.height():
        raise SystemExit('grid does not cover the die')
    out = Path(args.out)
    out.mkdir(parents=True, exist_ok=True)
    regions, met5 = classes(layout, top)
    regions.update(ridges(met5, RIDGE_NM))
    sizes = []
    w, h = nx, ny
    while True:
        sizes.append((w, h))
        if w == 1 and h == 1:
            break
        w, h = (w // 2, h // 2) if (w % 2 == 0 and h % 2 == 0) else (1, 1)
    places, atlas = tail_layout(sizes[TAIL_FIRST:])
    rows = -(-die.height() // TEXEL_NM)
    origin = [die.left / 1000, die.bottom / 1000]
    manifest = {
        'schema': 2,
        'source': {'repository': 'https://github.com/efabless/caravel', 'commit': CARAVEL_COMMIT,
                   'file': 'gds/caravel.gds.gz', 'url': CARAVEL_URL, 'gzSha256': digest, 'license': 'Apache-2.0'},
        'tool': f'KLayout Python module {db.__version__} (offline only), cwebp',
        'dieUm': [die.left / 1000, die.bottom / 1000, die.right / 1000, die.top / 1000],
        'classes': CLASSES,
        'ridges': RIDGES,
        'ridgeUm': RIDGE_NM / 1000,
        # hi = level 0 (desktop), lo = level 1 (phones): the same pyramid; the tail holds levels 2..
        'images': {
            'hi': {'texelUm': TEXEL_NM / 1000, 'size': [nx, ny], 'originUm': origin, 'files': {}},
            'lo': {'texelUm': 2 * TEXEL_NM / 1000, 'size': [nx // 2, ny // 2], 'originUm': origin, 'files': {}},
        },
        'levels': [list(s) for s in sizes],
        'tail': {'first': TAIL_FIRST, 'size': list(atlas), 'places': places, 'files': {}},
        'means': {},
    }
    for key in CLASSES + RIDGES:
        t = time.time()
        raw = regions[key].rasterize(db.Point(die.left, die.bottom), db.Vector(TEXEL_NM, TEXEL_NM), nx, ny)
        # Rows come bottom-up (y = die bottom first); images are top-down, so the padding is at the top.
        area = np.flipud(np.asarray(raw, dtype=np.float64) / float(TEXEL_NM * TEXEL_NM))
        levels = [area]
        while levels[-1].shape != (1, 1):
            levels.append(halve(levels[-1]))
        q = [np.clip(np.round(level * 255.0), 0, 255).astype(np.uint8) for level in levels]
        manifest['means'][key] = round(float(area[ny - rows:, :].mean()), 4)
        hi = manifest['images']['hi']['files'][key] = encode(out, f'{key}-0', q[0], args.cwebp, args.quality)
        lo = manifest['images']['lo']['files'][key] = encode(out, f'{key}-1', q[1], args.cwebp, args.quality)
        tail = np.zeros((atlas[1], atlas[0]), dtype=np.uint8)
        for (x, y, w, h), level in zip(places, q[TAIL_FIRST:]):
            tail[y:y + h, x:x + w] = level
        tl = manifest['tail']['files'][key] = encode(out, f'{key}-t', tail, args.cwebp, min(100, args.quality + 8))
        print(key, 'levels', len(levels), 'bytes', hi['bytes'], lo['bytes'], tl['bytes'], round(time.time() - t, 1), 's mean', manifest['means'][key])
    pads = []
    for poly in region(layout, top, 'pad').each():
        b = poly.bbox()
        pads.append([b.left / 1000, b.bottom / 1000, b.right / 1000, b.top / 1000])
    pads.sort(key=lambda r: (r[1], r[0]))
    manifest['padsUm'] = pads
    manifest['blocksUm'] = blocks(layout, top)
    (out / 'die.json').write_text(json.dumps(manifest, indent=1) + '\n')
    print('pads', len(pads), 'done in', round(time.time() - started, 1), 's')


if __name__ == '__main__':
    main()
