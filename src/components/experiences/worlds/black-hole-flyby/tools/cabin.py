"""
The cabin behind the windows, modelled here from scratch and lit once from every direction light can come from.
blender -b -P cabin.py -- <folder> [preview]
The page adds the pictures up with the light of the moment (see cabin.ts). Metres; the eye is at 0, looks along +Y, Z is up.
"""
import bpy, bmesh, math, random, sys, os
from mathutils import Vector, Matrix
out, preview = sys.argv[sys.argv.index('--') + 1], 'preview' in sys.argv
random.seed(5)
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
TAU = math.tau

# ---- materials -------------------------------------------------------------
def material(name, colour, rough, metal=0., grain=0., scale=60., wear=0., bump=.15, emit=0.):
    m = bpy.data.materials.new(name); m.use_nodes = True
    n, l = m.node_tree.nodes, m.node_tree.links
    b = n['Principled BSDF']; b.inputs['Base Color'].default_value = (*colour, 1); b.inputs['Roughness'].default_value = rough; b.inputs['Metallic'].default_value = metal
    at = n.new('ShaderNodeTexCoord'); big = n.new('ShaderNodeTexNoise'); big.inputs['Scale'].default_value = 7; big.inputs['Detail'].default_value = 8; l.new(at.outputs['Object'], big.inputs['Vector'])
    fine = n.new('ShaderNodeTexNoise'); fine.inputs['Scale'].default_value = scale * 6; fine.inputs['Detail'].default_value = 4; l.new(at.outputs['Object'], fine.inputs['Vector'])
    # handled surfaces: patches duller and shinier than the rest
    r = n.new('ShaderNodeMapRange'); r.inputs['From Min'].default_value = .3; r.inputs['From Max'].default_value = .7; r.inputs['To Min'].default_value = rough * .72; r.inputs['To Max'].default_value = min(1, rough * 1.4); l.new(big.outputs['Fac'], r.inputs['Value']); l.new(r.outputs['Result'], b.inputs['Roughness'])
    tint = n.new('ShaderNodeMix'); tint.data_type = 'RGBA'; tint.inputs[6].default_value = (*[c * (1 - grain) for c in colour], 1); tint.inputs[7].default_value = (*[min(1, c * (1 + grain)) for c in colour], 1); l.new(big.outputs['Fac'], tint.inputs[0]); last = tint.outputs[2]
    if wear:
        soft = n.new('ShaderNodeBevel'); soft.samples = 6; soft.inputs['Radius'].default_value = .004
        g = n.new('ShaderNodeNewGeometry'); d = n.new('ShaderNodeVectorMath'); d.operation = 'DOT_PRODUCT'; l.new(soft.outputs['Normal'], d.inputs[0]); l.new(g.outputs['Normal'], d.inputs[1])
        e = n.new('ShaderNodeMapRange'); e.inputs['From Min'].default_value = .995; e.inputs['From Max'].default_value = .90; l.new(d.outputs['Value'], e.inputs['Value'])
        k = n.new('ShaderNodeMath'); k.operation = 'MULTIPLY'; l.new(e.outputs['Result'], k.inputs[0]); q = n.new('ShaderNodeMapRange'); q.inputs['From Min'].default_value = .45; q.inputs['From Max'].default_value = .62; q.inputs['To Max'].default_value = wear; l.new(big.outputs['Fac'], q.inputs['Value']); l.new(q.outputs['Result'], k.inputs[1])
        w = n.new('ShaderNodeMix'); w.data_type = 'RGBA'; w.inputs[7].default_value = (.42, .42, .43, 1); l.new(k.outputs['Value'], w.inputs[0]); l.new(last, w.inputs[6]); last = w.outputs[2]
    l.new(last, b.inputs['Base Color'])
    if bump:
        h = n.new('ShaderNodeBump'); h.inputs['Strength'].default_value = bump; h.inputs['Distance'].default_value = .0006; l.new(fine.outputs['Fac'], h.inputs['Height']); l.new(h.outputs['Normal'], b.inputs['Normal'])
    if emit: b.inputs['Emission Color'].default_value = (*colour, 1); b.inputs['Emission Strength'].default_value = emit
    return m
