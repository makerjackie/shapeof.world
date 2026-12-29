# The valley behind "Here comes the cold air": one landscape, rendered as a long strip and from a window.
#   Blender -b -P valley.py -- <out dir> <shot: strip|view|sill> <width px> <samples>
# Everything here is made by this script: ground, fields, river, trees, houses. No outside models or pictures.
import bpy, sys, os, math, json, random
import numpy as np

a = sys.argv[sys.argv.index('--') + 1:]
OUT, SHOT, WIDTH, SPP = a[0], a[1], int(a[2]), int(a[3])
os.makedirs(OUT, exist_ok=True)
rng = np.random.default_rng(7); random.seed(7)
TOWN = np.array([0., 480.])


def lin(h):
    c = [int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)]
    return np.array([x / 12.92 if x <= .04045 else ((x + .055) / 1.055) ** 2.4 for x in c])


def lattice(seed):
    g = np.random.default_rng(seed).random((257, 257)); g[256] = g[0]; g[:, 256] = g[:, 0]; return g


def noise(x, y, size, seed):
    g = lattice(seed); u, v = x / size, y / size; i, j = np.floor(u).astype(int), np.floor(v).astype(int); f, h = u - i, v - j
    f, h = f * f * (3 - 2 * f), h * h * (3 - 2 * h); i, j = i % 256, j % 256
    return (g[i, j] * (1 - f) + g[i + 1, j] * f) * (1 - h) + (g[i, j + 1] * (1 - f) + g[i + 1, j + 1] * f) * h


def fbm(x, y, size, seed, n=4):
    s, w, t = 0, 1, 0
    for k in range(n): s = s + w * noise(x, y, size / 2 ** k, seed + k); t += w; w *= .5
    return s / t


def ramp(p, q, x):
    t = np.clip((x - p) / (q - p), 0, 1); return t * t * (3 - 2 * t)


def path(points, n=60):
    p = np.array(points, float); q = np.vstack([2 * p[0] - p[1], p, 2 * p[-1] - p[-2]]); o = []
    for i in range(1, len(q) - 2):
        for t in np.linspace(0, 1, n, endpoint=False):
            o.append(.5 * ((2 * q[i]) + (q[i + 1] - q[i - 1]) * t + (2 * q[i - 1] - 5 * q[i] + 4 * q[i + 1] - q[i + 2]) * t * t + (3 * q[i] - q[i - 1] - 3 * q[i + 1] + q[i + 2]) * t ** 3))
    return np.array(o)


RIVER = path([(-1900, 1500), (-1150, 1120), (-700, 900), (-430, 700), (-330, 560), (-190, 430), (-40, 372), (110, 372), (250, 330), (420, 250), (700, 215), (1200, 60), (1900, -300)])
ROAD = path([(-1500, 330), (-800, 420), (-400, 455), (-160, 470), (0, 474), (130, 486), (300, 560), (520, 720), (900, 940), (1700, 1400)])
LANE = path([(30, 474), (46, 420), (60, 375), (76, 330), (60, 240), (10, 130), (-60, -200), (-200, -900)])


def near(x, y, line, pad):
    """Distance to a line, only worked out where it can be small."""
    d = np.full(x.shape, 1e3)
    for k in range(0, len(line) - 1, 1):
        p, q = line[k], line[k + 1]
        m = (x > min(p[0], q[0]) - pad) & (x < max(p[0], q[0]) + pad) & (y > min(p[1], q[1]) - pad) & (y < max(p[1], q[1]) + pad)
        if not m.any(): continue
        X, Y = x[m], y[m]; s = q - p; t = np.clip(((X - p[0]) * s[0] + (Y - p[1]) * s[1]) / (s @ s + 1e-9), 0, 1)
        d[m] = np.minimum(d[m], np.hypot(X - p[0] - t * s[0], Y - p[1] - t * s[1]))
    return d


def ground(x, y, river=None):
    r = np.hypot(x, y - 200); town = np.hypot((x - TOWN[0]) * .8, y - TOWN[1])
    z = 9 * (fbm(x, y, 620, 11) - .5) + 2.4 * (fbm(x, y, 130, 21) - .5)
    z = z * ramp(70, 260, town) + 3.2 * (1 - ramp(60, 170, town))
    ridge = 1 - np.abs(2 * fbm(x, y, 1500, 31, 5) - 1)
    z = z + ramp(1100, 2900, r) * (4 + 95 * fbm(x, y, 1100, 41, 5) ** 1.8) + ramp(3600, 7600, r) * (25 + 470 * ridge ** 2.1 * (.25 + .95 * noise(x, y, 4200, 51) ** 1.6))
    if river is None: river = near(x, y, RIVER, 60)
    return z - 5.2 * (1 - ramp(7, 30, river)) * ramp(-1, 1, 1) - .8


# ---- fields: one big square cut in two again and again, then bent a little
HALF = 3000
rects = []


def cut(x0, y0, x1, y1, deep=0):
    w, h = x1 - x0, y1 - y0; far = math.hypot((x0 + x1) / 2, (y0 + y1) / 2); most = 105 + far * .07
    if max(w, h) < most * random.uniform(.8, 1.7) and min(w, h) < most: rects.append((x0, y0, x1, y1)); return
    t = random.uniform(.36, .64)
    if w > h * random.uniform(.75, 1.3): m = x0 + w * t; cut(x0, y0, m, y1); cut(m, y0, x1, y1)
    else: m = y0 + h * t; cut(x0, y0, x1, m); cut(x0, m, x1, y1)


cut(-HALF, -HALF, HALF, HALF); R = np.array(rects); PX = 2.
ids = np.zeros((int(2 * HALF / PX),) * 2, np.int32)
for i, (x0, y0, x1, y1) in enumerate(rects): ids[int((x0 + HALF) / PX):int(math.ceil((x1 + HALF) / PX)), int((y0 + HALF) / PX):int(math.ceil((y1 + HALF) / PX))] = i
CO, SI = math.cos(.31), math.sin(.31)


