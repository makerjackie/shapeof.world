argv=sys.argv[sys.argv.index('--')+1:]; step=argv[0]
def sky(strength,color=(.36,.52,.80)):
    w=bpy.data.worlds.new('w'); S.world=w; w.use_nodes=True; b=w.node_tree.nodes['Background']; b.inputs[0].default_value=(*color,1); b.inputs[1].default_value=strength
def sun(strength,color=(1,.62,.32)):
    l=bpy.data.lights.new('sun','SUN'); l.energy=strength; l.color=color; l.angle=math.radians(.6); o=bpy.data.objects.new('sun',l); S.collection.objects.link(o)
    o.rotation_mode='QUATERNION'; o.rotation_quaternion=Vector((0,0,-1)).rotation_difference(P(*SUN)); return o
def camera(at,to,fov,shift=0):
    c=bpy.data.cameras.new('c'); o=bpy.data.objects.new('c',c); S.collection.objects.link(o); o.location=P(*at); o.rotation_mode='QUATERNION'; o.rotation_quaternion=(P(*to)-P(*at)).to_track_quat('-Z','Y'); c.sensor_fit='VERTICAL'; c.angle_y=math.radians(fov); c.shift_x=shift; S.camera=o
if step=='look':
    sky(1.0); sun(16); S.view_settings.view_transform='AgX'; S.view_settings.look='AgX - Medium High Contrast'; S.view_settings.exposure=.6
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=1,radius=.40,location=P(.42,1.52,-1.2)); m=mat('gem',(.9,.35,.2),.1); bpy.context.object.data.materials.append(m)
    S.cycles.samples=96; S.cycles.use_denoising=True; S.render.image_settings.file_format='JPEG'; S.render.image_settings.quality=88
    for n,at,to,fov,size,sh in (('wide',(.35,1.42,2.6),(.35,1.18,-2.3),43,(1280,800),-.17),('desk',(2.2,1.32,-.35),(2.72,1.06,-1.93),42,(1000,640),-.1),('safe',(.35,.75,-.35),(.62,.45,-1.7),42,(1000,640),-.1),('tall',(.62,1.3,2.6),(.72,1.1,-2.3),50,(420,860),0)):
        camera(at,to,fov,sh); S.render.resolution_x,S.render.resolution_y=size; S.render.filepath=f'{OUT}/look-{n}.jpg'; bpy.ops.render.render(write_still=True)
CANDLE=(2.72,1.13,-1.47)
def flat(name,color):
    m=bpy.data.materials.new(name); m.use_nodes=True; m.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value=(*color,1); return m
