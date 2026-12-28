# blender -b -P bake.py -- <out dir> <map size> <samples> [preview]
import bpy, sys, os, json, math, numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from hospital import a as arch, p as props, lamps, layout
import hospital as H
args = sys.argv[sys.argv.index('--') + 1:]; out, size, spp = args[0], int(args[1]), int(args[2]); preview = 'preview' in args; os.makedirs(out, exist_ok=True)
bpy.ops.wm.read_factory_settings(use_empty=True); s = bpy.context.scene
s.render.engine = 'CYCLES'; c = s.cycles; c.samples = spp; c.max_bounces = 5; c.diffuse_bounces = 5; c.use_adaptive_sampling = False; c.sample_clamp_indirect = 6
pr = bpy.context.preferences.addons['cycles'].preferences; pr.compute_device_type = 'METAL'; pr.get_devices()
for d in pr.devices: d.use = d.type == 'METAL'
c.device = 'GPU'
B = lambda q: np.stack([q[..., 0], -q[..., 2], q[..., 1]], -1)

def paint(name, lit=False):
    m = bpy.data.materials.new(name); m.use_nodes = True; t = m.node_tree; n = t.nodes; n.clear()
    col = n.new('ShaderNodeVertexColor'); col.layer_name = 'Col'; b = n.new('ShaderNodeBsdfDiffuse'); o = n.new('ShaderNodeOutputMaterial'); t.links.new(col.outputs[0], b.inputs[0]); t.links.new(b.outputs[0], o.inputs[0]); return m
# ---- shell
density = 40.
while True:
    rects = arch.pack(size, density)
    if rects: break
    density *= .985
print('PACK', density, 'texels a metre', len(arch.Q), 'faces')
V, F, C, UV, L2, TAG = [], [], [], [], [], []
for q, r in zip(arch.Q, rects):
    o, u, v, col, k, tag = q; x, y, w, h, turned = r; b = len(V); V += [o, o + u, o + u + v, o + v]; F.append((b, b + 1, b + 2, b + 3)); C += [col] * 4; TAG.append(tag)
    e = .5; box = [(x + e, y + e), (x + w - e, y + e), (x + w - e, y + h - e), (x + e, y + h - e)]
    if turned: box = [box[0], box[3], box[2], box[1]]
    UV += [(px / size, 1 - py / size) for px, py in box]
V, C, UV = np.array(V), np.array(C), np.array(UV)
def mesh(name, V, F, C, mat):
    me = bpy.data.meshes.new(name); me.from_pydata(B(V).tolist(), [], [tuple(int(i) for i in f) for f in F]); me.update()
    at = me.color_attributes.new('Col', 'FLOAT_COLOR', 'POINT'); at.data.foreach_set('color', np.c_[C, np.ones(len(C))].astype(np.float32).ravel()); me.materials.append(mat)
    ob = bpy.data.objects.new(name, me); s.collection.objects.link(ob); return ob
mat_a = paint('shell'); shell = mesh('shell', V, F, C, mat_a)
uv = shell.data.uv_layers.new(name='light'); loops = np.array([v for f in F for v in f]); uv.data.foreach_set('uv', UV[loops].astype(np.float32).ravel())
# ---- furniture: emissive pieces must not shade their own lamps
P, N, PC, E, T = props.arrays(); print('PROPS', len(P), 'corners', len(T), 'triangles')
solid = E[T[:, 0]] == 0
mat_p = paint('props'); furniture = mesh('props', P, T, PC, mat_p); nn = B(N); furniture.data.normals_split_custom_set_from_vertices(nn.tolist())
glow = np.unique(T[~solid]); 
bright = [furniture.data.polygons[i] for i in np.where(~solid)[0]]
# ---- lamps
groups = {g: [] for g in range(1, 7)}
for g, x, y, z, w, d, watts, up, spread in lamps:
    l = bpy.data.lights.new('l', 'AREA'); l.shape = 'RECTANGLE'; l.size, l.size_y = w, d; l.energy = watts; l.use_shadow = True
    if spread != 'front': l.spread = min(math.pi, spread)
    o = bpy.data.objects.new('l', l); o.location = (x, -z, y)
    if spread == 'front': o.rotation_euler = (math.pi / 2, 0, 0)
    elif up: o.rotation_euler = (math.pi, 0, 0)
    s.collection.objects.link(o); groups[g].append(o)
wo = bpy.data.worlds.new('w'); s.world = wo; wo.use_nodes = True; bg = wo.node_tree.nodes['Background']; bg.inputs[0].default_value = (1, 1, 1, 1)
def only(g, sky=0.):
    for k, os_ in groups.items():
        for o in os_: o.hide_render = k != g if g else False
    bg.inputs[1].default_value = sky
