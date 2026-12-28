"""The way in, from the skin of the foot to one molecule of water. Seven square pictures, each a closer look at the
middle of the one before, so that the page can fly through them without a stop.

  Blender -b -P micro.py -- OUT_DIR [--w 1400] [--samples 128] [--only skin1,skin2,cell1,cell2,crowd,water1,water2]

Sizes are real (see FIELD, the width of each picture in metres). Colours are chosen. Positions are made up:
no picture shows one real place in a body.
"""
import bpy, bmesh, math, os, random, sys
from mathutils import Matrix, Vector, noise

argv = sys.argv[sys.argv.index('--') + 1:]
OUT = argv[0]
def opt(name, default): return argv[argv.index(name) + 1] if name in argv else default
W = int(opt('--w', 1400)); SAMPLES = int(opt('--samples', 128))
ONLY = opt('--only', 'skin1,skin2,cell1,cell2,crowd,water1,water2').split(',')
FIELD = dict(skin1=3.4e-2, skin2=2.4e-3, cell1=1.5e-4, cell2=1.4e-5, crowd=1.0e-7, water1=5.0e-9, water2=8.0e-10)
def srgb(h):
    c = [int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)]
    return tuple(x / 12.92 if x <= .04045 else ((x + .055) / 1.055) ** 2.4 for x in c)

def fresh(bg, strength=1.0):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    s = bpy.context.scene; s.render.engine = 'CYCLES'
    try:
        p = bpy.context.preferences.addons['cycles'].preferences; p.compute_device_type = 'METAL'; p.get_devices()
        for d in p.devices: d.use = d.type == 'METAL'
        s.cycles.device = 'GPU'
    except Exception as e: print('CPU only:', e)
    s.cycles.samples = SAMPLES; s.cycles.use_denoising = True; s.cycles.transparent_max_bounces = 24; s.cycles.sample_clamp_indirect = 5
    s.view_settings.view_transform = 'Standard'; s.render.resolution_x = s.render.resolution_y = W
    s.render.image_settings.file_format = 'PNG'; s.render.image_settings.color_mode = 'RGB'
    w = bpy.data.worlds.new('w'); s.world = w; w.use_nodes = True; b = w.node_tree.nodes['Background']; b.inputs[0].default_value = (*bg, 1); b.inputs[1].default_value = strength
    return s
def link(ob): bpy.context.scene.collection.objects.link(ob); return ob
def lamp(kind, loc, size, power, color=(1, 1, 1), at=(0, 0, 0)):
    l = bpy.data.lights.new('l', kind); l.energy = power; l.color = color
    if kind == 'AREA': l.size = size
    else: l.angle = size
    o = link(bpy.data.objects.new('l', l)); o.location = loc; o.rotation_euler = (Vector(loc) - Vector(at)).to_track_quat('Z', 'Y').to_euler(); return o
def camera(dist, field, fstop=None, focus=None, at=(0, 0, 0), tilt=0):
    c = bpy.data.cameras.new('c'); o = link(bpy.data.objects.new('c', c)); bpy.context.scene.camera = o
    at = Vector(at); o.location = at + Vector((0, -math.sin(tilt) * dist, math.cos(tilt) * dist)); o.rotation_euler = ((o.location - at).to_track_quat('Z', 'Y').to_matrix().to_4x4() @ Matrix.Rotation(math.pi, 4, 'Z')).to_euler()  # +y is up, so the light comes from the upper left
    c.sensor_width = 36; c.lens = 36 * dist / field; c.clip_start = dist * .001; c.clip_end = dist * 100
    if fstop: c.dof.use_dof = True; c.dof.focus_distance = focus or dist; c.dof.aperture_fstop = fstop
    return o
def shoot(name): bpy.context.scene.render.filepath = os.path.join(OUT, name + '.png'); bpy.ops.render.render(write_still=True); print('DONE', name)
class Nodes:
    """Small helper: n('ShaderNodeMath', x) makes a node and wires inputs in order."""
    def __init__(self, tree): self.t = tree
    def __call__(self, kind, *inputs, out=0, **props):
        n = self.t.nodes.new(kind)
        for k, v in props.items():
            if k.startswith('i_'): n.inputs[k[2:].replace('_', ' ')].default_value = v
            else: setattr(n, k, v)
        for i, v in enumerate(inputs):
            if v is None: continue
            if hasattr(v, 'is_output'): self.t.links.new(v, n.inputs[i])
            else: n.inputs[i].default_value = v
        return n.outputs[out]
    def link(self, a, b): self.t.links.new(a, b)
