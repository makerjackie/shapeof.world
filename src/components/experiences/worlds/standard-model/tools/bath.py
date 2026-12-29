"""The bathroom floor of the opening: hexagon tiles, a mechanical scale, two feet, a bottle of water.

  Blender -b -P bath.py -- OUT_DIR MESH_DIR [--w 3000] [--samples 192] [--only day,bare,orb] [--close x0,x1,y0,y1] [--foot] [--no-nails]

Three pictures from one camera, so the page can cross from one to the other:
  day   morning light, somebody standing on the scale
  bare  the same light, nobody on it, a bottle of water on the floor
  orb   no daylight, only a warm ball of light hanging over the platform
The needle is not in the pictures: the page draws it. frame.json says where the dial is.
Metres, z up, +y is the way the toes point. The feet are from the MakeHuman base mesh (CC0).
"""
import bpy, bmesh, json, math, os, random, sys
from mathutils import Matrix, Vector

argv = sys.argv[sys.argv.index('--') + 1:]
OUT, MESH = argv[0], argv[1]
def opt(name, default):
    return argv[argv.index(name) + 1] if name in argv else default
W = int(opt('--w', 3000)); SAMPLES = int(opt('--samples', 192)); ONLY = opt('--only', 'day,bare,orb').split(',')
ASPECT = 0.62
random.seed(7)

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.render.engine = 'CYCLES'
try:
    prefs = bpy.context.preferences.addons['cycles'].preferences
    prefs.compute_device_type = 'METAL'; prefs.get_devices()
    for d in prefs.devices: d.use = d.type == 'METAL'
    scene.cycles.device = 'GPU'
except Exception as e: print('CPU only:', e)
scene.cycles.samples = SAMPLES; scene.cycles.use_denoising = True; scene.cycles.use_adaptive_sampling = True
scene.cycles.max_bounces = 10; scene.cycles.transparent_max_bounces = 16; scene.cycles.sample_clamp_indirect = 6
scene.view_settings.view_transform = 'Standard'; scene.view_settings.look = 'None'

def link(ob): scene.collection.objects.link(ob); return ob
def mesh(name, verts, faces, mat=None, smooth=False):
    me = bpy.data.meshes.new(name); me.from_pydata(verts, [], faces); me.update()
    ob = link(bpy.data.objects.new(name, me))
    if mat: me.materials.append(mat)
    if smooth:
        for p in me.polygons: p.use_smooth = True
    return ob
def principled(name, color, rough=0.5, **more):
    m = bpy.data.materials.new(name); m.use_nodes = True; b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = (*color, 1); b.inputs['Roughness'].default_value = rough
    for k, v in more.items(): b.inputs[k.replace('_', ' ')].default_value = v
    return m, m.node_tree, b
def srgb(h):
    c = [int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)]
    return tuple(x / 12.92 if x <= .04045 else ((x + .055) / 1.055) ** 2.4 for x in c)

# ---- tiles -------------------------------------------------------------------------------------
tile, nt, b = principled('tile', srgb('#efece4'), 0.16)
b.inputs['Coat Weight'].default_value = 0.35; b.inputs['Coat Roughness'].default_value = 0.06
attr = nt.nodes.new('ShaderNodeAttribute'); attr.attribute_name = 'tone'
nt.links.new(attr.outputs['Color'], b.inputs['Base Color'])
tc = nt.nodes.new('ShaderNodeTexCoord'); n = nt.nodes.new('ShaderNodeTexNoise'); n.inputs['Scale'].default_value = 38; n.inputs['Detail'].default_value = 3
bump = nt.nodes.new('ShaderNodeBump'); bump.inputs['Strength'].default_value = 0.07; bump.inputs['Distance'].default_value = 0.004
nt.links.new(tc.outputs['Object'], n.inputs['Vector']); nt.links.new(n.outputs['Fac'], bump.inputs['Height']); nt.links.new(bump.outputs['Normal'], b.inputs['Normal'])
grout, *_ = principled('grout', srgb('#cfc9bd'), 0.95)