if preview:
    tint = {1: (.92, .97, 1), 2: (1, .72, .42), 3: (1, .8, .55), 4: (.93, 1, .97), 5: (.86, .94, 1), 6: (.5, .62, .8)}; gain = {1: 1.5, 2: .6, 3: 1.3, 4: 1.2, 5: .9, 6: .04}
    for g, os_ in groups.items():
        for o in os_: o.data.color = tint[g]; o.data.energy *= gain[g]
    bg.inputs[0].default_value = (.32, .4, .52, 1); bg.inputs[1].default_value = .09
    cam = bpy.data.cameras.new('c'); co = bpy.data.objects.new('c', cam); s.collection.objects.link(co); s.camera = co
    shots = {'all': ((-5, 14, 62), (-1.5, 7.6, -3), 24), 'ed': ((-3, 4.2, 20), (-2.4, 1.5, -3.4), 34), 'ward': ((-3.5, 15.5, 17), (-3.2, 13.0, -3.6), 36), 'theatre': ((-6, 10.4, 15), (-5.6, 9.1, -3.6), 34), 'ct': ((-1.5, -1.0, 17), (-1.0, -2.3, -3.6), 34), 'lab': ((-3, 7.4, 20), (-2.6, 5.6, -3.6), 34)}
    from mathutils import Vector
    c.use_denoising = True; s.render.resolution_x, s.render.resolution_y = 1500, 1000; s.view_settings.view_transform = 'AgX'
    names = [n for n in args if n in shots] or list(shots)
    for n in names:
        e, t, f = shots[n]; co.location = B(np.array(e, float)).tolist(); co.rotation_euler = (Vector(B(np.array(t, float)).tolist()) - co.location).to_track_quat('-Z', 'Y').to_euler(); cam.angle = math.radians(f); s.render.image_settings.file_format = 'JPEG'; s.render.filepath = f'{out}/view-{n}.jpg'; bpy.ops.render.render(write_still=True)
    sys.exit()
im = bpy.data.images.new('b', size, size, float_buffer=True); im.colorspace_settings.name = 'Non-Color'; t = mat_a.node_tree; n = t.nodes.new('ShaderNodeTexImage'); n.image = im; t.nodes.active = n
vl = furniture.data.color_attributes.new('bake', 'FLOAT_COLOR', 'POINT'); furniture.data.color_attributes.active_color = vl; furniture.data.attributes.active_color_name = 'bake'
flt = {'DIRECT', 'INDIRECT'}
def smooth(img):
    k = np.array([.06, .24, .4, .24, .06], np.float32); res = img.copy()
    for x, y, w, h, _ in rects:
        a = img[y:y + h, x:x + w]
        for ax in (0, 1):
            pad = [(2, 2) if i == ax else (0, 0) for i in range(3)]; b = np.pad(a, pad, 'edge'); a = sum(k[i] * np.take(b, range(i, i + a.shape[ax]), ax) for i in range(5))
        res[y:y + h, x:x + w] = a; res[y - 1, x:x + w] = a[0]; res[y + h if y + h < size else y + h - 1, x:x + w] = a[-1]; res[y - 1:y + h + 1, x - 1] = res[y - 1:y + h + 1, x]; res[y - 1:y + h + 1, min(x + w, size - 1)] = res[y - 1:y + h + 1, x + w - 1]
    return res
maps, dots = [], []
for g in range(1, 7):
    only(g, .55 if g == 6 else 0.)
    for ob, target in ((shell, 'IMAGE_TEXTURES'), (furniture, 'VERTEX_COLORS')):
        bpy.ops.object.select_all(action='DESELECT'); ob.select_set(True); bpy.context.view_layer.objects.active = ob; s.render.bake.target = target; s.render.bake.margin = 0
        c.samples = spp if target == 'IMAGE_TEXTURES' else spp * 2
        bpy.ops.object.bake(type='DIFFUSE', pass_filter=flt, use_clear=True, target=target, margin=0)
    q = np.empty(size * size * 4, np.float32); im.pixels.foreach_get(q); maps.append(smooth(q.reshape(size, size, 4)[::-1, :, :1].copy())[:, :, 0])
    d = np.empty(len(P) * 4, np.float32); furniture.data.color_attributes['bake'].data.foreach_get('color', d); dots.append(d.reshape(-1, 4)[:, 0].copy()); print('BAKED', g, maps[-1].mean(), np.quantile(maps[-1], [.5, .9, .99, .999]), np.quantile(dots[-1], [.5, .99]))
np.savez(f'{out}/raw.npz', maps=np.array(maps, np.float16), dots=np.array(dots, np.float16), V=V, C=C, UV=UV, TAG=np.array(TAG), P=P, N=N, PC=PC, E=E, T=T, F=np.array(F)); json.dump(layout, open(f'{out}/layout.json', 'w'))
