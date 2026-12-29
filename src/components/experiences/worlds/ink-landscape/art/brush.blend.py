"""The writing brush that follows the hand, seen from above. Bamboo handle, horn collar, goat hair with ink in the tip.
Blender -b -P brush.blend.py -- out.png clean.png"""
import bpy, math, random, sys
from mathutils import Vector, Matrix
args = sys.argv[sys.argv.index('--') + 1:]; out = args[0]; clean = args[1] if len(args) > 1 else out.replace('.png', '-clean.png')
random.seed(4)
bpy.ops.wm.read_factory_settings(use_empty=True)
S = bpy.context.scene
S.render.engine = 'CYCLES'; S.cycles.samples = 128; S.cycles.use_denoising = True
try:
    p = bpy.context.preferences.addons['cycles'].preferences; p.compute_device_type = 'METAL'; p.get_devices()
    for d in p.devices: d.use = True
    S.cycles.device = 'GPU'
except Exception as e: print('cpu', e)
S.render.resolution_x = S.render.resolution_y = 1000; S.render.film_transparent = True
S.view_settings.view_transform = 'Standard'; S.render.image_settings.color_mode = 'RGBA'

def mat(name, build, rough=.5):
    m = bpy.data.materials.new(name); m.use_nodes = True; n = m.node_tree.nodes; l = m.node_tree.links; b = n['Principled BSDF']; b.inputs['Roughness'].default_value = rough; build(n, l, b); return m
def ramp(n, l, b, stops, scale=1.0):
    t = n.new('ShaderNodeTexCoord'); s = n.new('ShaderNodeSeparateXYZ'); l.new(t.outputs['Object'], s.inputs[0]); r = n.new('ShaderNodeValToRGB'); mul = n.new('ShaderNodeMath'); mul.operation = 'MULTIPLY'; mul.inputs[1].default_value = scale; l.new(s.outputs['Z'], mul.inputs[0]); l.new(mul.outputs[0], r.inputs[0])
    e = r.color_ramp.elements; e[0].position, e[0].color = stops[0]; e[1].position, e[1].color = stops[-1]
    for q, c in stops[1:-1]: x = e.new(q); x.color = c
    return r
def bamboo(n, l, b):
    r = ramp(n, l, b, [(0, (.50, .29, .105, 1)), (.35, (.60, .37, .15, 1)), (.36, (.30, .16, .06, 1)), (.375, (.62, .39, .16, 1)), (.72, (.66, .43, .19, 1)), (.73, (.30, .16, .06, 1)), (.745, (.60, .37, .15, 1)), (1, (.55, .33, .13, 1))], 1 / 26)
    t = n.new('ShaderNodeTexCoord'); mp = n.new('ShaderNodeMapping'); mp.inputs['Scale'].default_value = (9, 9, .25); no = n.new('ShaderNodeTexNoise'); no.inputs['Scale'].default_value = 2.2; l.new(t.outputs['Object'], mp.inputs[0]); l.new(mp.outputs[0], no.inputs['Vector'])
    mx = n.new('ShaderNodeMixRGB'); mx.blend_type = 'MULTIPLY'; mx.inputs[0].default_value = .55; l.new(r.outputs[0], mx.inputs[1]); l.new(no.outputs[0], mx.inputs[2]); l.new(mx.outputs[0], b.inputs['Base Color']); b.inputs['Coat Weight'].default_value = .35
def horn(n, l, b): b.inputs['Base Color'].default_value = (.022, .015, .011, 1)
def hair(n, l, b):
    r = ramp(n, l, b, [(0, (.012, .011, .012, 1)), (.42, (.016, .014, .014, 1)), (.60, (.12, .085, .055, 1)), (.78, (.52, .38, .24, 1)), (1, (.66, .52, .36, 1))], 1 / 5.4); l.new(r.outputs[0], b.inputs['Base Color'])
    # Ink makes the point glisten.
    g = ramp(n, l, b, [(0, (.16, .16, .16, 1)), (.5, (.25, .25, .25, 1)), (.8, (.7, .7, .7, 1)), (1, (.7, .7, .7, 1))], 1 / 5.4); l.new(g.outputs[0], b.inputs['Roughness'])
def cord(n, l, b): b.inputs['Base Color'].default_value = (.36, .035, .02, 1)
M = {k: mat(k, f, r) for k, f, r in [('bamboo', bamboo, .38), ('horn', horn, .25), ('hair', hair, .5), ('cord', cord, .8)]}

root = bpy.data.objects.new('brush', None); S.collection.objects.link(root)
def lathe(name, prof, material, seg=64):
    v, f = [], []
    for r, z in prof:
        for i in range(seg): a = i / seg * math.tau; v.append((r * math.cos(a), r * math.sin(a), z))
    for k in range(len(prof) - 1):
        for i in range(seg): j = (i + 1) % seg; f.append((k * seg + i, k * seg + j, (k + 1) * seg + j, (k + 1) * seg + i))
    f.append(tuple(range(seg))[::-1]); f.append(tuple(range((len(prof) - 1) * seg, len(prof) * seg)))
    me = bpy.data.meshes.new(name); me.from_pydata(v, [], f); me.update()
    for q in me.polygons: q.use_smooth = True
    o = bpy.data.objects.new(name, me); me.materials.append(material); S.collection.objects.link(o); o.parent = root; return o
