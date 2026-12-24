"""
The street in "eye": a wet lane at dusk. Built and lit from nothing in Blender, then stored so that
the lamps keep their real brightness (value / (1 + value), square root), because blur needs it.

  Blender -b -P street.py -- <out dir> <wide|far> <width> <height> <samples>
"""
import bpy, sys, math, random, os
from mathutils import Vector, Matrix
args = sys.argv[sys.argv.index('--') + 1:]
out, view, W, H, spp = args[0], args[1], int(args[2]), int(args[3]), int(args[4])
random.seed(7); R = random.random
def U(a, b): return a + (b - a) * R()
bpy.ops.wm.read_factory_settings(use_empty=True)
S = bpy.context.scene; C = bpy.context.collection
font = bpy.data.fonts.load(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'sign.ttf'))  # Noto Sans SC Black, SIL OFL

# ---------- materials
def nodes(name):
    m = bpy.data.materials.new(name); m.use_nodes = True; t = m.node_tree; t.nodes.clear()
    return m, t, t.nodes.new('ShaderNodeOutputMaterial')
def plain(name, col, rough=.7, metal=0, bump=0, scale=20, spec=.5):
    m, t, o = nodes(name); b = t.nodes.new('ShaderNodeBsdfPrincipled')
    b.inputs['Base Color'].default_value = (*col, 1); b.inputs['Roughness'].default_value = rough; b.inputs['Metallic'].default_value = metal; b.inputs['Specular IOR Level'].default_value = spec
    c = t.nodes.new('ShaderNodeTexCoord'); n = t.nodes.new('ShaderNodeTexNoise'); n.inputs['Scale'].default_value = scale; n.inputs['Detail'].default_value = 6
    t.links.new(c.outputs['Object'], n.inputs['Vector'])
    mix = t.nodes.new('ShaderNodeMix'); mix.data_type = 'RGBA'; mix.inputs[6].default_value = (*[x * .55 for x in col], 1); mix.inputs[7].default_value = (*[min(1, x * 1.35) for x in col], 1)
    t.links.new(n.outputs['Fac'], mix.inputs[0]); t.links.new(mix.outputs[2], b.inputs['Base Color'])
    if bump:
        bp = t.nodes.new('ShaderNodeBump'); bp.inputs['Strength'].default_value = bump; bp.inputs['Distance'].default_value = .02
        t.links.new(n.outputs['Fac'], bp.inputs['Height']); t.links.new(bp.outputs['Normal'], b.inputs['Normal'])
    t.links.new(b.outputs[0], o.inputs[0]); return m
def glow(name, col, power):
    m, t, o = nodes(name); e = t.nodes.new('ShaderNodeEmission'); e.inputs[0].default_value = (*col, 1); e.inputs[1].default_value = power
    t.links.new(e.outputs[0], o.inputs[0]); return m
def lantern_mat(name, col, power):
    m, t, o = nodes(name); e = t.nodes.new('ShaderNodeEmission'); g = t.nodes.new('ShaderNodeLayerWeight'); g.inputs[0].default_value = .35
    r = t.nodes.new('ShaderNodeValToRGB'); r.color_ramp.elements[0].color = (*[min(1, c * 1.25 + .025) for c in col], 1); r.color_ramp.elements[1].color = (*[c * .35 for c in col], 1)
    t.links.new(g.outputs['Facing'], r.inputs[0]); t.links.new(r.outputs[0], e.inputs[0]); e.inputs[1].default_value = power; t.links.new(e.outputs[0], o.inputs[0]); return m
def room_mat(name, warm, power, seed):
    """What is seen through a lit window or a shop front: shelves, goods, a brighter lamp at the top."""
    m, t, o = nodes(name); L = t.links.new
    uv = t.nodes.new('ShaderNodeUVMap'); mp = t.nodes.new('ShaderNodeMapping'); mp.inputs['Location'].default_value = (seed * 3.1, seed * 1.7, 0); L(uv.outputs[0], mp.inputs[0])
    br = t.nodes.new('ShaderNodeTexBrick'); br.offset = .37; br.inputs['Scale'].default_value = 7; br.inputs['Mortar Size'].default_value = .035; br.inputs['Color1'].default_value = (1, .78, .5, 1); br.inputs['Color2'].default_value = (.35, .16, .07, 1); br.inputs['Mortar'].default_value = (.05, .02, .01, 1); br.inputs['Brick Width'].default_value = .16; br.inputs['Row Height'].default_value = .42; L(mp.outputs[0], br.inputs[0])
    n = t.nodes.new('ShaderNodeTexNoise'); n.inputs['Scale'].default_value = 5; L(mp.outputs[0], n.inputs[0])
    sep = t.nodes.new('ShaderNodeSeparateXYZ'); L(uv.outputs[0], sep.inputs[0])
    top = t.nodes.new('ShaderNodeMapRange'); top.inputs[1].default_value = .1; top.inputs[2].default_value = 1; top.inputs[3].default_value = .35; top.inputs[4].default_value = 1.7; L(sep.outputs[1], top.inputs[0])
    k = t.nodes.new('ShaderNodeMix'); k.data_type = 'RGBA'; k.inputs[0].default_value = .55; k.inputs[6].default_value = (*warm, 1); L(br.outputs[0], k.inputs[7])
    v = t.nodes.new('ShaderNodeMath'); v.operation = 'MULTIPLY'; L(top.outputs[0], v.inputs[0]); L(n.outputs[0], v.inputs[1])
    w = t.nodes.new('ShaderNodeMath'); w.operation = 'MULTIPLY'; w.inputs[1].default_value = power * .62; L(v.outputs[0], w.inputs[0])
    e = t.nodes.new('ShaderNodeEmission'); L(k.outputs[2], e.inputs[0]); L(w.outputs[0], e.inputs[1]); L(e.outputs[0], o.inputs[0]); return m
