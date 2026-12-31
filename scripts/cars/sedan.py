"""Rebuild from repo root with blender -b --factory-startup --python-exit-code 1 -P scripts/cars/sedan.py."""

import argparse
from pathlib import Path
import sys
import bpy

here = Path(__file__).resolve().parent
sys.dont_write_bytecode = True
sys.path.insert(0, str(here))

from surface import V, parts, mirror
from export import blender, write
from sedan_sections import write_profile, ARCH, OPEN, HUB, TRACK, PORT, AXLE
from sedan_body import charge_port, openings, flank, shoulder_blanks
from sedan_glazing import panels, roof_panels, mirrors, side_lights
from sedan_lamps import front, rear
from sedan_seats import furniture
from sedan_dash import dashboard


def sedan():
    openings()
    flank()
    shoulder_blanks()
    panels()
    roof_panels()
    mirrors()
    side_lights()
    furniture()
    dashboard()
    for key in ('Body', 'Gate', 'Windows', 'BackGlass'):
        mirror(key)
    charge_port()
    front()
    rear()
    # Merge all stationary pressings into one mesh per finish; moving
    # panels and seat rails stay addressable by the tour.
    from surface import mesh

    for part in ('Wiper', 'BodySocket', 'Nose', 'Tail', 'Flanks'):
        for mat, (vs, fs, ns) in parts.pop(part).items():
            mesh('Body', mat, vs, fs, ns)


def fit(name, p, n):
    return blender(p), blender(n)


def check(doc):
    def limits(names, mat=None):
        meshes = [doc['meshes'][n['mesh']] for n in doc['nodes'] if n['name'] in names]
        pos = [
            doc['accessors'][p['attributes']['POSITION']]
            for m in meshes
            for p in m['primitives']
            if not mat or doc['materials'][p['material']]['name'] == mat
        ]
        return [V([fn(a[key][i] for a in pos) for i in range(3)]) for key, fn in [('min', min), ('max', max)]]

    a, b = limits(parts)
    sides = limits(['Body'], 'Paint')
    print(
        'Body mm (length, width without mirrors, height, width with mirrors)',
        [round(x * 1000, 2) for x in (b.x - a.x, sides[1].z * 2, b.y, b.z - a.z)],
    )
    assert {n['name'] for n in doc['nodes']} == {
        'Body',
        'Gate',
        'Room',
        'Sliders',
        'Instruments',
        'Windows',
        'BackGlass',
        'Flap',
        'Socket',
    }
    assert abs(b.x - a.x - 4.8) < 0.002 and abs(b.y - 1.54) < 0.001
    assert abs(sides[1].z - sides[0].z - 1.92) < 0.002
    assert abs(a.z + b.z) < 0.0001 and abs(b.z * 2 - 2.177) < 0.002
    from sedan_sections import FRONT, REAR, belt, side, side_normal, panel_normal, skin, end, end_normal, SILL, GAP
    from sedan_body import door_loop
    from surface import seq, mix

    for d, x in [(-1, FRONT), (1, REAR)]:
        for t in seq(0, 1, 91):
            y = mix(SILL, belt(x), t)
            assert (side(x, y) - end(d, 1, t)).length < 0.000005
            assert (skin(x, t) - end(d, t, 1)).length < 0.000005
            assert end_normal(d, 0.99999, t).dot(side_normal(x, y)) > 0.9998
            assert end_normal(d, t, 0.99999).dot(panel_normal(x, t)) > 0.9998
    assert all((a - b).length < 0.00001 for a, b in zip(door_loop(False)[-21:], door_loop(True)[20::-1]))
    # A grazing reflected stripe must not fold back along the lower doors.
    for x in seq(-1, 1, 38):
        slopes = [side_normal(x, y).y for y in seq(SILL, belt(x), 68)]
        assert all(a < b for a, b in zip(slopes, slopes[1:]))
    # The reflected softbox must sweep out to the wing in a single pass.
    # A hollow above the lens makes the transverse normal reverse sign.
    brow = [panel_normal(FRONT, t).z for t in seq(0.5, 1, 84)]
    assert all(0 < a < b for a, b in zip(brow, brow[1:]))
    assert GAP == 0.004 and AXLE * 2 == 2.9 and HUB == 0.36 and TRACK == 0.812
    assert OPEN - HUB >= 0.026 and sides[1].z > TRACK + 0.117
    socket = limits(['Socket'])
    assert all(abs((a + b) / 2 - p) < 0.001 for a, b, p in zip(*socket, PORT))
    pads = limits(['Sliders'])
    assert pads[0].x - 0.105 > -0.71 and pads[1].x + 0.105 < 0.242
    assert HUB < OPEN < ARCH


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--clay', action='store_true')
    parser.add_argument('--quick', action='store_true')
    parser.add_argument('--out', type=Path)
    args = parser.parse_args(sys.argv[sys.argv.index('--') + 1 :] if '--' in sys.argv else [])
    bpy.ops.wm.read_factory_settings(use_empty=True)
    sedan()
    groups = [
        (['Body', 'Windows'], 0.145),
        (['Room', 'Instruments'], 0.169),
        (['Sliders'], 0.15),
        (['Socket'], 0.046),
        (['Flap'], 0.03),
        (['Gate', 'BackGlass'], 0.104),
    ]
    if not args.clay and not args.out:
        write_profile(here.parents[1] / 'src/components/experiences/worlds/electric-car/section-profile.ts')
    default_file = 'out/sedan-clay.glb' if args.clay else 'public/assets/electric-car/v2/sedan.glb'
    write((args.out or here.parents[1] / default_file).resolve(), args.clay, args.quick, fit, check, groups=groups)