if step=='bake':
    import numpy as np, json
    spp=int(argv[1]); size=2048
    only=argv[2].split(',') if len(argv)>2 else None
    # roughness and metal of every corner, before metal is switched off for the light pictures
    for o in PROPS.objects:
        if o.data.users>1: o.data=o.data.copy()
        a=o.data.color_attributes.new('stuff','FLOAT_COLOR','CORNER'); vals=[]
        for p in o.data.polygons:
            m=o.data.materials[p.material_index] if len(o.data.materials) else None; b=m.node_tree.nodes.get('Principled BSDF') if m else None
            r=b.inputs['Roughness'].default_value if b and not b.inputs['Roughness'].is_linked else .55; me=b.inputs['Metallic'].default_value if b and not b.inputs['Metallic'].is_linked else 0
            vals+=[r,me,0,1]*p.loop_total
        a.data.foreach_set('color',vals)
    for m in bpy.data.materials:
        b=m.node_tree.nodes.get('Principled BSDF') if m.node_tree else None
        if b:
            for l in list(b.inputs['Metallic'].links): m.node_tree.links.remove(l)
            b.inputs['Metallic'].default_value=0
    def join(c,name):
        bpy.ops.object.select_all(action='DESELECT'); os_=list(c.objects)
        for o in os_: o.select_set(True)
        bpy.context.view_layer.objects.active=os_[0]; bpy.ops.object.make_single_user(object=True,obdata=True); bpy.ops.object.transform_apply(location=True,rotation=True,scale=True)
        if len(os_)>1: bpy.ops.object.join()
        o=bpy.context.view_layer.objects.active; o.name=name; return o
    # shell: each wall fills its rectangle
    for o in SHELL.objects:
        r=o['rect']; me=o.data; co=[v.co for v in me.vertices]; ax=[i for i in range(3) if max(c[i] for c in co)-min(c[i] for c in co)>1e-4]; lo=[min(c[i] for c in co) for i in ax]; hi=[max(c[i] for c in co) for i in ax]; u=me.uv_layers['bake']
        for l in me.loops:
            c=me.vertices[l.vertex_index].co; a=(c[ax[0]]-lo[0])/(hi[0]-lo[0]); b=(c[ax[1]]-lo[1])/(hi[1]-lo[1]); u.data[l.index].uv=(r[0]+a*r[2],r[1]+b*r[3])
    shell=join(SHELL,'shell')
    for o in PROPS.objects:
        names=[u.name for u in o.data.uv_layers]
        if names: o.data.uv_layers[0].name='own'; o.data.uv_layers.active=o.data.uv_layers[0]; o.data.uv_layers[0].active_render=True
        else: o.data.uv_layers.new(name='own')
        while len(o.data.uv_layers)>1: o.data.uv_layers.remove(o.data.uv_layers[-1])
        o.data.uv_layers.new(name='bake')
    # what is seen from close by gets a finer picture
    for o in list(PROPS.objects):
        fine=1.0
        if o.name.startswith(('bar','reveal','skirting')): fine=.45
        elif 'lounge' in o.name: fine=.6
        elif 'leg' in o.name or 'apron' in o.name: fine=.7
        o['fine']=fine
    for o in PROPS.objects:
        a=o.data.attributes.new('fine','FLOAT','FACE'); a.data.foreach_set('value',[o['fine']]*len(o.data.polygons))
    props=join(PROPS,'props')
    bpy.ops.object.select_all(action='DESELECT'); props.select_set(True); bpy.context.view_layer.objects.active=props
    me=props.data; me.uv_layers.active=me.uv_layers['bake']; me.uv_layers['own'].active_render=True
    # drop faces nobody can see: undersides standing on the floor and backs against the wall
    bm=bmesh.new(); bm.from_mesh(me); dead=[f for f in bm.faces if all(v.co.z<.0015 for v in f.verts) or all(v.co.y>-Z0-.0025 for v in f.verts)]; print('dropped',len(dead)); bmesh.ops.delete(bm,geom=dead,context='FACES'); bmesh.ops.triangulate(bm,faces=bm.faces[:]); bm.to_mesh(me); bm.free()
    bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.smart_project(angle_limit=math.radians(62),island_margin=0); bpy.ops.uv.select_all(action='SELECT'); bpy.ops.uv.average_islands_scale(); bpy.ops.object.mode_set(mode='OBJECT')
    uv=me.uv_layers['bake'].data; n=len(uv); arr=np.zeros(n*2,'f'); uv.foreach_get('uv',arr); arr=arr.reshape(-1,2); fine=np.zeros(len(me.polygons),'f'); me.attributes['fine'].data.foreach_get('value',fine); k=np.repeat(fine,3)[:,None]; arr=arr*k; uv.foreach_set('uv',arr.ravel())
    bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.select_all(action='SELECT'); bpy.ops.uv.pack_islands(rotate=True,margin_method='ADD',margin=.0011,shape_method='AABB'); bpy.ops.object.mode_set(mode='OBJECT')
    print('triangles',len(me.polygons))
    # meshes for the page
    for o in (shell,props):
        m=o.data; m.calc_loop_triangles(); L_=np.array([list(t.loops) for t in m.loop_triangles]).ravel(); vi=np.array([m.loops[i].vertex_index for i in L_]); co=np.array([v.co for v in m.vertices],'f')[vi]
        nm=np.zeros(len(m.loops)*3,'f'); m.corner_normals.foreach_get('vector',nm); nm=nm.reshape(-1,3)[L_]; u=np.zeros(len(m.loops)*2,'f'); m.uv_layers['bake'].data.foreach_get('uv',u); u=u.reshape(-1,2)[L_]
        st=np.tile([.8,0,0,1],(len(L_),1)).astype('f')
        if o is props: s_=np.zeros(len(m.loops)*4,'f'); m.color_attributes['stuff'].data.foreach_get('color',s_); st=s_.reshape(-1,4)[L_]
        else:
            names=[mt.name for mt in m.materials]; ids=np.repeat([m.polygons[t.polygon_index].material_index for t in m.loop_triangles],3); st[:,2]=[{'wall':0,'floor':1,'ceiling':2,'paper':3}[names[i].split('.')[0]] for i in ids]
        np.savez(f'{OUT}/mesh-{o.name}.npz',pos=np.stack([co[:,0],co[:,2],-co[:,1]],1),nor=np.stack([nm[:,0],nm[:,2],-nm[:,1]],1),uv=u,stuff=st[:,:3])
    S.cycles.samples=spp; S.cycles.use_denoising=False; S.cycles.max_bounces=8; S.cycles.diffuse_bounces=6; S.cycles.sample_clamp_indirect=4
    def shoot(tag,o,kind,parts,samples=None):
        im=bpy.data.images.new(tag,size,size,float_buffer=True,is_data=True)
        for s_ in o.material_slots:
            nt=s_.material.node_tree; t=nt.nodes.get('BAKE') or nt.nodes.new('ShaderNodeTexImage'); t.name='BAKE'; t.image=im; nt.nodes.active=t
        bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active=o; o.data.uv_layers.active=o.data.uv_layers['bake']
        S.cycles.samples=samples or spp; bpy.ops.object.bake(type=kind,pass_filter=parts,margin=6,use_clear=True); a=np.zeros(size*size*4,'f'); im.pixels.foreach_get(a); a=a.reshape(size,size,4)[::-1,:,:3].copy(); np.save(f'{OUT}/{tag}.npy',a.astype('f2')); print('baked',tag,a.mean()); bpy.data.images.remove(im)
    want=lambda t:only is None or t in only
    both=(shell,props)
    if want('albedo'): shoot('albedo-props',props,'DIFFUSE',{'COLOR'},8)
    if want('sky'):
        sky(1.0)
        for o in both: shoot(f'sky-{o.name}',o,'DIFFUSE',{'DIRECT','INDIRECT'})
    sky(0.0)
    if want('sun') or want('bounce'):
        l=sun(1.0,(1,1,1))
        for o in both:
            if want('sun'): shoot(f'sun-{o.name}',o,'DIFFUSE',{'DIRECT'},256)
            if want('bounce'): shoot(f'bounce-{o.name}',o,'DIFFUSE',{'INDIRECT'})
        bpy.data.objects.remove(l)
    if want('candle'):
        l=bpy.data.lights.new('candle','POINT'); l.energy=10; l.shadow_soft_size=.012; o_=bpy.data.objects.new('candle',l); S.collection.objects.link(o_); o_.location=P(*CANDLE)
        for o in both: shoot(f'candle-{o.name}',o,'DIFFUSE',{'DIRECT','INDIRECT'})