def cloth(name, col, through=.5):
    m, t, o = nodes(name); d = t.nodes.new('ShaderNodeBsdfPrincipled'); d.inputs[0].default_value = (*col, 1); d.inputs['Roughness'].default_value = .32
    tr = t.nodes.new('ShaderNodeBsdfTranslucent'); tr.inputs[0].default_value = (*col, 1); mx = t.nodes.new('ShaderNodeMixShader'); mx.inputs[0].default_value = through
    t.links.new(d.outputs[0], mx.inputs[1]); t.links.new(tr.outputs[0], mx.inputs[2]); t.links.new(mx.outputs[0], o.inputs[0]); return m

wall = [plain('wall' + str(i), c, .85, 0, .3, 6) for i, c in enumerate([(.15, .15, .155), (.22, .20, .18), (.11, .13, .14), (.19, .14, .11)])]
wood = plain('wood', (.10, .055, .035), .55, 0, .4, 30); tile = plain('tile', (.055, .06, .068), .38, 0, .3, 14); dark = plain('dark', (.02, .02, .022), .6)
stone = plain('stone', (.16, .16, .16), .6, 0, .4, 8)
bulb = glow('bulb', (1, .58, .24), 150); red_lantern = lantern_mat('lantern', (1, .06, .012), 1.7); amber = lantern_mat('amber', (1, .27, .04), 1.9)

def mesh(name, verts, faces, mat, smooth=False, uv=None):
    me = bpy.data.meshes.new(name); me.from_pydata(verts, [], faces); me.update()
    if uv:
        l = me.uv_layers.new()
        for i, x in enumerate(uv): l.data[i].uv = x
    ob = bpy.data.objects.new(name, me); C.objects.link(ob); me.materials.append(mat)
    if smooth: me.polygons.foreach_set('use_smooth', [True] * len(me.polygons))
    return ob
def box(x0, x1, y0, y1, z0, z1, mat, bevel=0):
    v = [(x, y, z) for x in (x0, x1) for y in (y0, y1) for z in (z0, z1)]
    ob = mesh('box', v, [(0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)], mat)
    if bevel: b = ob.modifiers.new('b', 'BEVEL'); b.width = bevel; b.segments = 2
    return ob
def quad(a, b, c, d, mat): return mesh('quad', [a, b, c, d], [(0, 1, 2, 3)], mat, uv=[(0, 0), (1, 0), (1, 1), (0, 1)])
def lathe(profile, at, mat, n=28, squash=1, turn=0):
    v, f = [], []
    for r, z in profile:
        for k in range(n): a = 2 * math.pi * k / n + turn; v.append((at[0] + r * math.cos(a), at[1] + r * squash * math.sin(a), at[2] + z))
    for i in range(len(profile) - 1):
        for k in range(n): f.append((i * n + k, i * n + (k + 1) % n, (i + 1) * n + (k + 1) % n, (i + 1) * n + k))
    return mesh('lathe', v, f, mat, True)
def ball(at, r, mat, sz=1, n=16):
    return lathe([(r * math.sin(math.pi * i / n) + 1e-5, -r * sz * math.cos(math.pi * i / n)) for i in range(n + 1)], at, mat, 20)
def tube(points, r, mat):
    c = bpy.data.curves.new('tube', 'CURVE'); c.dimensions = '3D'; c.bevel_depth = r; c.bevel_resolution = 2; s = c.splines.new('POLY'); s.points.add(len(points) - 1)
    for p, q in zip(s.points, points): p.co = (*q[:3], 1); p.radius = q[3] if len(q) > 3 else 1
    ob = bpy.data.objects.new('tube', c); C.objects.link(ob); c.materials.append(mat); return ob
def text(word, at, size, mat, turn=0):
    c = bpy.data.curves.new('t', 'FONT'); c.font = font; c.body = word; c.size = size; c.align_x = 'CENTER'; c.align_y = 'CENTER'; c.extrude = .004; c.space_line = .92
    ob = bpy.data.objects.new('t', c); C.objects.link(ob); ob.location = at; ob.rotation_euler = (math.pi / 2, 0, turn); c.materials.append(mat); return ob