R, GAP = 0.0305, 0.0017           # hexagons 53 mm across the flats
r = R - GAP; bev = 0.0013
verts, faces, tones = [], [], []
dx, dy = R * math.sqrt(3), R * 1.5
for j in range(-34, 35):
    for i in range(-34, 35):
        x, y = (i + (j % 2) * 0.5) * dx, j * dy
        if abs(x) > 1.45 or abs(y) > 1.05: continue
        ax, ay = random.gauss(0, .0035), random.gauss(0, .0035); lift = random.gauss(0, .00012)
        base = len(verts)
        for rad, z in ((r, -0.003), (r, -bev), (r - bev * .35, -bev * .3), (r - bev, 0)):
            for k in range(6):
                a = math.pi / 6 + k * math.pi / 3; px, py = rad * math.cos(a), rad * math.sin(a)
                verts.append((x + px, y + py, z + lift + (px * ax + py * ay)))
        for ring in range(3):
            for k in range(6):
                q = (k + 1) % 6; faces.append((base + ring * 6 + k, base + ring * 6 + q, base + ring * 6 + 6 + q, base + ring * 6 + 6 + k))
        faces.append(tuple(base + 18 + k for k in range(6)))
        t = 1 + random.gauss(0, .018); warm = random.gauss(0, .008); c = srgb('#efece4')
        tones += [(c[0] * t * (1 + warm), c[1] * t, c[2] * t * (1 - warm), 1)] * 19
floor = mesh('tiles', verts, faces, tile)
ca = floor.data.color_attributes.new('tone', 'FLOAT_COLOR', 'FACE') if False else floor.data.attributes.new('tone', 'FLOAT_COLOR', 'FACE')
ca.data.foreach_set('color', [v for c in tones for v in c])
bed = mesh('grout', [(-2, -2, -.0011), (2, -2, -.0011), (2, 2, -.0011), (-2, 2, -.0011)], [(0, 1, 2, 3)], grout)

# ---- the scale ----------------------------------------------------------------------------------
def rounded(w, d, rad, seg=14):
    pts = []
    for cx, cy, a0 in ((w / 2 - rad, d / 2 - rad, 0), (-w / 2 + rad, d / 2 - rad, 90), (-w / 2 + rad, -d / 2 + rad, 180), (w / 2 - rad, -d / 2 + rad, 270)):
        for k in range(seg + 1):
            a = math.radians(a0 + 90 * k / seg); pts.append((cx + rad * math.cos(a), cy + rad * math.sin(a)))
    return pts
def slab(name, w, d, rad, z0, z1, mat, edge=0.006, cx=0, cy=0):
    vs, fs, rings = [], [], []
    prof = [(0, z0)] + [(0, z1 - edge)] + [(edge * (1 - math.cos(t)), z1 - edge + edge * math.sin(t)) for t in [math.pi / 2 * k / 6 for k in range(1, 7)]]
    for inset, z in prof:
        ring = rounded(w - 2 * inset, d - 2 * inset, max(rad - inset, .001)); rings.append(len(vs)); vs += [(x + cx, y + cy, z) for x, y in ring]
    n = len(rounded(w, d, rad))
    for a, c in zip(rings, rings[1:]):
        fs += [(a + k, a + (k + 1) % n, c + (k + 1) % n, c + k) for k in range(n)]
    fs.append(tuple(rings[-1] + k for k in range(n)))
    return mesh(name, vs, fs, mat, True)
enamel, *_ = principled('enamel', srgb('#f4f1ea'), 0.22, Coat_Weight=0.6, Coat_Roughness=0.05)
rubber, *_ = principled('rubber', srgb('#5f6462'), 0.62)
chrome, *_ = principled('chrome', (0.86, 0.86, 0.85), 0.09, Metallic=1.0)
face, *_ = principled('face', srgb('#fbf9f2'), 0.55)
ink, *_ = principled('ink', srgb('#23292b'), 0.6)
red, *_ = principled('red', srgb('#c8472f'), 0.5)
DIAL = Vector((0, 0.226, 0.0)); TOP = 0.056
def lathe(name, prof, mat, cx=0, cy=0, seg=128):
    vs, fs = [], []
    for rad, z in prof: vs += [(cx + rad * math.cos(2 * math.pi * k / seg), cy + rad * math.sin(2 * math.pi * k / seg), z) for k in range(seg)]
    for q in range(len(prof) - 1): fs += [(q * seg + k, q * seg + (k + 1) % seg, (q + 1) * seg + (k + 1) % seg, (q + 1) * seg + k) for k in range(seg)]
    return mesh(name, vs, fs, mat, True)