def material(name):
    m = bpy.data.materials.new(name); m.use_nodes = True; return m, Nodes(m.node_tree), m.node_tree.nodes['Principled BSDF'], m.node_tree.nodes['Material Output']
def fogged(n, surf, out, near, far, bg, strength=1.0, power=1.0):
    """Far things melt into the background."""
    z = n('ShaderNodeCameraData', out=1); f = n('ShaderNodeMapRange', z, near, far, 0, 1); f = n('ShaderNodeMath', f, power, operation='POWER')
    e = n('ShaderNodeEmission', (*bg, 1), strength); n.link(n('ShaderNodeMixShader', f, surf, e), out.inputs[0])
def from_bmesh(bm, name, mat, smooth=True):
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free(); me.materials.append(mat)
    for p in me.polygons: p.use_smooth = smooth
    return me

# ---- skin: one surface, seen twice. Millimetres. -----------------------------------------------------
def skin():
    s = fresh((.95, .90, .85), .42); rnd = random.Random(4)
    m, n, b, out = material('skin')
    pos = n('ShaderNodeNewGeometry')
    big = n('ShaderNodeTexNoise', pos, None, .11, 3); warp = n('ShaderNodeTexNoise', pos, None, 1.1, 3, out=1); wide = n('ShaderNodeTexNoise', pos, None, .16, 2, out=1)
    p = n('ShaderNodeVectorMath', pos, n('ShaderNodeVectorMath', warp, (.42, .42, .42), operation='MULTIPLY'), operation='ADD')
    p = n('ShaderNodeVectorMath', p, n('ShaderNodeVectorMath', wide, (2.6, 2.6, 0), operation='MULTIPLY'), operation='ADD')
    p = n('ShaderNodeMapping', p, None, (0, 0, .62), (1.0, .56, 1))
    def grooves(scale, sharp): return n('ShaderNodeMapRange', n('ShaderNodeTexVoronoi', p, None, scale, feature='DISTANCE_TO_EDGE'), 0, sharp, 0, 1, interpolation_type='SMOOTHERSTEP')
    a, c, d = grooves(1.9, .075), grooves(4.6, .055), grooves(30, .06)
    flakes = n('ShaderNodeTexVoronoi', p, None, 30, out=1)
    def bump(h, strength, dist, nrm=None):
        k = n.t.nodes.new('ShaderNodeBump'); k.inputs['Strength'].default_value = strength; k.inputs['Distance'].default_value = dist; n.link(h, k.inputs['Height'])
        if nrm: n.link(nrm, k.inputs['Normal'])
        return k.outputs[0]
    k = bump(n('ShaderNodeTexNoise', pos, None, .13, 2), .5, 1.1); k = bump(a, .6, .030, k); k = bump(c, .5, .012, k); k = bump(d, .45, .0030, k); k = bump(flakes, .25, .0022, k); k = bump(n('ShaderNodeTexNoise', pos, None, 2.6, 5), .25, .045, k)
    n.link(k, b.inputs['Normal'])
    col = n('ShaderNodeMix', big, None, None, data_type='RGBA', out=2); mix = col.node; mix.inputs[6].default_value = (*srgb('#ecc3a4'), 1); mix.inputs[7].default_value = (*srgb('#dd9f80'), 1)
    dark = n('ShaderNodeMix', a, data_type='RGBA', out=2); dk = dark.node; dk.inputs[6].default_value = (*srgb('#dda488'), 1); n.link(col, dk.inputs[7])
    n.link(dark, b.inputs['Base Color']); b.inputs['Roughness'].default_value = .36; b.inputs['Subsurface Weight'].default_value = .45; b.inputs['Subsurface Scale'].default_value = .5; b.inputs['Subsurface Radius'].default_value = (1, .35, .18)
    bpy.ops.mesh.primitive_plane_add(size=60); bpy.context.object.data.materials.append(m)
    # a few fine hairs, none of them near the way in
    hm, n, b, out = material('hair'); b.inputs['Base Color'].default_value = (*srgb('#8a5d3c'), 1); b.inputs['Roughness'].default_value = .35
    for _ in range(34):
        x, y = rnd.uniform(-19, 19), rnd.uniform(-19, 19)
        if math.hypot(x, y) < 4.5: continue
        cu = bpy.data.curves.new('hair', 'CURVE'); cu.dimensions = '3D'; cu.bevel_depth = .022; cu.bevel_resolution = 2; sp = cu.splines.new('BEZIER'); sp.bezier_points.add(2)
        way = math.radians(-62) + rnd.gauss(0, .22); long = rnd.uniform(3.2, 6.5); sway = rnd.gauss(0, .5)
        for q, t in zip(sp.bezier_points, (0, .5, 1)):
            q.co = (x + math.cos(way) * long * t - math.sin(way) * sway * t * t, y + math.sin(way) * long * t + math.cos(way) * sway * t * t, 1.5 * math.sin(t * 2.3) - .02); q.handle_left_type = q.handle_right_type = 'AUTO'; q.radius = 1 - .85 * t
        cu.materials.append(hm); link(bpy.data.objects.new('hair', cu))
    lamp('AREA', (-60, 42, 26), 9, 66000, (1, .86, .70)); lamp('AREA', (50, -30, 50), 60, 7000, (.82, .90, 1))
    cam = camera(120, FIELD['skin1'] * 1e3)
    if 'skin1' in ONLY: shoot('skin1')
    dk.inputs[6].default_value = (*srgb('#d3957a'), 1)
    cam.data.lens = 36 * 120 / (FIELD['skin2'] * 1e3)
    if 'skin2' in ONLY: shoot('skin2')

