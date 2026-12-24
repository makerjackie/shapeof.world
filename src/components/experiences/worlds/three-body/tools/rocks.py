"""Thins the scanned rocks (Poly Haven, CC0) to a few thousand triangles. blender -b --factory-startup -P rocks.py -- docs out"""
import bpy, sys, numpy as np, os
here, out = sys.argv[sys.argv.index('--') + 1:]
for name, many in (('moon_rock_05', 2600), ('namaqualand_boulder_04', 1500), ('namaqualand_boulder_05', 1100), ('boulder_01', 1300), ('moon_rock_03', 700)):
    bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.import_scene.gltf(filepath=f'{here}/{name}/{name}.gltf')
    obs = [o for o in bpy.data.objects if o.type == 'MESH']; bpy.ops.object.select_all(action='DESELECT')
    for o in obs: o.select_set(True)
    bpy.context.view_layer.objects.active = obs[0]
    if len(obs) > 1: bpy.ops.object.join()
    o = bpy.context.view_layer.objects.active; bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    w = o.modifiers.new('w', 'WELD'); w.merge_threshold = 1e-4; bpy.ops.object.modifier_apply(modifier='w')
    high = o.copy(); high.data = o.data.copy(); bpy.context.collection.objects.link(high)
    m = o.modifiers.new('d', 'DECIMATE'); m.ratio = many / sum(len(p.vertices) - 2 for p in o.data.polygons); bpy.ops.object.modifier_apply(modifier='d')
    t = o.modifiers.new('t', 'TRIANGULATE'); bpy.ops.object.modifier_apply(modifier='t')
    me = o.data; pos = np.empty(len(me.vertices) * 3, 'f4'); me.vertices.foreach_get('co', pos); pos = pos.reshape(-1, 3)
    # Normals of the full scan, taken at the nearest place on it and averaged a little.
    nor = np.array([(lambda r: r[2])(high.closest_point_on_mesh(p)) for p in pos]) * .6; own = np.empty_like(pos).ravel(); me.vertices.foreach_get('normal', own); nor = nor + own.reshape(-1, 3) * .4; nor /= np.linalg.norm(nor, axis=1)[:, None]
    tri = np.array([p.vertices[:] for p in me.polygons]); turn = lambda a: np.stack([a[:, 0], a[:, 2], -a[:, 1]], 1)
    pos = turn(pos); size = np.ptp(pos, 0); pos -= [(pos[:, 0].max() + pos[:, 0].min()) / 2, pos[:, 1].min(), (pos[:, 2].max() + pos[:, 2].min()) / 2]; pos /= size.max()
    np.savez(f'{out}/{name}.npz', pos=pos, nor=turn(nor), mat=np.zeros(len(pos), int), tri=tri); print('ROCK', name, len(pos), len(tri), size)