BLACK = material('black', (.030, .031, .034), .42, 0, .35, wear=.8)
DARK = material('dark', (.055, .057, .062), .55, 0, .3, wear=.5)
GREY = material('grey', (.33, .34, .35), .5, 0, .2, wear=.4)
STEEL = material('steel', (.55, .55, .56), .3, 1, .2)
BLUE = material('blue', (.02, .10, .36), .32, .35, .25, wear=.5)
SEAL = material('seal', (.30, .075, .035), .6, 0, .3)
WHITE = material('white', (.74, .73, .69), .75, 0, .12, bump=.4)
CLOTH = material('cloth', (.62, .60, .55), .9, 0, .18, scale=22, bump=1.)
RUBBER = material('rubber', (.012, .012, .013), .7, 0, .3)
INK = material('ink', (.03, .03, .03), .8)
YELLOW = material('yellow', (.70, .46, .03), .55, 0, .2)
GREEN = material('green', (.10, 1., .30), .5, emit=6.); AMBER = material('amber', (1., .42, .05), .5, emit=6.)
def glass():
    m = bpy.data.materials.new('glass'); m.use_nodes = True; n, l = m.node_tree.nodes, m.node_tree.links; n.clear()
    clear = n.new('ShaderNodeBsdfTransparent'); shine = n.new('ShaderNodeBsdfGlossy'); shine.inputs['Roughness'].default_value = .015; f = n.new('ShaderNodeFresnel'); f.inputs['IOR'].default_value = 1.32
    a = n.new('ShaderNodeMixShader'); l.new(f.outputs['Fac'], a.inputs[0]); l.new(clear.outputs[0], a.inputs[1]); l.new(shine.outputs[0], a.inputs[2])
    # finger marks and dust
    dust = n.new('ShaderNodeBsdfTranslucent'); dust.inputs['Color'].default_value = (.8, .8, .8, 1); at = n.new('ShaderNodeTexCoord'); big = n.new('ShaderNodeTexNoise'); big.inputs['Scale'].default_value = 5; big.inputs['Detail'].default_value = 9; big.inputs['Roughness'].default_value = .7; l.new(at.outputs['Object'], big.inputs['Vector'])
    specks = n.new('ShaderNodeTexVoronoi'); specks.inputs['Scale'].default_value = 170; l.new(at.outputs['Object'], specks.inputs['Vector']); s = n.new('ShaderNodeMapRange'); s.inputs['From Min'].default_value = .10; s.inputs['From Max'].default_value = .03; s.inputs['To Max'].default_value = .10; l.new(specks.outputs['Distance'], s.inputs['Value'])
    q = n.new('ShaderNodeMapRange'); q.inputs['From Min'].default_value = .52; q.inputs['From Max'].default_value = .75; q.inputs['To Max'].default_value = .012; l.new(big.outputs['Fac'], q.inputs['Value'])
    t = n.new('ShaderNodeMath'); t.operation = 'ADD'; l.new(s.outputs['Result'], t.inputs[0]); l.new(q.outputs['Result'], t.inputs[1])
    b = n.new('ShaderNodeMixShader'); l.new(t.outputs['Value'], b.inputs[0]); l.new(a.outputs[0], b.inputs[1]); l.new(dust.outputs[0], b.inputs[2]); o = n.new('ShaderNodeOutputMaterial'); l.new(b.outputs[0], o.inputs[0]); return m
GLASS = glass()

# ---- shapes ----------------------------------------------------------------
def mesh(points, faces, stuff, smooth=40, bevel=0., at=None):
    m = bpy.data.meshes.new('m'); m.from_pydata([tuple(p) for p in points], [], faces)
    stuffs = stuff if isinstance(stuff, list) else [stuff]
    for s in stuffs: m.materials.append(s)
    b = bmesh.new(); b.from_mesh(m); bmesh.ops.remove_doubles(b, verts=b.verts, dist=1e-6); bmesh.ops.recalc_face_normals(b, faces=b.faces); b.to_mesh(m); b.free()
    for p in m.polygons: p.use_smooth = True
    m.set_sharp_from_angle(angle=math.radians(smooth))
    o = bpy.data.objects.new('o', m); scene.collection.objects.link(o)
    if at: o.matrix_world = at
    if bevel: e = o.modifiers.new('b', 'BEVEL'); e.width = bevel; e.segments = 2; e.limit_method = 'ANGLE'; e.angle_limit = math.radians(35); e.harden_normals = False
    return o
def spot(o, x, y, n): return Matrix((( x[0], y[0], n[0], o[0]), (x[1], y[1], n[1], o[1]), (x[2], y[2], n[2], o[2]), (0, 0, 0, 1)))
def box(at, size, stuff, bevel=.004):
    x, y, z = (s / 2 for s in size); p = [(i * x, j * y, k * z) for k in (-1, 1) for j in (-1, 1) for i in (-1, 1)]
    return mesh(p, [(0, 1, 3, 2), (4, 5, 7, 6), (0, 1, 5, 4), (2, 3, 7, 6), (0, 2, 6, 4), (1, 3, 7, 5)], stuff, 30, bevel, at)
