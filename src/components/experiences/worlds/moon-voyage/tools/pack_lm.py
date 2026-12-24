"""Thins NASA's lunar module and writes it as one small file.

blender -b -P pack_lm.py -- "Apollo Lunar Module.glb" eagle.bin
Model: Michael D. Carbajal, NASA 3D Resources (nasa/NASA-3D-Resources). NASA media, free to use.
File: 'MESH', vertices, triangles, scale (float), then deflated: positions (3 int16), normals (3 int8), material (uint8), corners (uint16).
Three's axes, metres, feet on the ground, hatch and ladder toward +z.
"""
import bpy, sys, struct, zlib
from collections import defaultdict
src, out = sys.argv[-2:]
bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.import_scene.gltf(filepath=src)
KIND = {'initialShadingGr.001': 0, 'blinn3SG.001': 0, 'blinn2SG.002': 1, 'blinn6SG.001': 1, 'blinn1SG.002': 2, 'blinn9SG.001': 3, 'blinn4SG.002': 4, 'blinn7SG.002': 4, 'blinn5SG.002': 5, 'blinn10SG.001': 4, 'blinn8SG.001': 3, 'blinn12SG.001': 3}
S = 9.4 / 6.427; total = 0; V = []; F = []; seen = {}
for o in [o for o in bpy.data.objects if o.type == 'MESH']:
    n = len(o.data.polygons); size = max(o.dimensions)
    if n == 760 and size < .06 and 'blinn10' not in o.data.materials[0].name: continue            # dots on the ends of antennas
    want = 48 if n == 760 else 70 if n in range(600, 830) and size < .3 else 500 if n == 6400 else 820 if n == 6240 else 400 if n == 3040 else 560 if n == 2384 else n // 2 if n in (480, 960, 720, 592) else n
    bpy.context.view_layer.objects.active = o; o.select_set(True)
    w = o.modifiers.new('w', 'WELD'); w.merge_threshold = 1e-4
    if want < n: d = o.modifiers.new('d', 'DECIMATE'); d.ratio = want / n
    e = o.evaluated_get(bpy.context.evaluated_depsgraph_get()); m = e.to_mesh(); m.calc_loop_triangles(); W = o.matrix_world; N = W.to_3x3().inverted().transposed(); flip = W.determinant() < 0
    mats = [s.material.name if s.material else '' for s in o.material_slots]
    fn = [p.normal.copy() for p in m.polygons]; around = defaultdict(list)
    for p in m.polygons:
        for v in p.vertices: around[v].append((p.index, p.area))
    for t in m.loop_triangles:
        kind = KIND.get(mats[t.material_index] if mats else '', 0); ids = []
        if o.name == 'pCube2' and kind == 1: kind = 1
        a = fn[t.polygon_index]
        for v in t.vertices:
            # Soft where the surface bends less than 40 degrees, a crisp edge where it bends more.
            s = a * 0
            for i, area in around[v]:
                if fn[i].dot(a) > .766: s = s + fn[i] * area
            q = (W @ m.vertices[v].co) * S; k = (N @ (s if s.length > 1e-9 else a)).normalized()
            key = (round(q.x * 4000), round((q.z) * 4000), round(-q.y * 4000), round(k.x * 127), round(k.z * 127), round(-k.y * 127), kind)
            i = seen.get(key)
            if i is None: i = seen[key] = len(V); V.append(key)
            ids.append(i)
        if len(set(ids)) == 3: F.append(ids[::-1] if flip else ids)
    o.select_set(False); e.to_mesh_clear()
low = min(v[1] for v in V); V = [(v[0], v[1] - low, *v[2:]) for v in V]
F.sort(key=lambda f: min(f)); assert len(V) < 65536
cols = b''.join(struct.pack(f'<{len(V)}h', *(v[i] for v in V)) for i in range(3)) + b''.join(struct.pack(f'<{len(V)}b', *(v[i] for v in V)) for i in (3, 4, 5)) + bytes(v[6] for v in V) + b''.join(struct.pack(f'<{len(F)}H', *(f[i] for f in F)) for i in range(3))
c = zlib.compressobj(9, zlib.DEFLATED, -15); body = c.compress(cols) + c.flush()
open(out, 'wb').write(b'MESH' + struct.pack('<IIf', len(V), len(F), 1 / 4000) + body)
print('RESULT vertices', len(V), 'triangles', len(F), 'KB', len(body) // 1024, 'top', max(v[1] for v in V) / 4000, 'wide', max(v[0] for v in V) / 2000)