def bend(x, y):
    X, Y = x - TOWN[0], y - TOWN[1]
    return CO * X + SI * Y + 26 * np.sin(Y / 210 + 1.3) + 9 * np.sin(X / 90), -SI * X + CO * Y + 24 * np.sin(X / 260 + .4) + 8 * np.sin(Y / 100)


def unbend(u, v):
    x, y = CO * u - SI * v + TOWN[0], SI * u + CO * v + TOWN[1]
    for _ in range(14): U, V = bend(x, y); du, dv = u - U, v - V; x, y = x + CO * du - SI * dv, y + SI * du + CO * dv
    return x, y


KINDS = [('#e0b04a', 5, .30), ('#ecc667', 5, .16), ('#c99a4b', 3, .22), ('#94a354', 3, .2), ('#66824a', 3, .24), ('#a9b560', 3, .12), ('#e8c92f', 1.1, .06), ('#8a6645', 1.0, .25), ('#839a55', 4, .05), ('#b7b65a', 2.4, .1)]
cw = np.array([k[1] for k in KINDS]); mid = (R[:, :2] + R[:, 2:]) / 2
kind = np.zeros(len(R), int)
for i in range(len(R)):
    # More ripe grain on the warm side, more pasture on the other.
    warm = 1 / (1 + math.exp(-(mid[i, 0] * CO - mid[i, 1] * SI) / 300)); w = cw * np.where([k in (0, 1, 2, 9) for k in range(len(KINDS))], .45 + 1.5 * warm, 1.45 - .8 * warm)
    kind[i] = rng.choice(len(KINDS), p=w / w.sum())
COL = np.array([lin(k[0]) for k in KINDS])[kind] * rng.uniform(.8, 1.14, (len(R), 1)); ROWS = np.array([k[2] for k in KINDS])[kind]; TURN = rng.random(len(R)) < .5; GAP = rng.uniform(3.2, 6.5, len(R))


def paint(x, y, river, dist):
    u, v = bend(x, y); inside = (np.abs(u) < HALF - 4) & (np.abs(v) < HALF - 4)
    k = ids[np.clip(((u + HALF) / PX).astype(int), 0, ids.shape[0] - 1), np.clip(((v + HALF) / PX).astype(int), 0, ids.shape[1] - 1)]
    e = np.minimum(np.minimum(u - R[k, 0], R[k, 2] - u), np.minimum(v - R[k, 1], R[k, 3] - v))
    along = np.where(TURN[k], u, v); fine = ramp(1500, 420, dist); rows = .5 + .5 * np.sin(along * 2 * math.pi / GAP[k])
    c = COL[k] * (1 - (ROWS[k] * fine * rows)[:, None]) * (.8 + .42 * fbm(x, y, 46, 61, 3))[:, None]
    grass = lin('#85984c')[None] * (.72 + .55 * fbm(x, y, 30, 71, 3))[:, None]
    wild = lin('#5f7547')[None] * (.6 + .7 * fbm(x, y, 160, 75, 4))[:, None]
    edge = ramp(3.4, 1.6, np.abs(e) - .0); c = c * (1 - edge[:, None]) + grass * edge[:, None]
    hill = np.maximum(ramp(1500, 2700, np.hypot(x, y - 200) + 700 * (fbm(x, y, 700, 81) - .5)), 1 - inside); c = c * (1 - hill[:, None]) + wild * hill[:, None]
    town = ramp(118, 74, np.hypot((x - TOWN[0]) * .82, y - TOWN[1]) + 22 * (fbm(x, y, 34, 91) - .5)); yard = lin('#a0a468') * (.7 + .6 * fbm(x, y, 14, 95, 3))[:, None]; c = c * (1 - town[:, None]) + yard * town[:, None]
    bank = ramp(34, 15, river + 9 * (fbm(x, y, 24, 99) - .5)); c = c * (1 - bank[:, None]) + lin('#5d7d38') * (.65 + .7 * fbm(x, y, 9, 97, 3))[:, None] * bank[:, None]
    for line, w in ((ROAD, 3.4), (LANE, 2.6)):
        d = near(x, y, line, 14); m = ramp(w + 1.2, w, d)[:, None]; c = c * (1 - m) + lin('#d9c49a') * (.82 + .3 * fbm(x, y, 6, 90, 2))[:, None] * m
    return np.clip(c, .004, 1)


# ---- materials
def material(name, make):
    m = bpy.data.materials.new(name); m.use_nodes = True; n = m.node_tree.nodes; l = m.node_tree.links; b = n['Principled BSDF']; b.inputs['Roughness'].default_value = .85; b.inputs['Specular IOR Level'].default_value = .2; make(n, l, b); return m


def plain(c, rough=.85):
    def f(n, l, b): b.inputs['Base Color'].default_value = (*c, 1); b.inputs['Roughness'].default_value = rough
    return f


def land(n, l, b):
    c = n.new('ShaderNodeVertexColor'); c.layer_name = 'Col'; k = n.new('ShaderNodeTexNoise'); k.inputs['Scale'].default_value = .9; k.inputs['Detail'].default_value = 5
    t = n.new('ShaderNodeTexCoord'); l.new(t.outputs['Object'], k.inputs['Vector']); r = n.new('ShaderNodeMapRange'); r.inputs[1].default_value = .3; r.inputs[2].default_value = .7; r.inputs[3].default_value = .68; r.inputs[4].default_value = 1.24; l.new(k.outputs['Fac'], r.inputs[0])
    x = n.new('ShaderNodeVectorMath'); x.operation = 'SCALE'; l.new(c.outputs['Color'], x.inputs[0]); l.new(r.outputs[0], x.inputs['Scale']); l.new(x.outputs[0], b.inputs['Base Color'])
    u = n.new('ShaderNodeBump'); u.inputs['Strength'].default_value = .5; u.inputs['Distance'].default_value = .5; l.new(k.outputs['Fac'], u.inputs['Height']); l.new(u.outputs[0], b.inputs['Normal']); b.inputs['Specular IOR Level'].default_value = 0; b.inputs['Roughness'].default_value = 1


