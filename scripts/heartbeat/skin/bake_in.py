# blender -b -P bake_in.py -- out/ size samples rooms|outlet : light inside the opened heart. The cut also slides and the walls move through it, so each place is lit as when the cut lies just above it.
import bpy, sys, os, numpy as np; sys.path.insert(0, '.')
from cam import *; import scene
a = sys.argv[sys.argv.index('--') + 1:]; out, size, sam, name = a[0], int(a[1]), int(a[2]), a[3]; U = np.load(out + '/in/uv.npz'); STEPS = dict(rooms=(-15, 6, 32), outlet=(3, 20, 44))[name]
P = np.zeros((4096, 4096, 3), np.float32); hit = np.unpackbits(np.load(out + '/in/hit.npy')).astype(bool).reshape(4096, 4096); P[hit] = np.load(out + '/in/P.npy'); k = 4096 // size; P = P[::k, ::k]; hit = hit[::k, ::k]; n = np.array(scene.CUTS[name][0]); n /= np.linalg.norm(n); st = lambda x, a, b: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1)); total = None
for i, w in enumerate(STEPS):
    bpy.ops.wm.read_factory_settings(use_empty=True); s = bpy.context.scene; o = scene.heart(s, out + '/in', U, fade=False); m = o.data.materials[0]; scene.trim(m, name, w); u = scene.heart(s, out, np.load(out + '/uv.npz'), fade=False); scene.trim(u.data.materials[0], name, w); scene.block(s, out, name, w); scene.light(s, name); gpu(s); s.cycles.samples = sam; s.cycles.use_denoising = False; s.cycles.max_bounces = 7; s.cycles.use_adaptive_sampling = False
    im = bpy.data.images.new('b', size, size, float_buffer=True); im.colorspace_settings.name = 'Non-Color'; t = m.node_tree; q = t.nodes.new('ShaderNodeTexImage'); q.image = im; t.nodes.active = q; bpy.ops.object.select_all(action='DESELECT'); bpy.context.view_layer.objects.active = o; o.select_set(True); bpy.ops.object.bake(type='COMBINED', pass_filter={'DIRECT', 'INDIRECT', 'DIFFUSE'}, margin=0)
    p = np.empty(size * size * 4, np.float32); im.pixels.foreach_get(p); p = p.reshape(size, size, 4)[::-1, :, :3]; bend = scene.CUTS[name][2]; over = P @ n - w - max(0, bend - max(0, w - STEPS[0])) * st(P[..., 1], 14, 56); keep = st(over, -1, -5)[..., None]; print('BAKED', name, w, p[hit].mean(0), flush=True)
    total = p * 1. if total is None else total; left = np.ones_like(keep) if i == 0 else left; acc = p * left * keep if i == 0 else acc + p * left * keep; left = left * (1 - keep)
acc = acc / np.maximum(1 - left, .02); hit &= left[..., 0] < .9
from ctypes import *  # no scipy in Blender: fill the gaps by growing outwards
for _ in range(24):
    if hit.all(): break
    s_ = np.zeros_like(acc); c = np.zeros(hit.shape + (1,), np.float32)
    for d in ((0, 1), (0, -1), (1, 0), (-1, 0), (1, 1), (-1, -1), (1, -1), (-1, 1)): h = np.roll(hit, d, (0, 1)); s_ += np.roll(acc, d, (0, 1)) * h[..., None]; c += h[..., None]
    new = ~hit & (c[..., 0] > 0); acc[new] = (s_ / np.maximum(c, 1))[new]; hit = hit | new
np.save(f'{out}/in/lit-{name}.npy', acc.astype(np.float16)); print('DONE', name, np.quantile(acc, [.5, .9, .99]))
