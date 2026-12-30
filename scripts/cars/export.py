"""Export movable assemblies with their limit normals, contact and seam attributes."""

import hashlib
import json
from math import isfinite
import struct
import bpy
from surface import parts, instances


def blender(v):
    return v[0], -v[2], v[1]


def make_mesh(name, group, transform):
    verts, polys, ns, indices, materials = [], [], [], [], []
    for mat, (pts, fs, custom) in group.items():
        base = len(verts)
        for p, n in zip(pts, custom):
            point, normal = transform(name, p, n)
            verts.append(point)
            ns.append(normal)
        polys.extend([i + base for i in f] for f in fs)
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


def write(dest, clay, quick, transform, check_geometry, *, lateral=1.0, groups=None, extra_bytes=0, extra_triangles=0):
    meshes = {name: make_mesh(name, group, transform) for name, group in parts.items()}
    if not clay and not quick:
        from occlusion import bake

        bake(meshes, groups)
    if not clay:
        from occlusion import paint_edges

        paint_edges(meshes, transform)
    for name, data in meshes.items():
        for label, p, k in instances.get(name, [(name, (0, 0, 0), 1)]):
            obj = bpy.data.objects.new(label, data)
            bpy.context.collection.objects.link(obj)
            obj.location = blender((p[0], p[1], p[2] * lateral))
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
        export_draco_normal_quantization=14,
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
        assert len(buf) + extra_bytes <= 3000000
        assert total + extra_triangles <= 600000