slab('body', 0.305, 0.300, 0.040, 0.010, 0.046, enamel, 0.010, 0, -0.005)
slab('neck', 0.120, 0.140, 0.030, 0.012, 0.043, enamel, 0.010, 0, 0.15)
slab('mat', 0.262, 0.250, 0.024, 0.040, 0.0475, rubber, 0.0015, 0, -0.008)
for k in range(43):
    x = (k - 21) * 0.0058; long = 0.226 if abs(k - 21) < 20 else 0.214
    slab(f'rib{k}', 0.0031, long, 0.0014, 0.046, 0.0495, rubber, 0.0009, x, -0.008)
for x, y in ((-.12, -.12), (.12, -.12), (-.12, .11), (.12, .11)): lathe('foot', [(0, .012), (.014, .012), (.014, 0), (0, 0)], rubber, x, y, 32)
RIM = 0.086
lathe('housing', [(0.0, 0.004), (RIM - .008, 0.004), (RIM, 0.012), (RIM, TOP - .012), (RIM - .003, TOP - .006), (RIM - .006, TOP - .004)], enamel, DIAL.x, DIAL.y)
lathe('ring', [(RIM - .0065, TOP - .006), (RIM - .0055, TOP - .001), (RIM - .0075, TOP + .0022), (RIM - .0105, TOP + .0022), (RIM - .0125, TOP - .001), (RIM - .0128, TOP - .0075)], chrome, DIAL.x, DIAL.y)
lathe('face', [(0, TOP - .0075), (RIM - .0126, TOP - .0075)], face, DIAL.x, DIAL.y)
FZ = TOP - .0074; FR = RIM - .0140          # radius where the marks end
MAXKG = 120; SWEEP = 340                       # 0 near the bottom, 60 straight up, clockwise
def angle(kg): return math.radians(-90 - (360 - SWEEP) / 2 - kg / MAXKG * SWEEP)
font = None
for f in ('/System/Library/Fonts/Supplemental/DIN Alternate Bold.ttf', '/System/Library/Fonts/Supplemental/Arial Bold.ttf'):
    if os.path.exists(f): font = bpy.data.fonts.load(f); break
def text(s, x, y, size, mat, z=FZ):
    cu = bpy.data.curves.new('t', 'FONT'); cu.body = s; cu.size = size; cu.align_x = 'CENTER'; cu.align_y = 'CENTER'
    if font: cu.font = font
    ob = link(bpy.data.objects.new('t', cu)); ob.location = (x, y, z + .0002); cu.materials.append(mat); return ob
vs, fs = [], []
for kg in range(0, MAXKG + 1):
    a = angle(kg); long = .0105 if kg % 10 == 0 else .0078 if kg % 5 == 0 else .0046; wide = .00080 if kg % 10 == 0 else .00055 if kg % 5 == 0 else .00034
    ux, uy = math.cos(a), math.sin(a); o = len(vs)
    for rad, side in ((FR, -1), (FR, 1), (FR - long, 1), (FR - long, -1)): vs.append((DIAL.x + ux * rad - uy * side * wide, DIAL.y + uy * rad + ux * side * wide, FZ + .0001))
    fs.append((o, o + 1, o + 2, o + 3))
mesh('marks', vs, fs, ink)
for kg in range(0, MAXKG + 1, 10):
    if kg == MAXKG: continue
    a = angle(kg); rad = FR - .0212; text(str(kg), DIAL.x + math.cos(a) * rad, DIAL.y + math.sin(a) * rad, .0138, ink)
text('kg', DIAL.x, DIAL.y - .0225, .0125, ink)
# thin glass over the dial: only its reflections matter
glass = bpy.data.materials.new('glass'); glass.use_nodes = True; g = glass.node_tree; out = g.nodes['Material Output']
g.nodes.remove(g.nodes['Principled BSDF']); mixn = g.nodes.new('ShaderNodeMixShader'); fr = g.nodes.new('ShaderNodeFresnel'); fr.inputs['IOR'].default_value = 1.4
tr = g.nodes.new('ShaderNodeBsdfTransparent'); gl = g.nodes.new('ShaderNodeBsdfGlossy'); gl.inputs['Roughness'].default_value = .02
g.links.new(fr.outputs[0], mixn.inputs[0]); g.links.new(tr.outputs[0], mixn.inputs[1]); g.links.new(gl.outputs[0], mixn.inputs[2]); g.links.new(mixn.outputs[0], out.inputs[0])
lathe('lens', [(0.0001, TOP + .0030), (.03, TOP + .0026), (.055, TOP + .0014), (RIM - .0115, TOP - .0002)], glass, DIAL.x, DIAL.y)

