"""Rebuild from repo root with blender -b --factory-startup --python-exit-code 1 -P scripts/cars/build.py."""

import argparse
from pathlib import Path
import hashlib
import json
from math import isfinite, isclose
import struct
import sys
import bpy

here = Path(__file__).resolve().parent
sys.dont_write_bytecode = True
sys.path.insert(0, str(here))
from surface import parts, instances
from body import body, door_edge, DOOR_ROWS, ARCH, HUB, AXLE
from structure import structure
from cabin import cabin
from suspension import suspension
from systems import systems
from wheels import running_gear, TRACK


def blender(v):
    return v[0], -v[2], v[1]


def make_mesh(name, group):
    verts, polys, ns, indices, materials = [], [], [], [], []
    for mat, (pts, fs, custom) in group.items():
        base = len(verts)
        verts.extend(blender(p) for p in pts)
        polys.extend([i + base for i in f] for f in fs)
        ns.extend(blender(n) for n in custom)
        indices.extend([len(materials)] * len(fs))
        materials.append(bpy.data.materials.get(mat) or bpy.data.materials.new(mat))
    assert verts and polys and len(verts) == len(ns), name
    assert all(isfinite(x) for values in (verts, ns) for v in values for x in v), name
    data = bpy.data.meshes.new(name)
    data.from_pydata(verts, [], polys)
    for m in materials:
        data.materials.append(m)
    data.polygons.foreach_set('material_index', indices)
    data.shade_smooth()
    data.update()
    # Leave large flat end caps crisp. The rolled transitions carry normals of
    # their own while the stamped surfaces use the analytical limit normal.
    data.set_sharp_from_angle(angle=1.027)
    if any(x or y or z for x, y, z in ns):
        data.normals_split_custom_set_from_vertices(ns)
    return data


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
            for coord, target in zip(hub, (x, HUB, sign * track * 0.5)):
                near(coord, target)
            lo, hi = bounds(wheel, 'Tread')
            near(hub[1] + lo[1], 0)
            near(hi[1], HUB)
    lo, hi = bounds('Shell')
    print(
        'Body mm (length, width without mirrors, height, width with mirrors)',
        [
            round(1000 * d, 2)
            for d in (
                hi[0] - lo[0],
                hi[2] - lo[2],
                bounds('Canopy')[1][1],
                bounds('DoorR')[1][2] - bounds('DoorL')[0][2],
            )
        ],
    )


def write(dest, clay, quick=False):
    meshes = {name: make_mesh(name, group) for name, group in parts.items()}
    if not clay and not quick:
        from occlusion import bake

        bake(meshes)
    for name, data in meshes.items():
        for label, p, k in instances.get(name, [(name, (0, 0, 0), 1)]):
            obj = bpy.data.objects.new(label, data)
            bpy.context.collection.objects.link(obj)
            obj.location = blender(p)
            obj.scale.y = k
    bpy.context.view_layer.update()
    dest.parent.mkdir(exist_ok=True, parents=True)
    bpy.ops.export_scene.gltf(
        filepath=str(dest),
        export_format='GLB',
        export_yup=True,
        export_materials='EXPORT',
        export_vertex_color='ACTIVE',
        export_all_vertex_colors=False,
        export_animations=False,
        export_cameras=False,
        export_lights=False,
        export_draco_mesh_compression_enable=not clay,
        export_draco_mesh_compression_level=9,
        export_draco_position_quantization=16,
        export_draco_normal_quantization=12,
        export_draco_texcoord_quantization=13,
        export_draco_color_quantization=6,
    )
    buf = dest.read_bytes()
    doc = json.loads(buf[20 : 20 + struct.unpack_from('<I', buf, 12)[0]])
    check_geometry(doc)
    counts = [sum(doc['accessors'][p['indices']]['count'] // 3 for p in m['primitives']) for m in doc['meshes']]
    print('Triangles per mesh', dict(zip((m['name'] for m in doc['meshes']), counts)))
    total = sum(counts[n['mesh']] for n in doc['nodes'] if 'mesh' in n)
    print('Total', total)
    print(dest, len(buf), 'bytes', hashlib.sha256(buf).hexdigest())
    if not clay:
        assert 'KHR_draco_mesh_compression' in doc['extensionsRequired']
        # Include the existing v2 CAD bank in both budgets.
        assert len(buf) + 685492 <= 3000000
        assert total + 203488 <= 600000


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
    default_file = 'out/clay.glb' if args.clay else 'public/assets/car-teardown/v3/coupe.glb'
    write((args.out or here.parents[1] / default_file).resolve(), args.clay, args.quick)