# ---------- the ground, wet, with puddles
m, t, o = nodes('road'); L = t.links.new; b = t.nodes.new('ShaderNodeBsdfPrincipled'); g = t.nodes.new('ShaderNodeNewGeometry')
br = t.nodes.new('ShaderNodeTexBrick'); br.inputs['Scale'].default_value = 1; br.inputs['Brick Width'].default_value = .9; br.inputs['Row Height'].default_value = .45; br.inputs['Mortar Size'].default_value = .012; br.inputs['Mortar Smooth'].default_value = .4; br.inputs['Color1'].default_value = (.060, .062, .066, 1); br.inputs['Color2'].default_value = (.028, .030, .034, 1); br.inputs['Mortar'].default_value = (.01, .01, .01, 1); L(g.outputs['Position'], br.inputs[0])
n1 = t.nodes.new('ShaderNodeTexNoise'); n1.inputs['Scale'].default_value = .55; n1.inputs['Detail'].default_value = 5; L(g.outputs['Position'], n1.inputs[0])
n2 = t.nodes.new('ShaderNodeTexNoise'); n2.inputs['Scale'].default_value = 26; n2.inputs['Detail'].default_value = 5; L(g.outputs['Position'], n2.inputs[0])
rr = t.nodes.new('ShaderNodeValToRGB'); rr.color_ramp.elements[0].position = .42; rr.color_ramp.elements[0].color = (.03, .03, .03, 1); rr.color_ramp.elements[1].position = .62; rr.color_ramp.elements[1].color = (.30, .30, .30, 1); L(n1.outputs[0], rr.inputs[0])
mu = t.nodes.new('ShaderNodeMath'); mu.operation = 'MULTIPLY'; L(rr.outputs[0], mu.inputs[0]); L(n2.outputs[0], mu.inputs[1])
ad = t.nodes.new('ShaderNodeMath'); ad.operation = 'MULTIPLY_ADD'; L(br.outputs['Fac'], ad.inputs[0]); ad.inputs[1].default_value = -.25; L(mu.outputs[0], ad.inputs[2])
bp = t.nodes.new('ShaderNodeBump'); bp.inputs['Strength'].default_value = .35; bp.inputs['Distance'].default_value = .03; L(ad.outputs[0], bp.inputs['Height']); L(bp.outputs[0], b.inputs['Normal'])
L(br.outputs[0], b.inputs[0]); L(rr.outputs[0], b.inputs['Roughness']); b.inputs['Specular IOR Level'].default_value = .8; L(b.outputs[0], o.inputs[0])
quad((-60, -6, 0), (60, -6, 0), (60, 900, 0), (-60, 900, 0), m)

# ---------- houses
HALF = 4.3
def roof(side, y0, y1, z, deep, rise):
    x0 = side * (HALF - .75); xr = side * (HALF + deep / 2)
    n = max(8, int((y1 - y0) / .22))
    v, f = [], []
    for i in range(n * 4 + 1):
        y = y0 - .18 + (y1 - y0 + .36) * i / (n * 4); w = .035 * abs(math.sin(math.pi * i / 4 + .4)); curl = .28 * abs((i / (n * 4)) * 2 - 1) ** 6
        for a in range(7): k = a / 6; v.append((x0 + (xr - x0) * k, y, z + rise * (k ** 1.18) + w + curl * (1 - k)))
    for i in range(n * 4):
        for a in range(6): p = i * 7 + a; f.append((p, p + 1, p + 8, p + 7))
    mesh('roof', v, f, tile, True); box(min(xr, xr + side * .25), max(xr, xr + side * .25), y0 - .2, y1 + .2, z + rise - .1, z + rise + .22, tile, .05)
    box(min(x0, x0 + side * .12), max(x0, x0 + side * .12), y0 - .1, y1 + .1, z - .16, z - .02, wood)
def pane(side, y0, y1, z0, z1, mat, bars=2, x=None):
    x = x if x is not None else side * (HALF + .10)
    a, b_ = (y0, y1) if side < 0 else (y1, y0); quad((x, a, z0), (x, b_, z0), (x, b_, z1), (x, a, z1), mat)
    fx0, fx1 = sorted((side * (HALF - .02), side * (HALF + .12)))
    for i in range(bars + 1): y = y0 + (y1 - y0) * i / bars; box(fx0, fx1, y - .035, y + .035, z0, z1, wood)
    for z in (z0, z1, z0 + (z1 - z0) * .68): box(fx0, fx1, y0 - .04, y1 + .04, z - .03, z + .03, wood)