# ---- feet ---------------------------------------------------------------------------------------
people = bpy.data.collections.new('people'); scene.collection.children.link(people)
def into(ob, col):
    for c in list(ob.users_collection): c.objects.unlink(ob)
    col.objects.link(ob); return ob
def read_obj():
    v, f, on = [], [], False
    for line in open(os.path.join(MESH, 'base.obj')):
        p = line.split()
        if not p: continue
        if p[0] == 'v': v.append([float(t) * .1 for t in p[1:4]])
        elif p[0] == 'g': on = p[1] == 'body'
        elif p[0] == 'f' and on: f.append([int(t.split('/')[0]) - 1 for t in p[1:]])
    return v, f
BV, BF = read_obj()
for name in ('caucasian-female-young.target', 'universal-female-young-averagemuscle-averageweight.target'):
    path = os.path.join(MESH, name)
    if os.path.exists(path):
        for line in open(path):
            p = line.split()
            if len(p) == 4 and p[0].isdigit():
                q = BV[int(p[0])]; q[0] += float(p[1]) * .1; q[1] += float(p[2]) * .1; q[2] += float(p[3]) * .1
used = sorted({i for f in BF for i in f}); low = min(BV[i][1] for i in used)
P = {i: (BV[i][0], BV[i][2], BV[i][1] - low) for i in used}       # x, forward, up
skin, nt, b = principled('skin', srgb('#dba98a'), 0.42, Subsurface_Weight=0.55, Subsurface_Scale=0.006)
b.inputs['Subsurface Radius'].default_value = (1.0, .32, .16)
geo = nt.nodes.new('ShaderNodeNewGeometry'); at = nt.nodes.new('ShaderNodeAttribute'); at.attribute_name = 'flush'
big = nt.nodes.new('ShaderNodeTexNoise'); big.inputs['Scale'].default_value = 26; big.inputs['Detail'].default_value = 4
ramp = nt.nodes.new('ShaderNodeMix'); ramp.data_type = 'RGBA'; ramp.inputs['A'].default_value = (*srgb('#e2b697'), 1); ramp.inputs['B'].default_value = (*srgb('#cf8d72'), 1)
add = nt.nodes.new('ShaderNodeMath'); add.operation = 'MULTIPLY_ADD'; add.inputs[1].default_value = .55; add.use_clamp = True
nt.links.new(geo.outputs['Position'], big.inputs['Vector']); nt.links.new(big.outputs['Fac'], add.inputs[0]); nt.links.new(at.outputs['Fac'], add.inputs[2]); nt.links.new(add.outputs[0], ramp.inputs['Factor']); nt.links.new(ramp.outputs['Result'], b.inputs['Base Color'])
fine = nt.nodes.new('ShaderNodeTexVoronoi'); fine.feature = 'DISTANCE_TO_EDGE'; fine.inputs['Scale'].default_value = 1500
fine2 = nt.nodes.new('ShaderNodeTexNoise'); fine2.inputs['Scale'].default_value = 240; fine2.inputs['Detail'].default_value = 5
bm = nt.nodes.new('ShaderNodeBump'); bm.inputs['Strength'].default_value = .18; bm.inputs['Distance'].default_value = .0006
bm2 = nt.nodes.new('ShaderNodeBump'); bm2.inputs['Strength'].default_value = .30; bm2.inputs['Distance'].default_value = .0016
nt.links.new(geo.outputs['Position'], fine.inputs['Vector']); nt.links.new(geo.outputs['Position'], fine2.inputs['Vector']); nt.links.new(fine.outputs['Distance'], bm.inputs['Height']); nt.links.new(fine2.outputs['Fac'], bm2.inputs['Height']); nt.links.new(bm2.outputs['Normal'], bm.inputs['Normal']); nt.links.new(bm.outputs['Normal'], b.inputs['Normal'])
STAND = 0.0497
info = {}
nail, *_ = principled('nail', srgb('#eebfa9'), 0.24, Subsurface_Weight=0.35, Subsurface_Scale=0.002, Coat_Weight=0.4, Coat_Roughness=0.10)
TOES = ((.0498, .0074, .0082), (.0742, .0046, .0046), (.0893, .0040, .0040), (.1040, .0037, .0036), (.1131, .0030, .0029))   # middle, half width, half length
def toenails(ob, side, front):
    """The mesh has no nails. Each one here is a thin patch that follows the top of its toe."""
    from mathutils.bvhtree import BVHTree
    bpy.context.view_layer.update(); tree = BVHTree.FromObject(ob, bpy.context.evaluated_depsgraph_get())
    def top(x, y): return tree.ray_cast(Vector((x, y, 1)), Vector((0, 0, -1)))[:2]
    for x_, w2, l2 in TOES:
        mid = side * x_; tip = front + .002
        while tip > front - .08 and (top(mid, tip)[0] is None or top(mid, tip)[0].z < STAND + .0045): tip -= .0004
        back = tip - .0028 - l2; vs, fs, n = [], [], 18
        for j in range(n + 1):
            for i in range(n + 1):
                u, v = i / n * 2 - 1, j / n * 2 - 1; q = (abs(u) ** 3.4 + abs(v) ** 3.4) ** (1 / 3.4); m_ = max(abs(u), abs(v)); s = m_ / q if q > 0 else 0
                x, y = mid + u * s * w2 * (1 - .10 * (1 - v) / 2), back + v * s * l2; co, no = top(x, y)
                if co is None: co, no = Vector((x, y, STAND + .008)), Vector((0, 0, 1))
                if no.z < 0: no = -no                     # the mesh is inside out
                vs.append(co + no * (.00036 - .00056 * m_ ** 6))
        for j in range(n):
            for i in range(n): o = j * (n + 1) + i; fs.append((o, o + 1, o + n + 2, o + n + 1))
        into(mesh('nail', vs, fs, nail, True), people)