def lathe(at, profile, stuff, sides=32, bevel=0.):   # profile: (height along z, radius)
    p, f = [], []
    for z, r in profile: p += [(math.cos(TAU * i / sides) * max(r, 1e-5), math.sin(TAU * i / sides) * max(r, 1e-5), z) for i in range(sides)]
    for j in range(len(profile) - 1): f += [(j * sides + i, j * sides + (i + 1) % sides, (j + 1) * sides + (i + 1) % sides, (j + 1) * sides + i) for i in range(sides)]
    return mesh(p, f, stuff, 35, bevel, at)
def tube(points, r, stuff, soft=True):
    c = bpy.data.curves.new('c', 'CURVE'); c.dimensions = '3D'; c.bevel_depth = r; c.bevel_resolution = 5; c.resolution_u = 14; c.use_fill_caps = True
    if soft:
        s = c.splines.new('BEZIER'); s.bezier_points.add(len(points) - 1)
        for b, p in zip(s.bezier_points, points): b.co = p; b.handle_left_type = b.handle_right_type = 'AUTO'
    else:
        s = c.splines.new('POLY'); s.points.add(len(points) - 1)
        for b, p in zip(s.points, points): b.co = (*p, 1)
    c.materials.append(stuff); o = bpy.data.objects.new('t', c); scene.collection.objects.link(o); return o

def rounded(corners, r, n=9):
    """A closed outline with round corners, and the way out at every point."""
    pts, k = [], len(corners)
    for i in range(k):
        p, a, b = Vector(corners[i]), Vector(corners[i - 1]), Vector(corners[(i + 1) % k]); u, v = (a - p).normalized(), (b - p).normalized()
        half = u.angle(v) / 2; c = p + (u + v).normalized() * (r / math.sin(half)); s = c + (p + u * (r / math.tan(half)) - c); e = p + v * (r / math.tan(half)); a0, a1 = (s - c), (e - c); ang = a0.angle_signed(a1)
        for j in range(n): t = -ang * j / (n - 1); d = Vector((a0.x * math.cos(t) - a0.y * math.sin(t), a0.x * math.sin(t) + a0.y * math.cos(t))); pts.append((c + d, d.normalized()))
        for j in range(1, 14): q = Vector(corners[(i + 1) % k]); nxt = q + (p - q).normalized() * (r / math.tan(((p - q).angle(Vector(corners[(i + 2) % k]) - q)) / 2)); d = (nxt - e); m = Vector((d.y, -d.x)).normalized(); m = m if m.dot(e - Vector((0, 0)) - centre(corners)) > 0 else -m; pts.append((e + d * (j / 14), m))
    return pts
def centre(c): return sum((Vector(p) for p in c), Vector((0, 0))) / len(c)