seed = 0
def house(side, y0, y1, floors, lit, sign=None, shop=(1, .62, .3), power=3.4, awning=None, lamps=None):
    global seed
    hgt = [3.1, 2.75, 2.6][:floors]; top = sum(hgt); w = random.choice(wall); deep = 7
    x0, x1 = sorted((side * (HALF + .14), side * (HALF + deep))); box(x0, x1, y0, y1, 0, top, w)
    seed += 1
    if shop: pane(side, y0 + .35, y1 - .35, .25, 2.45, room_mat('shop%d' % seed, shop, power, seed), max(3, int((y1 - y0) / .8)))
    z = hgt[0]
    a, b_ = sorted((side * (HALF - .05), side * (HALF + .14))); box(a, b_, y0, y1, z - .28, z - .08, wood)
    for fl in range(1, floors):
        n = max(2, int((y1 - y0) / 1.7)); step = (y1 - y0) / n
        for i in range(n):
            seed += 1; on = R() < lit; mat = room_mat('room%d' % seed, random.choice([(1, .66, .34), (1, .78, .5), (1, .55, .22), (.85, .9, 1)]), U(1.0, 2.6), seed) if on else dark
            pane(side, y0 + step * (i + .2), y0 + step * (i + .8), z + .75, z + 2.05, mat)
        z += hgt[fl]
    roof(side, y0, y1, top, deep, 1.9)
    if awning:
        x_a, x_b = side * HALF, side * (HALF - 1.35); n = 16; v, f = [], []
        for i in range(n + 1): y = y0 + .3 + (y1 - y0 - .6) * i / n; v += [(x_a, y, 2.85), (x_b, y, 2.4), (x_b, y, 2.2 - .05 * (i % 2))]
        for i in range(n): p = i * 3; f += [(p, p + 1, p + 4, p + 3), (p + 1, p + 2, p + 5, p + 4)]
        mesh('awning', v, f, cloth('awn%d' % seed, awning, .6))
    if lamps:
        n, mat = lamps
        for i in range(n): lantern((side * (HALF - .55), y0 + (y1 - y0) * (i + .5) / n, 2.75 + .0 * i), mat, U(.17, .2))
    if sign:
        word, back, ink, z0 = sign; x_a, x_b = sorted((side * (HALF - .2), side * (HALF - 1.0))); ys = y0 + .5; n = len(word); tall = .74 * n + .22
        box(x_a, x_b, ys, ys + .16, z0, z0 + tall, glow('sign%d' % seed, back[0], back[1]), .03)
        for e in ((x_a - .03, x_a), (x_b, x_b + .03)): box(*e, ys - .02, ys + .18, z0 - .03, z0 + tall + .03, dark)
        im = glow('ink%d' % seed, ink[0], ink[1])
        for i, ch in enumerate(word): text(ch, ((x_a + x_b) / 2, ys - .012, z0 + tall - .48 - .74 * i), .70 * SIGN, im)
        tube([(side * HALF, ys + .08, z0 + tall - .2), (x_b if side < 0 else x_a, ys + .08, z0 + tall - .2)], .02, dark)
def lantern(at, mat, r=.18):
    ball(at, r, mat, 1.12); lathe([(r * .45, 0), (r * .45, .05), (.001, .05)], (at[0], at[1], at[2] + r * 1.08), dark, 14); lathe([(r * .45, 0), (r * .4, -.04), (.001, -.04)], (at[0], at[1], at[2] - r * 1.08), dark, 14)
    tube([(at[0], at[1], at[2] + r), (at[0], at[1], at[2] + r + .3)], .006, dark); tube([(at[0], at[1], at[2] - r * 1.1), (at[0], at[1], at[2] - r * 1.1 - .2)], .012, red_lantern)

SIGN = 1.75
W_ = (1, .93, .8); K = (.02, .02, .02)
house(-1, -3, 3.2, 2, .6, None, (1, .7, .42), 2.6)
house(-1, 3.3, 8.6, 2, .7, ('面馆', ((.85, .045, .015), .85), (W_, 2.4), 3.0), (1, .6, .28), 4.2, (.55, .07, .04), (4, red_lantern))
house(-1, 8.7, 14.2, 3, .55, ('书店', ((.02, .22, .2), .9), (W_, 2.4), 3.1), (1, .8, .55), 5)
house(-1, 14.3, 19.6, 2, .6, ('茶', ((1, .55, .16), 1.05), (K, 0), 3.2), (1, .5, .2), 3.6, None, (5, amber))
house(-1, 19.7, 26, 3, .5, ('旅馆', ((.03, .09, .45), 1.1), (W_, 2.4), 3.4), (.95, .85, .7), 3.6, (.08, .25, .24))
house(-1, 26.1, 33, 2, .6, ('药房', ((.01, .36, .09), .95), (W_, 2.4), 3.2), (.8, 1, .85), 3.6)
house(-1, 33.1, 41, 3, .5, None, (1, .6, .3), 4, None, (6, red_lantern)); house(-1, 41.2, 50, 2, .5, None, (1, .6, .3), 4)
house(1, -3, 2.6, 2, .5, None, (1, .6, .3), 2.4)
house(1, 2.7, 7.6, 2, .5, ('理发', ((.95, .82, .62), .8), ((.7, .03, .03), 1), 3.0), (1, .85, .66), 4, None, (3, amber))
house(1, 14.6, 20.4, 2, .6, ('花店', ((.6, .03, .14), 1.0), (W_, 2.4), 3.1), (1, .7, .55), 5, (.5, .1, .16))
house(1, 20.5, 27, 3, .55, ('修伞', ((1, .45, .07), 1.05), (K, 0), 3.3), (1, .55, .24), 4, None, (4, red_lantern))
house(1, 27.1, 35, 2, .6, None, (1, .7, .4), 4); house(1, 35.1, 46, 3, .5, ('早点', ((1, .28, .04), 1.1), (W_, 2.4), 3.3), (1, .6, .3), 4)

