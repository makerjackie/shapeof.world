import bpy, numpy as np
from cam import *
CUTS = dict(rooms=((.15, .87, .47), -15, 0), outlet=((.06, .4, .915), 3, 17.2))
def trim(m, name, w):
    """Takes away what lies beyond the cut, bent forward along the aorta as on the page."""
    n, w0, bend = CUTS[name]; t = m.node_tree; N, K = t.nodes, t.links; g = N.new('ShaderNodeNewGeometry'); d = N.new('ShaderNodeVectorMath'); d.operation = 'DOT_PRODUCT'; d.inputs[1].default_value = Vector(n).normalized(); K.new(g.outputs['Position'], d.inputs[0])
    xyz = N.new('ShaderNodeSeparateXYZ'); K.new(g.outputs['Position'], xyz.inputs[0]); r = N.new('ShaderNodeMapRange'); r.interpolation_type = 'SMOOTHSTEP'; r.inputs[1].default_value = 14; r.inputs[2].default_value = 56; r.inputs[3].default_value = w; r.inputs[4].default_value = w + max(0, bend - max(0, w - w0)); K.new(xyz.outputs[1], r.inputs[0])
    gt = N.new('ShaderNodeMath'); gt.operation = 'GREATER_THAN'; K.new(d.outputs['Value'], gt.inputs[0]); K.new(r.outputs[0], gt.inputs[1]); o = N['Material Output']; old = o.inputs[0].links[0].from_socket; mx = N.new('ShaderNodeMixShader'); tr = N.new('ShaderNodeBsdfTransparent'); K.new(gt.outputs[0], mx.inputs[0]); K.new(old, mx.inputs[1]); K.new(tr.outputs[0], mx.inputs[2]); K.new(mx.outputs[0], o.inputs[0])
def block(s, out, name, w):
    """The solid wall between the two skins, flat and dark red, up to the cut."""
    Z = np.load(f'{out}/in/solid.npz'); me = bpy.data.meshes.new('block'); me.from_pydata(Z['V'].tolist(), [], Z['T'].tolist()); o = bpy.data.objects.new('block', me); s.collection.objects.link(o); m = bpy.data.materials.new('block'); m.use_nodes = True; m.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (.22, .05, .04, 1); m.node_tree.nodes['Principled BSDF'].inputs['Roughness'].default_value = 1; me.materials.append(m); trim(m, name, w - .4); return o