for side in (-1, 1):
    fs = [f for f in BF if all(P[i][0] * side > 0 and P[i][2] < .16 for i in f)]
    ids = sorted({i for f in fs for i in f}); at_ = {i: k for k, i in enumerate(ids)}
    pts = [Vector(P[i]) for i in ids]
    lowp = [p for p in pts if p.z < .06]; cx = sum(p.x for p in lowp) / len(lowp); y0 = min(p.y for p in lowp); y1 = max(p.y for p in lowp)
    # the direction the foot points in the source, so that it can be turned straight
    heel = [p for p in lowp if p.y < y0 + .05]; toe = [p for p in lowp if p.y > y1 - .07]
    hx = sum(p.x for p in heel) / len(heel); tx = sum(p.x for p in toe) / len(toe); turn = math.atan2(tx - hx, (y1 - y0) - .06)
    info[side] = dict(length=y1 - y0, turn=math.degrees(turn), cx=cx)
    size = .238 / (y1 - y0)
    m = Matrix.Translation((side * .060, -.190, STAND)) @ Matrix.Rotation(-math.radians(7) * side, 4, 'Z') @ Matrix.Rotation(turn, 4, 'Z') @ Matrix.Scale(size, 4) @ Matrix.Translation((-hx, -y0, 0))
    ob = into(mesh('foot', [m @ p for p in pts], [[at_[i] for i in f] for f in fs], skin, True), people)
    col = ob.data.attributes.new('flush', 'FLOAT', 'POINT')
    q = [m @ p for p in pts]; front = max(v.y for v in q)
    col.data.foreach_set('value', [max(0, min(.55, (v.y - front + .055) / .055 * .5)) + max(0, .3 * (1 - (v.z - STAND) / .012)) for v in q])
    sub = ob.modifiers.new('s', 'SUBSURF'); sub.levels = 2; sub.render_levels = 3
    if '--no-nails' not in argv: toenails(ob, side, front)
print('FEET', info)