# ---------- a tree over a garden wall on the right
box(HALF, HALF + .3, 7.7, 14.5, 0, 2.0, wall[1]); box(HALF - .12, HALF + .42, 7.6, 14.6, 2.0, 2.14, tile, .03)
bark = plain('bark', (.05, .038, .03), .9, 0, 1, 20); tips = []
def grow(p, d, length, r, depth):
    pts = [(*p, r)]; q = Vector(p); d = Vector(d).normalized(); n = 5
    for i in range(n): d = (d + Vector((U(-.22, .22), U(-.22, .22), U(-.08, .2)))).normalized(); q = q + d * length / n; pts.append((*q, r * (1 - .45 * (i + 1) / n))); depth <= 2 and tips.append(q.copy())
    tube(pts, 1, bark)
    if depth: 
        for i in range(3 if depth > 1 else 4): grow(q if i < 2 else Vector(pts[3][:3]), d + Vector((U(-.95, .95), U(-.95, .95), U(-.25, .5))), length * U(.6, .82), r * .55, depth - 1)
grow((HALF + 1.5, 11, 0), (-.18, 0, 1), 3.3, .2, 5)
m, t, o = nodes('leaf'); L = t.links.new; inf = t.nodes.new('ShaderNodeObjectInfo'); g = t.nodes.new('ShaderNodeNewGeometry'); ramp = t.nodes.new('ShaderNodeValToRGB'); ramp.color_ramp.elements[0].color = (.30, .16, .02, 1); ramp.color_ramp.elements[1].color = (.62, .40, .05, 1); L(g.outputs['Random Per Island'], ramp.inputs[0])
d = t.nodes.new('ShaderNodeBsdfDiffuse'); tr = t.nodes.new('ShaderNodeBsdfTranslucent'); mx = t.nodes.new('ShaderNodeMixShader'); mx.inputs[0].default_value = .5
for q in (d, tr): L(ramp.outputs[0], q.inputs[0])
L(d.outputs[0], mx.inputs[1]); L(tr.outputs[0], mx.inputs[2]); L(mx.outputs[0], o.inputs[0]); v, f = [], []
for tip in tips:
    for _ in range(13):
        p = tip + Vector((random.gauss(0, .3), random.gauss(0, .3), random.gauss(0, .26))); a = Vector((U(-1, 1), U(-1, 1), U(-1, 1))).normalized(); s = a.orthogonal().normalized() * .05; a = a * .06; i = len(v)
        v += [p - a, p + s, p + a, p - s]; f.append((i, i + 1, i + 2, i + 3))
mesh('leaves', v, f, m)
fallen = []; ff = []
for _ in range(420):
    x, y = U(-3.9, 4.2), 11 + random.gauss(0, 5); a = U(0, 6.3); s = .06; i = len(fallen)
    fallen += [(x + s * math.cos(a), y + s * math.sin(a), .012), (x - s * .8 * math.sin(a), y + s * .8 * math.cos(a), .02), (x - s * math.cos(a), y - s * math.sin(a), .012), (x + s * .8 * math.sin(a), y - s * .8 * math.cos(a), .016)]; ff.append((i, i + 1, i + 2, i + 3))
mesh('fallen', fallen, ff, m)

# ---------- strings of bulbs across the street, and wires
for y, z, sag in ((6.5, 5.2, .7), (10.2, 5.0, .8), (15, 5.3, .75), (21, 5.4, .8), (28, 5.4, .7), (37, 5.5, .7)):
    y2 = y + U(-1.4, 1.6); pts = []
    for i in range(41): k = i / 40; pts.append(((-HALF + .3) + (2 * HALF - .6) * k, y + (y2 - y) * k, z - sag * 4 * k * (1 - k)))
    tube(pts, .008, dark)
    for i in range(1, 40, 3): p = pts[i]; ball((p[0], p[1], p[2] - .07), .034, bulb, 1.2, 8)
for y0, y1, z in ((1, 20, 6.3), (3, 34, 6.6), (4, 45, 6.1)): tube([(-3.6 + 7 * k / 20 * .9, y0 + (y1 - y0) * k / 20, z - .5 * 4 * (k / 20) * (1 - k / 20)) for k in range(21)], .012, dark)

