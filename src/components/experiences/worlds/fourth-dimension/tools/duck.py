"""The toy duck: fewer triangles, standing on zero, facing right. Blender -b -P duck.py"""
import bpy, math, os, numpy as np
from mathutils import Matrix, Vector
H=os.path.expanduser('~/sow/tmp/fd'); bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.import_scene.gltf(filepath=H+'/ph/rubber_duck_toy/rubber_duck_toy.gltf')
ms=[o for o in bpy.data.objects if o.type=='MESH']; print([o.name for o in ms],[i.name for i in bpy.data.images],[i.filepath for i in bpy.data.images])
bpy.ops.object.select_all(action='DESELECT'); [o.select_set(True) for o in ms]; bpy.context.view_layer.objects.active=ms[0]
if len(ms)>1: bpy.ops.object.join()
o=bpy.context.view_layer.objects.active; m=o.modifiers.new('d','DECIMATE'); m.ratio=.42; dg=bpy.context.evaluated_depsgraph_get(); me=bpy.data.meshes.new_from_object(o.evaluated_get(dg)); me.transform(o.matrix_world); me.calc_loop_triangles()
co=np.array([v.co for v in me.vertices]); print('size',co.min(0),co.max(0),len(me.loop_triangles))
L=np.array([list(t.loops) for t in me.loop_triangles]).ravel(); vi=np.array([me.loops[i].vertex_index for i in L]); nm=np.zeros(len(me.loops)*3,'f'); me.corner_normals.foreach_get('vector',nm); nm=nm.reshape(-1,3)[L]; u=np.zeros(len(me.loops)*2,'f'); me.uv_layers[0].data.foreach_get('uv',u); u=u.reshape(-1,2)[L]
p=co[vi]; 
# blender (x,y,z) -> page (x,z,-y); the model looks along page +z, turn it to look along +x
P=np.stack([p[:,0],p[:,2],-p[:,1]],1); N=np.stack([nm[:,0],nm[:,2],-nm[:,1]],1)
a=math.radians(float(os.environ.get('TURN','90'))); R=np.array([[math.cos(a),0,math.sin(a)],[0,1,0],[-math.sin(a),0,math.cos(a)]]); P=P@R.T; N=N@R.T
lo,hi=P.min(0),P.max(0); s=.165/(hi[1]-lo[1]); P=(P-(lo+hi)/2)*s; print('page size',(hi-lo)*s)
st=np.tile([.3,0,0],(len(P),1)); np.concatenate([P,N,u,st],1).astype('<f4').tofile(H+'/out/mesh-duck.f32')