# pyjama legs: loose cloth tubes with folds, from the ankle up and out of the picture
cloth, nt, b = principled('cloth', srgb('#8fa3a4'), 0.9, Sheen_Weight=0.4)
uvn = nt.nodes.new('ShaderNodeAttribute'); uvn.attribute_name = 'stripe'
mx = nt.nodes.new('ShaderNodeMix'); mx.data_type = 'RGBA'; mx.inputs['A'].default_value = (*srgb('#b9c6c6'), 1); mx.inputs['B'].default_value = (*srgb('#eef0ea'), 1)
rampn = nt.nodes.new('ShaderNodeValToRGB'); rampn.color_ramp.interpolation = 'LINEAR'; rampn.color_ramp.elements[0].position = .44; rampn.color_ramp.elements[1].position = .52
sepn = nt.nodes.new('ShaderNodeMath'); sepn.operation = 'PINGPONG'; sepn.inputs[1].default_value = 1
nt.links.new(uvn.outputs['Fac'], sepn.inputs[0]); nt.links.new(sepn.outputs[0], rampn.inputs[0]); nt.links.new(rampn.outputs['Color'], mx.inputs['Factor']); nt.links.new(mx.outputs['Result'], b.inputs['Base Color'])
wv = nt.nodes.new('ShaderNodeTexNoise'); wv.inputs['Scale'].default_value = 900; bm = nt.nodes.new('ShaderNodeBump'); bm.inputs['Strength'].default_value = .25; bm.inputs['Distance'].default_value = .0008
gm = nt.nodes.new('ShaderNodeNewGeometry'); nt.links.new(gm.outputs['Position'], wv.inputs['Vector']); nt.links.new(wv.outputs['Fac'], bm.inputs['Height']); nt.links.new(bm.outputs['Normal'], b.inputs['Normal'])
from mathutils import noise
for side in (-1, 1):
    SEG, LEV = 180, 122; vs, fs, st = [], [], []
    for q in range(LEV):
        t = q / (LEV - 1); z = STAND + .060 + t * 1.30
        cx = side * (.063 + .02 * t); cy = -.158 - .015 * t; rad = .064 + .020 * t
        for k in range(SEG):
            a = 2 * math.pi * k / SEG
            fold = noise.noise(Vector((math.cos(a) * 1.6 + side * 5, math.sin(a) * 1.6, z * 5.5))) * .016 + noise.noise(Vector((math.cos(a) * 3.4, math.sin(a) * 3.4 + side * 9, z * 16 + a * .7))) * .0065
            hem = .003 if .018 > z - STAND - .060 else 0
            rr = rad + fold + hem
            vs.append((cx + math.cos(a) * rr, cy + math.sin(a) * rr * 1.10, z + .010 * math.sin(a * 2 + side) * (1 - t)))
            st.append(k / SEG * 44)
        if q: fs += [((q - 1) * SEG + k, (q - 1) * SEG + (k + 1) % SEG, q * SEG + (k + 1) % SEG, q * SEG + k) for k in range(SEG)]
    ob = into(mesh('trouser', vs, fs, cloth, True), people)
    ob.data.attributes.new('stripe', 'FLOAT', 'POINT').data.foreach_set('value', st)
    so = ob.modifiers.new('t', 'SOLIDIFY'); so.thickness = .0022; so.offset = -1

# ---- a bottle of water, lying on the tiles ---------------------------------------------------------
things = bpy.data.collections.new('things'); scene.collection.children.link(things)
def clear(name, ior, tint):
    m = bpy.data.materials.new(name); m.use_nodes = True; g = m.node_tree; g.nodes.remove(g.nodes['Principled BSDF']); o = g.nodes['Material Output']
    gl = g.nodes.new('ShaderNodeBsdfGlass'); gl.inputs['IOR'].default_value = ior; gl.inputs['Roughness'].default_value = 0; gl.inputs['Color'].default_value = (*tint, 1)
    tr = g.nodes.new('ShaderNodeBsdfTransparent'); tr.inputs['Color'].default_value = (.93, .96, .97, 1); lp = g.nodes.new('ShaderNodeLightPath'); mx = g.nodes.new('ShaderNodeMixShader')
    g.links.new(lp.outputs['Is Shadow Ray'], mx.inputs[0]); g.links.new(gl.outputs[0], mx.inputs[1]); g.links.new(tr.outputs[0], mx.inputs[2]); g.links.new(mx.outputs[0], o.inputs[0]); return m
pet = clear('pet', 1.12, (.985, .995, 1)); water = clear('water', 1.333, (.965, .99, 1))
cap, *_ = principled('cap', srgb('#4f86a6'), .4)
BR = .0325
prof = [(.0001, .004), (.012, .0025), (.022, 0), (.029, .003), (BR, .012)]
for k in range(40):
    z = .016 + k * .0034; prof.append((BR - (.0016 if k % 5 == 2 else .0009 if k % 5 in (1, 3) else 0), z))