# ---------- people under umbrellas
skin = plain('skin', (.42, .26, .18), .5)
def person(x, y, tall, coat, brolly=None, turn=0, step=.12, bag=None, hood=None):
    cm = plain('coat%.3f%.3f' % (x, y), coat, .6, 0, .2, 30); k = tall / 1.7
    for s in (-1, 1): 
        fx, fy = x + s * .085 * k, y + s * step
        tube([(x + s * .08 * k, y, .85 * k, .085 * k), (fx, fy * .5 + y * .5, .45 * k, .065 * k), (fx, fy, .08 * k, .05 * k)], 1, dark); ball((fx, fy - .05 * k, .05 * k), .07 * k, dark, .7, 8)
    lathe([(.001, .62), (.25, .62), (.245, .8), (.205, 1.0), (.19, 1.12), (.215, 1.3), (.205, 1.4), (.12, 1.47), (.065, 1.5), (.001, 1.5)] if k > .8 else [(.001, .45), (.33, .45), (.30, .7), (.245, 1.05), (.22, 1.25), (.15, 1.42), (.001, 1.45)], (x, y, 0), cm, 24, .72).scale = (1, 1, 1)
    ob = C.objects[-1]; ob.matrix_world = Matrix.Translation((x, y, 0)) @ Matrix.Diagonal((k, k, k, 1)) @ Matrix.Translation((-x, -y, 0))
    ball((x, y, 1.6 * k), .125 * k if not hood else .16 * k, cm if hood else plain('hair', (.012, .01, .01), .4), 1.12)
    for s in (-1, 1): tube([(x + s * .2 * k, y, 1.38 * k, .06 * k), (x + s * .27 * k, y - .05, 1.12 * k, .055 * k), (x + s * (.1 if brolly and s > 0 else .24) * k, y - .16 * k, (1.18 if brolly and s > 0 else .88) * k, .045 * k)], 1, cm)
    if bag: box(x - .15 * k, x + .15 * k, y - .3 * k, y - .12 * k, .95 * k, 1.38 * k, plain('bag%.2f' % x, bag, .5), .05)
    if brolly:
        n = 8; rr_ = .62; zt = 1.98 * k; v, f = [], []; tilt = Matrix.Rotation(turn, 4, 'Y')
        for i in range(9):
            a = (i / 8) * 1.12
            for j in range(n * 6):
                b_ = 2 * math.pi * j / (n * 6); e = abs(((j / 6) % 1) - .5) * 2; r = rr_ * math.sin(a) / math.sin(1.12) * (1 - .055 * (1 - e * e) * (i / 8)); p = tilt @ Vector((r * math.cos(b_), r * math.sin(b_), rr_ * .95 * (math.cos(a) - 1) - .015 * (1 - e * e) * (i / 8))); v.append((x + .1 * k + p.x, y - .08 + p.y, zt + p.z + .1))
        for i in range(8):
            for j in range(n * 6): f.append((i * n * 6 + j, i * n * 6 + (j + 1) % (n * 6), (i + 1) * n * 6 + (j + 1) % (n * 6), (i + 1) * n * 6 + j))
        mesh('brolly', v, f, cloth('br%.2f' % x, brolly, .55), True); tube([(x + .1 * k, y - .16 * k, 1.1 * k), (x + .1 * k + math.sin(turn) * .1, y - .08, zt + .16)], .012, dark)
person(-.62, 11.6, 1.68, (.03, .05, .09), (.75, .035, .03), -.12, .16, (.12, .07, .04))
person(.18, 11.2, 1.13, (.85, .52, .03), None, 0, .1, (.05, .2, .32), True)
person(1.7, 17.5, 1.72, (.10, .10, .11), (.03, .28, .32), .1, .2); person(-1.9, 20, 1.62, (.2, .06, .06), (.85, .6, .12), .08, .14); person(-.2, 27, 1.75, (.05, .05, .06), (.1, .1, .35), -.05, .2); person(1.1, 33, 1.68, (.12, .1, .08), (.7, .16, .1), .05, .16)
# her balloon
ball((.72, 11.1, 2.36), .19, cloth('balloon', (.95, .06, .04), .55), 1.18, 20); tube([(.36, 11.05, .95), (.5, 11.05, 1.4), (.66, 11.08, 1.85), (.72, 11.1, 2.14)], .004, stone)
# a bicycle-less street needs something: flower pots and stools by the shops
pot = plain('pot', (.25, .1, .05), .5); green = plain('green', (.03, .08, .03), .6)
for side, y in ((1, 15.2), (1, 16), (1, 16.8), (1, 18), (1, 19), (-1, 9.4), (-1, 10.1), (-1, 13.4), (1, 3.2), (-1, 15), (1, 22), (-1, 23)):
    x = side * (HALF - .3); lathe([(.001, 0), (.11, 0), (.15, .3), (.13, .3)], (x, y, 0), pot, 16)
    vv, fv = [], []
    for _ in range(60): p = Vector((x, y, .42)) + Vector((random.gauss(0, .12), random.gauss(0, .12), random.gauss(.08, .12))); a = Vector((U(-1, 1), U(-1, 1), U(-1, 1))).normalized() * .07; s = a.orthogonal().normalized() * .03; i = len(vv); vv += [p - a, p + s, p + a, p - s]; fv.append((i, i + 1, i + 2, i + 3))
    mesh('leafy', vv, fv, green)
    if side > 0 and 15 < y < 20:
        petal = cloth('petal%.1f' % y, random.choice([(.9, .1, .2), (.95, .75, .2), (.9, .85, .85), (.8, .2, .6)]), .4)
        for _ in range(14): ball((x + random.gauss(0, .13), y + random.gauss(0, .13), .62 + random.gauss(0, .08)), .04, petal, .8, 6)
