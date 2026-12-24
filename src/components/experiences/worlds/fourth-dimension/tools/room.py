"""Builds the room in Blender. Run: Blender -b --factory-startup -P room.py -- <step>; steps: look, bake.
Coordinates in this file are the page's own (x right, y up, z toward the viewer), in metres; P() turns them into Blender's."""
import bpy, bmesh, math, sys, os
from mathutils import Vector, Matrix
HOME=os.path.expanduser('~/sow/tmp/fd'); PH=HOME+'/ph'; OUT=HOME+'/out'
X0,X1,H,Z0,Z1=-3.4,3.7,2.95,-2.3,3.6
SUN=Vector((0.50,-0.135,-1.0)).normalized()      # the way sunlight travels
WINDOWS=[(-1.95,0.84),(0.0,0.84)]                 # centre x, half width; arched tops
WIN_LOW,WIN_SPRING=0.55,1.95
PAPER=dict(x=2.72,y=1.13,z=-1.93,w=0.96,h=0.64)
DESK=dict(x=2.72,z=-1.84,w=1.5,d=0.86,top=0.755)
SAFE=dict(x=0.62,y=0.09,z=-1.93,w=0.64,h=0.64,d=0.52)
P=lambda x,y,z:Vector((x,-z,y))
bpy.ops.wm.read_factory_settings(use_empty=True)
S=bpy.context.scene; S.render.engine='CYCLES'
try:
    pr=bpy.context.preferences.addons['cycles'].preferences; pr.compute_device_type='METAL'; pr.get_devices()
    for d in pr.devices: d.use=d.type=='METAL'
    S.cycles.device='GPU'
except Exception as e: print('cpu',e)
def coll(n):
    c=bpy.data.collections.new(n); S.collection.children.link(c); return c
SHELL,PROPS,SKIP=coll('shell'),coll('props'),coll('skip')
def mat(name,color,rough=.6,metal=0,tex=None,scale=1.0,rot=False,spec=.5):
    m=bpy.data.materials.new(name); m.use_nodes=True; n=m.node_tree.nodes; b=n['Principled BSDF']
    b.inputs['Base Color'].default_value=(*color,1); b.inputs['Roughness'].default_value=rough; b.inputs['Metallic'].default_value=metal; b.inputs['Specular IOR Level'].default_value=spec
    if tex:
        g=n.new('ShaderNodeNewGeometry'); mp=n.new('ShaderNodeMapping'); t=n.new('ShaderNodeTexImage'); t.image=bpy.data.images.load(tex,check_existing=True); t.projection='BOX'; t.projection_blend=.1
        mp.inputs['Scale'].default_value=(scale,)*3
        if rot: mp.inputs['Rotation'].default_value=(0,0,math.pi/2)
        mix=n.new('ShaderNodeMix'); mix.data_type='RGBA'; mix.blend_type='MULTIPLY'; mix.inputs[0].default_value=1; mix.inputs[7].default_value=(*color,1)
        l=m.node_tree.links; l.new(g.outputs['Position'],mp.inputs['Vector']); l.new(mp.outputs[0],t.inputs[0]); l.new(t.outputs[0],mix.inputs[6]); l.new(mix.outputs[2],b.inputs['Base Color'])
    return m
WALL=mat('wall',(.93,.89,.82),.9,0,PH+'/tex/beige_wall_001_Diffuse.jpg',1/3.0)
FLOOR=mat('floor',(1.05,.92,.80),.42,0,PH+'/tex/herringbone_parquet_Diffuse.jpg',1/2.6)
CEIL=mat('ceiling',(.78,.77,.74),.95)
WOOD=mat('walnut',(1.0,.86,.74),.42,0,PH+'/tex/wood_table_001_Diffuse.jpg' if os.path.exists(PH+'/tex/wood_table_001_Diffuse.jpg') else None,1/1.1)
TRIM=mat('trim',(.80,.76,.68),.55); BLACKWOOD=mat('blackwood',(.075,.045,.03),.35)
ENAMEL=mat('enamel',(.045,.115,.10),.32); BRASS=mat('brass',(.78,.53,.22),.28,1); STEEL=mat('steel',(.42,.44,.45),.35,1); VELVET=mat('velvet',(.36,.045,.04),.95); PAPERM=mat('paper',(.90,.86,.77),.9)
def obj(name,me,c,m=None):
    o=bpy.data.objects.new(name,me); c.objects.link(o)
    if m: me.materials.append(m)
    return o
def quad(name,pts,m,uv,c=SHELL):
    me=bpy.data.meshes.new(name); me.from_pydata([P(*p) for p in pts],[],[range(len(pts))]); u=me.uv_layers.new(name='bake')
    o=obj(name,me,c,m); o['rect']=uv; return o
