"""Shapes, colours and the exporter shared by phone.py and rocks.py. Centimetres; x right, y up, z out of the screen."""
import bpy, bmesh, math, sys, os, json, random, struct
import numpy as np
from mathutils import Vector, Matrix
random.seed(7)
bpy.ops.wm.read_factory_settings(use_empty=True)
S = bpy.context.scene; S.render.engine = 'CYCLES'
try:
    pr = bpy.context.preferences.addons['cycles'].preferences; pr.compute_device_type = 'METAL'; pr.get_devices()
    for d in pr.devices: d.use = d.type == 'METAL'
    S.cycles.device = 'GPU'
except Exception as e: print('cpu', e)

# name: colour as seen on screen, roughness, metalness
MAT = {
 'frame': ((.66, .64, .61), .34, 1), 'machined': ((.74, .74, .74), .24, 1), 'plate': ((.50, .51, .53), .42, 1), 'steel': ((.78, .77, .75), .22, 1), 'can': ((.80, .79, .76), .30, 1),
 'copper': ((.93, .52, .33), .24, 1), 'coil': ((.90, .47, .27), .30, 1), 'gold': ((1., .77, .34), .20, 1), 'solder': ((.80, .80, .80), .26, 1), 'magnet': ((.66, .67, .70), .20, 1), 'tungsten': ((.50, .50, .52), .30, 1),
 'black': ((.045, .046, .05), .48, 0), 'gloss': ((.018, .018, .02), .12, 0), 'rubber': ((.06, .06, .062), .80, 0), 'epoxy': ((.085, .087, .095), .42, 0), 'graphite': ((.12, .12, .13), .46, .35), 'ferrite': ((.10, .095, .10), .55, .1),
 'pcb': ((1., 1., 1.), .38, 0), 'edge': ((.34, .37, .22), .7, 0), 'white': ((.86, .85, .82), .5, 0), 'cap': ((.68, .53, .38), .42, 0), 'cap2': ((.50, .36, .27), .42, 0), 'res': ((.07, .07, .08), .35, 0), 'tant': ((.92, .66, .16), .45, 0), 'choke': ((.30, .30, .32), .5, .3),
 'poly': ((.80, .47, .12), .28, .25), 'polyd': ((.16, .10, .06), .32, .2), 'foil': ((.80, .80, .81), .32, 1), 'pouch': ((.13, .135, .15), .36, .25), 'plastic': ((.20, .205, .22), .55, 0), 'split': ((.40, .39, .38), .5, 0),
 'lens': ((.03, .035, .06), .05, 0), 'coat': ((.10, .05, .20), .04, .6), 'back': ((.10, .30, .27), .16, 0), 'backring': ((.60, .58, .55), .20, 1), 'membrane': ((.86, .70, .40), .25, .5), 'flash': ((.95, .85, .45), .4, 0),
}
PARTS = {}
def add(part, me, mat, crease=38, id=0, paint=None, flat=False):
    o = bpy.data.objects.new(part, me); S.collection.objects.link(o); PARTS.setdefault(part, []).append(o)
    o['mat'] = mat; o['id'] = id; o['crease'] = crease; o['flat'] = flat
    if paint: o['paint'] = json.dumps(paint)
    return o
def mesh(bm, name='m', fix=True):
    if fix: bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free(); return me
def settle(cu, mw=None):
    o = bpy.data.objects.new('t', cu); S.collection.objects.link(o)
    me = bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get())); bpy.data.objects.remove(o)
    if mw: me.transform(mw)
    me.materials.clear(); return me
def rr(w, h, r, n=8, cx=0, cy=0):
    out = []
    for sx, sy, a in ((1, 1, 0), (-1, 1, 90), (-1, -1, 180), (1, -1, 270)):
        for i in range(n + 1): t = math.radians(a + 90 * i / n); out.append((cx + sx * (w / 2 - r) + r * math.cos(t), cy + sy * (h / 2 - r) + r * math.sin(t)))
    return out
def ring(r, n=32, cx=0, cy=0): return [(cx + r * math.cos(2 * math.pi * i / n), cy + r * math.sin(2 * math.pi * i / n)) for i in range(n)]
def plate(part, outline, z0, z1, mat, bev=.01, holes=(), res=1, **k):
    cu = bpy.data.curves.new('c', 'CURVE'); cu.dimensions = '2D'; cu.fill_mode = 'BOTH'; cu.extrude = max(1e-4, (z1 - z0) / 2 - bev); cu.bevel_depth = bev; cu.bevel_resolution = res; cu.offset = -bev
    for loop in [outline, *holes]:
        s = cu.splines.new('POLY'); s.points.add(len(loop) - 1); s.use_cyclic_u = True
        for q, p in zip(s.points, loop): q.co = (p[0], p[1], 0, 1)
    return add(part, settle(cu, Matrix.Translation((0, 0, (z0 + z1) / 2))), mat, **k)