def leaves(c0, c1):
    def f(n, l, b):
        g = n.new('ShaderNodeNewGeometry'); o = n.new('ShaderNodeObjectInfo'); s = n.new('ShaderNodeMath'); s.operation = 'MULTIPLY_ADD'; s.inputs[1].default_value = .55; l.new(g.outputs['Random Per Island'], s.inputs[0])
        q = n.new('ShaderNodeMath'); q.operation = 'MULTIPLY'; q.inputs[1].default_value = .45; l.new(o.outputs['Random'], q.inputs[0]); l.new(q.outputs[0], s.inputs[2])
        r = n.new('ShaderNodeValToRGB'); r.color_ramp.elements[0].color = (*lin(c0), 1); r.color_ramp.elements[1].color = (*lin(c1), 1); l.new(s.outputs[0], r.inputs[0]); l.new(r.outputs[0], b.inputs['Base Color'])
        d = n.new('ShaderNodeBsdfTranslucent'); l.new(r.outputs[0], d.inputs['Color']); m = n.new('ShaderNodeMixShader'); m.inputs[0].default_value = .3; l.new(b.outputs[0], m.inputs[1]); l.new(d.outputs[0], m.inputs[2]); l.new(m.outputs[0], n['Material Output'].inputs['Surface'])
    return f


def tiles(c):
    def f(n, l, b):
        t = n.new('ShaderNodeTexCoord'); g = n.new('ShaderNodeNewGeometry'); o = n.new('ShaderNodeObjectInfo'); w = n.new('ShaderNodeTexWave'); w.bands_direction = 'Z'; w.inputs['Scale'].default_value = 1.1; w.inputs['Distortion'].default_value = .6; l.new(t.outputs['Object'], w.inputs['Vector'])
        k = n.new('ShaderNodeTexNoise'); k.inputs['Scale'].default_value = 1.4; l.new(t.outputs['Object'], k.inputs['Vector']); h = n.new('ShaderNodeHueSaturation'); h.inputs['Color'].default_value = (*c, 1)
        v = n.new('ShaderNodeMath'); v.operation = 'MULTIPLY_ADD'; v.inputs[1].default_value = .5; v.inputs[2].default_value = .5; l.new(k.outputs['Fac'], v.inputs[0]); z = n.new('ShaderNodeMath'); z.operation = 'MULTIPLY_ADD'; z.inputs[1].default_value = .5; l.new(o.outputs['Random'], z.inputs[0]); l.new(v.outputs[0], z.inputs[2]); l.new(z.outputs[0], h.inputs['Value'])
        l.new(h.outputs[0], b.inputs['Base Color']); u = n.new('ShaderNodeBump'); u.inputs['Strength'].default_value = .7; u.inputs['Distance'].default_value = .12; l.new(w.outputs['Fac'], u.inputs['Height']); l.new(u.outputs[0], b.inputs['Normal'])
    return f


GLOW = []


def pane(n, l, b):
    b.inputs['Base Color'].default_value = (.03, .04, .05, 1); b.inputs['Roughness'].default_value = .12; b.inputs['Specular IOR Level'].default_value = .6
    g = n.new('ShaderNodeNewGeometry'); c = n.new('ShaderNodeMath'); c.operation = 'GREATER_THAN'; c.inputs[1].default_value = .3; l.new(g.outputs['Random Per Island'], c.inputs[0]); s = n.new('ShaderNodeMath'); s.operation = 'MULTIPLY'; s.inputs[1].default_value = 0; l.new(c.outputs[0], s.inputs[0]); l.new(s.outputs[0], b.inputs['Emission Strength']); b.inputs['Emission Color'].default_value = (1, .56, .2, 1); GLOW.append(s)


def flow(n, l, b):
    b.inputs['Base Color'].default_value = (.035, .07, .075, 1); b.inputs['Roughness'].default_value = .09; b.inputs['Specular IOR Level'].default_value = .8
    k = n.new('ShaderNodeTexNoise'); k.inputs['Scale'].default_value = .35; u = n.new('ShaderNodeBump'); u.inputs['Strength'].default_value = .12; t = n.new('ShaderNodeTexCoord'); l.new(t.outputs['Object'], k.inputs['Vector']); l.new(k.outputs['Fac'], u.inputs['Height']); l.new(u.outputs[0], b.inputs['Normal'])


bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
M = {'land': material('land', land), 'water': material('water', flow), 'pane': material('pane', pane), 'trim': material('trim', plain(lin('#efe6d4'))), 'wood': material('wood', plain(lin('#6b4b34'))), 'stone': material('stone', plain(lin('#b7a78c'))), 'bark': material('bark', plain(lin('#5a4634')))}
for i, c in enumerate(['#f3ead8', '#efdcb8', '#e6c79c', '#f6f1e6', '#d9b98f']): M['wall%d' % i] = material('wall%d' % i, plain(lin(c)))
for i, c in enumerate(['#ad5a3c', '#94492f', '#bd7048', '#55616b', '#7d4a35']): M['roof%d' % i] = material('roof%d' % i, tiles(lin(c)))
for k, c0, c1 in (('oak', '#46602c', '#8b9f48'), ('poplar', '#5f7c34', '#a9b554'), ('pine', '#24452c', '#4c6f3c'), ('gold', '#7c8a2c', '#c4a83c')): M[k] = material(k, leaves(c0, c1))