def box(name,x,y,z,w,h,d,m,bev=.004,c=PROPS,seg=2):
    """Box with its middle at x, z and its bottom at y."""
    bm=bmesh.new(); bmesh.ops.create_cube(bm,size=1); bmesh.ops.scale(bm,vec=(w,d,h),verts=bm.verts)
    if bev: bmesh.ops.bevel(bm,geom=bm.edges[:],offset=bev,segments=seg,affect='EDGES',profile=.6)
    me=bpy.data.meshes.new(name); bm.to_mesh(me); bm.free(); o=obj(name,me,c,m); o.location=P(x,y+h/2,z); return o
def cyl(name,at,axis,r,l,m,seg=32,r2=None,c=PROPS,bev=0):
    bm=bmesh.new(); bmesh.ops.create_cone(bm,cap_ends=True,segments=seg,radius1=r,radius2=r if r2 is None else r2,depth=l)
    if bev: bmesh.ops.bevel(bm,geom=[e for e in bm.edges if len(e.link_faces)==2 and abs(e.link_faces[0].normal.dot(e.link_faces[1].normal))<.5],offset=bev,segments=2,affect='EDGES')
    me=bpy.data.meshes.new(name); bm.to_mesh(me); bm.free(); o=obj(name,me,c,m); o.location=P(*at); o.rotation_mode='QUATERNION'; o.rotation_quaternion=Vector((0,0,1)).rotation_difference(P(*axis).normalized()); return o
def torus(name,at,axis,R,r,m,c=PROPS):
    bpy.ops.mesh.primitive_torus_add(major_radius=R,minor_radius=r,major_segments=64,minor_segments=12,location=P(*at)); o=bpy.context.object
    for k in o.users_collection: k.objects.unlink(o)
    c.objects.link(o); o.name=name; o.data.materials.append(m); o.rotation_mode='QUATERNION'; o.rotation_quaternion=Vector((0,0,1)).rotation_difference(P(*axis).normalized()); return o
def smooth(o,a=35):
    for p in o.data.polygons: p.use_smooth=True
    with bpy.context.temp_override(object=o,active_object=o,selected_objects=[o],selected_editable_objects=[o]): bpy.ops.object.shade_smooth_by_angle(angle=math.radians(a))
def ring_plate(name,cx,cy,z,w,h,r,depth,m,c=PROPS):
    """A plate facing the viewer with a round hole in it."""
    bpy.ops.object.select_all(action='DESELECT'); o=box(name,cx,cy-h/2,z,w,h,depth,m,.006,c); k=cyl('cut',(cx,cy,z),(0,0,1),r,depth*3,m,72,c=SKIP)
    b=o.modifiers.new('b','BOOLEAN'); b.object=k; b.operation='DIFFERENCE'; b.solver='EXACT'; bake_mods(o); bpy.data.objects.remove(k); return o
def bake_mods(o):
    dg=bpy.context.evaluated_depsgraph_get(); me=bpy.data.meshes.new_from_object(o.evaluated_get(dg)); o.modifiers.clear(); o.data=me
# --- shell: every wall has its own rectangle of the light picture (pixels of 2048)
L,G=2048,4
R=lambda x,y,w,h:[(x+G)/L,(y+G)/L,(w-2*G)/L,(h-2*G)/L]
quad('back',[(X0,0,Z0),(X1,0,Z0),(X1,H,Z0),(X0,H,Z0)],WALL,R(0,0,2048,850))
quad('ground',[(X0,0,Z1),(X1,0,Z1),(X1,0,Z0),(X0,0,Z0)],FLOOR,R(0,850,1060,880))
quad('left',[(X0,0,Z1),(X0,0,Z0),(X0,H,Z0),(X0,H,Z1)],WALL,R(1060,850,520,260))
quad('right',[(X1,0,Z0),(X1,0,Z1),(X1,H,Z1),(X1,H,Z0)],WALL,R(1060,1110,520,260))
quad('ceiling',[(X0,H,Z0),(X1,H,Z0),(X1,H,Z1),(X0,H,Z1)],CEIL,R(1060,1370,433,360))
pp=PAPER; quad('sheet',[(pp['x']-pp['w']/2,pp['y']-pp['h']/2,pp['z']),(pp['x']+pp['w']/2,pp['y']-pp['h']/2,pp['z']),(pp['x']+pp['w']/2,pp['y']+pp['h']/2,pp['z']),(pp['x']-pp['w']/2,pp['y']+pp['h']/2,pp['z'])],PAPERM,R(1580,850,468,312))
def arch(cx,hw,grow=0):
    pts=[(cx-hw-grow,WIN_LOW-grow),(cx+hw+grow,WIN_LOW-grow)]
    for i in range(25): a=math.pi*i/24; pts.append((cx+(hw+grow)*math.cos(a),WIN_SPRING+(hw+grow)*math.sin(a)*.93))
    return pts
