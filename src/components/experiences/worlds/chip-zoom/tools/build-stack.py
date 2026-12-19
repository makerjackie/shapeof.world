"""Build the opening scene's layout data from the real Caravel GDS.

Reads the pinned Caravel full-chip GDS (efabless/caravel, Apache-2.0), clips two
windows of the bottom-right die corner and writes compact, gzip-compressed binary
files for the browser. Nothing is triangulated in the browser: every conductor is
decomposed offline into trapezoids (most are rectangles) and drawn as instanced
prisms; every standard-size contact or via is one instanced square post.

Usage (on the build machine, Python 3.12):
  uv venv --python 3.12 .venv && uv pip install --python .venv/bin/python klayout==0.30.14
  .venv/bin/python tools/build-stack.py --gds <path>/caravel.gds.gz

The GDS (54.6 MB) is not kept in Git. Fetch it from the pinned commit below and
check the SHA-256 before running. KLayout (GPL-3.0) is used only as an offline
converter; none of its code is shipped to the browser.

Format "CZS1" (then gzip):
  'CZS1' | u32le header length | UTF-8 JSON header | pad to 4 | payload bytes
Coordinates are integers in units of 5 nm (the SKY130 manufacturing grid),
relative to header.origin. Each section is a stream of LEB128 varints:
  trap, axis 'h': per trapezoid  dy0, h, zz(dxa0), wa, zz(xb0-xa0), zz(xb1-xa1)
           (parallel edges horizontal; sorted by y0 then xa0; dy0 relative to the
            previous trapezoid, dxa0 relative to the previous xa0)
  trap, axis 'v': the same with x and y exchanged
  post: per square  dy, zz(dx)  (lower-left corner; sorted by y then x)
zz() is zigzag encoding for signed values.
"""
from __future__ import annotations

import argparse
import gzip
import hashlib
import json
import struct
import time
from pathlib import Path

import klayout.db as db

CARAVEL_COMMIT = '27cbe49c90ba5362ad52c9968dd98e035c30c74f'
CARAVEL_URL = f'https://raw.githubusercontent.com/efabless/caravel/{CARAVEL_COMMIT}/gds/caravel.gds.gz'
CARAVEL_GZ_SHA256 = '5d129edf0d68aa4d67438a6638c9a63e964b6f4d390968275cd525bd90b5f0ad'
UNIT_NM = 5

# SKY130 GDS layer numbers (layer, datatype): skywater-pdk docs, rules/layers.
GDS = {
    'nwell': (64, 20), 'diff': (65, 20), 'tap': (65, 44), 'poly': (66, 20), 'licon': (66, 44),
    'li1': (67, 20), 'mcon': (67, 44), 'met1': (68, 20), 'via1': (68, 44), 'met2': (69, 20),
    'via2': (69, 44), 'met3': (70, 20), 'via3': (70, 44), 'met4': (71, 20), 'via4': (71, 44),
    'met5': (72, 20), 'pad': (76, 20),
}
# Standard contact / via squares in nm (SKY130 periphery rules: licon.1, ct.1, via.1a, via2.1a, via3.1, via4.1).
POST_SIZE = {'licon': 170, 'mcon': 170, 'via1': 150, 'via2': 200, 'via3': 200, 'via4': 800}

# Bottom-right corner of the Caravel die (3588 x 5188 um): pads, the pad-ring buses,
# the power straps and part of the housekeeping block. Coordinates in um.
CORNER = (2948.0, 0.0, 3588.0, 640.0)
CORNER_LAYERS = ['met1', 'via1', 'met2', 'via2', 'met3', 'via3', 'met4', 'via4', 'met5', 'pad']
# A patch of housekeeping standard cells, with every front-end layer, for the close-up and
# the scan (each scanned level has real geometry under the camera, down to li1).
# Its right edge is the edge of the housekeeping block (x 3271.73 um).
CELLS = (3148.0, 460.0, 3272.0, 590.0)
CELL_LAYERS = ['nwell', 'diff', 'tap', 'poly', 'licon', 'li1', 'mcon']
# met1 runs better as vertical slabs, the rest horizontal (fewer pieces after decomposition).
AXIS = {'met1': 'v', 'met3': 'v', 'poly': 'v'}


def varint(out: bytearray, value: int) -> None:
    if value < 0:
        raise ValueError(value)
    while True:
        byte = value & 0x7F
        value >>= 7
        if value:
            out.append(byte | 0x80)
        else:
            out.append(byte)
            return


def zz(value: int) -> int:
    return value * 2 if value >= 0 else -value * 2 - 1


OFF_GRID = [0]


def to_units(v: int) -> int:
    # Layout database unit is 1 nm; drawn SKY130 vertices lie on the 5 nm grid.
    # Splitting a non-Manhattan polygon into trapezoids can create a vertex off
    # that grid; such vertices are rounded to the nearest 5 nm and counted.
    if v % UNIT_NM:
        OFF_GRID[0] += 1
    return round(v / UNIT_NM)


def clip(layout: db.Layout, top: db.Cell, name: str, box: db.Box) -> db.Region:
    layer = layout.find_layer(*GDS[name])
    if layer is None:
        return db.Region()
    return db.Region(top.begin_shapes_rec_touching(layer, box)) & db.Region(box)


