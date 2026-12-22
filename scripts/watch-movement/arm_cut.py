"""Step 1 of the wrist (Blender's bpy): cut the left forearm and hand out of the CC0 body mesh.

  python -I arm_cut.py human_base_meshes_bundle.blend arm-raw.npz
"""
import sys, bpy, bmesh, numpy as np
bpy.ops.wm.open_mainfile(filepath=sys.argv[1], use_scripts=False)
o = bpy.data.objects['GEO-body_male_realistic']
for m in o.modifiers:
    if m.type == 'MULTIRES': m.levels = m.render_levels = 3
dg = bpy.context.evaluated_depsgraph_get(); dg.update()
me = bpy.data.meshes.new_from_object(o.evaluated_get(dg)); me.transform(o.matrix_world)
n = len(me.vertices); co = np.empty(n * 3); me.vertices.foreach_get('co', co); co = co.reshape(-1, 3)
mid = (co[:, 0].min() + co[:, 0].max()) / 2
bm = bmesh.new(); bm.from_mesh(me)
bmesh.ops.delete(bm, geom=[v for v in bm.verts if v.co.x < mid + .27 or v.co.z > 1.13 or v.co.z < .6], context='VERTS')
bmesh.ops.triangulate(bm, faces=bm.faces[:]); bm.to_mesh(me); bm.free()
n = len(me.vertices); co = np.empty(n * 3); me.vertices.foreach_get('co', co)
f = np.empty(len(me.polygons) * 3, np.int64); me.polygons.foreach_get('vertices', f)
np.savez_compressed(sys.argv[2], v=co.reshape(-1, 3) * 1000, f=f.reshape(-1, 3)); print(n, len(f) // 3)