def mesh(name, V, F, mats, which=None):
    me = bpy.data.meshes.new(name); me.from_pydata([tuple(v) for v in V], [], F)
    for m in mats: me.materials.append(M[m])
    if which is not None: me.polygons.foreach_set('material_index', which)
    me.update(); return me


def put(me, at=(0, 0, 0), turn=0, size=1, to=None):
    o = bpy.data.objects.new(me.name, me); o.location = at; o.rotation_euler = (0, 0, turn); o.scale = (size,) * 3; (to or scene.collection).objects.link(o); return o


# ---- the ground, finest where the camera looks
def terrain(eye, look, wide, r0, r1, na, nr):
    th = look + np.linspace(wide, -wide, na); r = r0 * (r1 / r0) ** np.linspace(0, 1, nr); T, D = np.meshgrid(th, r, indexing='ij'); x, y, d = (eye[0] + D * np.cos(T)).ravel(), (eye[1] + D * np.sin(T)).ravel(), D.ravel()
    river = near(x, y, RIVER, 60); z = ground(x, y, river); me = bpy.data.meshes.new('ground'); me.vertices.add(len(x)); me.vertices.foreach_set('co', np.c_[x, y, z].astype(np.float32).ravel())
    i = np.arange(na - 1)[:, None] * nr + np.arange(nr - 1)[None]; q = np.stack([i, i + nr, i + nr + 1, i + 1], -1).reshape(-1, 4); me.loops.add(q.size); me.polygons.add(len(q)); me.loops.foreach_set('vertex_index', q.ravel().astype(np.int32)); me.polygons.foreach_set('loop_start', np.arange(0, q.size, 4, dtype=np.int32)); me.polygons.foreach_set('use_smooth', np.ones(len(q), bool)); me.update(calc_edges=True)
    c = me.color_attributes.new('Col', 'FLOAT_COLOR', 'POINT'); c.data.foreach_set('color', np.c_[paint(x, y, river, d), np.ones(len(x))].astype(np.float32).ravel()); me.materials.append(M['land']); put(me)
    L = RIVER; t = np.gradient(L, axis=0); t /= np.linalg.norm(t, axis=1)[:, None]; s = np.c_[-t[:, 1], t[:, 0]] * 26; level = ground(L[:, 0], L[:, 1], np.full(len(L), 100.)) - 3.0
    k = np.ones(81) / 81; level = np.convolve(np.pad(level, 40, 'edge'), k, 'valid'); level = np.minimum.accumulate(level)
    V = np.vstack([np.c_[L + s, level], np.c_[L - s, level]]); n = len(L); put(mesh('water', V, [(j, j + 1, n + j + 1, n + j) for j in range(n - 1)], ['water']))


# ---- trees: loose leaves around a few round masses
def blob(c, r, V, F, W, w, n=12, m=8):
    b = len(V)
    for i in range(m + 1):
        for j in range(n): p, t = math.pi * i / m, 2 * math.pi * j / n; V.append((c[0] + r[0] * math.sin(p) * math.cos(t), c[1] + r[1] * math.sin(p) * math.sin(t), c[2] + r[2] * math.cos(p)))
    for i in range(m):
        for j in range(n): F.append((b + i * n + j, b + (i + 1) * n + j, b + (i + 1) * n + (j + 1) % n, b + i * n + (j + 1) % n)); W.append(w)


def tree(kind, seed, count):
    g = np.random.default_rng(seed); V, F, W, B = [], [], [], []
    if kind == 'poplar':
        H = 1; B = [((g.normal(0, .02), g.normal(0, .02), .16 + .78 * t), (.10 * math.sin(math.pi * (.12 + .8 * t)) + .035,) * 2 + (.11,)) for t in np.linspace(0, 1, 9)]
    elif kind == 'pine': B = [((0, 0, .18 + .75 * t), (.24 * (1 - t) + .02,) * 2 + (.07,)) for t in np.linspace(0, 1, 8)]
    elif kind == 'bush': B = [((g.uniform(-.4, .4), g.uniform(-.25, .25), g.uniform(.25, .5)), (g.uniform(.25, .42),) * 2 + (g.uniform(.25, .42),)) for _ in range(6)]
    else:
        B = [((0, 0, .62), (.27, .27, .26))]
        for k in range(11): t = 2.4 * k; e = g.uniform(-.25, .95); q = .27 * math.sqrt(max(0, 1 - e * e)) + .03; B.append(((q * math.cos(t), q * math.sin(t), .6 + .24 * e), (g.uniform(.12, .19),) * 2 + (g.uniform(.1, .15),)))
    if kind != 'bush':
        n = 7
        for i in range(n): t = 2 * math.pi * i / n; V += [(.022 * math.cos(t), .022 * math.sin(t), -.03), (.013 * math.cos(t), .013 * math.sin(t), .5)]
        for i in range(n): j = (i + 1) % n; F.append((2 * i, 2 * j, 2 * j + 1, 2 * i + 1)); W.append(1)
    for c, r in B: blob(c, [q * .8 for q in r], V, F, W, 0, 10, 6)
    area = np.array([r[0] * r[2] for _, r in B]); pick = g.choice(len(B), count, p=area / area.sum()); d = g.normal(size=(count, 3)); d /= np.linalg.norm(d, axis=1)[:, None]
    c, r = np.array([b[0] for b in B])[pick], np.array([b[1] for b in B])[pick]; p = c + d * r * g.uniform(.82, 1.1, (count, 1)); size = {'poplar': .02, 'pine': .024, 'bush': .075}.get(kind, .03)
    nrm = d + g.normal(0, .55, (count, 3)); nrm /= np.linalg.norm(nrm, axis=1)[:, None]; s = np.cross(nrm, g.normal(size=(count, 3))); s /= np.linalg.norm(s, axis=1)[:, None]; t = np.cross(nrm, s); s *= size * g.uniform(.7, 1.3, (count, 1)); t *= size * g.uniform(.7, 1.3, (count, 1))
    b = len(V); V = np.vstack([np.array(V).reshape(-1, 3), np.stack([p - s, p - t * .8, p + s, p + t * .8], 1).reshape(-1, 3)]); F += [(b + 4 * i, b + 4 * i + 1, b + 4 * i + 2, b + 4 * i + 3) for i in range(count)]; W += [0] * count
    return mesh(kind, V, F, [{'bush': 'oak', 'oak2': 'gold'}.get(kind, kind), 'bark'], W)


