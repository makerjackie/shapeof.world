"""The desk for `butterfly-effect`, modelled and rendered here from scratch: no outside models or photographs.

  Blender -b -P desk.py -- wide|tall OUT.png [scale%] [samples]

Units are decimetres. The paper runs along X: it leaves the platen at x = 0 and lies on the desk towards -X.
`wide` looks at it from the side, so time runs from left to right; `tall` is the typist's own view for phones.
The cameras here are repeated in `view.ts`, which draws the ink over this picture.
"""
import bpy, math, sys, random
from mathutils import Vector, Matrix

args = sys.argv[sys.argv.index('--') + 1:]
KIND, OUT = args[0], args[1]
SCALE, SAMPLES = int(args[2]) if len(args) > 2 else 100, int(args[3]) if len(args) > 3 else 256
WIDE = KIND == 'wide'
random.seed(4)
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene

# ---------------------------------------------------------------- materials
def material(name, base, rough=.5, metal=0., coat=0., spec=.5):
    m = bpy.data.materials.new(name); m.use_nodes = True
    b = next(n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')
    b.inputs['Base Color'].default_value = (*base, 1); b.inputs['Roughness'].default_value = rough
    b.inputs['Metallic'].default_value = metal; b.inputs['Coat Weight'].default_value = coat
    b.inputs['Specular IOR Level'].default_value = spec
    return m, b, m.node_tree

def node(tree, kind, **values):
    n = tree.nodes.new(kind)
    for key, value in values.items():
        if key in n.inputs: n.inputs[key].default_value = value
        else: setattr(n, key, value)
    return n

def ramp(tree, stops):
    n = tree.nodes.new('ShaderNodeValToRGB'); e = n.color_ramp.elements
    while len(e) < len(stops): e.new(.5)
    for item, (at, colour) in zip(e, stops): item.position = at; item.color = (*colour, 1)
    return n

def wood():
    m, b, t = material('wood', (.2, .1, .05), .4, coat=.3)
    b.inputs['Coat Roughness'].default_value = .42   # rubbed oil: lights leave a sheen, never a mirror image
    link = t.links.new
    where = node(t, 'ShaderNodeTexCoord'); turn = node(t, 'ShaderNodeMapping')
    turn.inputs['Rotation'].default_value = (0, 0, 0 if WIDE else math.pi / 2)
    link(where.outputs['Object'], turn.inputs['Vector'])
    def stretched(sx, sy, scale, detail=6., distortion=0.):
        s = node(t, 'ShaderNodeMapping'); s.inputs['Scale'].default_value = (sx, sy, 1)
        link(turn.outputs['Vector'], s.inputs['Vector'])
        n = node(t, 'ShaderNodeTexNoise', Scale=scale, Detail=detail, Roughness=.6, Distortion=distortion)
        link(s.outputs['Vector'], n.inputs['Vector']); return n
    # Broad figure: the rings of the tree, cut lengthwise.
    slow = stretched(.032, .62, 1.1, 2.4, .1)
    rings = node(t, 'ShaderNodeMath', operation='MULTIPLY'); rings.inputs[1].default_value = 15
    link(slow.outputs['Fac'], rings.inputs[0])
    wave = node(t, 'ShaderNodeMath', operation='FRACT'); link(rings.outputs[0], wave.inputs[0])
    figure = ramp(t, [(0., (.118, .056, .028)), (.4, (.165, .081, .040)), (.82, (.205, .106, .053)), (1., (.125, .060, .030))])
    link(wave.outputs[0], figure.inputs['Fac'])
    fibre = stretched(.35, 26, 3.2, 5)
    streak = ramp(t, [(.32, (.52, .5, .48)), (.62, (1.12, 1.1, 1.06))]); link(fibre.outputs['Fac'], streak.inputs['Fac'])
    mix = node(t, 'ShaderNodeMix', data_type='RGBA', blend_type='MULTIPLY'); mix.inputs[0].default_value = .85
    link(figure.outputs['Color'], mix.inputs[6]); link(streak.outputs['Color'], mix.inputs[7])
    link(mix.outputs[2], b.inputs['Base Color'])
    pores = stretched(1.4, 60, 5, 2)
    rough = node(t, 'ShaderNodeMapRange'); rough.inputs['To Min'].default_value = .3; rough.inputs['To Max'].default_value = .52
    link(pores.outputs['Fac'], rough.inputs['Value']); link(rough.outputs[0], b.inputs['Roughness'])
    bump = node(t, 'ShaderNodeBump', Strength=.12, Distance=.01); link(fibre.outputs['Fac'], bump.inputs['Height'])
    link(bump.outputs['Normal'], b.inputs['Normal'])
    return m

def paper():
    m, b, t = material('paper', (.8, .69, .49), .82, spec=.25)
    link = t.links.new
    where = node(t, 'ShaderNodeTexCoord')
    cloud = node(t, 'ShaderNodeTexNoise', Scale=.55, Detail=4., Roughness=.55); link(where.outputs['Object'], cloud.inputs['Vector'])
    tone = ramp(t, [(.3, (.735, .61, .40)), (.68, (.84, .735, .54))]); link(cloud.outputs['Fac'], tone.inputs['Fac'])
    link(tone.outputs['Color'], b.inputs['Base Color'])
    tooth = node(t, 'ShaderNodeTexNoise', Scale=38., Detail=3.); link(where.outputs['Object'], tooth.inputs['Vector'])
    bump = node(t, 'ShaderNodeBump', Strength=.05, Distance=.01); link(tooth.outputs['Fac'], bump.inputs['Height'])
    link(bump.outputs['Normal'], b.inputs['Normal'])
    b.inputs['Subsurface Weight'].default_value = .08
    b.inputs['Subsurface Radius'].default_value = (.05, .03, .015)
    return m

def enamel():
    m, b, t = material('enamel', (.21, .225, .2), .42, coat=.35)
    n = node(t, 'ShaderNodeTexNoise', Scale=26., Detail=2.); bump = node(t, 'ShaderNodeBump', Strength=.14, Distance=.01)
    t.links.new(n.outputs['Fac'], bump.inputs['Height']); t.links.new(bump.outputs['Normal'], b.inputs['Normal'])
    return m

WOOD, PAPER, ENAMEL = wood(), paper(), enamel()
RUBBER = material('rubber', (.018, .017, .016), .55)[0]
CHROME = material('chrome', (.72, .71, .69), .16, 1.)[0]
STEEL = material('steel', (.42, .41, .4), .34, 1.)[0]
BAKELITE = material('bakelite', (.016, .014, .013), .26, coat=.6)[0]
BLACK = material('ribbon', (.012, .011, .013), .7)[0]
RED = material('red', (.36, .018, .012), .6)[0]
CHINA = material('china', (.78, .74, .66), .16, coat=.7)[0]
COFFEE = material('coffee', (.021, .0085, .004), .06)[0]
SHADE = material('shade', (.012, .052, .035), .22, coat=.8)[0]
SHADE_IN = material('shade-in', (.86, .84, .78), .5)[0]
BRASS = material('brass', (.66, .42, .16), .28, 1.)[0]
YELLOW = material('pencil', (.62, .32, .035), .34, coat=.5)[0]
RUBBER_PINK = material('eraser', (.5, .19, .16), .7)[0]
CEDAR = material('cedar', (.52, .31, .16), .7)[0]
LEAD = material('lead', (.03, .03, .033), .4)[0]

# ---------------------------------------------------------------- shapes
def put(mesh_or_ob, mat):
    ob = mesh_or_ob; ob.data.materials.clear(); ob.data.materials.append(mat); return ob
def smooth(ob, angle=.6):
    for p in ob.data.polygons: p.use_smooth = True
    return ob
def mesh(name, verts, faces, mat, soft=True):
    d = bpy.data.meshes.new(name); d.from_pydata(verts, [], faces); d.update()
    ob = bpy.data.objects.new(name, d); scene.collection.objects.link(ob); d.materials.append(mat)
    return smooth(ob) if soft else ob
def box(x, y, z, sx, sy, sz, mat, bevel=.06, segments=4):
    bpy.ops.mesh.primitive_cube_add(size=1, location=(x, y, z)); ob = bpy.context.object; ob.scale = (sx, sy, sz)
    bpy.ops.object.transform_apply(location=False, scale=True)
    if bevel: mod = ob.modifiers.new('b', 'BEVEL'); mod.width = bevel; mod.segments = segments; mod.limit_method = 'NONE'
    return smooth(put(ob, mat))
def rod(a, b, r, mat, sides=48):
    a, b = Vector(a), Vector(b); d = b - a
    bpy.ops.mesh.primitive_cylinder_add(radius=r, depth=d.length, vertices=sides, location=(a + b) / 2)
    ob = bpy.context.object; ob.rotation_mode = 'QUATERNION'; ob.rotation_quaternion = d.to_track_quat('Z', 'Y')
    mod = ob.modifiers.new('b', 'BEVEL'); mod.width = min(r * .18, .03); mod.segments = 3; mod.angle_limit = .9
    return smooth(put(ob, mat))
def lathe(profile, mat, at=(0, 0, 0), sides=96, tilt=None):
    verts, faces, n = [], [], len(profile)
    for i in range(sides):
        a = 2 * math.pi * i / sides
        verts += [(r * math.cos(a), r * math.sin(a), z) for r, z in profile]
    for i in range(sides):
        j = (i + 1) % sides
        faces += [(i * n + k, j * n + k, j * n + k + 1, i * n + k + 1) for k in range(n - 1)]
    ob = mesh('lathe', verts, faces, mat); ob.location = at
    if tilt: ob.rotation_euler = tilt
    return ob

# ---------------------------------------------------------------- the desk and the paper
bpy.ops.mesh.primitive_plane_add(size=60, location=(0, 0, 0)); put(bpy.context.object, WOOD)

HALF, RISE, TOP = 1.45, 2.6, 1.17   # half the width of the paper; where it starts to climb; the top of the platen
ROLL = 3.55                         # on a phone the finished part winds up this far from the platen
def lift(x):
    """Height of the paper above the desk. `view.ts` has the same line."""
    s = min(1, max(0, (x + RISE) / RISE)); return .02 + (TOP - .02) * s * s * (3 - 2 * s)
def sheet():
    verts, faces = [], []
    start = -16. if WIDE else -ROLL
    nx, ny = 420, 24
    for i in range(nx + 1):
        x = start + (0 - start) * i / nx
        for j in range(ny + 1):
            v = j / ny * 2 - 1
            wave = .012 * math.sin(x * 1.7 + v) * (1 - v * v * .4) + .035 * abs(v) ** 6
            verts.append((x, v * HALF, lift(x) + wave))
    for i in range(nx):
        for j in range(ny):
            a = i * (ny + 1) + j; faces.append((a, a + ny + 1, a + ny + 2, a + 1))
    # Over the platen and down behind it.
    row = nx * (ny + 1); last = row
    for k in range(1, 25):
        a = math.radians(k * 7.5)
        x, z = math.sin(a) * .27, TOP - .27 + math.cos(a) * .27
        base = len(verts)
        for j in range(ny + 1): verts.append((x, (j / ny * 2 - 1) * HALF, z + .035 * abs(j / ny * 2 - 1) ** 6 * (1 - k / 24)))
        for j in range(ny): faces.append((last + j, base + j, base + j + 1, last + j + 1))
        last = base
    ob = mesh('paper', verts, faces, PAPER)
    mod = ob.modifiers.new('t', 'SOLIDIFY'); mod.thickness = .012; mod.offset = -1
    if not WIDE:
        # On a phone the finished part winds itself into a loose roll at the far end.
        verts, faces = [], []
        turns, steps = 3.2, 260
        for i in range(steps + 1):
            a = i / steps * turns * 2 * math.pi; r = .3 - .16 * i / steps
            x, z = start - math.sin(a) * r, .02 + .3 - math.cos(a) * r
            for j in range(ny + 1):
                v = j / ny * 2 - 1
                verts.append((x, v * HALF + .05 * i / steps, z))
        for i in range(steps):
            for j in range(ny):
                a = i * (ny + 1) + j; faces.append((a, a + ny + 1, a + ny + 2, a + 1))
        roll = mesh('roll', verts, faces, PAPER)
        mod = roll.modifiers.new('t', 'SOLIDIFY'); mod.thickness = .012
sheet()

# ---------------------------------------------------------------- the typewriter that prints for the computer
rod((0, -1.86, TOP - .28), (0, 1.86, TOP - .28), .262, RUBBER, 96)
for side in (-1, 1):
    rod((0, side * 1.86, TOP - .28), (0, side * 1.93, TOP - .28), .27, CHROME, 64)
    rod((0, side * 1.93, TOP - .28), (0, side * 2.3, TOP - .28), .07, STEEL)
    knob = rod((0, side * 2.28, TOP - .28), (0, side * 2.62, TOP - .28), .29, BAKELITE, 40)
    for k in range(20):
        a = 2 * math.pi * k / 20
        rod((math.cos(a) * .285, side * 2.32, TOP - .28 + math.sin(a) * .285), (math.cos(a) * .285, side * 2.58, TOP - .28 + math.sin(a) * .285), .022, BAKELITE, 10)
    box(.02, side * 2.04, .62, .95, .13, 1.05, ENAMEL, .05)
    box(1.95, side * 2.2, .5, 3., .66, 1.0, ENAMEL, .16, 8)
# The bail that holds the paper down, with its two rubber rollers.
rod((-.13, -1.98, TOP + .1), (-.13, 1.98, TOP + .1), .03, CHROME)
for y in (-.78, .78): rod((-.13, y - .09, TOP + .1), (-.13, y + .09, TOP + .1), .085, RUBBER)
for y in (-1.98, 1.98): rod((-.13, y, TOP + .1), (.12, y, TOP - .22), .03, CHROME)
# The line scale, the ribbon (black over red) and its spools.
box(.38, 0, TOP - .2, .035, 3.3, .2, STEEL, .008, 1)
rod((.47, -1.5, TOP - .12), (.47, 1.5, TOP - .12), .012, BLACK)
box(.48, 0, TOP - .1, .014, 2.7, .1, BLACK, 0); box(.48, 0, TOP - .19, .014, 2.7, .08, RED, 0)
for y in (-1.32, 1.32):
    rod((1.0, y, TOP - .34), (1.0, y, TOP - .3), .43, STEEL, 80); rod((1.0, y, TOP - .3), (1.0, y, TOP - .12), .36, BLACK, 80)
    rod((1.0, y, TOP - .12), (1.0, y, TOP - .09), .43, STEEL, 80); rod((1.0, y, TOP - .1), (1.0, y, TOP + .02), .07, CHROME)
# The type bars, resting in their half circle.
for k in range(43):
    a = math.radians(-74 + 148 * k / 42); c = Vector((.62, 0, 0)); d = Vector((math.cos(a), math.sin(a), 0))
    p, q = c + d * .34, c + d * 1.55
    rod((p.x, p.y, TOP - .42), (q.x, q.y, TOP - .62), .013, STEEL, 8)
    box(q.x, q.y, TOP - .6, .05, .05, .14, CHROME, .008, 1)
box(2.0, 0, .2, 3.1, 4., .42, BAKELITE, .05)
box(3.1, 0, .55, 1.1, 5., .9, ENAMEL, .2, 8)

# ---------------------------------------------------------------- things people leave on a desk
def mug(x, y, turn=0.):
    lathe([(0, .02), (.36, .02), (.4, .05), (.425, .14), (.44, .5), (.445, .84), (.438, .88), (.42, .895), (.4, .88), (.392, .82), (.385, .5), (.37, .16), (.3, .1), (0, .1)], CHINA, (x, y, 0))
    lathe([(0, .7), (.386, .7)], COFFEE, (x, y, 0))
    lathe([(.36, .702), (.374, .705), (.388, .702)], material('crema', (.12, .05, .02), .3)[0], (x, y, 0))
    pts = []
    for i in range(25):
        a = math.pi * i / 24; pts.append((.41 + math.sin(a) * .27, 0, .46 + math.cos(a) * .25))
    curve = bpy.data.curves.new('ear', 'CURVE'); curve.dimensions = '3D'; curve.bevel_depth = .058; curve.bevel_resolution = 8; curve.use_fill_caps = True
    line = curve.splines.new('POLY'); line.points.add(len(pts) - 1)
    for p, q in zip(line.points, pts): p.co = (*q, 1)
    ear = bpy.data.objects.new('ear', curve); scene.collection.objects.link(ear); curve.materials.append(CHINA)
    ear.location = (x, y, 0); ear.rotation_euler = (0, 0, turn)

def pencil(x, y, turn, length=1.75):
    group = []
    def part(a, b, r, mat, sides): o = rod((a, 0, .042), (b, 0, .042), r, mat, sides); group.append(o); return o
    part(.22, length - .2, .042, YELLOW, 6); part(length - .21, length - .09, .044, BRASS, 32); part(length - .1, length, .038, RUBBER_PINK, 32)
    for r0, r1, a, b, mat in ((.0415, .013, .22, .07, CEDAR), (.013, .003, .07, 0, LEAD)):
        bpy.ops.mesh.primitive_cone_add(vertices=32, radius1=r0, radius2=r1, depth=a - b, location=((a + b) / 2, 0, .042), rotation=(0, -math.pi / 2, 0))
        group.append(smooth(put(bpy.context.object, mat)))
    m = Matrix.Translation((x, y, 0)) @ Matrix.Rotation(turn, 4, 'Z')
    bpy.context.view_layer.update()
    for o in group: o.matrix_world = m @ o.matrix_world

def tape(points, twist=0.):
    """Punched paper tape, five holes across and a row of small feed holes, as the LGP-30's typewriter read it."""
    m, b, t = material('tape', (.7, .55, .33), .7)
    link = t.links.new
    uv = node(t, 'ShaderNodeTexCoord'); split = node(t, 'ShaderNodeSeparateXYZ'); link(uv.outputs['UV'], split.inputs[0])
    img = bpy.data.images.new('holes', 1200, 70, alpha=False, float_buffer=False); px = [1.] * (1200 * 70 * 4)
    for col in range(100):
        for row in range(6):
            if row != 3 and random.random() < .52: continue
            cx, cy, r = col * 12 + 6, 8 + row * 10.8, (2.2 if row == 3 else 4.1)
            for i in range(int(cx - 6), int(cx + 6)):
                for j in range(int(cy - 5), int(cy + 6)):
                    if 0 <= i < 1200 and 0 <= j < 70 and (i + .5 - cx) ** 2 + (j + .5 - cy) ** 2 < r * r:
                        k = (j * 1200 + i) * 4; px[k:k + 3] = [0., 0., 0.]
    img.pixels = px
    tex = node(t, 'ShaderNodeTexImage'); tex.image = img; link(uv.outputs['UV'], tex.inputs['Vector'])
    link(tex.outputs['Color'], b.inputs['Alpha'])
    curve = bpy.data.curves.new('path', 'CURVE'); curve.dimensions = '3D'
    s = curve.splines.new('BEZIER'); s.bezier_points.add(len(points) - 1)
    for p, q in zip(s.bezier_points, points): p.co = q; p.handle_left_type = p.handle_right_type = 'AUTO'
    s.resolution_u = 60
    ob = bpy.data.objects.new('path', curve); scene.collection.objects.link(ob)
    line = ob.to_mesh(); co = [v.co.copy() for v in line.vertices]; bpy.data.objects.remove(ob)
    verts, faces, run, uvs = [], [], 0., []
    for i, p in enumerate(co):
        d = (co[min(i + 1, len(co) - 1)] - co[max(i - 1, 0)]).normalized(); side = Vector((-d.y, d.x, 0)).normalized() * .125
        if i: run += (p - co[i - 1]).length
        verts += [tuple(p - side), tuple(p + side)]; uvs.append(run / 2.54 / 1.0)
        if i: a = i * 2; faces.append((a - 2, a, a + 1, a - 1))
    ob = mesh('tape', verts, faces, m); layer = ob.data.uv_layers.new()
    for poly in ob.data.polygons:
        for li in poly.loop_indices:
            v = ob.data.loops[li].vertex_index; layer.data[li].uv = (uvs[v // 2], v % 2)

def lamp(x, y, z, aim, arm):
    top = Vector((x, y, z + .8)); rod(top, top + Vector(arm), .055, BRASS)
    lathe([(.12, .62), (.2, .6), (.3, .52), (.52, .4), (.78, .22), (.95, .02), (.97, -.02), (.955, -.03), (.93, 0)], SHADE, (x, y, z), 128, aim)
    lathe([(.1, .59), (.28, .49), (.5, .37), (.76, .19), (.93, 0)], SHADE_IN, (x, y, z), 128, aim)
    lathe([(0, .82), (.1, .82), (.125, .78), (.125, .6)], BRASS, (x, y, z), 64, aim)

if WIDE:
    mug(-3.35, 2.62, math.radians(38))
    lamp(-1.9, 2.62, 3.4, (math.radians(-20), math.radians(14), 0), (.6, 3.4, 1.1))
    pencil(-9.9, -2.02, math.radians(9))
    tape([(-13.5, -3.2, .02), (-11.6, -2.75, .02), (-10.6, -3.15, .1), (-9.2, -2.78, .03), (-8.3, -3.6, .02)])
else:
    mug(-3.1, 2.62, math.radians(-150))
    pencil(-1.9, -2.4, math.radians(97))
    lamp(-5.7, 2.1, 3.4, (math.radians(-16), math.radians(-20), 0), (-1.2, 2.6, 1.1))

# ---------------------------------------------------------------- light: one lamp, and the last of a winter afternoon
def area(at, to, size, power, colour, shape='DISK', mirror=True):
    d = bpy.data.lights.new('l', 'AREA'); d.shape = shape; d.size = size; d.energy = power; d.color = colour
    o = bpy.data.objects.new('l', d); scene.collection.objects.link(o); o.location = at
    o.rotation_euler = (Vector(to) - Vector(at)).to_track_quat('-Z', 'Y').to_euler(); o.visible_glossy = mirror; return o
WARM, COLD = (1., .69, .4), (.56, .7, 1.)
if WIDE:
    area((-1.95, 2.52, 3.36), (-3.5, .1, 0), 1.1, 560, WARM)
    area((-14, 3, 13), (-6, 0, 0), 7, 620, COLD, 'SQUARE')
    area((-5, -9, 12), (-5, 0, 0), 8, 260, (1., .84, .66), 'DISK', False)
else:
    area((-5.62, 2.04, 3.36), (-2.7, .0, 0), 1.1, 560, WARM)
    area((-9, -8, 12), (-3, 0, 0), 7, 480, COLD, 'SQUARE')
    area((3, 6, 12), (-3, 0, 0), 8, 260, (1., .84, .66), 'DISK', False)
world = bpy.data.worlds.new('w'); scene.world = world; world.use_nodes = True
bg = next(n for n in world.node_tree.nodes if n.type == 'BACKGROUND'); bg.inputs[0].default_value = (.35, .28, .22, 1); bg.inputs[1].default_value = .1

# ---------------------------------------------------------------- the camera (the same numbers are in view.ts)
TILT, FAR = math.radians(16), 20.
cam = bpy.data.cameras.new('c'); ob = bpy.data.objects.new('c', cam); scene.collection.objects.link(ob); scene.camera = ob
if WIDE:
    target, away, up, across, high, w, h = Vector((-4.7, .45, 0)), Vector((0, -math.sin(TILT), math.cos(TILT))), Vector((0, 1, 0)), 15.6, 8.4, 2840, 1529
else:
    target, away, up, across, high, w, h = Vector((-2.6, 0, 0)), Vector((math.sin(TILT), 0, math.cos(TILT))), Vector((-1, 0, 0)), 6.6, 11.4, 1420, 2453
ob.location = target + away * FAR
back = away.normalized(); right = up.cross(back).normalized(); true_up = back.cross(right)
ob.matrix_world = Matrix.Translation(ob.location) @ Matrix((right, true_up, back)).transposed().to_4x4()
cam.sensor_fit = 'VERTICAL'; cam.angle = 2 * math.atan(high / 2 / FAR)
cam.clip_end = 100
cam.dof.use_dof = True; cam.dof.focus_distance = FAR - .1; cam.dof.aperture_fstop = .16

r = scene.render; r.engine = 'CYCLES'; r.resolution_x, r.resolution_y, r.resolution_percentage = w, h, SCALE
r.image_settings.file_format = 'PNG'; r.filepath = OUT
c = scene.cycles; c.samples = SAMPLES; c.use_denoising = True; c.max_bounces = 6; c.use_adaptive_sampling = True
prefs = bpy.context.preferences.addons['cycles'].preferences; prefs.compute_device_type = 'METAL'; prefs.get_devices()
for d in prefs.devices: d.use = True
c.device = 'GPU'
scene.view_settings.view_transform = 'AgX'; scene.view_settings.look = 'AgX - Medium High Contrast'; scene.view_settings.exposure = 0.
bpy.ops.render.render(write_still=True)