# ---- living cells under it. One unit is ten micrometres. -----------------------------------------------
def cells():
    BG = srgb('#f6c9a6'); s = fresh(BG, .9); rnd = random.Random(11)
    pts = [Vector((0, 0, 0))]; tries = 0
    while len(pts) < 330 and tries < 60000:
        tries += 1; q = Vector((rnd.uniform(-12, 12), rnd.uniform(-12, 12), rnd.uniform(-9, 2.2)))
        if q.z > 1.4 and math.hypot(q.x, q.y) < 2.6: continue
        if all((q - p).length > 2.25 for p in pts): pts.append(q)
    wall, n, b, out = material('wall')
    face = n('ShaderNodeLayerWeight', .5, out=1); rim = n('ShaderNodeMapRange', face, .10, .96, .10, .92, interpolation_type='SMOOTHSTEP')
    gr = n('ShaderNodeTexNoise', n('ShaderNodeNewGeometry'), None, 2.6, 5); hue = n('ShaderNodeMix', gr, data_type='RGBA', out=2); hue.node.inputs[6].default_value = (*srgb('#ffd9bd'), 1); hue.node.inputs[7].default_value = (*srgb('#ee9678'), 1)
    n.link(hue, b.inputs['Base Color']); b.inputs['Roughness'].default_value = .34; b.inputs['Subsurface Weight'].default_value = .8; b.inputs['Subsurface Scale'].default_value = 1.2; b.inputs['Subsurface Radius'].default_value = (1, .45, .28)
    k = n.t.nodes.new('ShaderNodeBump'); k.inputs['Strength'].default_value = .35; k.inputs['Distance'].default_value = .12; n.link(gr, k.inputs['Height']); n.link(k.outputs[0], b.inputs['Normal'])
    see = n('ShaderNodeMixShader', rim, n('ShaderNodeBsdfTransparent', (1, .93, .88, 1)), b.outputs[0]); fogged(n, see, out, 24, 42, BG, .95, 1.2)
    core, n, b, out = material('core'); gr = n('ShaderNodeTexNoise', n('ShaderNodeNewGeometry'), None, 5, 6); hue = n('ShaderNodeMix', gr, data_type='RGBA', out=2); hue.node.inputs[6].default_value = (*srgb('#b14a55'), 1); hue.node.inputs[7].default_value = (*srgb('#e2857a'), 1); n.link(hue, b.inputs['Base Color']); b.inputs['Roughness'].default_value = .5; b.inputs['Subsurface Weight'].default_value = .5; b.inputs['Subsurface Scale'].default_value = .3
    pores = n('ShaderNodeTexVoronoi', n('ShaderNodeNewGeometry'), None, 9.5); ph = n('ShaderNodeMapRange', pores, .12, .30, 0, 1, interpolation_type='SMOOTHSTEP')
    k = n.t.nodes.new('ShaderNodeBump'); k.inputs['Strength'].default_value = .8; k.inputs['Distance'].default_value = .035; n.link(ph, k.inputs['Height']); n.link(k.outputs[0], b.inputs['Normal']); fogged(n, b.outputs[0], out, 24, 42, BG, .95, 1.2)
    mito, n, b, out = material('mito'); b.inputs['Base Color'].default_value = (*srgb('#f2a24c'), 1); b.inputs['Roughness'].default_value = .4; b.inputs['Subsurface Weight'].default_value = .5; b.inputs['Subsurface Scale'].default_value = .1
    wv = n('ShaderNodeTexWave', n('ShaderNodeTexCoord', out=3), None, 5.5, 2); k = n.t.nodes.new('ShaderNodeBump'); k.inputs['Strength'].default_value = .5; k.inputs['Distance'].default_value = .02; n.link(wv, k.inputs['Height']); n.link(k.outputs[0], b.inputs['Normal']); fogged(n, b.outputs[0], out, 24, 42, BG, .95, 1.2)
    ball = bmesh.new(); bmesh.ops.create_icosphere(ball, subdivisions=5, radius=1); core_me = from_bmesh(ball, 'core', core)
    bean = bmesh.new(); bmesh.ops.create_icosphere(bean, subdivisions=4, radius=1)
    for v in bean.verts: v.co.x *= 2.1; v.co.y += .16 * v.co.x ** 2
    bean_me = from_bmesh(bean, 'mito', mito)
    pale, n, b, out = material('pale'); b.inputs['Base Color'].default_value = (*srgb('#ffe9cf'), 1); b.inputs['Roughness'].default_value = .35; b.inputs['Subsurface Weight'].default_value = .5; b.inputs['Subsurface Scale'].default_value = .03; fogged(n, b.outputs[0], out, 24, 42, BG, .95, 1.2)
    bead = bmesh.new(); bmesh.ops.create_icosphere(bead, subdivisions=3, radius=1); bead_me = from_bmesh(bead, 'bead', pale)
    for i, c in enumerate(pts):
        if math.hypot(c.x, c.y) > 13.5: continue
        bm = bmesh.new(); bmesh.ops.create_cube(bm, size=5.4)
        for q in sorted(pts, key=lambda q: (q - c).length)[1:22]:
            d = q - c
            if d.length > 5.2: break
            bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], plane_co=d * .485, plane_no=d.normalized(), clear_outer=True)
            e = [x for x in bm.edges if x.is_boundary]
            if e: bmesh.ops.holes_fill(bm, edges=e)
        if len(bm.verts) < 4: bm.free(); continue
        bmesh.ops.triangulate(bm, faces=bm.faces[:]); ob = link(bpy.data.objects.new('cell', from_bmesh(bm, 'cell', wall))); ob.location = c
        r = ob.modifiers.new('r', 'REMESH'); r.mode = 'VOXEL'; r.voxel_size = .11 if c.length < 6 else .2; sm = ob.modifiers.new('s', 'SMOOTH'); sm.iterations = 9 if c.length < 6 else 5; sm.factor = .7
        nr = rnd.uniform(.56, .68); off = Vector((.42, .30, -.35)) if i == 0 else Vector((rnd.uniform(-.25, .25), rnd.uniform(-.25, .25), rnd.uniform(-.2, .2)))
        o = link(bpy.data.objects.new('core', core_me)); o.location = c + off; o.scale = (nr, nr * .92, nr * .85); o.rotation_euler = (rnd.random() * 6, rnd.random() * 6, rnd.random() * 6)
        for _ in range(120 if i == 0 else 7):
            v = Vector((rnd.gauss(0, 1), rnd.gauss(0, 1), rnd.gauss(0, 1))).normalized() * rnd.uniform(.42 if i == 0 else .72, .98)
            if (v - off).length < nr + .07 or (i == 0 and v.z > .15 and math.hypot(v.x, v.y) < .35): continue
            t = link(bpy.data.objects.new('mito', bean_me)); q = rnd.uniform(.030, .045); t.location = c + v; t.scale = (q, q, q); t.rotation_euler = (rnd.random() * 6, rnd.random() * 6, rnd.random() * 6)
        for _ in range(420 if i == 0 else 0):
            v = Vector((rnd.gauss(0, 1), rnd.gauss(0, 1), rnd.gauss(0, 1))).normalized() * rnd.uniform(.35, 1.0)
            if (v - off).length < nr + .03 or (v.z > .1 and math.hypot(v.x, v.y) < .16): continue
            t = link(bpy.data.objects.new('bead', core_me if rnd.random() < .25 else bead_me)); q = rnd.uniform(.006, .017); t.location = c + v; t.scale = (q, q, q)
    lamp('AREA', (-14, 16, 16), 10, 5200, (1, .86, .68)); lamp('AREA', (12, -10, -20), 24, 9000, (1, .60, .45)); lamp('AREA', (16, 6, 14), 14, 1800, (.86, .92, 1))
    camera(26, FIELD['cell1'] * 1e5, 1.1 * .5, 26)
    if 'cell1' in ONLY: shoot('cell1')
    if 'cell2' in ONLY:
        for o in [o for o in bpy.data.objects if o.type == 'CAMERA']: bpy.data.objects.remove(o)
        for o in [o for o in bpy.data.objects if o.name.startswith('cell') and (o.location.z > 1 or o.location.length < .1)]: o.hide_render = True
        s.world.node_tree.nodes['Background'].inputs[1].default_value = 1.35; lamp('AREA', (-5, 6, 7), 3, 900, (1, .90, .76))
        camera(9, FIELD['cell2'] * 1e5, 1.4, 9, (0, 0, .1)); shoot('cell2')