def scatter(name, kinds, P, S, seed):
    """Many copies of a few trees, placed by one small network of nodes."""
    if not len(P): return
    g = np.random.default_rng(seed); col = bpy.data.collections.new(name + ' kinds')
    for me in kinds: put(me, to=col)
    me = bpy.data.meshes.new(name); me.vertices.add(len(P)); me.vertices.foreach_set('co', np.asarray(P, np.float32).ravel())
    for key, kind, data in (('scl', 'FLOAT', np.asarray(S, np.float32)), ('rot', 'FLOAT', g.uniform(0, 6.28, len(P)).astype(np.float32)), ('idx', 'INT', g.integers(0, len(kinds), len(P)).astype(np.int32))): me.attributes.new(key, kind, 'POINT').data.foreach_set('value', data)
    o = put(me); t = bpy.data.node_groups.new(name, 'GeometryNodeTree'); t.interface.new_socket('Geometry', in_out='INPUT', socket_type='NodeSocketGeometry'); t.interface.new_socket('Geometry', in_out='OUTPUT', socket_type='NodeSocketGeometry')
    n, l = t.nodes, t.links; i, e = n.new('NodeGroupInput'), n.new('NodeGroupOutput'); q = n.new('GeometryNodeInstanceOnPoints'); c = n.new('GeometryNodeCollectionInfo'); c.inputs['Collection'].default_value = col; c.inputs['Separate Children'].default_value = True; c.inputs['Reset Children'].default_value = True; q.inputs['Pick Instance'].default_value = True

    def at(key, kind): x = n.new('GeometryNodeInputNamedAttribute'); x.data_type = kind; x.inputs['Name'].default_value = key; return x.outputs[0]
    x = n.new('ShaderNodeCombineXYZ'); l.new(at('rot', 'FLOAT'), x.inputs['Z']); u = n.new('FunctionNodeEulerToRotation'); l.new(x.outputs[0], u.inputs[0]); l.new(u.outputs[0], q.inputs['Rotation']); l.new(at('scl', 'FLOAT'), q.inputs['Scale']); l.new(at('idx', 'INT'), q.inputs['Instance Index']); l.new(i.outputs[0], q.inputs['Points']); l.new(c.outputs[0], q.inputs['Instance']); l.new(q.outputs[0], e.inputs[0])
    o.modifiers.new('g', 'NODES').node_group = t


# ---- houses
class Build:
    def __init__(s): s.V, s.F, s.W, s.m = [], [], [], []

    def slot(s, m):
        if m not in s.m: s.m.append(m)
        return s.m.index(m)

    def quad(s, m, *p): b = len(s.V); s.V += p; s.F.append(tuple(range(b, b + len(p)))); s.W.append(s.slot(m))

    def box(s, m, x0, y0, z0, x1, y1, z1):
        p = [(x, y, z) for z in (z0, z1) for x, y in ((x0, y0), (x1, y0), (x1, y1), (x0, y1))]
        for f in ((0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7), (4, 5, 6, 7), (3, 2, 1, 0)): s.quad(m, *[p[i] for i in f])

    def windows(s, x, y, z, w, h, nx, ny):
        """One window with its frame, on a wall that faces (nx, ny)."""
        tx, ty = -ny, nx

        def P(u, v, k): return (x + tx * u + nx * k, y + ty * u + ny * k, z + v)
        for m, a, b, k in (('trim', w / 2 + .14, h / 2 + .14, .05), ('pane', w / 2, h / 2, .09)): s.quad(m, P(-a, -b, k), P(a, -b, k), P(a, b, k), P(-a, b, k))
        s.quad('trim', P(-.04, -h / 2, .12), P(.04, -h / 2, .12), P(.04, h / 2, .12), P(-.04, h / 2, .12))

    def gable(s, wall, roof, w, d, h, top, x=0, y=0, z=0, eave=.5):
        """Walls and a pitched roof, ridge along x."""
        X0, X1, Y0, Y1 = x - w / 2, x + w / 2, y - d / 2, y + d / 2; s.box(wall, X0, Y0, z - 4, X1, Y1, z + h)
        for X in (X0, X1): s.quad(wall, (X, Y0, z + h), (X, Y1, z + h), (X, y, z + h + top))
        k = top / (d / 2)
        for g in (-1, 1):
            e, r = y + g * (d / 2 + eave), z + h - eave * k; o = [(X0 - eave, e, r), (X1 + eave, e, r), (X1 + eave, y, z + h + top), (X0 - eave, y, z + h + top)]; up = [(p, q, t + .28) for p, q, t in o]
            s.quad(roof, *up); s.quad('trim', *o); s.quad('trim', o[0], o[1], up[1], up[0]); s.quad('trim', o[0], o[3], up[3], up[0]); s.quad('trim', o[1], o[2], up[2], up[1])

    def done(s, name): return mesh(name, s.V, s.F, s.m, s.W)


CHIMNEYS = []