prof += [(BR, .156), (.0315, .164), (.0285, .174), (.0235, .184), (.0180, .192), (.0142, .198), (.0132, .203), (.0132, .214)]
place = Matrix.Translation((.232, -.115, BR + .0002)) @ Matrix.Rotation(math.radians(-7), 4, 'Z') @ Matrix.Rotation(math.radians(-90), 4, 'X')
shell = into(lathe('bottle', prof, pet, seg=96), things); shell.matrix_world = place
inner = [(max(.0001, r - .0011), z + (.0012 if i < 5 else 0)) for i, (r, z) in enumerate(prof)][:-1] + [(.0001, .2125)]
wat = into(lathe('water', inner, water, seg=96), things); wat.matrix_world = place
# keep the air at the top: cut the water flat a little under the upper side
me = wat.data; bmx = bmesh.new(); bmx.from_mesh(me); bmx.transform(place); wat.matrix_world = Matrix()
bmesh.ops.remove_doubles(bmx, verts=bmx.verts, dist=1e-6)
res = bmesh.ops.bisect_plane(bmx, geom=bmx.verts[:] + bmx.edges[:] + bmx.faces[:], plane_co=(0, 0, .0535), plane_no=(0, 0, 1), clear_outer=True)
edges = [e for e in bmx.edges if e.is_boundary]; bmesh.ops.holes_fill(bmx, edges=edges); bmesh.ops.recalc_face_normals(bmx, faces=bmx.faces); bmx.to_mesh(me); bmx.free()
c1 = into(lathe('cap', [(.0001, .2185), (.0140, .2185), (.0150, .2175), (.0150, .2050), (.0132, .2050)], cap, seg=64), things); c1.matrix_world = place
rr = into(lathe('collar', [(.0140, .2042), (.0152, .2036), (.0152, .2018), (.0136, .2012)], cap, seg=64), things); rr.matrix_world = place

# ---- light --------------------------------------------------------------------------------------
world = bpy.data.worlds.new('w'); scene.world = world; world.use_nodes = True; sky = world.node_tree.nodes['Background']
sun = link(bpy.data.objects.new('sun', bpy.data.lights.new('sun', 'SUN'))); sun.data.angle = math.radians(1.6); sun.data.color = (1, .83, .62)
ELEV, AZ = 38, 148
d = Vector((math.cos(math.radians(ELEV)) * math.cos(math.radians(AZ)), math.cos(math.radians(ELEV)) * math.sin(math.radians(AZ)), math.sin(math.radians(ELEV))))
sun.rotation_euler = d.to_track_quat('Z', 'Y').to_euler()
# a wall with a window, turned to face the sun; two panes wide, three high, and leaves of a plant on the sill
blind, *_ = principled('blind', (.8, .78, .74), .9)
DIST = 1.9; u = Vector((-d.y, d.x, 0)).normalized(); v = d.cross(u).normalized(); centre = Vector((.05, .02, 0)) + d * DIST
def card(x0, x1, y0, y1): return mesh('bar', [centre + u * x + v * y for x, y in ((x0, y0), (x1, y0), (x1, y1), (x0, y1))], [(0, 1, 2, 3)], blind)
gobos = [card(-3, -.46, -3, 3), card(.46, 3, -3, 3), card(-.46, .46, -3, -.42), card(-.46, .46, .50, 3), card(-.022, .022, -.42, .5), card(-.46, .46, .075, .105)]
rnd = random.Random(3)
for k in range(26):
    a = rnd.uniform(-.2, 1.7); base = Vector((-.40, -.40)); long = rnd.uniform(.10, .19); wide = long * rnd.uniform(.16, .26); s = base + Vector((math.cos(a), math.sin(a))) * rnd.uniform(.02, .24); bend = a + rnd.uniform(-.5, .5)
    e = Vector((math.cos(bend), math.sin(bend))); p = Vector((-e.y, e.x)); near = rnd.uniform(-.25, .1)
    vs = [centre + d * near + u * q.x + v * q.y for q in (s + e * long * t + p * wide * math.sin(math.pi * t) * w for w in (1, -1) for t in [i / 10 for i in range(11)])]
    gobos.append(mesh('leaf', vs, [tuple(list(range(11)) + [11 + i for i in range(9, 0, -1)])], blind))
for g_ in gobos: g_.visible_camera = False; g_.visible_glossy = False; g_.visible_diffuse = False
# the window itself as a soft source, for reflections in glaze and chrome
win = link(bpy.data.objects.new('window', bpy.data.lights.new('window', 'AREA'))); win.data.shape = 'RECTANGLE'; win.data.size = 1.1; win.data.size_y = 1.3; win.data.color = (.86, .93, 1)
win.location = d * 2.3 + Vector((0, 0, .1)); win.rotation_euler = d.to_track_quat('Z', 'Y').to_euler()
fill = link(bpy.data.objects.new('fill', bpy.data.lights.new('fill', 'AREA'))); fill.data.size = 2.4; fill.data.color = (1, .95, .88); fill.location = (1.2, -.6, 2.6); fill.rotation_euler = Vector((1.2, -.6, 2.6)).to_track_quat('Z', 'Y').to_euler()