def box(part, c, s, mat, bev=.008, seg=1, rot=None, open_bottom=0, **k):
    bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1); bmesh.ops.scale(bm, vec=s, verts=bm.verts)
    if open_bottom: bmesh.ops.delete(bm, geom=[f for f in bm.faces if f.normal.z * open_bottom < -.9], context='FACES')
    if bev: bmesh.ops.bevel(bm, geom=[e for e in bm.edges if len(e.link_faces) == 2], offset=bev, segments=seg, affect='EDGES', profile=.7)
    me = mesh(bm, fix=not open_bottom); me.transform(Matrix.Translation(c) @ (rot or Matrix())); return add(part, me, mat, **k)
def lathe(part, c, profile, mat, seg=48, rot=None, arc=None, **k):
    """profile: (radius, z) pairs."""
    bm = bmesh.new(); rows = []
    for r, z in profile: rows.append([bm.verts.new((r * math.cos(2 * math.pi * i / seg), r * math.sin(2 * math.pi * i / seg), z)) for i in range(seg if r > 1e-6 else 1)])
    for A, B in zip(rows, rows[1:]):
        for i in range(max(len(A), len(B))):
            v = [A[i % len(A)], A[(i + 1) % len(A)], B[(i + 1) % len(B)], B[i % len(B)]]; v = [q for j, q in enumerate(v) if q not in v[:j]]
            if len(v) > 2: bm.faces.new(v)
    me = mesh(bm); me.transform(Matrix.Translation(c) @ (rot or Matrix())); return add(part, me, mat, **k)
def sweep(part, W, H, R, profile, mat, n=14, closed=True, cuts=(), **k):
    """Carries a profile of (inset, z) around a rounded rectangle. cuts: outline spans in another material."""
    path = rr(W, H, R, n); extra = []
    for i, p in enumerate(path):
        q = path[(i + 1) % len(path)]; extra.append(p)
        ts = sorted(t for (x, y, half, _) in cuts for t in ((lambda d: ((x - p[0]) * d[0] + (y - p[1]) * d[1]) / (d[0] ** 2 + d[1] ** 2) if d[0] ** 2 + d[1] ** 2 > .5 and abs((x - p[0]) * d[1] - (y - p[1]) * d[0]) < .05 else -1)((q[0] - p[0], q[1] - p[1])),) if 0 < t < 1)
        L = math.dist(p, q)
        for t in ts:
            for g in (-.055, .055): extra.append((p[0] + (q[0] - p[0]) * (t + g / L), p[1] + (q[1] - p[1]) * (t + g / L)))
    path = extra; m = len(path); nrm = []
    for i in range(m):
        x, y = path[i]; ax, ay = max(-(W / 2 - R), min(W / 2 - R, x)), max(-(H / 2 - R), min(H / 2 - R, y)); d = Vector((x - ax, y - ay)); nrm.append(d.normalized())
    bm = bmesh.new(); rows = [[bm.verts.new((x - nv.x * d, y - nv.y * d, z)) for (x, y), nv in zip(path, nrm)] for d, z in profile]; cutf = {}
    pairs = list(zip(rows, rows[1:])) + ([(rows[-1], rows[0])] if closed else [])
    for A, B in pairs:
        for i in range(m):
            f = bm.faces.new((A[i], A[(i + 1) % m], B[(i + 1) % m], B[i])); mid = ((path[i][0] + path[(i + 1) % m][0]) / 2, (path[i][1] + path[(i + 1) % m][1]) / 2)
            if any(math.dist(mid, (x, y)) < half for x, y, half, _ in cuts): f.material_index = 1
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    split = [f.index for f in bm.faces if f.material_index == 1]; two = bm.copy(); bm.faces.ensure_lookup_table(); two.faces.ensure_lookup_table()
    bmesh.ops.delete(bm, geom=[f for f in bm.faces if f.material_index == 1], context='FACES'); bmesh.ops.delete(two, geom=[f for f in two.faces if f.material_index == 0], context='FACES')
    if cuts: add(part, mesh(two, fix=False), 'split', **k)
    else: two.free()
    return add(part, mesh(bm, fix=False), mat, **k)