def front():
    bm=bmesh.new(); edges=[]
    for ring in [[(X0,0),(X1,0),(X1,H),(X0,H)]]+[arch(*w) for w in WINDOWS]:
        vs=[bm.verts.new(P(x,y,Z1)) for x,y in ring]; edges+=[bm.edges.new((vs[i],vs[(i+1)%len(vs)])) for i in range(len(vs))]
    bmesh.ops.triangle_fill(bm,use_beauty=True,use_dissolve=False,edges=edges)
    for f in list(bm.faces):
        c=f.calc_center_median()
        if any(abs(c.x-cx)<hw*.98 and WIN_LOW<c.z<WIN_SPRING+(math.sqrt(max(0,1-((c.x-cx)/hw)**2))*hw*.93) for cx,hw in WINDOWS): bm.faces.remove(f)
    for f in bm.faces:
        f.normal_update()
        if f.normal.y<0: f.normal_flip()
    me=bpy.data.meshes.new('front'); bm.to_mesh(me); bm.free(); me.uv_layers.new(name='bake'); o=obj('front',me,SHELL,WALL); o['rect']=R(1580,1162,468,208)
    # deep reveals of the openings
    for cx,hw in WINDOWS:
        a=arch(cx,hw); bm=bmesh.new(); r0=[bm.verts.new(P(x,y,Z1)) for x,y in a]; r1=[bm.verts.new(P(x,y,Z1+.16)) for x,y in a]
        for i in range(len(a)): j=(i+1)%len(a); bm.faces.new((r0[i],r0[j],r1[j],r1[i]))
        me=bpy.data.meshes.new('reveal'); bm.to_mesh(me); bm.free(); obj('reveal',me,PROPS,TRIM)
        zb=Z1+.10; t=.032
        for x in (cx-hw/3,cx+hw/3):
            top=WIN_SPRING+math.sqrt(1-((x-cx)/hw)**2)*hw*.93; box('bar',x,WIN_LOW,zb,t,top-WIN_LOW,.05,TRIM,0)
        for y in (1.02,1.49,1.96): box('bar',cx,y,zb,hw*2,t,.05,TRIM,0)
        for x in (cx-hw+.03,cx+hw-.03): box('bar',x,WIN_LOW,zb,.06,WIN_SPRING-WIN_LOW,.06,TRIM,0)
        box('bar',cx,WIN_LOW,zb,hw*2,.07,.06,TRIM,0)
front()
for w,x,z,ry in ((X1-X0,(X0+X1)/2,Z0+.009,0),):
    box('skirting',x,0,z,w,.12,.018,TRIM,.004)
box('skirtingL',X0+.009,0,(Z0+Z1)/2,.018,.12,Z1-Z0,TRIM,.004); box('skirtingR',X1-.009,0,(Z0+Z1)/2,.018,.12,Z1-Z0,TRIM,.004)
# --- desk
d=DESK; box('top',d['x'],d['top']-.035,d['z'],d['w'],.035,d['d'],WOOD,.006,seg=3)
box('apronF',d['x'],d['top']-.115,d['z']+d['d']/2-.07,d['w']-.2,.08,.022,WOOD); box('apronB',d['x'],d['top']-.115,d['z']-d['d']/2+.07,d['w']-.2,.08,.022,WOOD)
for sx in (-1,1):
    box('apronS',d['x']+sx*(d['w']/2-.09),d['top']-.115,d['z'],.022,.08,d['d']-.16,WOOD)
    for sz in (-1,1): smooth(cyl('leg',(d['x']+sx*(d['w']/2-.09),(d['top']-.035)/2,d['z']+sz*(d['d']/2-.08)),(0,1,0),.014,d['top']-.035,WOOD,20,.024))
# --- frame that holds the sheet
f=.026; x,y,z,w,h=pp['x'],pp['y'],pp['z'],pp['w'],pp['h']
box('fT',x,y+h/2,z,w+2*f,f,.034,BLACKWOOD,.005); box('fB',x,y-h/2-f,z,w+2*f,f,.034,BLACKWOOD,.005)
for s in (-1,1):
    box('fS',x+s*(w/2+f/2),y-h/2,z,f,h,.034,BLACKWOOD,.005); box('foot',x+s*(w/2-.03),d['top'],z,.05,y-h/2-f-d['top'],.034,BLACKWOOD,.005); box('foot2',x+s*(w/2-.03),d['top'],z,.055,.026,.22,BLACKWOOD,.007)
