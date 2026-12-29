# The window someone looks out of: a wooden frame (cut in nine by CSS, so it fits every screen) and what stands on the sill.
#   Blender -b -P window.py -- <out dir> <samples>
import bpy, sys, os, math
import numpy as np
OUT, SPP = sys.argv[sys.argv.index('--') + 1], int(sys.argv[sys.argv.index('--') + 2]); os.makedirs(OUT, exist_ok=True)


def lin(h): return [(x / 12.92 if x <= .04045 else ((x + .055) / 1.055) ** 2.4) for x in (int(h[i:i + 2], 16) / 255 for i in (1, 3, 5))]


def fresh(w, h):
    bpy.ops.wm.read_factory_settings(use_empty=True); s = bpy.context.scene; r = s.render; r.engine = 'CYCLES'; r.resolution_x, r.resolution_y = w, h; r.film_transparent = True; s.cycles.samples = SPP; s.cycles.use_denoising = True; s.cycles.max_bounces = 8
    p = bpy.context.preferences.addons['cycles'].preferences; p.compute_device_type = 'METAL'; p.get_devices()
    for d in p.devices: d.use = d.type == 'METAL'
    s.cycles.device = 'GPU'; s.view_settings.view_transform = 'AgX'; s.view_settings.look = 'AgX - Medium High Contrast'; r.image_settings.file_format = 'PNG'; r.image_settings.color_mode = 'RGBA'; return s


def mat(name, c, rough=.6, grain=0, axis=0, spec=.3):
    m = bpy.data.materials.new(name); m.use_nodes = True; n, l = m.node_tree.nodes, m.node_tree.links; b = n['Principled BSDF']; b.inputs['Base Color'].default_value = (*lin(c), 1); b.inputs['Roughness'].default_value = rough; b.inputs['Specular IOR Level'].default_value = spec
    if grain:
        t = n.new('ShaderNodeTexCoord'); g = n.new('ShaderNodeMapping'); k = n.new('ShaderNodeTexNoise'); k.inputs['Scale'].default_value = 9; k.inputs['Detail'].default_value = 9; k.inputs['Distortion'].default_value = .7; s = [26, 26, 26]; s[axis] = .9; g.inputs['Scale'].default_value = [x / 9 for x in s]; l.new(t.outputs['Object'], g.inputs[0]); l.new(g.outputs[0], k.inputs['Vector'])
        r = n.new('ShaderNodeValToRGB'); r.color_ramp.elements[0].position = .3; r.color_ramp.elements[1].position = .72; r.color_ramp.elements[0].color = (*[x * (1 - grain) for x in lin(c)], 1); r.color_ramp.elements[1].color = (*[min(1, x * (1 + grain * .7)) for x in lin(c)], 1); l.new(k.outputs['Fac'], r.inputs[0]); l.new(r.outputs[0], b.inputs['Base Color'])
        u = n.new('ShaderNodeBump'); u.inputs['Strength'].default_value = .16; u.inputs['Distance'].default_value = .01; l.new(k.outputs['Fac'], u.inputs['Height']); l.new(u.outputs[0], b.inputs['Normal'])
    return m