def tube(part, pts, w, h, mat, closed=False, sides=6, up=(0, 0, 1), **k):
    """A wire: oval of width w and height h along the points."""
    P = [Vector(p) for p in pts]; n = len(P); bm = bmesh.new(); rows = []; up = Vector(up)
    for i in range(n):
        t = (P[(i + 1) % n] - P[i - 1] if closed else P[min(i + 1, n - 1)] - P[max(i - 1, 0)]).normalized(); s = t.cross(up); s = s.normalized() if s.length > 1e-5 else Vector((1, 0, 0)); u = s.cross(t)
        rows.append([bm.verts.new(P[i] + s * (w / 2 * math.cos(2 * math.pi * (j + .5) / sides)) + u * (h / 2 * math.sin(2 * math.pi * (j + .5) / sides))) for j in range(sides)])
    for i in range(n if closed else n - 1):
        A, B = rows[i], rows[(i + 1) % n]
        for j in range(sides): bm.faces.new((A[j], A[(j + 1) % sides], B[(j + 1) % sides], B[j]))
    if not closed: bm.faces.new(rows[0]); bm.faces.new(rows[-1][::-1])
    return add(part, mesh(bm), mat, crease=60, **k)
def ribbon(part, pts, side, width, thick, mat, rect=None, **k):
    """A flat cable through the points; side: the direction of its width."""
    P = [Vector(p) for p in pts]; s = Vector(side).normalized(); bm = bmesh.new(); uv = bm.loops.layers.uv.new('cable'); rows = []; run = [0]
    for i in range(1, len(P)): run.append(run[-1] + (P[i] - P[i - 1]).length)
    for i, p in enumerate(P):
        t = (P[min(i + 1, len(P) - 1)] - P[max(i - 1, 0)]).normalized(); u = s.cross(t).normalized() * thick / 2; w = s * width / 2
        rows.append([bm.verts.new(p - w - u), bm.verts.new(p + w - u), bm.verts.new(p + w + u), bm.verts.new(p - w + u)])
    for i, (A, B) in enumerate(zip(rows, rows[1:])):
        for j in range(4):
            f = bm.faces.new((A[j], A[(j + 1) % 4], B[(j + 1) % 4], B[j]))
            for l, (a, b) in zip(f.loops, ((j, i), (j + 1, i), (j + 1, i + 1), (j, i + 1))): l[uv].uv = (0 if a % 4 in (0, 3) else 1, run[b] / run[-1])
    bm.faces.new(rows[0][::-1]); bm.faces.new(rows[-1]); o = add(part, mesh(bm), mat, crease=50, **k)
    if rect: o['cable'] = rect
    return o
def curve(points, n=6):
    """Smooth path through points (Catmull–Rom)."""
    P = [Vector(p) for p in points]; P = [P[0] * 2 - P[1]] + P + [P[-1] * 2 - P[-2]]; out = []
    for a, b, c, d in zip(P, P[1:], P[2:], P[3:]):
        for i in range(n): t = i / n; out.append(.5 * ((2 * b) + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3))
    return out + [P[-2]]

# ---------- out
ATLAS = 2048
def srgb(v): return round(max(0, min(1, v)) * 255)
def corners(o, obs, rects):
    """Every triangle corner of a joined part: place, weighted normal, shade, picture place, and which piece it came from."""
    me = o.data; bm = bmesh.new(); bm.from_mesh(me); bm.faces.ensure_lookup_table(); src = bm.faces.layers.int.get('src'); area = [f.calc_area() for f in bm.faces]; N = {}
    crease = [math.cos(math.radians(q['crease'])) for q in obs]; paint = [json.loads(q['paint']) if 'paint' in q else None for q in obs]; cable = [q.get('cable') for q in obs]
    for v in bm.verts:
        fs = v.link_faces
        for f in fs:
            n = Vector()
            for g in fs:
                if f.normal.dot(g.normal) > crease[f[src]]: n += g.normal * area[g.index]
            N[(v.index, f.index)] = n.normalized() if n.length > 1e-12 else f.normal.copy()
    lay = bm.loops.layers.uv.get('cable'); UV = {}; S_ = [f[src] for f in bm.faces]; white = ((ATLAS - 4) / ATLAS, (ATLAS - 4) / ATLAS)
    for f in bm.faces:
        p, c = paint[f[src]], cable[f[src]]; on = p and f.normal.z * p['face'] > .9
        for l in f.loops:
            k = (f.index, l.vert.index)
            if on:
                x0, y0, x1, y1 = p['box']; X, Y, W, H = rects[p['rect']]; u = (l.vert.co.x - x0) / (x1 - x0); v = 1 - (l.vert.co.y - y0) / (y1 - y0); u = 1 - u if p['face'] < 0 else u
                UV[k] = ((X + 1 + u * (W - 2)) / ATLAS, (Y + 1 + v * (H - 2)) / ATLAS)
            elif c and lay: X, Y, W, H = rects[c]; a = l[lay].uv; UV[k] = ((X + 1 + a.x * (W - 2)) / ATLAS, (Y + 1 + a.y * (H - 2)) / ATLAS)
            else: UV[k] = white
    ao = me.color_attributes.get('ao'); bm.faces.ensure_lookup_table(); me.calc_loop_triangles(); out = []
    for t in me.loop_triangles:
        s = S_[t.polygon_index]
        for li in t.loops: vi = me.loops[li].vertex_index; out.append((me.vertices[vi].co.copy(), N[(vi, t.polygon_index)], 1. if obs[s]['flat'] else ao.data[li].color[0], UV[(t.polygon_index, vi)], s, bool(paint[s]) and bm.faces[t.polygon_index].normal.z * paint[s]['face'] > .9))
    bm.free(); return out
