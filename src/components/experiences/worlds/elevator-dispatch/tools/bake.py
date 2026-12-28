"""blender -b -P bake.py -- <building out> <people out> [samples] [what]
Bakes three light maps for building.py and renders one still with people in it."""
import bpy, json, math, os, pickle, sys, time, traceback
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__)); sys.path[:0] = [HERE, os.path.join(HERE, '..', 'people')]
args = sys.argv[sys.argv.index('--') + 1:]
OUT, PEOPLE = args[0], args[1]; SPP = int(args[2]) if len(args) > 2 else 192; WHAT = args[3] if len(args) > 3 else 'sky,sun,lamps,still'
import building as B

T0 = time.time()
def say(*a): print('[bake %5.1fs]' % (time.time() - T0), *a, flush=True)

SUN = np.array([.80, -.36, .42]); SUN /= np.linalg.norm(SUN)
SUN_COLOR, SUN_POWER = (1.0, .77, .50), 5.2
CAR_AT = 300.0


def car(m, x, y):
    """one car, its floor at y; doors are drawn live"""
    z0, z1 = -5.75, -4.18; w = 1.04; h = 2.36
    m.box(x - w - .03, x + w + .03, y - .16, y, z0 - .03, z1, '#a77f45', 'metal', 14)
    m.quad((x - w, y + .001, z1), (2 * w, 0, 0), (0, 0, z0 - z1), '#6a4a37', 'wood', 26)
    m.quad((x - w, y, z0), (2 * w, 0, 0), (0, h, 0), '#a86f45', 'wood', 26)
    for k in range(1, 8): m.box(x - w + k * w / 4 - .012, x - w + k * w / 4 + .012, y + .1, y + h - .05, z0, z0 + .02, '#7e5133', 'wood', 14, 'tu')
    m.quad((x - w, y, z0), (0, 0, z1 - z0), (0, h, 0), '#d9b98c', 'wood', 26); m.quad((x + w, y, z1), (0, 0, z0 - z1), (0, h, 0), '#d9b98c', 'wood', 26)
    m.quad((x - w, y + h, z0), (2 * w, 0, 0), (0, 0, z1 - z0), '#f3e6cd', 'plain', 20)
    m.quad((x - .78, y + h - .03, z0 + .25), (1.56, 0, 0), (0, 0, 1.0), '#ffe0a8', 'lamp', 8)
    m.box(x - w - .03, x + w + .03, y + h, y + h + .16, z0 - .03, z1, '#a77f45', 'metal', 14)
    for s in (-1, 1): m.box(x + s * (w + .015) - .03, x + s * (w + .015) + .03, y, y + h, z1 - .06, z1, '#c2944e', 'metal', 14, 'tu')
    m.box(x - w + .06, x + w - .06, y + .93, y + .97, z0 + .06, z0 + .1, '#d8aa5c', 'metal', 12)
    m.box(x - .5, x + .5, y + h + .16, y + h + .3, -5.05, -4.75, '#4d5450', 'metal', 10); m.box(x - .8, x + .8, y - .4, y - .16, -5.05, -4.75, '#4d5450', 'metal', 10)


def mesh(name, A, uv=None):
    n = len(A['P']); v = np.stack([A['P'], A['P'] + A['U'], A['P'] + A['U'] + A['V'], A['P'] + A['V']], 1).reshape(-1, 3)
    v = np.stack([v[:, 0], -v[:, 2], v[:, 1]], 1); me = bpy.data.meshes.new(name)
    me.from_pydata(v.tolist(), [], np.arange(n * 4).reshape(-1, 4).tolist()); me.update()
    if uv is not None:
        l = me.uv_layers.new(name='LM'); l.data.foreach_set('uv', uv.reshape(-1).astype(np.float32))
    c = np.ones((n * 4, 4), np.float32); c[:, :3] = np.repeat((A['C'] / 255.) ** 2.2, 4, 0)
    a = me.attributes.new('Col', 'FLOAT_COLOR', 'CORNER'); a.data.foreach_set('color', c.reshape(-1))
    a = me.attributes.new('Lamp', 'FLOAT', 'FACE'); a.data.foreach_set('value', (A['M'] == 6).astype(np.float32))
    o = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(o); return o