def box(m, x0, y0, z0, x1, y1, z1, soft=.006):
    bpy.ops.mesh.primitive_cube_add(size=1, location=((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2)); o = bpy.context.object; o.scale = (x1 - x0, y1 - y0, z1 - z0); bpy.ops.object.transform_apply(scale=True, location=False); o.data.materials.append(m); d = o.modifiers.new('b', 'BEVEL'); d.width = soft; d.segments = 3; return o


def light(sun=(math.radians(52), 0, math.radians(148)), power=3.4, sky=.9):
    s = bpy.context.scene; L = bpy.data.lights.new('s', 'SUN'); L.energy = power; L.angle = .03; L.color = (1, .84, .64); o = bpy.data.objects.new('s', L); o.rotation_euler = sun; s.collection.objects.link(o)
    w = bpy.data.worlds.new('w'); s.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (.62, .74, .86, 1); w.node_tree.nodes['Background'].inputs[1].default_value = sky


def camera(at, to, lens):
    c = bpy.data.cameras.new('c'); o = bpy.data.objects.new('c', c); bpy.context.scene.collection.objects.link(o); o.location = at; d = np.array(to, float) - at; o.rotation_euler = (math.atan2(math.hypot(d[0], d[1]), -d[2]), 0, math.atan2(-d[0], d[1])); c.sensor_fit = 'HORIZONTAL'; c.angle = math.radians(lens); bpy.context.scene.camera = o


def shoot(name): bpy.context.scene.render.filepath = os.path.join(OUT, name); bpy.ops.render.render(write_still=True); print('SHOT', name)


# ---- the frame: we stand in the dark room, daylight falls on the inner sides of the opening
s = fresh(1200, 1200); light()
V, H, S = mat('post', '#7a5236', .5, .5, 2), mat('rail', '#7a5236', .5, .5, 0), mat('sill', '#8c6344', .42, .5, 0); wall = mat('wall', '#b9a88e', .95)
W, D = .8, .24
for sg in (-1, 1): a, b = sorted((sg * W, sg * (W + .11))); box(V, a, -.045, -W - .1, b, .0, W + .1); a, b = sorted((sg * (W - .004), sg * (W + .05))); box(V, a, 0, -W, b, D, W); a, b = sorted((sg * (W - .055), sg * W)); box(V, a, D - .07, -W, b, D - .015, W)
box(H, -W - .11, -.05, W, W + .11, .0, W + .11); box(H, -W, 0, W - .004, W, D, W + .05); box(H, -W, D - .07, W - .055, W, D - .015, W)
box(S, -W - .16, -.13, -W - .05, W + .16, D, -W + .005, .012); box(H, -W, D - .075, -W, W, D - .015, -W + .06); box(H, -W - .13, -.06, -W - .2, W + .13, 0, -W - .055)
for a in ((-3, 0, -3, -W - .04, .3, 3), (W + .04, 0, -3, 3, .3, 3), (-3, 0, W + .04, 3, .3, 3), (-3, 0, -3, 3, .3, -W - .04)): box(wall, *a, .001)
box(wall, -3, -4.2, -3, 3, -4, 3)
camera((0, -1.75, .02), (0, 0, -.015), 2 * math.degrees(math.atan((W + .1) / 1.75))); s.view_settings.exposure = .1; shoot('frame.png')

# ---- a geranium on the sill
g = np.random.default_rng(4); s = fresh(700, 860); light(power=4.2, sky=1.1)
clay = mat('clay', '#b4613c', .8, .12); soil = mat('soil', '#3c2a20', 1); stem = mat('stem', '#6d8a3f', .6)


def leafy(name, c0, c1, glow=.45):
    m = bpy.data.materials.new(name); m.use_nodes = True; n, l = m.node_tree.nodes, m.node_tree.links; b = n['Principled BSDF']; b.inputs['Roughness'].default_value = .55; e = n.new('ShaderNodeNewGeometry'); r = n.new('ShaderNodeValToRGB'); r.color_ramp.elements[0].color = (*lin(c0), 1); r.color_ramp.elements[1].color = (*lin(c1), 1); l.new(e.outputs['Random Per Island'], r.inputs[0]); l.new(r.outputs[0], b.inputs['Base Color'])
    d = n.new('ShaderNodeBsdfTranslucent'); l.new(r.outputs[0], d.inputs['Color']); x = n.new('ShaderNodeMixShader'); x.inputs[0].default_value = glow; l.new(b.outputs[0], x.inputs[1]); l.new(d.outputs[0], x.inputs[2]); l.new(x.outputs[0], n['Material Output'].inputs['Surface']); return m


green, red = leafy('leaf', '#4e7a2e', '#8fae45'), leafy('petal', '#c22f2a', '#ee6a50', .35)


def turned(m, prof, at=(0, 0, 0), n=48):
    V = [(r * math.cos(2 * math.pi * k / n) + at[0], r * math.sin(2 * math.pi * k / n) + at[1], z + at[2]) for r, z in prof for k in range(n)]; F = [(i * n + k, i * n + (k + 1) % n, (i + 1) * n + (k + 1) % n, (i + 1) * n + k) for i in range(len(prof) - 1) for k in range(n)]; me = bpy.data.meshes.new('t'); me.from_pydata(V, [], F); me.materials.append(m)
    for p in me.polygons: p.use_smooth = True
    o = bpy.data.objects.new('t', me); bpy.context.scene.collection.objects.link(o); return o


def tube(m, pts, r):
    c = bpy.data.curves.new('c', 'CURVE'); c.dimensions = '3D'; c.bevel_depth = r; q = c.splines.new('NURBS'); q.points.add(len(pts) - 1); q.use_endpoint_u = True
    for p, x in zip(q.points, pts): p.co = (*x, 1)
    c.materials.append(m); bpy.context.scene.collection.objects.link(bpy.data.objects.new('c', c))


def petals(m, P, N, size, sides=9, cup=.25, lobes=0):
    V, F = [], []
    for p, d, r in zip(P, N, size):
        d = d / np.linalg.norm(d); u = np.cross(d, g.normal(size=3)); u /= np.linalg.norm(u); w = np.cross(d, u); b = len(V); V.append(tuple(p))
        for k in range(sides): t = 2 * math.pi * k / sides; q = r * (1 + lobes * math.cos(t * 5)); V.append(tuple(p + q * (u * math.cos(t) + w * math.sin(t)) + d * r * cup))
        F += [(b, b + 1 + k, b + 1 + (k + 1) % sides) for k in range(sides)]
    me = bpy.data.meshes.new('p'); me.from_pydata(V, [], F); me.materials.append(m); bpy.context.scene.collection.objects.link(bpy.data.objects.new('p', me))


turned(clay, [(0, 0), (.062, 0), (.066, .006), (.088, .125), (.098, .126), (.101, .13), (.102, .158), (.098, .162), (.09, .16), (.086, .14)]); turned(soil, [(.088, .146), (0, .15)])
P, N, S, heads = [], [], [], []
for i in range(58):
    t, e = g.uniform(0, 6.28), g.uniform(.08, 1); r = .165 * math.sin(e * 1.45) * g.uniform(.6, 1.05); p = np.array([r * math.cos(t), r * math.sin(t), .2 + .20 * math.cos(e * 1.3) * g.uniform(.45, 1.05)]); tube(stem, [(p[0] * .15, p[1] * .15, .15), (p[0] * .5, p[1] * .5, .15 + (p[2] - .15) * .7), tuple(p)], .0022); P.append(p); N.append(np.array([p[0] * 2.2, p[1] * 2.2, .5]) + g.normal(0, .22, 3)); S.append(g.uniform(.030, .05))
petals(green, P, N, S, 30, .22, .07)
for x, y, z in ((-.07, -.03, .47), (.055, .01, .52), (.12, -.05, .42), (-.01, -.08, .43), (-.14, .02, .38)):
    tube(stem, [(x * .2, y * .2, .16), (x * .7, y * .7, z * .6), (x, y, z)], .003); d = g.normal(size=(46, 3)); d /= np.linalg.norm(d, axis=1)[:, None]; d[:, 2] = np.abs(d[:, 2]) * 1.1 - .25; petals(red, np.array([x, y, z]) + d * .036, d, g.uniform(.011, .017, 46), 10, .3, .16)
camera((0, -1.9, .30), (0, 0, .265), 17.4); s.view_settings.exposure = .05; shoot('plant.png')

# ---- a cup of tea and two books
s = fresh(860, 430); light(power=4.0, sky=1.1); glaze = mat('glaze', '#e9e4d6', .22, 0, 0, .6); tea = mat('tea', '#7a3d17', .08, 0, 0, .7)
turned(glaze, [(0, .098), (.038, .098), (.041, .012), (.030, .004), (0, .004), (.032, 0), (.046, .010), (.0475, .10), (.046, .1035), (.0425, .10), (.041, .09)], (.105, -.01, 0)); turned(tea, [(.0405, .086), (0, .086)], (.105, -.01, 0))
tube(glaze, [(.148, -.01, .085), (.186, -.01, .088), (.192, -.01, .05), (.176, -.01, .024), (.147, -.01, .026)], .0062)
for i, (c, w, d, h, t) in enumerate((('#35566b', .20, .14, .026, .10), ('#a5482f', .175, .125, .021, -.14))):
    z = .0 if i == 0 else .0275; cover, page = mat('c%d' % i, c, .7, .1), mat('p%d' % i, '#e8dcc0', .95, .12, 0)
    for m, a in ((cover, (-w / 2, -d / 2, z, w / 2, d / 2, z + .003)), (cover, (-w / 2, -d / 2, z + h - .003, w / 2, d / 2, z + h)), (cover, (-w / 2 - .001, -d / 2, z, w / 2, -d / 2 + .004, z + h)), (page, (-w / 2 + .004, -d / 2 + .004, z + .003, w / 2 - .004, d / 2 - .004, z + h - .003))): o = box(m, *a, .0012); o.location.x -= .06 + .0; o.rotation_euler = (0, 0, t)
camera((0, -1.4, .26), (.02, 0, .048), 17.2); shoot('tea.png'); print('DONE')