def join(part):
    bm = bmesh.new(); src = bm.faces.layers.int.new('src'); bm.loops.layers.uv.new('cable'); seen = 0
    for i, o in enumerate(PARTS[part]):
        me = o.data.copy(); me.transform(o.matrix_world); at = me.attributes.new('src', 'INT', 'FACE'); at.data.foreach_set('value', [i] * len(me.polygons))
        if me.uv_layers.get('cable') is None: me.uv_layers.new(name='cable')
        bm.from_mesh(me); bpy.data.meshes.remove(me)
    me = bpy.data.meshes.new(part); bm.to_mesh(me); bm.free(); o = bpy.data.objects.new('all-' + part, me); S.collection.objects.link(o); return o
def bake(joined, distance=1.1):
    """Soft shade in the creases of one part, kept per corner."""
    for o in S.objects: o.hide_render = o is not joined
    joined.hide_render = False; me = joined.data; me.materials.clear(); me.materials.append(bpy.data.materials.get('bare') or bpy.data.materials.new('bare')); me.color_attributes.new('ao', 'BYTE_COLOR', 'CORNER'); me.color_attributes.active_color = me.color_attributes['ao']
    bpy.ops.object.select_all(action='DESELECT'); joined.select_set(True); bpy.context.view_layer.objects.active = joined; S.cycles.samples = 48
    w = bpy.data.worlds.get('w') or bpy.data.worlds.new('w'); w.light_settings.distance = distance; S.world = w; bpy.ops.object.bake(type='AO', target='VERTEX_COLORS')
def export(folder, rects, only=None):
    """name.v: 24 bytes a corner; name.i: triangles. Places count from -10 to 10 cm."""
    os.makedirs(folder, exist_ok=True); info = {}
    for part, obs in PARTS.items():
        if only and part not in only: continue
        V, seen, I = [], {}, []; joined = join(part); bake(joined); looks = []
        for o in obs: c, rough, metal = MAT[o['mat']]; tint = random.uniform(.94, 1.04) if o['id'] else 1; looks.append((o['id'], srgb(rough), srgb(metal), [srgb(q * tint) for q in c]))
        dark = []
        for p, n, a, uv, s, painted in corners(joined, obs, rects):
            pid, rough, metal, rgb = looks[s]; rgb = (255, 255, 255) if painted else rgb
            b = struct.pack('<4H3h2B', *[max(0, min(65535, round((q + 10) / 20 * 65535))) for q in p], pid, *[max(-32767, min(32767, round(q * 32767))) for q in n], rough, metal) + bytes(rgb), struct.pack('<2H', min(65535, round(uv[0] * 65535)), min(65535, round(uv[1] * 65535)))
            i = seen.get(b)
            if i is None: i = seen[b] = len(V); V.append(b); dark.append([0, 0])
            dark[i][0] += a; dark[i][1] += 1; I.append(i)
        V = [h + bytes((srgb(round(d / c * 40) / 40),)) + t for (h, t), (d, c) in zip(V, dark)]
        T = np.array(I, 'u4').reshape(-1, 3); T = T[(T[:, 0] != T[:, 1]) & (T[:, 1] != T[:, 2]) & (T[:, 0] != T[:, 2])]
        open(f'{folder}/{part}.v', 'wb').write(b''.join(V)); open(f'{folder}/{part}.i', 'wb').write(T.tobytes()); info[part] = [len(V), len(T)]
    json.dump(info, open(f'{folder}/parts.json', 'w')); print(info, 'triangles', sum(t for _, t in info.values()))