ORB = Vector((0, -.012, .180)); ORB_R = .118
glow = bpy.data.materials.new('glow'); glow.use_nodes = True; gt = glow.node_tree; gt.nodes.remove(gt.nodes['Principled BSDF']); em = gt.nodes.new('ShaderNodeEmission'); em.inputs['Color'].default_value = (1, .56, .22, 1); em.inputs['Strength'].default_value = 9; gt.links.new(em.outputs[0], gt.nodes['Material Output'].inputs[0])
bpy.ops.mesh.primitive_uv_sphere_add(segments=64, ring_count=32, radius=ORB_R * .8, location=ORB); orb = bpy.context.object; orb.data.materials.append(glow); orb.visible_camera = False

# ---- camera -------------------------------------------------------------------------------------
cam = link(bpy.data.objects.new('cam', bpy.data.cameras.new('cam'))); scene.camera = cam
cam.location = (0, .34, 2.05); look = Vector((0, .035, 0)); cam.rotation_euler = ((cam.location - look).to_track_quat('Z', 'Y').to_matrix().to_4x4() @ Matrix.Rotation(math.pi, 4, 'Z')).to_euler()  # toes point up in the picture
REGION = 1.92                      # metres across the picture at the floor
cam.data.sensor_width = 36; cam.data.lens = 36 * (cam.location - look).length / REGION
scene.render.resolution_x = W; scene.render.resolution_y = round(W * ASPECT); scene.render.resolution_percentage = 100
bpy.context.view_layer.update()
from bpy_extras.object_utils import world_to_camera_view as w2c
def px(p):
    c = w2c(scene, cam, Vector(p)); return [round(c.x, 6), round(1 - c.y, 6)]
NZ = TOP - .004
json.dump({
    'aspect': ASPECT, 'centre': px((DIAL.x, DIAL.y, NZ)), 'right': px((DIAL.x + .05, DIAL.y, NZ)), 'up': px((DIAL.x, DIAL.y + .05, NZ)), 'unit': .05, 'marks': FR, 'rim': RIM,
    'zero': 270 - (360 - SWEEP) / 2, 'perKg': SWEEP / MAXKG, 'orb': px(ORB), 'orbEdge': px(ORB + Vector((ORB_R, 0, 0))), 'platform': px((0, -.008, .05)), 'left': px((-.1525, 0, .046)), 'rightEdge': px((.1525, 0, .046)),
    'bottle': px((.232, -.01, .03)), 'instep': px((.066, -.052, STAND + .034)), 'metre': [px((0, 0, 0)), px((1, 0, 0))],
}, open(os.path.join(OUT, 'frame.json'), 'w'), indent=1)

scene.render.image_settings.file_format = 'PNG'; scene.render.image_settings.color_mode = 'RGB'; scene.render.image_settings.color_depth = '16' if W > 1500 else '8'
if '--foot' in argv:               # a square of 0.24 m round the place where the dive goes in, four times as fine
    u_, v_ = px((.066, -.052, STAND + .034)); h_ = .0625; r_ = scene.render; r_.use_border = r_.use_crop_to_border = True; r_.border_min_x, r_.border_max_x, r_.border_min_y, r_.border_max_y = u_ - h_, u_ + h_, 1 - v_ - h_ / ASPECT, 1 - v_ + h_ / ASPECT
if '--close' in argv:              # only a window of the picture, to look at details: x0,x1,y0,y1 from the bottom left
    x0, x1, y0, y1 = map(float, opt('--close', '').split(',')); r_ = scene.render; r_.use_border = r_.use_crop_to_border = True; r_.border_min_x, r_.border_max_x, r_.border_min_y, r_.border_max_y = x0, x1, y0, y1
def shoot(name, day, feet, bottle, ball):
    sky.inputs[0].default_value = (.80, .88, 1, 1); sky.inputs[1].default_value = .34 if day else 0
    sun.data.energy = 3.5 if day else 0; win.data.energy = 26 if day else 0; fill.data.energy = 9 if day else 0
    for g_ in gobos: g_.hide_render = not day
    people.hide_render = not feet; things.hide_render = not bottle; orb.hide_render = not ball
    for li in (sun, win, fill): li.hide_render = not day
    scene.render.filepath = os.path.join(OUT, name + '.png'); bpy.ops.render.render(write_still=True); print('DONE', name)
if 'day' in ONLY: shoot('day', True, True, False, False)
if 'bare' in ONLY: shoot('bare', True, False, True, False)
if 'orb' in ONLY: shoot('orb', False, False, True, True)