def house(g, i):
    b = Build(); w, d = g.uniform(8.5, 13.5), g.uniform(7, 9); n = 2 if g.random() < .62 else 1; h = 2.9 * n + .5; top = d * g.uniform(.42, .56); wall, roof = 'wall%d' % g.integers(0, 5), 'roof%d' % g.choice(5, p=[.32, .24, .2, .12, .12]); b.gable(wall, roof, w, d, h, top)
    for fl in range(n):
        z = 1.65 + 2.9 * fl; k = int(w // 2.7)
        for j in range(k):
            x = (j - (k - 1) / 2) * 2.6
            for sg in (-1, 1):
                if fl == 0 and j == k // 2 and sg < 0: b.box('wood', x - .55, -d / 2 - .1, -.2, x + .55, -d / 2 + .1, 2.15); continue
                b.windows(x, sg * d / 2, z, 1.05, 1.3, 0, sg)
        for sg in (-1, 1):
            for y in (-1.7, 1.7): b.windows(sg * w / 2, y, z, .95, 1.25, sg, 0)
    for sg in (-1, 1): b.windows(sg * w / 2, 0, h + top * .35, .8, .95, sg, 0)
    if g.random() < .5:
        y0 = -d / 4 - .4; zz = h + top * .32; b.gable(wall, roof, 2.3, 2.6, 1.5, .1, x=g.uniform(-w / 5, w / 5), y=y0, z=zz, eave=.25)
        b.windows(b.V[-1][0] * 0 + 0, y0 - 1.3, zz + .8, .9, .9, 0, -1)
    if g.random() < .45: s = g.choice([-1, 1]); b.gable(wall, roof, d * .62, d * .55, 2.7, 1.7, x=s * (w / 2 + d * .3), y=.4)
    cx, cy = g.choice([-1, 1]) * w * .3, .9; b.box('stone', cx - .42, cy - .42, h, cx + .42, cy + .42, h + top + 1.3); b.box('roof1', cx - .52, cy - .52, h + top + 1.3, cx + .52, cy + .52, h + top + 1.5)
    return b.done('house%d' % i), (cx, cy, h + top + 1.6), max(w, d)


def church():
    b = Build(); b.gable('wall3', 'roof3', 19, 9.5, 8, 6, x=8); b.box('wall3', -6.5, -3, -4, -.5, 3, 19)
    for m, z0, z1, k in (('trim', 18.8, 19.5, .4), ('trim', 13.2, 13.5, .15)): b.box(m, -6.5 - k, -3 - k, z0, -.5 + k, 3 + k, z1)
    p = [(-6.9, -3.4, 19.5), (-.1, -3.4, 19.5), (-.1, 3.4, 19.5), (-6.9, 3.4, 19.5)]
    for i in range(4): b.quad('roof3', p[i], p[(i + 1) % 4], (-3.5, 0, 32))
    b.box('wood', -3.56, -.06, 31.5, -3.44, .06, 35)
    for i in range(4): b.windows(3 + 4 * i, -4.75, 4.2, 1.3, 3.6, 0, -1)
    b.windows(-3.5, -3, 16, 1.7, 2.4, 0, -1); b.windows(-6.5, 0, 16, 1.7, 2.4, -1, 0); b.windows(-3.5, -3, 7, 1.1, 2.2, 0, -1); return b.done('church')


def town():
    g = np.random.default_rng(19); made = [house(g, i) for i in range(16)]; spots = [(6, 512, 17)]; me = church(); put(me, (4, 512, float(ground(np.array([4.]), np.array([512.]))[0])), .06)
    rows = [(456, -86, 90), (441, -62, 24), (441, 56, 84), (426, -34, 18), (488, -98, 104), (506, -94, 96), (524, -88, 90), (542, -74, 80), (560, -56, 62), (577, -36, 40)]
    for y, x0, x1 in rows:
        x = x0 + g.uniform(0, 7)
        while x < x1:
            i = int(g.integers(0, 16)); m, c, wide = made[i]; X, Y = x + wide / 2, y + g.normal(0, 1.6)
            clear = all(math.hypot(X - p, Y - q) > (wide / 2 + r) * .84 for p, q, r in spots if abs(Y - q) < 14) and abs(np.hypot(*(ROAD - (X, Y)).T).min()) > 7.4 and np.hypot(*(LANE - (X, Y)).T).min() > 7
            if clear and g.random() < .93:
                turn = g.normal(0, .1) + (math.pi if g.random() < .3 else 0) + (math.pi / 2 if g.random() < .16 else 0); z = float(ground(np.array([X]), np.array([Y]))[0]); put(m, (X, Y, z + .2), turn, g.uniform(.92, 1.08)); spots.append((X, Y, wide / 2)); CHIMNEYS.append((X + math.cos(turn) * c[0] - math.sin(turn) * c[1], Y + math.sin(turn) * c[0] + math.cos(turn) * c[1], z + c[2]))
            x += wide + g.uniform(1.6, 7)
    # A few farms out in the fields.
    for X, Y, t in ((-250, 640, .3), (210, 640, -.4), (330, 430, .5), (-330, 380, .1), (-150, 300, -.2), (480, 560, .2), (-560, 620, .5), (185, 255, .25), (640, 480, -.3), (-480, 270, .2)):
        for k in range(3): m = made[(k * 5 + int(abs(X))) % 16][0]; x, y = X + 15 * k * math.cos(t), Y + 13 * (k % 2) + 15 * k * math.sin(t); put(m, (x, y, float(ground(np.array([x]), np.array([y]))[0]) + .2), t + (math.pi / 2 if k == 1 else 0), .95); spots.append((x, y, 8))
    b = Build(); L, W = 34, 5.2
    for sg in (-1, 1): b.box('stone', -L / 2, sg * W / 2 - .35, -.3, L / 2, sg * W / 2 + .35, 1.1)
    b.box('stone', -L / 2, -W / 2, -.6, L / 2, W / 2, .25)
    for x in (-8, 0, 8): b.box('stone', x - 1.1, -W / 2, -8, x + 1.1, W / 2, -.5)
    put(b.done('bridge'), (61, 372, float(ground(np.array([61.]), np.array([400.]))[0]) + .6), math.pi / 2 + .02); return spots


def height(P): return ground(P[:, 0], P[:, 1])


def grow(spots, eye):
    g = np.random.default_rng(23); K = {k: [tree(k, s, n) for s in range(m)] for k, m, n in (('oak', 4, 2600), ('oak2', 2, 2600), ('poplar', 3, 2400), ('pine', 2, 1500), ('bush', 3, 420))}

    def free(P, gap): S = np.array(spots); return np.array([np.min(np.hypot(S[:, 0] - x, S[:, 1] - y) - S[:, 2]) > gap for x, y in P]) & (near(P[:, 0], P[:, 1], RIVER, 40) > 11) & (near(P[:, 0], P[:, 1], ROAD, 20) > 4.6) & (near(P[:, 0], P[:, 1], LANE, 20) > 4)

    def plant(name, kinds, P, size, spread, gap=1.5):
        P = np.array(P, float).reshape(-1, 2); P = P[free(P, gap)]; S = size * np.exp(g.normal(0, spread, len(P))); scatter(name, kinds, np.c_[P, height(P) - .15], S, 5)
    # Hedges and single trees along the edges of fields.
    H, T = [], []
    for i, (x0, y0, x1, y1) in enumerate(rects):
        if math.hypot((x0 + x1) / 2, (y0 + y1) / 2) > 1900: continue
        for p, q in (((x0, y0), (x1, y0)), ((x0, y0), (x0, y1))):
            n = math.hypot(q[0] - p[0], q[1] - p[1]); style = g.random()
            if style < .46: t = np.arange(0, 1, 2.6 / n); H += [(p[0] + (q[0] - p[0]) * s + g.normal(0, .5), p[1] + (q[1] - p[1]) * s + g.normal(0, .5)) for s in t if g.random() < .9]
            if style < .7: T += [(p[0] + (q[0] - p[0]) * s + g.normal(0, 1), p[1] + (q[1] - p[1]) * s + g.normal(0, 1)) for s in g.random(int(n / 46) + 1)]
    H, T = np.array(H), np.array(T); H = np.c_[unbend(H[:, 0], H[:, 1])]; T = np.c_[unbend(T[:, 0], T[:, 1])]; keep = lambda P, r: P[np.hypot(P[:, 0], P[:, 1] - 480) > r]
    plant('hedge', K['bush'], keep(H, 100), 2.7, .22, 3); plant('field trees', K['oak'] + K['oak2'][:1], keep(T, 90), 11, .24, 5)
    # Gardens in the town, and trees around it.
    A = g.normal(0, 1, (420, 2)) * (56, 36) + TOWN + (0, 16); A = A[(A[:, 1] > 478) | (g.random(len(A)) < .16)]; plant('gardens', K['oak'], A, 6.2, .22, .8); plant('shrubs', K['bush'], g.normal(0, 1, (700, 2)) * (56, 42) + TOWN, 1.9, .3, .2)
    ring = np.array([(TOWN[0] + 118 * math.cos(t) * r, TOWN[1] + 86 * math.sin(t) * r) for t, r in zip(g.uniform(0, 6.28, 150), g.uniform(.92, 1.22, 150))]); ring = ring[(ring[:, 1] > 505) | (np.abs(ring[:, 0]) > 96)]; plant('ring', K['oak'] + K['oak2'][:1], ring, 9.5, .22, 3)
    # Poplars stand in a row along the road and the water.
    n = np.r_[0, np.cumsum(np.hypot(*np.diff(ROAD, axis=0).T))]; s = np.arange(0, n[-1], 13.); x, y = np.interp(s, n, ROAD[:, 0]), np.interp(s, n, ROAD[:, 1]); d = np.abs(x - TOWN[0]); on = ((d > 150) & (d < 420)) | ((d > 640) & (d < 1100)); plant('poplars', K['poplar'], np.c_[x[on], y[on] + 8], 19, .1, 3)
    k = g.integers(0, len(RIVER), 520); side = g.choice([-1, 1], 520) * g.uniform(17, 34, 520); t = np.gradient(RIVER, axis=0)[k]; t /= np.linalg.norm(t, axis=1)[:, None]; W = RIVER[k] + np.c_[-t[:, 1], t[:, 0]] * side[:, None]; W = W[((W[:, 0] < -210) | (W[:, 0] > 250)) & (g.random(len(W)) < .62)]; plant('river trees', K['oak'] + K['poplar'][:1], W, 8.5, .32, 3)
    # Copses, and woods on the hills.
    C = g.uniform(-1500, 1500, (34, 2)) + TOWN; C = C[np.hypot(*(C - TOWN).T) > 240]; plant('copses', K['oak'], np.vstack([c + g.normal(0, 1, (46, 2)) * g.uniform(12, 36) for c in C]), 11.5, .22, 4)
    t, r = g.uniform(-math.pi, math.pi, 90000), 1050 + 3900 * g.random(90000) ** .8; P = np.c_[r * np.cos(t), 200 + r * np.sin(t)]; w = fbm(P[:, 0], P[:, 1], 520, 141, 4) + .16 * ramp(1500, 2600, r); P = P[w > .56]
    look = np.arctan2(P[:, 1] - eye[1], P[:, 0] - eye[0]); P = P[np.abs((look - eye[2] + math.pi) % (2 * math.pi) - math.pi) < eye[3]]; plant('woods', K['oak'][:2] + K['pine'], P, 14, .24, 10); print('TREES', len(H), len(T), len(P))


# ---- light and camera
def sky(top, low, strength):
    w = bpy.data.worlds.new('sky'); scene.world = w; w.use_nodes = True; n, l = w.node_tree.nodes, w.node_tree.links; t = n.new('ShaderNodeTexCoord'); s = n.new('ShaderNodeSeparateXYZ'); r = n.new('ShaderNodeValToRGB'); r.color_ramp.elements[0].color = (*low, 1); r.color_ramp.elements[0].position = .0; r.color_ramp.elements[1].color = (*top, 1); r.color_ramp.elements[1].position = .55; l.new(t.outputs['Generated'], s.inputs[0]); l.new(s.outputs['Z'], r.inputs[0]); l.new(r.outputs[0], n['Background'].inputs[0]); n['Background'].inputs[1].default_value = strength


def camera(at, look, down, lens=None):
    c = bpy.data.cameras.new('c'); o = bpy.data.objects.new('c', c); scene.collection.objects.link(o); o.location = at; o.rotation_euler = (math.pi / 2 - down, 0, look - math.pi / 2); c.clip_end = 30000; scene.camera = o
    if lens: c.type = 'PERSP'; c.sensor_fit = 'HORIZONTAL'; c.angle = lens
    return c


SPAN, HIGH, LOW = math.radians(50), .075, .235
if SHOT == 'strip':
    EYE = (0, 0, 46.); spots = town(); terrain((0, 0), math.pi / 2, math.radians(58), 130, 9800, 2300, 1000); grow(spots, (0, 0, math.pi / 2, math.radians(57)))
    c = camera(EYE, math.pi / 2, 0); c.type = 'PANO'; c.panorama_type = 'CENTRAL_CYLINDRICAL'; c.central_cylindrical_range_u_min, c.central_cylindrical_range_u_max = -SPAN, SPAN; c.central_cylindrical_range_v_min, c.central_cylindrical_range_v_max = -LOW, HIGH; c.central_cylindrical_radius = 1
    size = (WIDTH, round(WIDTH * (HIGH + LOW) / (2 * SPAN))); sun = (math.radians(-50), math.radians(31))
else:
    AT = (178, 398); LOOK = math.radians(160); spots = town(); z = float(ground(np.array([AT[0]]), np.array([AT[1]]))[0]) + 25; EYE = (*AT, z)
    terrain(AT, LOOK, math.radians(56), 6, 9800, 2300, 1100); grow(spots, (*AT, LOOK, math.radians(56))); camera(EYE, LOOK, 0, math.radians(84)); scene.camera.data.shift_y = -.05
    size = (WIDTH, round(WIDTH * .5)); sun = (LOOK - math.radians(48), math.radians(29))

r = scene.render; r.engine = 'CYCLES'; r.resolution_x, r.resolution_y = size; r.film_transparent = True; cy = scene.cycles; cy.samples = SPP; cy.use_denoising = True; cy.max_bounces = 5; cy.diffuse_bounces = 3; cy.use_adaptive_sampling = True; cy.sample_clamp_indirect = 4
p = bpy.context.preferences.addons['cycles'].preferences; p.compute_device_type = 'METAL'; p.get_devices()
for d in p.devices: d.use = d.type == 'METAL'
cy.device = 'GPU'; v = scene.view_settings; v.view_transform = 'AgX'; v.look = 'AgX - Medium High Contrast'; r.image_settings.file_format = 'PNG'; r.image_settings.color_mode = 'RGBA'; r.image_settings.color_depth = '16'
L = bpy.data.lights.new('sun', 'SUN'); L.angle = math.radians(1.2); lamp = bpy.data.objects.new('sun', L); scene.collection.objects.link(lamp); lamp.rotation_euler = (math.pi / 2 - sun[1], 0, sun[0] + math.pi / 2)


def shoot(name): r.filepath = os.path.join(OUT, name); bpy.ops.render.render(write_still=True); print('SHOT', name)


# 1. an afternoon in the sun  2. under thick cloud  3. only the lamps behind the windows  4. how far away things are
sky(lin('#7fa9d6'), lin('#e9d9bd'), .75); L.energy = 5.6; L.color = (1, .82, .60); v.exposure = -.2; shoot(SHOT + '-sun')
sky(lin('#aab6c0'), lin('#7f8b94'), 1.0); L.energy = 0; v.exposure = .55; shoot(SHOT + '-dull')
sky(np.zeros(3), np.zeros(3), 0); v.exposure = 0
for s in GLOW: s.inputs[1].default_value = 5
cy.samples = max(48, SPP // 2); shoot(SHOT + '-lamps')
for s in GLOW: s.inputs[1].default_value = 0
far = bpy.data.materials.new('far'); far.use_nodes = True; n, l = far.node_tree.nodes, far.node_tree.links; e = n.new('ShaderNodeEmission'); k = n.new('ShaderNodeCameraData'); q = n.new('ShaderNodeMapRange'); q.interpolation_type = 'LINEAR'; g = n.new('ShaderNodeMath'); g.operation = 'LOGARITHM'; g.inputs[1].default_value = 10; l.new(k.outputs['View Distance'], g.inputs[0]); l.new(g.outputs[0], q.inputs[0]); q.inputs[1].default_value = 2; q.inputs[2].default_value = 4; l.new(q.outputs[0], e.inputs[0]); l.new(e.outputs[0], n['Material Output'].inputs['Surface'])
bpy.context.view_layer.material_override = far; v.view_transform = 'Raw'; v.look = 'None'; cy.samples = 24; cy.use_denoising = False; shoot(SHOT + '-far')
if SHOT == 'strip':
    pts = [(.5 + math.atan2(x, y) / (2 * SPAN), (HIGH - (z - EYE[2]) / math.hypot(x, y)) / (HIGH + LOW)) for x, y, z in CHIMNEYS]
    json.dump({'chimneys': [[round(q, 5) for q in p] for p in pts], 'ground': (HIGH + EYE[2] / 480) / (HIGH + LOW), 'aspect': 2 * SPAN / (HIGH + LOW)}, open(os.path.join(OUT, 'strip.json'), 'w'))
print('DONE')