R = lambda z: .52 - .006 * z
handle = [(.60, 0), (.62, .1)] + [(R(z) + (.035 if abs(z - 9.6) < .15 or abs(z - 19.2) < .15 else 0) - (.03 if abs(z - 9.85) < .1 or abs(z - 19.45) < .1 else 0), z) for z in [i * .25 for i in range(2, 104)]]
h = lathe('handle', handle, M['bamboo']); h.location.z = 6.3
lathe('collar', [(.56, 5.05), (.66, 5.15), (.68, 5.7), (.70, 6.2), (.66, 6.5), (.60, 6.55)], M['horn'])
lathe('cap', [(.36, 32.0), (.44, 32.1), (.44, 32.6), (.34, 32.9), (.16, 33.1), (.05, 33.2)], M['horn'])
# The belly of the brush, and hairs over it that gather to a bent point.
def belly(z):
    k = z / 5.2; return .60 * (k ** .62) * (1 + .20 * math.sin(math.pi * min(1, k * 1.05))) * (1 if k < .93 else 1 - (k - .93) * .9)
bend = lambda z: Vector((-.62 * max(0, 1 - z / 3.0) ** 2, .18 * max(0, 1 - z / 3.0) ** 2, 0))
core = lathe('core', [(max(.004, belly(z) * .93), z) for z in [i * .1 for i in range(0, 53)]], M['hair'])
for v in core.data.vertices: v.co += bend(v.co.z)
cu = bpy.data.curves.new('hairs', 'CURVE'); cu.dimensions = '3D'; cu.bevel_depth = .013; cu.bevel_resolution = 1; cu.materials.append(M['hair'])
for i in range(2600):
    a = random.random() * math.tau; tip = abs(random.gauss(0, .5)); depth = random.uniform(.93, 1.035); tw = random.gauss(0, .09); sp = cu.splines.new('POLY'); n = 16; sp.points.add(n - 1)
    for j in range(n):
        z = 5.2 - (5.2 - min(4, tip)) * j / (n - 1); r = belly(max(.02, z)) * depth + random.gauss(0, .003); b2 = bend(z); sp.points[j].co = (r * math.cos(a + tw * j / n) + b2.x, r * math.sin(a + tw * j / n) + b2.y, z, 1); sp.points[j].radius = 1 - .55 * j / (n - 1)
o = bpy.data.objects.new('hairs', cu); S.collection.objects.link(o); o.parent = root
loop = bpy.data.curves.new('cord', 'CURVE'); loop.dimensions = '3D'; loop.bevel_depth = .06; loop.materials.append(M['cord']); sp = loop.splines.new('BEZIER'); sp.bezier_points.add(3)
for q, c in zip(sp.bezier_points, [(0, 0, 33.1), (.75, .3, 34.7), (.1, .1, 35.9), (-.6, -.2, 34.6)]): q.co = c; q.handle_left_type = q.handle_right_type = 'AUTO'
sp.use_cyclic_u = True; o = bpy.data.objects.new('cord', loop); S.collection.objects.link(o); o.parent = root

el, az = math.radians(44), math.radians(52)
d = Vector((math.cos(el) * math.cos(az), math.cos(el) * math.sin(az), math.sin(el)))
root.rotation_mode = 'QUATERNION'; root.rotation_quaternion = d.to_track_quat('Z', 'Y'); root.location = (0, 0, .03)
bpy.ops.mesh.primitive_plane_add(size=200, location=(0, 0, 0)); bpy.context.object.is_shadow_catcher = True

def area(loc, size, power, color):
    L = bpy.data.lights.new('l', 'AREA'); L.size = size; L.energy = power; L.color = color; o = bpy.data.objects.new('l', L); S.collection.objects.link(o); o.location = loc; o.rotation_euler = (Vector((4, 6, 0)) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler()
area((-26, 26, 38), 13, 26000, (1, .965, .91)); area((30, -20, 40), 40, 7000, (.90, .95, 1))
w = bpy.data.worlds.new('w'); S.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (.93, .95, 1, 1); w.node_tree.nodes['Background'].inputs[1].default_value = .55
cam = bpy.data.cameras.new('c'); cam.type = 'ORTHO'; cam.ortho_scale = 27; o = bpy.data.objects.new('c', cam); S.collection.objects.link(o); o.location = (9.4, 10.6, 90); cam.clip_end = 300; S.camera = o
# Where the point touches, as a share of the picture: used by the page to put it under the finger.
px = (0 - (9.4 - 13.5)) / 27; py = 1 - (0 - (10.6 - 13.5)) / 27; print('TIP', round(px, 4), round(py, 4))
S.render.filepath = out; bpy.ops.render.render(write_still=True)

# The same brush, rinsed: wet hair without ink.
for node in M['hair'].node_tree.nodes:
    if node.type == 'VALTORGB' and node.color_ramp.elements[0].color[0] < .1:
        for e, c in zip(node.color_ramp.elements, [(.40, .31, .21, 1), (.44, .34, .23, 1), (.50, .39, .26, 1), (.60, .46, .31, 1), (.66, .52, .36, 1)]): e.color = c
S.render.filepath = clean; bpy.ops.render.render(write_still=True)