def trapezoids(region: db.Region, axis: str, origin: tuple[int, int]) -> list[tuple[int, ...]]:
    mode = db.Polygon.TD_htrapezoids if axis == 'h' else db.Polygon.TD_vtrapezoids
    ox, oy = origin
    result = []
    for polygon in region.merged().each():
        for piece in polygon.decompose_trapezoids(mode):
            pts = [(p.x - ox, p.y - oy) for p in piece.each_point()]
            if axis == 'v':
                pts = [(y, x) for x, y in pts]
            ys = sorted({y for _, y in pts})
            if len(ys) != 2:
                raise ValueError(f'not a trapezoid: {pts}')
            y0, y1 = ys
            bottom = sorted(x for x, y in pts if y == y0)
            topx = sorted(x for x, y in pts if y == y1)
            xa0, xa1 = bottom[0], bottom[-1]
            xb0, xb1 = topx[0], topx[-1]
            result.append(tuple(to_units(v) for v in (y0, y1, xa0, xa1, xb0, xb1)))
    result.sort()
    return result


def encode_traps(traps: list[tuple[int, ...]]) -> bytes:
    out = bytearray()
    py = px = 0
    for y0, y1, xa0, xa1, xb0, xb1 in traps:
        varint(out, y0 - py)
        varint(out, y1 - y0)
        varint(out, zz(xa0 - px))
        varint(out, xa1 - xa0)
        varint(out, zz(xb0 - xa0))
        varint(out, zz(xb1 - xa1))
        py, px = y0, xa0
    return bytes(out)


def posts(region: db.Region, size: int, origin: tuple[int, int]) -> tuple[list[tuple[int, int]], db.Region]:
    """Split standard squares (kept as corner points) from any other shape."""
    ox, oy = origin
    points = set()
    other = db.Region()
    for polygon in region.each():
        box = polygon.bbox()
        if polygon.is_box() and box.width() == size and box.height() == size:
            points.add((to_units(box.bottom - oy), to_units(box.left - ox)))
        else:
            other.insert(polygon)
    return sorted(points), other


def encode_posts(points: list[tuple[int, int]]) -> bytes:
    out = bytearray()
    py = px = 0
    for y, x in points:
        varint(out, y - py)
        varint(out, zz(x - px))
        py, px = y, x
    return bytes(out)


def build(layout: db.Layout, top: db.Cell, window_um: tuple[float, ...], names: list[str]) -> tuple[bytes, dict]:
    box = db.DBox(*window_um).to_itype(layout.dbu)
    origin = (box.left, box.bottom)
    sections, payload, stats = [], bytearray(), {}
    regions: list[tuple[str, db.Region]] = []
    for name in names:
        region = clip(layout, top, name, box)
        if name == 'licon':
            # Contacts landing on poly start higher than those on active area.
            poly = clip(layout, top, 'poly', box)
            regions.append(('licon', region.not_overlapping(poly)))
            regions.append(('pcon', region.overlapping(poly)))
        else:
            regions.append((name, region))
    for name, region in regions:
        size = POST_SIZE.get('licon' if name == 'pcon' else name)
        if size:
            points, other = posts(region, size, origin)
            if points:
                data = encode_posts(points)
                sections.append({'layer': name, 'kind': 'post', 'size': size // UNIT_NM,
                                 'count': len(points), 'offset': len(payload), 'length': len(data)})
                payload += data
            region = other
            stats[name] = {'posts': len(points)}
        axis = AXIS.get(name, 'h')
        traps = trapezoids(region, axis, origin) if not region.is_empty() else []
        if traps:
            data = encode_traps(traps)
            sections.append({'layer': name, 'kind': 'trap', 'axis': axis, 'count': len(traps),
                             'offset': len(payload), 'length': len(data)})
            payload += data
        stats.setdefault(name, {})['trapezoids'] = len(traps)
    header = {
        'schema': 1, 'format': 'CZS1', 'unitNm': UNIT_NM,
        'origin': [origin[0] // UNIT_NM, origin[1] // UNIT_NM],
        'size': [box.width() // UNIT_NM, box.height() // UNIT_NM],
        'sections': sections,
    }
    head = json.dumps(header, separators=(',', ':')).encode()
    head += b' ' * (-(len(head)) % 4)
    blob = b'CZS1' + struct.pack('<I', len(head)) + head + bytes(payload)
    return gzip.compress(blob, compresslevel=9, mtime=0), {'stats': stats, 'rawBytes': len(blob)}


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument('--gds', required=True, help='path to caravel.gds.gz from the pinned commit')
    parser.add_argument('--out', default=str(Path(__file__).resolve().parents[1] / 'stack' / 'data'))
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
    out = Path(args.out)
    out.mkdir(parents=True, exist_ok=True)
    manifest = {
        'schema': 1,
        'source': {'repository': 'https://github.com/efabless/caravel', 'commit': CARAVEL_COMMIT,
                   'file': 'gds/caravel.gds.gz', 'url': CARAVEL_URL, 'gzSha256': digest,
                   'license': 'Apache-2.0', 'topCell': top.name,
                   'dieUm': [round(v, 3) for v in (top.dbbox().left, top.dbbox().bottom, top.dbbox().right, top.dbbox().top)]},
        'tool': f'KLayout Python module {db.__version__} (offline only)',
        'unitNm': UNIT_NM,
        'files': {},
    }
    for name, window, layers in (('corner', CORNER, CORNER_LAYERS), ('cells', CELLS, CELL_LAYERS)):
        blob, info = build(layout, top, window, layers)
        path = out / f'{name}.czs'
        path.write_bytes(blob)
        manifest['files'][name] = {'windowUm': list(window), 'layers': layers, 'bytes': len(blob),
                                   'sha256': hashlib.sha256(blob).hexdigest(), **info}
        print(name, len(blob), 'bytes gz;', info['rawBytes'], 'raw;', json.dumps(info['stats']))
    manifest['roundedOffGridVertices'] = OFF_GRID[0]
    (out / 'manifest.json').write_text(json.dumps(manifest, indent=2) + '\n')
    print('done in', round(time.time() - started, 1), 's')


if __name__ == '__main__':
    main()
