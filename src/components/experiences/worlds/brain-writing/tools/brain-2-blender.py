"""Blender: bakes how open to the sky each vertex is. blender -b --factory-startup -P brain-2-blender.py -- <work>/brain-full.npz <work>/ao.npy"""
import bpy, sys, numpy as np
src, out = sys.argv[sys.argv.index('--') + 1:]; d = np.load(src); v, f = d['v'].astype('f4'), d['f'].astype('i4')
bpy.ops.wm.read_factory_settings(use_empty=True); m = bpy.data.meshes.new('b'); m.vertices.add(len(v)); m.vertices.foreach_set('co', v.ravel()); m.loops.add(len(f) * 3); m.loops.foreach_set('vertex_index', f.ravel()); m.polygons.add(len(f)); m.polygons.foreach_set('loop_start', np.arange(len(f), dtype='i4') * 3); m.polygons.foreach_set('loop_total', np.full(len(f), 3, 'i4')); m.polygons.foreach_set('use_smooth', np.ones(len(f), bool)); m.update(calc_edges=True); m.validate()
o = bpy.data.objects.new('b', m); s = bpy.context.scene; s.collection.objects.link(o); bpy.context.view_layer.objects.active = o; o.select_set(True)
c = m.color_attributes.new('ao', 'FLOAT_COLOR', 'POINT'); m.color_attributes.active_color = c; m.materials.append(bpy.data.materials.new('m')); 
w = s.world = bpy.data.worlds.new('w'); w.light_settings.distance = 60; s.render.engine = 'CYCLES'; s.cycles.samples = 256
try:
    p = bpy.context.preferences.addons['cycles'].preferences; p.compute_device_type = 'METAL'; p.get_devices(); [setattr(x, 'use', True) for x in p.devices]; s.cycles.device = 'GPU'
except Exception as e: print('cpu', e)
s.render.bake.target = 'VERTEX_COLORS'; bpy.ops.object.bake(type='AO'); a = np.zeros(len(m.vertices) * 4, 'f4'); c.data.foreach_get('color', a); a = a.reshape(-1, 4)[:, 0]; print('AO', len(v), len(a), a.min(), a.mean(), a.max()); np.save(out, a)