def material(name):
    m = bpy.data.materials.new(name)
    try: m.use_nodes = True
    except Exception: pass
    t = m.node_tree; t.nodes.clear(); N = t.nodes.new; L = t.links.new
    out = N('ShaderNodeOutputMaterial'); d = N('ShaderNodeBsdfDiffuse'); e = N('ShaderNodeEmission'); add = N('ShaderNodeAddShader')
    col = N('ShaderNodeAttribute'); col.attribute_name = 'Col'; lamp = N('ShaderNodeAttribute'); lamp.attribute_name = 'Lamp'
    p = N('ShaderNodeValue'); p.name = 'Power'; p.outputs[0].default_value = 0; mul = N('ShaderNodeMath'); mul.operation = 'MULTIPLY'
    L(col.outputs['Color'], d.inputs['Color']); L(lamp.outputs['Fac'], mul.inputs[0]); L(p.outputs[0], mul.inputs[1]); L(mul.outputs[0], e.inputs['Strength'])
    e.inputs['Color'].default_value = (1, .70, .38, 1); L(d.outputs[0], add.inputs[0]); L(e.outputs[0], add.inputs[1]); L(add.outputs[0], out.inputs['Surface'])
    img = N('ShaderNodeTexImage'); img.name = 'Target'; return m


def world(strength):
    w = bpy.context.scene.world or bpy.data.worlds.new('w'); bpy.context.scene.world = w
    try: w.use_nodes = True
    except Exception: pass
    t = w.node_tree; t.nodes.clear(); N = t.nodes.new; L = t.links.new
    out = N('ShaderNodeOutputWorld'); mix = N('ShaderNodeMixShader'); path = N('ShaderNodeLightPath'); light = N('ShaderNodeBackground'); seen = N('ShaderNodeBackground')
    co = N('ShaderNodeTexCoord'); s = N('ShaderNodeSeparateXYZ'); r = N('ShaderNodeValToRGB'); L(co.outputs['Generated'], s.inputs[0])
    mp = N('ShaderNodeMapRange'); mp.inputs[1].default_value = -1; mp.inputs[2].default_value = 1; L(s.outputs['Z'], mp.inputs[0]); L(mp.outputs[0], r.inputs[0])
    e = r.color_ramp.elements; e[0].position = .46; e[0].color = (.26, .20, .15, 1); e[1].position = .53; e[1].color = (1.0, .84, .66, 1); k = e.new(.78); k.color = (.62, .76, .86, 1)
    light.inputs['Strength'].default_value = strength; L(r.outputs[0], light.inputs['Color'])
    r2 = N('ShaderNodeValToRGB'); s2 = N('ShaderNodeSeparateXYZ'); L(co.outputs['Window'], s2.inputs[0]); L(s2.outputs['Y'], r2.inputs[0])
    e = r2.color_ramp.elements; e[0].position = .05; e[0].color = (1.0, .72, .44, 1); e[1].position = .95; e[1].color = (.46, .64, .66, 1); k = e.new(.42); k.color = (.92, .80, .62, 1)
    seen.inputs['Strength'].default_value = 1.0; L(r2.outputs[0], seen.inputs['Color'])
    L(path.outputs['Is Camera Ray'], mix.inputs[0]); L(light.outputs[0], mix.inputs[1]); L(seen.outputs[0], mix.inputs[2]); L(mix.outputs[0], out.inputs['Surface'])


def setup():
    s = bpy.context.scene; s.render.engine = 'CYCLES'
    try:
        p = bpy.context.preferences.addons['cycles'].preferences; p.compute_device_type = 'METAL'; p.get_devices()
        for d in p.devices: d.use = d.type == 'METAL'
        s.cycles.device = 'GPU'
    except Exception as e: say('no gpu', e)
    s.cycles.samples = SPP; s.cycles.max_bounces = 7; s.cycles.diffuse_bounces = 6; s.cycles.use_adaptive_sampling = False
    try: s.cycles.sample_clamp_indirect = 8
    except Exception: pass
    return s