def window(at, outline, plate, name):
    """A stepped frame round an opening, the plate it sits in, bolts, seal and glass. `at`: x, y on the plate, z towards the crew."""
    n = len(outline)
    steps = [(-.004, -.075), (0, -.072), (0, -.040), (.013, -.040), (.013, -.034), (.013, -.022), (.030, -.022), (.030, -.006), (.036, .0), (.036, .010), (.066, .010), (.072, .004), (.080, .004), (.080, 0)]
    stuff = [0, 0, 0, 1, 1, 0, 0, 0, 0, 0, 0, 0, 0]
    p = [tuple(q + d * o) + (h,) for o, h in steps for q, d in outline]; o = mesh(p, [(j * n + i, j * n + (i + 1) % n, (j + 1) * n + (i + 1) % n, (j + 1) * n + i) for j in range(len(steps) - 1) for i in range(n)], [BLACK, SEAL], 30, .0012, at)
    for f in o.data.polygons: f.material_index = stuff[min(len(stuff) - 1, f.index // n)]
    # the plate, from the frame out to its edge
    p = [tuple(q + d * .078) + (0,) for q, d in outline]; c = centre([q for q, _ in outline])
    for q, d in outline:   # where the way from the middle leaves the plate
        v = (q - c); best = 9
        for i in range(len(plate)):
            a, b = Vector(plate[i]) - c, Vector(plate[(i + 1) % len(plate)]) - c; e = b - a; den = v.x * e.y - v.y * e.x
            if abs(den) > 1e-9:
                t = (a.x * e.y - a.y * e.x) / den; s = (a.x * v.y - a.y * v.x) / den
                if t > 0 and -1e-6 <= s <= 1 + 1e-6: best = min(best, t)
        p.append(tuple(c + v * best) + (0,))
    mesh(p, [(i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n)], DARK, 30, 0, at)
    mesh([tuple(q) + (-.052,) for q, _ in outline] , [tuple(range(n))], GLASS, 30, 0, at)
    # bolts at even steps
    run = [0]
    for i in range(n): run.append(run[-1] + (outline[(i + 1) % n][0] - outline[i][0]).length)
    count = round(run[-1] / .062)
    for k in range(count):
        s = run[-1] * (k + .5) / count; i = max(j for j in range(n) if run[j] <= s); t = (s - run[i]) / max(1e-9, run[i + 1] - run[i]); q = outline[i][0].lerp(outline[(i + 1) % n][0], t); d = outline[i][1].lerp(outline[(i + 1) % n][1], t).normalized(); w = q + d * .051
        lathe(at @ Matrix.Translation((w.x, w.y, .010)) @ Matrix.Rotation(random.random() * 6, 4, 'Z'), [(0, .0085), (.002, .0085), (.0025, .0066), (.0065, .0062), (.0068, .0035), (.004, .0032), (.004, 0)], STEEL if k % 7 else GREY, 6 if k % 3 else 14, .0004)

D, A0, Y1, A1 = .95, .545, .12, 1.22
T30 = math.tan(math.pi / 6)
top = spot((0, D, 0), (1, 0, 0), (0, 0, 1), (0, -1, 0))
circle = [(Vector((math.cos(TAU * i / 144), math.sin(TAU * i / 144))) * .40, Vector((math.cos(TAU * i / 144), math.sin(TAU * i / 144)))) for i in range(144)]
hexagon = [(A0 / math.cos(math.pi / 6) * math.cos(TAU * (k + .5) / 6), A0 / math.cos(math.pi / 6) * math.sin(TAU * (k + .5) / 6)) for k in range(6)]
window(top, circle, hexagon, 'middle')
slope = Vector((A1 - A0, Y1 - D)); long = slope.length
ribs = []
for k in range(6):
    a = TAU * k / 6; r = Vector((math.cos(a), 0, math.sin(a))); side = Vector((-math.sin(a), 0, math.cos(a)))
    down = (r * slope.x + Vector((0, slope.y, 0))).normalized(); normal = down.cross(side).normalized(); start = r * A0 + Vector((0, D, 0))
    if normal.dot(-start) < 0: side = -side; normal = down.cross(side).normalized()
    at = spot(start, down, side, normal); w0, w1 = A0 * T30, A1 * T30
    width = lambda x: w0 + (w1 - w0) * x / long
    x0, x1, m = .125, long - .21, .115
    corners = [(x0, -width(x0) + m), (x1, -width(x1) + m), (x1, width(x1) - m), (x0, width(x0) - m)]
    window(at, rounded(corners, .085), [(0, -w0), (long, -w1), (long, w1), (0, w0)], f'side{k}')
    ribs.append((at, long, w0, w1, k))
    # the crank that opens the shutter outside
    c = at @ Matrix.Translation((long - .085, (-.18 if k % 2 else .2), 0)); lathe(c, [(0, .034), (.012, .034), (.016, .028), (.03, .027), (.034, .018), (.05, .017), (.05, 0)], GREY, 40, .001); box(c @ Matrix.Translation((.02, .012, .055)) @ Matrix.Rotation(.6 + k, 4, 'Z'), (.095, .018, .010), STEEL, .003); lathe(c @ Matrix.Rotation(.6 + k, 4, 'Z') @ Matrix.Translation((.045, 0, .058)), [(0, .011), (.03, .013), (.036, .009), (.036, 0)], BLACK, 24, .001)
    # labels
    for _ in range(5):
        u, v = random.choice([(random.uniform(.03, .07), random.uniform(-w0 * .8, w0 * .8)), (long - random.uniform(.03, .13), random.uniform(-w1 * .85, w1 * .85))]); lw, lh = random.choice([(.05, .018), (.034, .022), (.07, .014)]); q = at @ Matrix.Translation((u, v, .0006)) @ Matrix.Rotation(math.pi / 2 * random.choice([1, 1, 3]), 4, 'Z')
        mesh([(-lw / 2, -lh / 2, 0), (lw / 2, -lh / 2, 0), (lw / 2, lh / 2, 0), (-lw / 2, lh / 2, 0)], [(0, 1, 2, 3)], random.choice([WHITE, WHITE, WHITE, YELLOW]), at=q)
        for i in range(2): y = lh * (.18 - .36 * i); l = lw * random.uniform(.5, .8); mesh([(-lw * .42, y - lh * .1, .0004), (-lw * .42 + l, y - lh * .1, .0004), (-lw * .42 + l, y + lh * .1, .0004), (-lw * .42, y + lh * .1, .0004)], [(0, 1, 2, 3)], INK, at=q)

# ribs along the corners, each a beam with a raised spine
for k in range(6):
    a = TAU * (k + .5) / 6; r = Vector((math.cos(a), 0, math.sin(a))); c = 1 / math.cos(math.pi / 6); p0, p1 = r * A0 * c + Vector((0, D, 0)), r * A1 * c + Vector((0, Y1, 0)); d = (p1 - p0).normalized(); side = Vector((-math.sin(a), 0, math.cos(a))); n = d.cross(side).normalized()
    if n.dot(-p0) < 0: side = -side; n = d.cross(side).normalized()
    m = (p0 + p1) / 2; L = (p1 - p0).length; f = spot(m, d, side, n)
    box(f @ Matrix.Translation((0, 0, .012)), (L + .02, .085, .034), BLACK, .005); box(f @ Matrix.Translation((0, 0, .034)), (L - .06, .036, .018), DARK, .004)
    for i in range(9):
        for s in (-1, 1): lathe(f @ Matrix.Translation((L * (i - 4) / 9.4, s * .031, .029)), [(0, .0075), (.0045, .0068), (.005, .0035), (.003, .003), (.003, 0)], STEEL, 6, .0004)
    # hand rails on some of them
    if k in (0, 2, 4, 5):
        q = lambda u, h: f @ Vector((u, 0, h)); tube([q(-.30, .045), q(-.30, .105), q(-.265, .118), q(.265, .118), q(.30, .105), q(.30, .045)], .0125, BLUE, False)
        for u in (-.30, .30): box(f @ Matrix.Translation((u, 0, .048)), (.05, .044, .014), GREY, .003)
        for u in (-.24, .24): lathe(f @ Matrix.Translation((u, 0, .118)) @ Matrix.Rotation(math.pi / 2, 4, 'Y') , [(-.02, .0135), (-.018, .0155), (.018, .0155), (.02, .0135)], BLACK, 24)
# corners of the middle plate
for k in range(6):
    c = hexagon[k]; q = top @ Matrix.Translation((c[0] * .955, c[1] * .955, .02)) @ Matrix.Rotation(TAU * (k + .5) / 6, 4, 'Z'); box(q, (.085, .10, .05), BLACK, .008); lathe(q @ Matrix.Translation((-.008, 0, .025)), [(0, .016), (.006, .015), (.007, .008), (.004, .007), (.004, 0)], STEEL, 6, .0006)
# boxes in white cloth on the plate, as in the real one
for a, l in ((70, .15), (50, .12), (31, .13)):
    t = math.radians(a); q = top @ Matrix.Translation((math.cos(t) * .515, math.sin(t) * .515, .030)) @ Matrix.Rotation(t + math.pi / 2, 4, 'Z'); box(q, (l, .062, .058), CLOTH, .012); box(q @ Matrix.Translation((0, 0, .030)), (.018, .066, .004), GREY, .001)
    mesh([(-.03, -.012, .0305), (.012, -.012, .0305), (.012, .012, .0305), (-.03, .012, .0305)], [(0, 1, 2, 3)], WHITE, at=q)

# cables: along the plate and down the ribs, tied every hand's width
def on_plate(a, r, h): t = math.radians(a); return top @ Vector((math.cos(t) * r, math.sin(t) * r, h))
for r, h, a0, a1, stuff, thick in ((.500, .012, 62, 268, RUBBER, .0085), (.516, .014, 68, 270, WHITE, .0058), (.533, .012, 60, 272, RUBBER, .0065), (.512, .012, -90, 34, RUBBER, .0075), (.527, .012, -88, 32, BLUE, .0048)):
    tube([on_plate(a0 + (a1 - a0) * i / 14, r + random.uniform(-.006, .006), h + random.uniform(0, .006)) for i in range(15)], thick, stuff)
for a in (84, 108, 131, 155, 178, 203, 226, 250, -72, -52, -30, -8, 12): q = top @ Matrix.Rotation(math.radians(a), 4, 'Z') @ Matrix.Translation((.516, 0, .013)); box(q, (.062, .014, .024), WHITE if a % 2 else BLACK, .004)
random.seed(11)
for k, stuffs in ((3, (RUBBER, WHITE, RUBBER)), (4, (RUBBER, BLUE)), (1, (WHITE, RUBBER)), (5, (RUBBER, RUBBER, WHITE))):
    a = TAU * (k + .5) / 6; r = Vector((math.cos(a), 0, math.sin(a))); side = Vector((-math.sin(a), 0, math.cos(a))); c = 1 / math.cos(math.pi / 6)
    for i, stuff in enumerate(stuffs):
        o = (i - 1) * .026 + .055 * (1 if k % 2 else -1); pts = [r * (A0 * c - .02 + t * (A1 - A0) * c) + Vector((0, D + t * (Y1 - D) - .055 - .012 * i, 0)) + side * (o + random.uniform(-.012, .012)) - r * .02 for t in (0, .18, .4, .62, .82, 1.02)]; tube(pts, random.choice((.006, .0085, .0105)), stuff)
# one loose loop that floats, because nothing hangs here
tube([Vector(p) for p in ((-.62, .74, -.34), (-.55, .60, -.30), (-.60, .50, -.22), (-.70, .47, -.24), (-.73, .52, -.34), (-.80, .42, -.42), (-.95, .22, -.50))], .0065, WHITE)

# a camera on an arm, ready at the window
def arm(points, r):
    tube(points, r, BLACK, False)
    for p in points: lathe(Matrix.Translation(p) @ Matrix.Rotation(1.1, 4, 'X'), [(-.02, .002), (-.02, .019), (-.016, .022), (.016, .022), (.02, .019), (.02, .002)], GREY, 24, .001)
arm([Vector((.60, .80, -.375)), Vector((.545, .66, -.40)), Vector((.455, .625, -.345))], .0095)
aim = Vector((-.10, 1, .16)).normalized(); x = aim.cross(Vector((0, 0, 1))).normalized(); y = x.cross(aim); cam = spot(Vector((.445, .60, -.29)), x, y, aim)
def taper(at, bottom, top, high, stuff, bevel): x, z = bottom; X, Z = top; return mesh([(-x, 0, -z), (x, 0, -z), (x, 0, z), (-x, 0, z), (-X, high, -Z), (X, high, -Z), (X, high, Z * .7), (-X, high, Z * .7)], [(0, 1, 2, 3), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)], stuff, 30, bevel, at)
box(cam @ Matrix.Translation((0, 0, -.034)), (.132, .088, .050), RUBBER, .014); taper(cam @ Matrix.Translation((0, .040, -.034)), (.040, .026), (.022, .020), .034, BLACK, .007); lathe(cam @ Matrix.Translation((-.056, .0, -.030)) @ Matrix.Rotation(-math.pi / 2, 4, 'X'), [(-.043, .012), (-.043, .019), (-.036, .024), (.034, .025), (.043, .019), (.043, .012)], RUBBER, 40)
box(cam @ Matrix.Translation((.006, -.006, -.0605)), (.078, .054, .004), INK, .002); box(cam @ Matrix.Translation((0, .056, -.062)), (.036, .024, .012), RUBBER, .006)
lathe(cam, [(-.004, .0), (-.004, .040), (.012, .041), (.014, .037), (.040, .037), (.041, .040), (.072, .040), (.073, .0375), (.092, .0375), (.094, .043), (.150, .044), (.152, .041), (.140, .039), (.120, .036), (.118, 0)], BLACK, 56, .0008)
for z in range(9): lathe(cam @ Matrix.Translation((0, 0, .043 + z * .003)), [(0, .0402), (.0004, .0412), (.0014, .0412), (.0018, .0402)], RUBBER, 56)
for u, v in ((.048, .043), (-.052, .045)): lathe(cam @ Matrix.Translation((u, v, -.034)) @ Matrix.Rotation(-math.pi / 2, 4, 'X'), [(0, .012), (.010, .012), (.011, .010), (.011, 0)], BLACK, 28, .0005)
tube([cam @ Vector(p) for p in ((.07, .03, -.03), (.11, .05, -.05), (.12, -.02, -.10), (.06, -.10, -.12), (-.02, -.09, -.10), (-.08, -.03, -.06), (-.072, .03, -.03))], .004, RUBBER)

# a panel of switches below the window
u = Vector((0, -.62, .78)).normalized(); x = Vector((1, 0, 0)); p = spot(Vector((-.10, .66, -.60)), x, Vector((0, .78, .62)).normalized(), Vector((0, -.62, .78)).normalized())
box(p @ Matrix.Translation((0, 0, -.025)), (.44, .19, .05), BLACK, .006); box(p @ Matrix.Translation((0, 0, .001)), (.42, .17, .004), DARK, .0015)
for i in range(8):
    q = p @ Matrix.Translation((-.175 + i * .036, -.045, .003)); lathe(q, [(0, .0095), (.003, .0095), (.004, .007), (.007, .0065), (.007, 0)], STEEL, 6, .0004); lathe(q @ Matrix.Rotation(random.choice((-.45, .45)), 4, 'X'), [(.004, .0028), (.02, .0032), (.026, .0044), (.028, .003), (.028, 0)], STEEL, 16)
    for s in (-1, 1): tube([q @ Vector((s * .0145, -.016, 0)), q @ Vector((s * .0145, -.013, .024)), q @ Vector((s * .0145, .013, .024)), q @ Vector((s * .0145, .016, 0))], .0016, GREY, False)
    mesh([(-.011, .019, .0004), (.011, .019, .0004), (.011, .0245, .0004), (-.011, .0245, .0004)], [(0, 1, 2, 3)], WHITE, at=q)
for i in range(14): lathe(p @ Matrix.Translation((-.18 + i * .0165, .022, .003)), [(0, .0036), (.002, .0034), (.003, .002), (.003, 0)], GREEN if i in (1, 2, 5, 8) else AMBER if i == 11 else INK, 14)
for i in range(2): q = p @ Matrix.Translation((.115 + i * .062, .0, .003)); lathe(q, [(0, .024), (.004, .024), (.005, .021), (.020, .0195), (.022, .0175), (.022, 0)], BLACK, 40, .0008); box(q @ Matrix.Rotation(.7 - i * 1.6, 4, 'Z') @ Matrix.Translation((0, .010, .0225)), (.0024, .016, .001), WHITE, 0)
box(p @ Matrix.Translation((-.12, .058, .004)), (.13, .030, .004), INK, .001)
# the room behind: pale racks that throw a little light back
back = [(-1.75, 1.28), (-1.6, 1.42), (.02, 1.46), (.12, 1.40)]
lathe(Matrix.Rotation(math.pi / 2, 4, 'X') @ Matrix.Rotation(math.pi, 4, 'X'), [(-3.0, .01), (-3.0, 1.6), (.10, 1.62), (.12, A1 / math.cos(math.pi / 6) - .02)], CLOTH, 48)
random.seed(3)
for i in range(46):
    a = random.uniform(0, TAU); r = Vector((math.cos(a), 0, math.sin(a))); s = Vector((-math.sin(a), 0, math.cos(a))); box(spot(r * 1.50 + Vector((0, random.uniform(-1.4, .02), 0)), s, Vector((0, 1, 0)), -r), (random.uniform(.12, .5), random.uniform(.1, .45), random.uniform(.05, .22)), random.choice((WHITE, GREY, CLOTH, DARK, BLACK)), .008)
ring = lathe(Matrix.Rotation(math.pi / 2, 4, 'X') @ Matrix.Rotation(math.pi, 4, 'X'), [(.02, 1.46), (.05, 1.36), (.09, 1.33), (.13, 1.34), (.14, 1.42)], BLACK, 96, .004)

# ---- light -----------------------------------------------------------------
scene.world = bpy.data.worlds.new('w'); scene.world.use_nodes = True; world = scene.world.node_tree.nodes['Background']; world.inputs['Color'].default_value = (1, 1, 1, 1)
suns = []
for k in range(7):
    s = bpy.data.lights.new(f'sun{k}', 'SUN'); s.angle = math.radians(16); s.energy = 0; o = bpy.data.objects.new(f'sun{k}', s); scene.collection.objects.link(o); a, e = math.radians((k - 3) * 20), math.radians(2 if k % 2 else -3)
    o.rotation_euler = Vector((math.sin(a) * math.cos(e), math.cos(a) * math.cos(e), math.sin(e))).to_track_quat('Z', 'Y').to_euler(); suns.append(s)
lamps = []
for p, size, e in (((0, -.35, 1.05), (.5, .05), 1.), ((-.9, -.1, -.75), (.03, .4), .5), ((.95, .0, -.6), (.03, .3), .4)):
    s = bpy.data.lights.new('lamp', 'AREA'); s.shape = 'RECTANGLE'; s.size, s.size_y = size; s.energy = 0; o = bpy.data.objects.new('lamp', s); scene.collection.objects.link(o); o.location = p; o.rotation_euler = (Vector(p) - Vector((0, .8, 0))).to_track_quat('Z', 'Y').to_euler(); lamps.append((s, e))
leds = [(m.node_tree.nodes['Principled BSDF'].inputs['Emission Strength'], 6.) for m in (GREEN, AMBER)]
def light(name):
    world.inputs['Strength'].default_value = 1. if name == 'sky' else 0.
    for k, s in enumerate(suns): s.energy = math.pi if name == f'sun{k}' else 0.
    for s, e in lamps: s.energy = e if name == 'lamp' else 0.
    for s, e in leds: s.default_value = e if name == 'lamp' else 0.

# ---- camera and render -----------------------------------------------------
c = bpy.data.cameras.new('c'); o = bpy.data.objects.new('c', c); scene.collection.objects.link(o); scene.camera = o; o.rotation_euler = (math.pi / 2, 0, 0); c.clip_start = .01
scene.render.engine = 'CYCLES'; cy = scene.cycles
prefs = bpy.context.preferences.addons['cycles'].preferences; prefs.compute_device_type = 'METAL'; prefs.get_devices()
for d in prefs.devices: d.use = d.type != 'CPU'
cy.device = 'GPU'; cy.use_denoising = True; cy.denoiser = 'OPENIMAGEDENOISE'; cy.use_adaptive_sampling = True; cy.adaptive_threshold = .02; cy.max_bounces = 5; cy.sample_clamp_indirect = 6; cy.caustics_reflective = False; cy.caustics_refractive = False; cy.transparent_max_bounces = 12
scene.render.film_transparent = True; scene.view_settings.view_transform = 'Raw'; scene.render.image_settings.file_format = 'OPEN_EXR'; scene.render.image_settings.color_mode = 'RGBA'; scene.render.image_settings.color_depth = '16'; scene.render.use_persistent_data = True
if preview:
    c.sensor_fit = 'VERTICAL'; c.angle_y = math.radians(66); scene.render.resolution_x, scene.render.resolution_y = 1280, 720; cy.samples = 64; names = ['sun1', 'lamp']
else:
    c.type = 'PANO'; c.panorama_type = 'EQUIRECTANGULAR'; c.longitude_min, c.longitude_max, c.latitude_min, c.latitude_max = [math.radians(v) for v in (-92, 92, -52, 52)]
    scene.render.resolution_x, scene.render.resolution_y = 2560, 1440; cy.samples = 112; names = [f'sun{k}' for k in range(7)] + ['sky', 'lamp']
for name in names:
    light(name); scene.render.filepath = os.path.join(out, name + '.exr'); bpy.ops.render.render(write_still=True); print('done', name, flush=True)
if preview: sys.exit()

# ---- three lights to a picture, and one picture for colour and windows -----
import json, numpy as np, OpenImageIO as oiio
def load(name): return oiio.ImageBuf(os.path.join(out, name + '.exr')).get_pixels(oiio.FLOAT)
def save(name, a):
    h, w, n = a.shape; b = oiio.ImageBuf(oiio.ImageSpec(w, h, n, oiio.UINT8)); b.set_pixels(oiio.ROI(0, w, 0, h, 0, 1, 0, n), np.clip(a, 0, 1).astype(np.float32).copy()); b.write(os.path.join(out, name + '.png'))
Y, layers, scale, colour, alpha = np.array([.2126, .7152, .0722], np.float32), [], [], 0, None
for name in names:
    p = load(name); l = p[..., :3] @ Y; top = float(np.percentile(l, 99.95)) * 1.15; scale.append(round(top, 5)); layers.append(np.clip(l / top, 0, 1) ** (1 / 2.2)); colour = colour + p[..., :3] / top; alpha = p[..., 3]
tint = colour / np.maximum(colour.max(axis=2, keepdims=True), 1e-5); tint = np.where(colour.max(axis=2, keepdims=True) > 1e-4, tint, 1.)
for i in range(3): save(f'cabin-{i}', np.dstack(layers[3 * i:3 * i + 3]))
save('cabin-3', np.dstack([tint ** (1 / 2.2), alpha]))
json.dump({'width': layers[0].shape[1], 'height': layers[0].shape[0], 'across': 184, 'up': 104, 'scale': scale}, open(os.path.join(out, 'cabin.json'), 'w')); print('packed', scale, flush=True)