# ---- what fills a cell: big molecules, shoulder to shoulder. One unit is ten nanometres. --------------------
def crowd():
    BG = srgb('#f7d9b9'); fresh(BG, .95); rnd = random.Random(5); mats = []
    for h in ('#ef8d6e', '#f7c9a0', '#fbe9d2', '#e8a9a0', '#d8cfae', '#f3b27a', '#b9c4ae'):
        m, n, b, out = material(h); b.inputs['Base Color'].default_value = (*srgb(h), 1); b.inputs['Roughness'].default_value = .5; b.inputs['Subsurface Weight'].default_value = .45; b.inputs['Subsurface Scale'].default_value = .12
        fogged(n, b.outputs[0], out, 24, 37, BG, .95, .9); mats.append(m)
    shapes = []
    for i in range(26):
        bm = bmesh.new(); bmesh.ops.create_icosphere(bm, subdivisions=5, radius=1); o = Vector((i * 7.3, i * 3.1, i)); lob = rnd.uniform(.55, 1.05)
        for v in bm.verts:
            d = v.co.normalized(); cell = noise.cell_vector(d * 2 + o); r = 1 + lob * .55 * noise.noise(d * 1.15 + o) + .20 * noise.noise(d * 3.1 + o); q = noise.voronoi(d * 4.6 + o)[0]; r += .10 * (1 - min(1, q[0] * 2.2)); v.co = d * r
        shapes.append((from_bmesh(bm, 'p', mats[i % len(mats)]), i))
    placed = [(Vector((0, 0, 0)), .20)]; grid = {}
    def near(p, r):
        g = tuple(int(math.floor(t / 1.5)) for t in p)
        for x in range(-1, 2):
            for y in range(-1, 2):
                for z in range(-1, 2):
                    for q, s in grid.get((g[0] + x, g[1] + y, g[2] + z), ()):
                        if (q - p).length < (r + s) * .93: return True
        return False
    for size, count in ((1.05, 60), (.62, 420), (.40, 1500), (.26, 5200), (.17, 8000)):
        for _ in range(count):
            p = Vector((rnd.uniform(-9.5, 9.5), rnd.uniform(-9.5, 9.5), rnd.uniform(-13, 1.6))); r = size * rnd.uniform(.82, 1.15)
            if p.z > -.6 and math.hypot(p.x, p.y) < .62 + r + max(0, p.z) * .5: continue
            if near(p, r): continue
            grid.setdefault(tuple(int(math.floor(t / 1.5)) for t in p), []).append((p, r)); me, _i = shapes[rnd.randrange(len(shapes)) if size < 1 else 0]
            o = link(bpy.data.objects.new('p', me)); o.location = p; o.scale = (r, r * rnd.uniform(.8, 1.1), r); o.rotation_euler = (rnd.random() * 6, rnd.random() * 6, rnd.random() * 6)
    lamp('AREA', (-14, 14, 18), 7, 5200, (1, .88, .72)); lamp('AREA', (14, -8, 12), 14, 1500, (.85, .92, 1))
    camera(24, FIELD['crowd'] * 1e8, .55, 24); shoot('crowd')