# lamp posts further down, and a traffic light where the lane meets the road
for side, y in ((1, 13.8), (-1, 30), (1, 40), (-1, 52), (1, 62)):
    x = side * (HALF - .75); tube([(x, y, 0), (x, y, 3.6), (x - side * .2, y, 3.9), (x - side * .55, y, 3.95)], .04, dark); ball((x - side * .55, y, 3.78), .13, glow('post%d' % y, (1, .72, .4), 60), 1.1)
x, y = 2.5, 50; tube([(x, y, 0), (x, y, 4.3), (x - 1.2, y, 4.5)], .06, dark); box(x - 1.45, x - 1.15, y - .1, y + .15, 3.75, 4.75, dark); ball((x - 1.3, y - .14, 4.55), .11, glow('stop', (1, .03, .015), 90)); ball((x - 1.3, y - .14, 4.0), .1, plain('off', (.02, .06, .03)))
for x in (-1.6, -.5): ball((x, 75, .7), .12, glow('head%.1f' % x, (1, .9, .75), 160))
for x in (.7, 1.6): ball((x, 82, .8), .09, glow('tail%.1f' % x, (1, .03, .02), 60))

# ---------- the town beyond, hills, moon
def far_mat(name, base, lit_, power, cell, seed):
    m, t, o = nodes(name); L = t.links.new; uv = t.nodes.new('ShaderNodeUVMap'); br = t.nodes.new('ShaderNodeTexBrick'); br.offset = 0; br.inputs['Scale'].default_value = 1; br.inputs['Brick Width'].default_value = cell[0]; br.inputs['Row Height'].default_value = cell[1]; br.inputs['Mortar Size'].default_value = .0045; br.inputs['Color1'].default_value = (0, 0, 0, 1); br.inputs['Color2'].default_value = (1, 1, 1, 1); br.inputs['Mortar'].default_value = (0, 0, 0, 1); br.inputs['Bias'].default_value = lit_; L(uv.outputs[0], br.inputs[0])
    r = t.nodes.new('ShaderNodeValToRGB'); r.color_ramp.elements[0].position = .55; r.color_ramp.elements[1].position = .7; L(br.outputs[0], r.inputs[0])
    n = t.nodes.new('ShaderNodeTexWhiteNoise'); n.noise_dimensions = '1D'; n.inputs[1].default_value = seed
    e = t.nodes.new('ShaderNodeEmission'); e.inputs[0].default_value = (1, .66, .36, 1); e.inputs[1].default_value = power; b = t.nodes.new('ShaderNodeEmission'); b.inputs[0].default_value = (*base, 1); a = t.nodes.new('ShaderNodeMixShader'); L(r.outputs[0], a.inputs[0]); L(b.outputs[0], a.inputs[1]); L(e.outputs[0], a.inputs[2]); L(a.outputs[0], o.inputs[0]); return m
for i in range(44):
    y = U(320, 620); x = U(-190, 190); w = U(9, 21); h = U(20, 62) * (1.15 if abs(x) < 60 else .9); q = far_mat('far%d' % i, (.055, .07, .125), -.18 + U(-.15, .15), U(.5, 1.1), (random.choice((.045, .06, .08)), random.choice((.016, .02, .024))), i)
    quad((x - w / 2, y, 0), (x + w / 2, y, 0), (x + w / 2, y, h), (x - w / 2, y, h), q)
for z0, y, col, s in ((62, 1500, (.075, .10, .17), 3), (105, 2600, (.12, .155, .24), 9)):
    v, f = [], []
    for i in range(161): x = (i / 80 - 1) * y * 1.2; v += [(x, y, 0), (x, y, z0 * (1.2 + .9 * math.sin(i * .11 + s) + .45 * math.sin(i * .31 + s * 2) + .12 * math.sin(i * .9 + s)))]
    for i in range(160): f.append((i * 2, i * 2 + 2, i * 2 + 3, i * 2 + 1))
    mesh('hill', v, f, glow('hill%d' % s, col, 1))
el, az, D = math.radians(15.4), math.radians(-1.2), 3500; lathe([(1e-4, 0)] + [(D * math.radians(.26) * k / 6, 0) for k in range(1, 7)], (0, 0, 0), glow('moon', (1, .93, .78), 14), 40)
ob = C.objects[-1]; ob.matrix_world = Matrix.Translation((D * math.sin(az), D * math.cos(az), 1.6 + D * math.tan(el))) @ Matrix.Rotation(math.pi / 2, 4, 'X')

