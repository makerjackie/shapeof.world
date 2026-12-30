"""Rebuild from repo root with blender -b --factory-startup --python-exit-code 1 -P scripts/cars/build.py."""

import argparse
from pathlib import Path
from math import isclose
import sys
import bpy

here = Path(__file__).resolve().parent
sys.dont_write_bytecode = True
sys.path.insert(0, str(here))
from surface import V
from body import body, door_edge, DOOR_ROWS, ARCH, HUB, AXLE
from structure import structure
from cabin import cabin
from suspension import suspension
from systems import systems
from wheels import running_gear, TRACK


from export import blender, write


# The simulation uses the original survey as its coordinate system.
# The new transverse sections are narrower. Map both the surface and its
# inverse-transpose normals once at export, not with a scale on the camera.
LATERAL = 0.836


def fit_station(name, p, n):
    k = 1 if name in ('DiscFront', 'DiscRear', 'Mounts', 'Transmission') else LATERAL
    x, y, z = p
    # Lower the roof without disturbing the wheel contacts or the cowl.
    t = min(1, max(0, (y - 0.856) / 0.35))
    f = t * t * (3 - 2 * t)
    h = y - 0.108 * (y - 0.856) * f
    dh = 1 - 0.108 * (f + (y - 0.856) * 6 * t * (1 - t) / 0.35)
    if name == 'Handwheel':
        h = 0.807 + (y - 0.807) * LATERAL
        dh = LATERAL
    normal = V((n[0], n[1] / dh, n[2] / k))
    if normal.length_squared:
        normal.normalize()
    return blender((x, h, z * k)), blender(normal)


def check_geometry(doc):
    """Check the exported Y-up asset, including the shared wheel instances."""
    nodes = {n['name']: n for n in doc['nodes']}
    for part in (
        'Shell',
        'Liners',
        'Hood',
        'Hatch',
        'Canopy',
        'DoorL',
        'DoorR',
        'Cabin',
        'Cell',
        'Suspension',
        'Transmission',
        'Mounts',
        'Steering',
        'Electrical',
    ):
        assert part in nodes and 'mesh' in nodes[part], part

    def bounds(part, finish=None):
        mesh = doc['meshes'][nodes[part]['mesh']]
        xyz = [
            doc['accessors'][p['attributes']['POSITION']]
            for p in mesh['primitives']
            if not finish or doc['materials'][p['material']]['name'] == finish
        ]
        return [[op(a[key][i] for a in xyz) for i in range(3)] for key, op in [('min', min), ('max', max)]]

    def near(a, b):
        assert isclose(a, b, abs_tol=0.00001), (a, b)

    assert ARCH > HUB
    for v in DOOR_ROWS:
        for front in (True, False):
            near(abs(door_edge(v, front, True) - door_edge(v, front, False)), 0.004)
    for end, x, track, diameter, width in [
        ('Front', AXLE, TRACK[0], 0.320, 0.028),
        ('Rear', -AXLE, TRACK[1], 0.300, 0.012),
    ]:
        lo, hi = bounds('Disc' + end + 'R', 'Rotor')
        near(hi[0] - lo[0], diameter)
        near(hi[2] - lo[2], width)
        for side, sign in [('L', -1), ('R', 1)]:
            wheel = 'Wheel' + end + side
            hub = nodes[wheel]['translation']
            assert hub == nodes['Disc' + end + side]['translation']
            for coord, target in zip(hub, (x, HUB, sign * track * LATERAL * 0.5)):
                near(coord, target)
            lo, hi = bounds(wheel, 'Tread')
            near(hub[1] + lo[1], 0)
            near(hi[1], HUB)
    lo, hi = bounds('Shell')
    assert 1.895 < hi[2] - lo[2] < 1.905
    assert 4.75 < hi[0] - lo[0] < 4.77
    assert 1.35 < bounds('Canopy')[1][1] < 1.36
    assert 0.159 < bounds('BrakePedal')[1][2] - bounds('BrakePedal')[0][2] < 0.161
    print(
        'Body mm (length, width without mirrors, height, width with mirrors)',
        [
            round(1000 * d, 2)
            for d in (
                hi[0] - lo[0],
                hi[2] - lo[2],
                bounds('Canopy')[1][1],
                bounds('MirrorR')[1][2] - bounds('MirrorL')[0][2],
            )
        ],
    )


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--clay', action='store_true')
    parser.add_argument('--quick', action='store_true')
    parser.add_argument('--out', type=Path)
    args = parser.parse_args(sys.argv[sys.argv.index('--') + 1 :] if '--' in sys.argv else [])
    bpy.ops.wm.read_factory_settings(use_empty=True)
    body()
    running_gear()
    structure()
    cabin()
    suspension()
    systems()
    default_file = 'out/clay.glb' if args.clay else 'public/assets/car-teardown/v4/coupe.glb'
    write(
        (args.out or here.parents[1] / default_file).resolve(),
        args.clay,
        args.quick,
        fit_station,
        check_geometry,
        lateral=LATERAL,
        extra_bytes=685492,
        extra_triangles=203488,
    )