def heart(s, out, U, fade=True):
    V, T, uv = U['V'], U['T'], U['uv']; me = bpy.data.meshes.new('heart'); me.from_pydata(V.tolist(), [], T.tolist()); l = me.uv_layers.new(name='uv'); t = uv[T.reshape(-1)].copy(); t[:, 1] = 1 - t[:, 1]; l.data.foreach_set('uv', t.astype(np.float32).reshape(-1)); me.update(); me.polygons.foreach_set('use_smooth', np.ones(len(T), bool)); me.normals_split_custom_set_from_vertices(U['N'].tolist())
    o = bpy.data.objects.new('heart', me); s.collection.objects.link(o); m = bpy.data.materials.new('skin'); m.use_nodes = True; t = m.node_tree; N, K = t.nodes, t.links; b = N['Principled BSDF']; me.materials.append(m)
    def image(f, raw):
        q = N.new('ShaderNodeTexImage'); q.image = bpy.data.images.load(bpy.path.abspath(out + '/' + f) if out.startswith('/') else __import__('os').path.abspath(out + '/' + f)); q.image.colorspace_settings.name = 'Non-Color' if raw else 'sRGB'; q.interpolation = 'Cubic'; return q
    c, r, n = image('colour.png', False), image('rough.png', True), image('normal.png', True); K.new(c.outputs[0], b.inputs['Base Color']); sp = N.new('ShaderNodeSeparateColor'); K.new(r.outputs[0], sp.inputs[0]); K.new(sp.outputs[0], b.inputs['Roughness'])
    # the picture's rows run downwards, so green is turned round
    f = N.new('ShaderNodeSeparateColor'); K.new(n.outputs[0], f.inputs[0]); inv = N.new('ShaderNodeMath'); inv.operation = 'SUBTRACT'; inv.inputs[0].default_value = 1; K.new(f.outputs[1], inv.inputs[1]); g = N.new('ShaderNodeCombineColor'); K.new(f.outputs[0], g.inputs[0]); K.new(inv.outputs[0], g.inputs[1]); K.new(f.outputs[2], g.inputs[2]); nm = N.new('ShaderNodeNormalMap'); K.new(g.outputs[0], nm.inputs['Color']); nm.inputs['Strength'].default_value = 1.; K.new(nm.outputs[0], b.inputs['Normal'])
    b.inputs['Subsurface Weight'].default_value = 1.; b.inputs['Subsurface Radius'].default_value = (1., .28, .13); mr = N.new('ShaderNodeMapRange'); K.new(sp.outputs[1], mr.inputs[0]); mr.inputs[3].default_value = 1.0; mr.inputs[4].default_value = 3.2; K.new(mr.outputs[0], b.inputs['Subsurface Scale'])
    b.inputs['Coat Weight'].default_value = .8; b.inputs['Coat Roughness'].default_value = .09; b.inputs['Coat IOR'].default_value = 1.38; K.new(nm.outputs[0], b.inputs['Coat Normal']); b.inputs['Specular IOR Level'].default_value = .4
    if not fade: return o
    # the great vessels run off into the dark
    g = N.new('ShaderNodeNewGeometry'); xyz = N.new('ShaderNodeSeparateXYZ'); K.new(g.outputs['Position'], xyz.inputs[0])
    def ramp(sock, a, b): q = N.new('ShaderNodeMapRange'); q.interpolation_type = 'SMOOTHSTEP'; K.new(sock, q.inputs[0]); q.inputs[1].default_value = a; q.inputs[2].default_value = b; return q.outputs[0]
    def math(op, a, b): q = N.new('ShaderNodeMath'); q.operation = op; [K.new(x, q.inputs[i]) if hasattr(x, 'links') else setattr(q.inputs[i], 'default_value', x) for i, x in enumerate((a, b))]; return q.outputs[0]
    top = ramp(xyz.outputs[1], 42, 78); low = math('MULTIPLY', ramp(xyz.outputs[1], -46, -62), ramp(xyz.outputs[0], -8, -20)); side = math('MULTIPLY', ramp(xyz.outputs[0], -46, -64), ramp(xyz.outputs[2], 0, -8)); fade = math('MAXIMUM', math('MAXIMUM', top, low), side)
    mix = N.new('ShaderNodeMixShader'); dark = N.new('ShaderNodeEmission'); dark.inputs[1].default_value = 0; K.new(fade, mix.inputs[0]); K.new(b.outputs[0], mix.inputs[1]); K.new(dark.outputs[0], mix.inputs[2]); K.new(mix.outputs[0], N['Material Output'].inputs[0])
    return o
def light(s, cut=None):
    """A dark operating room: one lamp of several bright windows high on the left, a cool strip behind on the right, a faint warm floor."""
    x0, y0, z0 = -190, 270, 300
    for i in range(3):
        for j in range(2): lamp(s, (x0 + i * 62 - 40, y0 + j * 55 - 20, z0 - i * 14 + j * 10), 4.6e5, 24, (1., .93, .84), at=(0, 5, 0), shape='DISK')
    lamp(s, (270, 110, -250), 3.6e5, 14, (1., .92, .84), size_y=130); lamp(s, (-270, -40, -190), 1.7e5, 24, (1., .78, .62), size_y=160); lamp(s, (30, -200, 300), 2.8e5, 220, (1., .70, .56))
    if cut: lamp(s, (70, 300, 250), 1.5e6, 190, (1., .93, .86))   # a broad soft lamp that reaches down into the opened rooms
    w = bpy.data.worlds.new('w'); s.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (.006, .005, .006, 1)
VIEW = dict(front=((-.02, .10, 1), (6, 4, 0), 470, 85), macro=((-.05, .12, 1), (6, 6, 20), 420, 100), side=((1, .15, .35), (0, 0, 0), 640, 90))
def camera(s, view):
    d, at, r, lens = VIEW[view]; c = bpy.data.cameras.new('c'); co = bpy.data.objects.new('c', c); s.collection.objects.link(co); s.camera = co; c.lens = lens; c.clip_end = 5000; aim(co, Vector(d).normalized() * r + Vector(at), at)
