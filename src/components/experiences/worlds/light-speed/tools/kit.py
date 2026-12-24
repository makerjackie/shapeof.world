"""Shapes and materials shared by cabin.py and ship.py. Page coordinates: x right, y up, z toward the viewer."""
import bpy, bmesh, math, sys, os, random
from mathutils import Vector, Matrix
random.seed(4)
P = lambda x, y, z: Vector((x, -z, y))
bpy.ops.wm.read_factory_settings(use_empty=True)
S = bpy.context.scene; S.render.engine = 'CYCLES'
try:
    pr = bpy.context.preferences.addons['cycles'].preferences; pr.compute_device_type = 'METAL'; pr.get_devices()
    for d in pr.devices: d.use = d.type == 'METAL'
    S.cycles.device = 'GPU'
except Exception as e: print('cpu', e)
WEB, FINE = bpy.data.collections.new('web'), bpy.data.collections.new('fine')
S.collection.children.link(WEB); S.collection.children.link(FINE)
rad = math.radians

# ---------- materials
def mat(name, colour, rough=.5, metal=0., wear=0., bare=(.55, .53, .5), grime=.35, bump=0., scale=60., glow=None, coat=0., unit=1.):
    m = bpy.data.materials.new(name); m.use_nodes = True; nt = m.node_tree; n, l = nt.nodes, nt.links; b = n['Principled BSDF']
    b.inputs['Roughness'].default_value = rough; b.inputs['Metallic'].default_value = metal; b.inputs['Coat Weight'].default_value = coat
    geo = n.new('ShaderNodeNewGeometry'); big = n.new('ShaderNodeTexNoise'); big.inputs['Scale'].default_value = 7 / unit; big.inputs['Detail'].default_value = 8; l.new(geo.outputs['Position'], big.inputs['Vector'])
    fine = n.new('ShaderNodeTexNoise'); fine.inputs['Scale'].default_value = scale / unit; fine.inputs['Detail'].default_value = 6; l.new(geo.outputs['Position'], fine.inputs['Vector'])
    def mth(op, a, c, clamp=False):
        q = n.new('ShaderNodeMath'); q.operation = op; q.use_clamp = clamp
        for i, v in enumerate((a, c)):
            if isinstance(v, (int, float)): q.inputs[i].default_value = v
            else: l.new(v, q.inputs[i])
        return q.outputs[0]
    def blend(f, a, c, mode='MIX'):
        q = n.new('ShaderNodeMix'); q.data_type = 'RGBA'; q.blend_type = mode
        if isinstance(f, (int, float)): q.inputs[0].default_value = f
        else: l.new(f, q.inputs[0])
        for i, v in ((6, a), (7, c)):
            if isinstance(v, tuple): q.inputs[i].default_value = (*v, 1)
            else: l.new(v, q.inputs[i])
        return q.outputs[2]
    c = blend(mth('MULTIPLY', big.outputs[0], .5), colour, tuple(k * .78 for k in colour))
    if grime:
        ao = n.new('ShaderNodeAmbientOcclusion'); ao.samples = 8; ao.inputs['Distance'].default_value = .03 * unit
        dirt = mth('MULTIPLY', mth('SUBTRACT', 1., ao.outputs['AO'], True), grime * 1.6, True); c = blend(dirt, c, tuple(k * .22 for k in colour))
    if wear:
        bev = n.new('ShaderNodeBevel'); bev.samples = 6; bev.inputs['Radius'].default_value = .005 * unit
        dot = n.new('ShaderNodeVectorMath'); dot.operation = 'DOT_PRODUCT'; l.new(bev.outputs[0], dot.inputs[0]); l.new(geo.outputs['Normal'], dot.inputs[1])
        edge = mth('SUBTRACT', 1., dot.outputs['Value'], True)
        mask = mth('MULTIPLY', mth('SUBTRACT', mth('MULTIPLY', edge, mth('MULTIPLY', fine.outputs[0], 14.)), .32), 3. * wear, True)
        c = blend(mask, c, bare); l.new(mth('ADD', metal, mth('MULTIPLY', mask, 1. - metal), True), b.inputs['Metallic'])
    l.new(c, b.inputs['Base Color']); l.new(mth('ADD', rough - .1, mth('MULTIPLY', fine.outputs[0], .22)), b.inputs['Roughness'])
    if bump:
        bp = n.new('ShaderNodeBump'); bp.inputs['Strength'].default_value = bump; bp.inputs['Distance'].default_value = .002 * unit; l.new(fine.outputs[0], bp.inputs['Height']); l.new(bp.outputs[0], b.inputs['Normal'])
    if glow: b.inputs['Emission Color'].default_value = (*glow[0], 1); b.inputs['Emission Strength'].default_value = glow[1]; m['glow'] = glow[1]
    return m