bpy.ops.wm.read_factory_settings(use_empty=True)
s = setup()
m = B.build(); m.floor = 10; car(m, CAR_AT, 0); m.floor = 11
# outside the picture: ground in front, so light does not come up from below
m.seen = False; m.quad((-90, -.45, 40), (180, 0, 0), (0, 0, -40), '#a89d8c', 'pave', .2)
A = m.arrays(); at, w, h, flip, used = B.pack(A, 2048, 1.6); SIZE = 2048; HIGH = (used + 7) // 4 * 4
say('quads', len(w), 'atlas', SIZE, HIGH)
np.savez(OUT + '/model.npz', at=at, w=w, h=h, flip=flip, size=np.array([SIZE, HIGH]), **A); json.dump(m.seats, open(OUT + '/seats.json', 'w'))
x, y = at[:, 0], at[:, 1]; tw = np.where(flip, h, w); th = np.where(flip, w, h)
c0 = np.stack([x, y], 1); cu = np.where(flip[:, None], np.stack([x, y + th], 1), np.stack([x + tw, y], 1)); cv = np.where(flip[:, None], np.stack([x + tw, y], 1), np.stack([x, y + th], 1)); cc = np.stack([x + tw, y + th], 1)
uv = np.stack([c0, cu, cc, cv], 1) / np.array([SIZE, HIGH])
o = mesh('building', A, uv); mat = material('m'); o.data.materials.append(mat); power = mat.node_tree.nodes['Power'].outputs[0]
sun = bpy.data.objects.new('sun', bpy.data.lights.new('sun', 'SUN')); s.collection.objects.link(sun); sun.data.color = SUN_COLOR; sun.data.energy = SUN_POWER; sun.data.angle = math.radians(1.1)
d = np.array([SUN[0], -SUN[2], SUN[1]])  # blender axes
from mathutils import Vector
sun.rotation_mode = 'QUATERNION'; sun.rotation_quaternion = Vector(d.tolist()).to_track_quat('-Z', 'Y')


def bake(name, passes, sky, sunny, lamps):
    world(sky); sun.hide_render = not sunny; power.default_value = lamps
    img = bpy.data.images.new(name, SIZE, HIGH, alpha=False, float_buffer=True); 
    try: img.colorspace_settings.name = 'Non-Color'
    except Exception: pass
    n = mat.node_tree.nodes['Target']; n.image = img; mat.node_tree.nodes.active = n; n.select = True
    bpy.context.view_layer.objects.active = o; o.select_set(True)
    bpy.ops.object.bake(type='DIFFUSE', pass_filter=passes, margin=1, use_clear=True, save_mode='INTERNAL')
    a = np.zeros(SIZE * HIGH * 4, np.float32); img.pixels.foreach_get(a); a = a.reshape(HIGH, SIZE, 4)[..., :3]; np.save(f'{OUT}/{name}.npy', a.astype(np.float16)); say('baked', name, 'mean', a.mean().round(3), 'max', a.max().round(2))


for name, passes, sky, sunny, lamps in (('sky', {'DIRECT', 'INDIRECT'}, 1.0, False, 0), ('sun', {'INDIRECT'}, 0.0, True, 0), ('lamps', {'DIRECT', 'INDIRECT'}, 0.0, False, 14.0)):
    if name in WHAT:
        try: bake(name, passes, sky, sunny, lamps)
        except Exception: traceback.print_exc()