# ---- water. One unit is a tenth of a nanometre. Real angles and sizes, made-up places. ---------------------------
def water():
    BG = srgb('#fbe6cf'); fresh(BG, 1.0); rnd = random.Random(9)
    def stuff(name, h):
        m, n, b, out = material(name); b.inputs['Base Color'].default_value = (*srgb(h), 1); b.inputs['Roughness'].default_value = .30; b.inputs['Subsurface Weight'].default_value = .6; b.inputs['Subsurface Scale'].default_value = .5; b.inputs['Coat Weight'].default_value = .25
        fogged(n, b.outputs[0], out, 66, 118, BG, 1.0, .8); return m
    om, hm = stuff('O', '#e65a3f'), stuff('H', '#fff6ea')
    A = math.radians(104.45 / 2); bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=5, radius=1.52); marks = len(bm.faces)
    for side in (-1, 1): bmesh.ops.create_icosphere(bm, subdivisions=5, radius=1.12, matrix=Matrix.Translation((side * .9572 * math.sin(A), .9572 * math.cos(A), 0)))
    me = bpy.data.meshes.new('w'); bm.to_mesh(me); bm.free(); me.materials.append(om); me.materials.append(hm)
    for i, p in enumerate(me.polygons): p.use_smooth = True; p.material_index = 0 if i < marks else 1
    pts, grid = [Vector((0, 0, 0))], {(0, 0, 0): [Vector((0, 0, 0))]}
    for _ in range(90000):
        p = Vector((rnd.uniform(-46, 46), rnd.uniform(-46, 46), rnd.uniform(-58, 9)))
        if p.z > 1.0 and math.hypot(p.x, p.y) < 5.0 + p.z * .6: continue
        g = tuple(int(math.floor(t / 2.75)) for t in p)
        if any((q - p).length < 2.74 for x in range(-1, 2) for y in range(-1, 2) for z in range(-1, 2) for q in grid.get((g[0] + x, g[1] + y, g[2] + z), ())): continue
        grid.setdefault(g, []).append(p); pts.append(p)
    print('WATER', len(pts))
    for i, p in enumerate(pts):
        o = link(bpy.data.objects.new('w', me)); o.location = p; o.rotation_euler = (.35, .12, 2.6) if i == 0 else (rnd.random() * 6.28, rnd.random() * 6.28, rnd.random() * 6.28)
    lamp('AREA', (-60, 60, 80), 30, 110000, (1, .90, .76)); lamp('AREA', (60, -30, 50), 60, 30000, (.86, .93, 1))
    camera(66, FIELD['water1'] * 1e10, .16, 66)
    if 'water1' in ONLY: shoot('water1')
    if 'water2' in ONLY:
        for o in [o for o in bpy.data.objects if o.type == 'CAMERA']: bpy.data.objects.remove(o)
        camera(66, FIELD['water2'] * 1e10, .10, 65); shoot('water2')

if {'skin1', 'skin2'} & set(ONLY): skin()
if {'cell1', 'cell2'} & set(ONLY): cells()
if 'crowd' in ONLY: crowd()
if {'water1', 'water2'} & set(ONLY): water()