# ---------- shapes
def add(name, me, m, web=True, smooth=35):
    o = bpy.data.objects.new(name, me); (WEB if web else FINE).objects.link(o)
    if m and not me.materials: me.materials.append(m)
    if smooth:
        bm = bmesh.new(); bm.from_mesh(me); a = rad(smooth)
        for f in bm.faces: f.smooth = True
        for e in bm.edges: e.smooth = len(e.link_faces) == 2 and e.calc_face_angle(0) < a
        bm.to_mesh(me); bm.free()
    return o
def frame(at, z, up=(0, 1, 0)):
    """Matrix whose local z looks along z and whose local y leans toward up; page coordinates in, Blender out."""
    c = P(*z).normalized(); u = P(*up); x = u.cross(c); x = x.normalized() if x.length > 1e-6 else P(1, 0, 0); y = c.cross(x)
    m = Matrix((x, y, c)).transposed().to_4x4(); m.translation = P(*at); return m
def lathe(name, at, axis, profile, m, seg=96, web=True, knurl=None, smooth=35, up=(0, 1, 0), arc=None):
    bm = bmesh.new(); rows = []
    for i, (r, a) in enumerate(profile):
        ring = []
        for k in range(seg if r > 1e-6 else 1):
            t = 2 * math.pi * k / seg; q = r + (knurl[1] * (1 if math.cos(knurl[2] * t) > 0 else 0) if knurl and i in knurl[0] else 0); ring.append(bm.verts.new((q * math.cos(t), q * math.sin(t), a)))
        rows.append(ring)
    for A, B in zip(rows, rows[1:]):
        n = max(len(A), len(B))
        for k in range(n):
            j = (k + 1) % n; v = [A[k % len(A)], A[j % len(A)], B[j % len(B)], B[k % len(B)]]; v = [q for i, q in enumerate(v) if q not in v[:i]]
            if len(v) > 2: bm.faces.new(v)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces); me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free()
    o = add(name, me, m, web, smooth); o.matrix_world = frame(at, axis, up); return o
def box(name, at, size, m, bev=.004, seg=2, z=(0, 0, 1), up=(0, 1, 0), web=True):
    bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1); bmesh.ops.scale(bm, vec=size, verts=bm.verts)
    if bev: bmesh.ops.bevel(bm, geom=bm.edges[:], offset=bev, segments=seg, affect='EDGES', profile=.7)
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free(); o = add(name, me, m, web, 40); o.matrix_world = frame(at, z, up); return o
def tube(name, pts, r, m, closed=False, web=True, res=3, smooth=True):
    cu = bpy.data.curves.new(name, 'CURVE'); cu.dimensions = '3D'; cu.bevel_depth = r; cu.bevel_resolution = res; cu.use_fill_caps = True; s = cu.splines.new('NURBS' if smooth else 'POLY'); s.points.add(len(pts) - 1)
    for q, p in zip(s.points, pts): q.co = (*P(*p), 1)
    s.use_cyclic_u = closed; s.use_endpoint_u = not closed; s.order_u = 3; s.resolution_u = 6
    return settle(name, cu, m, web)