# ---------- the sky at dusk
w = bpy.data.worlds.new('sky'); S.world = w; w.use_nodes = True; t = w.node_tree; L = t.links.new; bg = t.nodes['Background']; tc = t.nodes.new('ShaderNodeTexCoord'); sp = t.nodes.new('ShaderNodeSeparateXYZ'); L(tc.outputs['Generated'], sp.inputs[0])
cr = t.nodes.new('ShaderNodeValToRGB'); e = cr.color_ramp.elements; e[0].position = 0; e[0].color = (.62, .30, .20, 1); e[1].position = 1; e[1].color = (.012, .03, .095, 1)
for p, c in ((.07, (.60, .33, .27, 1)), (.17, (.30, .27, .37, 1)), (.33, (.10, .17, .33, 1)), (.6, (.03, .075, .19, 1))): q = e.new(p); q.color = c
n = t.nodes.new('ShaderNodeTexNoise'); mp = t.nodes.new('ShaderNodeMapping'); mp.inputs['Scale'].default_value = (1.6, 1.6, 9); L(tc.outputs['Generated'], mp.inputs[0]); L(mp.outputs[0], n.inputs[0]); n.inputs['Detail'].default_value = 7; n.inputs['Scale'].default_value = 2.2
a = t.nodes.new('ShaderNodeMath'); a.operation = 'MULTIPLY_ADD'; L(n.outputs[0], a.inputs[0]); a.inputs[1].default_value = -.16; a.inputs[2].default_value = .08; s = t.nodes.new('ShaderNodeMath'); s.operation = 'ADD'; L(sp.outputs[2], s.inputs[0]); L(a.outputs[0], s.inputs[1]); L(s.outputs[0], cr.inputs[0]); L(cr.outputs[0], bg.inputs[0]); bg.inputs[1].default_value = .62

# ---------- camera and render
cam = bpy.data.cameras.new('cam'); co = bpy.data.objects.new('cam', cam); C.objects.link(co); S.camera = co; co.location = (.1, -1.2, 1.62); cam.sensor_fit = 'HORIZONTAL'; cam.clip_end = 5000
half = 48 if view == 'wide' else 15; cam.angle = 2 * math.radians(half); co.rotation_euler = (math.pi / 2, 0, 0)
if view == 'far': cam.shift_y = math.tan(math.radians(3.2)) / (2 * math.tan(math.radians(half)))
else: cam.shift_y = math.tan(math.radians(4)) / (2 * math.tan(math.radians(half)))
S.render.engine = 'CYCLES'; p = bpy.context.preferences.addons['cycles'].preferences; p.compute_device_type = 'METAL'; p.get_devices()
for d in p.devices: d.use = d.type == 'METAL'
S.cycles.device = 'GPU'; S.cycles.samples = spp; S.cycles.use_denoising = True; S.cycles.denoiser = 'OPENIMAGEDENOISE'; S.cycles.max_bounces = 6; S.cycles.sample_clamp_indirect = 6
S.render.resolution_x = W; S.render.resolution_y = H; S.render.image_settings.file_format = 'OPEN_EXR'; S.render.image_settings.color_depth = '32'
vl = S.view_layers[0]; vl.use_pass_mist = True; w.mist_settings.start = 6; w.mist_settings.depth = 260; w.mist_settings.falloff = 'QUADRATIC'
S.use_nodes = True; t = S.node_tree; t.nodes.clear(); rl = t.nodes.new('CompositorNodeRLayers'); mx = t.nodes.new('CompositorNodeMixRGB'); mx.inputs[2].default_value = (.20, .185, .25, 1); mm = t.nodes.new('CompositorNodeMath'); mm.operation = 'MULTIPLY'; mm.inputs[1].default_value = .55; mm.use_clamp = True
t.links.new(rl.outputs['Mist'], mm.inputs[0]); lt = t.nodes.new('CompositorNodeMath'); lt.operation = 'LESS_THAN'; lt.inputs[1].default_value = .999; t.links.new(rl.outputs['Mist'], lt.inputs[0]); m2 = t.nodes.new('CompositorNodeMath'); m2.operation = 'MULTIPLY'; t.links.new(mm.outputs[0], m2.inputs[0]); t.links.new(lt.outputs[0], m2.inputs[1])
t.links.new(m2.outputs[0], mx.inputs[0]); t.links.new(rl.outputs['Image'], mx.inputs[1]); cp = t.nodes.new('CompositorNodeComposite'); t.links.new(mx.outputs[0], cp.inputs[0])
S.render.filepath = f'{out}/{view}.exr'; bpy.ops.render.render(write_still=True)

# ---------- store: value/(1+value), square root; and a picture to look at
import numpy as np
im = bpy.data.images.load(f'{out}/{view}.exr'); a = np.empty(W * H * 4, np.float32); im.pixels.foreach_get(a); a = np.maximum(a.reshape(H, W, 4)[..., :3], 0)
def save(name, x):
    o_ = bpy.data.images.new(name, W, H, alpha=False, float_buffer=False); o_.colorspace_settings.name = 'Non-Color'; b_ = np.ones((H, W, 4), np.float32); b_[..., :3] = x; o_.pixels.foreach_set(b_.ravel()); o_.filepath_raw = f'{out}/{name}.png'; o_.file_format = 'PNG'; o_.save()
save(view + '-code', np.sqrt(a / (1 + a))); x = a * 1.5; save(view + '-look', np.clip((x * (2.51 * x + .03)) / (x * (2.43 * x + .59) + .14), 0, 1) ** (1 / 2.2))
print('max', a.max(), 'mean', a.mean())
