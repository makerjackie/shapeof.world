# blender -b -P bake.py -- out/ size samples kind : light that has gone through the flesh and come out again, without the wet shine
import bpy, sys, numpy as np; sys.path.insert(0, '.')
from cam import *; import scene
a = sys.argv[sys.argv.index('--') + 1:]; out, size, sam, kind = a[0], int(a[1]), int(a[2]), a[3]; bpy.ops.wm.read_factory_settings(use_empty=True); s = bpy.context.scene; U = np.load(out + '/uv.npz')
o = scene.heart(s, out, U, fade=False); scene.light(s); gpu(s); s.cycles.samples = sam; s.cycles.use_denoising = False; s.cycles.max_bounces = 6; s.cycles.use_adaptive_sampling = False
im = bpy.data.images.new('b', size, size, float_buffer=True); im.colorspace_settings.name = 'Non-Color'; t = o.data.materials[0].node_tree; n = t.nodes.new('ShaderNodeTexImage'); n.image = im; t.nodes.active = n; bpy.context.view_layer.objects.active = o; o.select_set(True)
if kind == 'ao': s.world.light_settings.distance = 45; bpy.ops.object.bake(type='AO', margin=8)
else: bpy.ops.object.bake(type='COMBINED', pass_filter={'DIRECT', 'INDIRECT', 'DIFFUSE'}, margin=16)
p = np.empty(size * size * 4, np.float32); im.pixels.foreach_get(p); p = p.reshape(size, size, 4)[::-1, :, :3]; np.save(f'{out}/{kind}.npy', p.astype(np.float16)); print('BAKED', kind, p.mean((0, 1)), np.quantile(p, [.5, .99, .9999]))