# --- safe
s=SAFE; x,y,z,w,h,dd=(s[k] for k in ('x','y','z','w','h','d')); t=.05; fz=z+dd/2
box('sb',x,y+t,z-dd/2+t/2,w-2*t,h-2*t,t,ENAMEL,0); box('sl',x-w/2+t/2,y,z,t,h,dd,ENAMEL,.012); box('sr',x+w/2-t/2,y,z,t,h,dd,ENAMEL,.012); box('st',x,y+h-t,z,w-2*t,t,dd,ENAMEL,.003); box('sbm',x,y,z,w-2*t,t,dd,ENAMEL,.003)
i=.004; box('vb',x,y+t,z-dd/2+t+i,w-2*t,h-2*t,.006,VELVET,0); box('vl',x-w/2+t+i,y+t,z,.006,h-2*t,dd-.03,VELVET,0); box('vr',x+w/2-t-i,y+t,z,.006,h-2*t,dd-.03,VELVET,0); box('vf',x,y+t,z,w-2*t,.006,dd-.03,VELVET,0); box('vt',x,y+h-t-.006,z,w-2*t,.006,dd-.03,VELVET,0)
HOLE=.215; cy=y+h/2; smooth(ring_plate('door',x,cy,fz+.012,w-.05,h-.05,HOLE,.045,ENAMEL)); smooth(torus('rim',(x,cy,fz+.036),(0,0,1),HOLE+.012,.017,BRASS))
for k in range(12): a=2*math.pi*(k+.5)/12; smooth(cyl('bolt',(x+math.cos(a)*(HOLE+.046),cy+math.sin(a)*(HOLE+.046),fz+.037),(0,0,1),.0085,.010,BRASS,12,.006))
for hy in (y+.13,y+h-.13): smooth(cyl('hinge',(x-w/2+.012,hy,fz+.03),(0,1,0),.013,.10,STEEL,16,bev=.003))
hx=x+w/2-.062; 
smooth(cyl('dial',(hx,cy+.205,fz+.045),(0,0,1),.030,.026,STEEL,40,bev=.003)); smooth(cyl('dialk',(hx,cy+.205,fz+.066),(0,0,1),.014,.022,BRASS,24,bev=.003))
smooth(cyl('hub',(hx,cy-.205,fz+.05),(0,0,1),.016,.045,BRASS,24,bev=.003))
for a in (.5,2.6,4.7): smooth(cyl('spoke',(hx+math.cos(a)*.021,cy-.205+math.sin(a)*.021,fz+.066),(math.cos(a),math.sin(a),0),.0055,.05,BRASS,14)); 
box('plinth',x,0,z,w+.14,.09,dd+.10,WOOD,.008)
# --- borrowed things (Poly Haven, CC0)
def bring(name,at,turn=0,scale=1.0,keep=1.0,only=None):
    before=set(bpy.data.objects); bpy.ops.import_scene.gltf(filepath=f'{PH}/{name}/{name}.gltf'); new=[o for o in bpy.data.objects if o not in before]
    ms=[o for o in new if o.type=='MESH' and (only is None or any(o.name.startswith(k) or k in o.name for k in only))]
    print(name,[o.name for o in new if o.type=='MESH'])
    M=Matrix.Translation(P(*at))@Matrix.Rotation(turn,4,'Z')@Matrix.Scale(scale,4)
    lo=min((o.matrix_world@Vector(c)).z for o in ms for c in o.bound_box); cxs=[(o.matrix_world@Vector(c)) for o in ms for c in o.bound_box]; mid=Vector(((min(v.x for v in cxs)+max(v.x for v in cxs))/2,(min(v.y for v in cxs)+max(v.y for v in cxs))/2,lo))
    for o in ms:
        w=o.matrix_world.copy(); o.parent=None; o.matrix_world=M@Matrix.Translation(-mid)@w
        for k in list(o.users_collection): k.objects.unlink(o)
        PROPS.objects.link(o)
        if keep<1: m=o.modifiers.new('d','DECIMATE'); m.ratio=keep; bake_mods(o)
    for o in new:
        if o not in ms: bpy.data.objects.remove(o)
    return ms
bring('mid_century_lounge_chair',(-1.78,0,-1.3),math.radians(38),1.0,.7)
bring('concrete_cat_statue',(.44,s['y']+s['h'],-1.98),math.radians(-28),.72,.24)
bring('potted_plant_04',(3.28,d['top'],-2.02),1.1,1.0,.55)
bring('ceramic_vase_01',(-2.95,0,-1.95),0,1.55)
bring('book_encyclopedia_set_01',(2.14,d['top'],-2.12),0,.72,.03)
if __name__=='__main__': exec(open(os.path.join(os.path.dirname(os.path.abspath(__file__)),'room_steps.py')).read())