def settle(name, cu, m, web, mw=None):
    o = bpy.data.objects.new(name, cu); S.collection.objects.link(o)
    if mw: o.matrix_world = mw
    dg = bpy.context.evaluated_depsgraph_get(); me = bpy.data.meshes.new_from_object(o.evaluated_get(dg)); w = o.matrix_world.copy(); bpy.data.objects.remove(o); me.materials.clear()
    q = add(name, me, m, web, 40); q.matrix_world = w; return q
def rounded(pts, r, n=5):
    out = []; k = len(pts)
    for i in range(k):
        a, b, c = Vector(pts[i - 1]), Vector(pts[i]), Vector(pts[(i + 1) % k]); u, v = (a - b).normalized(), (c - b).normalized(); half = u.angle(v) / 2; d = min(r / math.tan(half), .45 * min((a - b).length, (c - b).length))
        p, q = b + u * d, b + v * d
        for j in range(n + 1): t = j / n; out.append(tuple((1 - t) ** 2 * p + 2 * t * (1 - t) * b + t * t * q))
    return out
def plate(name, outer, holes, mw, thick, m, bev=.004, web=True):
    """A flat plate with holes and softened edges; its front face is at local z = 0."""
    cu = bpy.data.curves.new(name, 'CURVE'); cu.dimensions = '2D'; cu.fill_mode = 'BOTH'; cu.extrude = thick / 2 - bev; cu.bevel_depth = bev; cu.bevel_resolution = 2; cu.offset = -bev
    for loop in [outer, *holes]:
        s = cu.splines.new('POLY'); s.points.add(len(loop) - 1); s.use_cyclic_u = True
        for q, p in zip(s.points, loop): q.co = (p[0], p[1], 0, 1)
    return settle(name, cu, m, web, mw @ Matrix.Translation((0, 0, -thick / 2)))
def bolt(at, axis, r=.0085, m=None, web=False):
    o = lathe('bolt', at, axis, [(r * 1.5, 0), (r * 1.5, .0014), (r * 1.02, .0016), (r, .006), (r * .8, .0074), (r * .42, .0074), (r * .4, .0044), (0, .0044)], m or STEEL, 14, web); return o
def screw(at, axis, r=.004): return lathe('screw', at, axis, [(r, 0), (r, .0012), (r * .7, .002), (0, .002)], STEEL, 12, False)
def along(loop, gap):
    """Evenly spaced points on a closed 2-D outline."""
    n = len(loop); L = [0]
    for i in range(n): L.append(L[-1] + math.dist(loop[i], loop[(i + 1) % n]))
    k = max(4, round(L[-1] / gap)); out = []
    for j in range(k):
        s = L[-1] * (j + .5) / k; i = max(i for i in range(n) if L[i] <= s); t = (s - L[i]) / (L[i + 1] - L[i]); a, b = loop[i], loop[(i + 1) % n]; out.append((a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t))
    return out

def glowing(on):
    for m in bpy.data.materials:
        if 'glow' in m: m.node_tree.nodes['Principled BSDF'].inputs['Emission Strength'].default_value = m['glow'] if on else 0
def world(v):
    w = bpy.data.worlds.new('w'); w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (*[k / max(max(v), 1e-9) for k in v], 1); w.node_tree.nodes['Background'].inputs[1].default_value = max(v); S.world = w
def sun(v, way, spread=13):
    """Light travelling along `way`."""
    l = bpy.data.lights.new('sun', 'SUN'); l.energy = max(v); l.color = [k / max(v) for k in v]; l.angle = rad(spread); o = bpy.data.objects.new('sun', l); S.collection.objects.link(o); o.rotation_mode = 'QUATERNION'; o.rotation_quaternion = Vector((0, 0, -1)).rotation_difference(P(*way).normalized()); return o
S.render.film_transparent = True; S.cycles.use_denoising = True; S.cycles.denoiser = 'OPENIMAGEDENOISE'; S.cycles.max_bounces = 8; S.cycles.diffuse_bounces = 5; S.cycles.sample_clamp_indirect = 6; S.view_settings.view_transform = 'Standard'
STEEL = mat('steel', (.50, .50, .49), .32, 1, grime=.5)