def still():
    import random
    r = random.Random(4)
    import sheet as S  # expects sys.argv, see below
    K, PA, ch, cl = S.K, S.PA, S.ch, S.cl
    low = [S.low(c) for c in ch]; tot = 0
    red = np.array([.80, .13, .05])
    def person(px, py, pz, yaw, clip, wait=0, i=None):
        nonlocal tot
        c = r.choice(low); name = c['sex'] + '_' + clip
        if name not in cl: name = c['sex'] + '_idle_neutral_0' + ('1' if c['sex'] == 'm' else '2')
        q = cl[name]; fr = r.randrange(len(q['R'])); v, n = S.pose(c, q, fr); v = v - [q['T'][fr, 0, 0], 0, q['T'][fr, 0, 2]]
        a, b = math.cos(yaw), math.sin(yaw); v = v @ np.array([[a, 0, b], [0, 1, 0], [-b, 0, a]]).T + [px, py, pz]
        me = bpy.data.meshes.new('p'); me.from_pydata(np.stack([v[:, 0], -v[:, 2], v[:, 1]], 1).tolist(), [], c['tri'].tolist()); me.update()
        col = c['col'].copy(); g = col @ [.3, .6, .1]; k = c['cloth'][:, None] > .5; mute = col * .55 + g[:, None] * .45
        warm = red * (g[:, None] * 1.1 + .28); col = np.where(k, mute * (1 - wait) + warm * wait, col)
        at = me.attributes.new('Col', 'FLOAT_COLOR', 'POINT'); at.data.foreach_set('color', np.concatenate([col, np.ones((len(col), 1))], 1).astype(np.float32).reshape(-1))
        for poly in me.polygons: poly.use_smooth = True
        ob = bpy.data.objects.new('p', me); s.collection.objects.link(ob); me.materials.append(mat); tot += 1
    clips = ['idle_neutral_01', 'idle_neutral_02', 'cell_phone_textmessage', 'idle_waiting_01', 'idle_look_around_02', 'idle_angry_01', 'idle_angry_02']
    spots = []
    for k in range(27):
        for _ in range(60):
            p = (r.triangular(-9.2, 4.6, -.6), r.uniform(-3.3, -.5))
            if all((p[0] - q[0]) ** 2 + ((p[1] - q[1]) * 1.2) ** 2 > .42 for q in spots): spots.append(p); break
    for k, p in enumerate(spots): person(p[0], 0, p[1], math.pi + r.uniform(-.9, .9), r.choice(clips), min(1, max(0, (p[0] + 5) / 9 + r.uniform(-.25, .25))))
    for px in (-13.6, -15.8, -10.6): person(px, -.05 if px < -11.6 else 0, -2.2 + r.uniform(-.4, .4), math.pi / 2, 'walk_neutral_01')
    for f, px, wait in ((6, -1.2, .95), (3, 1.6, .5), (3, 2.3, .4)): person(px, B.FLOORS[f], -2.6, math.pi + .4, 'idle_waiting_01', wait)
    seats = [q for q in m.seats if q['f'] in (1, 2, 4, 5, 7) or r.random() < .35]
    for q in seats:
        if r.random() < .8: person(q['x'], B.FLOORS[q['f']], q['z'], q['face'] * math.pi / 2, 'sit_table_idle_neutral_01' if r.random() < .5 else 'sit_table_idle_neutral_02')
    # cars
    cm = B.Model(); cars = [(-2.9, 9.6, 5), (0, 0, 3), (2.9, 24.4, 7)]
    for c, yy, n in cars:
        car(cm, c, yy)
        for k in range(n): person(c - .75 + 1.5 * (k % 4) / 3, yy, -4.6 - .55 * (k // 4) - .1 * (k % 2), r.uniform(-.3, .3), 'idle_neutral_01' if k % 2 else 'cell_phone_textmessage')
    co = mesh('cars', cm.arrays()); co.data.materials.append(mat); say('people', tot)
    world(1.0); sun.hide_render = False; power.default_value = 14
    cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); s.collection.objects.link(cam); s.camera = cam
    s.render.resolution_x, s.render.resolution_y = 1440, 900; cam.data.sensor_fit = 'VERTICAL'; cam.data.angle_y = 2 * math.atan(.5 / 2.35); cam.data.clip_end = 900
    cam.location = (-7.6, -86, 13.4); cam.rotation_euler = (math.pi / 2, 0, 0); cam.data.shift_y = .022
    s.cycles.samples = 160; s.cycles.use_denoising = True
    bpy.ops.render.render(); im = bpy.data.images['Render Result']; s.render.image_settings.file_format = 'JPEG'; s.render.image_settings.quality = 92
    for vt, look, ex in (('AgX', 'AgX - Medium High Contrast', .35), ('Standard', 'None', -.25), ('AgX', 'AgX - Punchy', .5)):
        try:
            s.view_settings.view_transform = vt
            try: s.view_settings.look = look
            except Exception: s.view_settings.look = 'None'
            s.view_settings.exposure = ex; im.save_render(f'{OUT}/still-{vt}-{look[-8:].strip().replace(" ", "")}.jpg', scene=s)
        except Exception: traceback.print_exc()
    say('still')


if 'still' in WHAT:
    keep = sys.argv; sys.argv = ['sheet', PEOPLE]
    try: still()
    except Exception: traceback.print_exc()
    sys.argv = keep
say('done')
