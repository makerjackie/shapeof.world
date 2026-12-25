"""Small helpers for building scenes in Blender 5.2 from scripts."""
import bpy, math, numpy as np
from mathutils import Vector, Matrix, Euler
def clean():
    bpy.ops.wm.read_factory_settings(use_empty=True)
def mesh(name, v, f, mat=None, smooth=True, attrs=None, uv=None, link=True, coll=None):
    v = np.asarray(v, np.float32); f = np.asarray(f, np.int32); m = bpy.data.meshes.new(name); k = f.shape[1]
    m.vertices.add(len(v)); m.vertices.foreach_set('co', v.ravel()); m.loops.add(f.size); m.loops.foreach_set('vertex_index', f.ravel()); m.polygons.add(len(f)); m.polygons.foreach_set('loop_start', np.arange(0, f.size, k, dtype=np.int32))
    m.update(calc_edges=True); m.validate()
    m.polygons.foreach_set('use_smooth', np.full(len(m.polygons), smooth, bool))
    for n, a in (attrs or {}).items():
        a = np.asarray(a, np.float32); t = 'FLOAT' if a.ndim == 1 else 'FLOAT_COLOR'
        if t == 'FLOAT_COLOR' and a.shape[1] == 3: a = np.c_[a, np.ones(len(a), np.float32)]
        at = m.attributes.new(n, t, 'POINT'); at.data.foreach_set('value' if t == 'FLOAT' else 'color', a.ravel())
    o = bpy.data.objects.new(name, m)
    if mat: m.materials.append(mat)
    if link: (coll or bpy.context.scene.collection).objects.link(o)
    return o
def grid_faces(nu, nv, wrap_u=False):
    i = np.arange(nu if wrap_u else nu - 1); j = np.arange(nv - 1); I, J = np.meshgrid(i, j, indexing='ij'); a = I * nv + J; b = ((I + 1) % nu) * nv + J
    return np.stack([a, b, b + 1, a + 1], -1).reshape(-1, 4)
def tube(path, rad, n=10):
    """A round tube along a path; the radius may change."""
    p = np.asarray(path, float); r = np.broadcast_to(rad, len(p)); t = np.gradient(p, axis=0); t /= np.linalg.norm(t, axis=1)[:, None] + 1e-9; up = np.array([0, 0, 1.]) if abs(t[0, 2]) < .9 else np.array([1., 0, 0]); u = np.cross(t, up); u /= np.linalg.norm(u, axis=1)[:, None] + 1e-9; w = np.cross(t, u); a = np.linspace(0, 2 * np.pi, n, endpoint=False)
    v = p[:, None] + r[:, None, None] * (np.cos(a)[None, :, None] * u[:, None] + np.sin(a)[None, :, None] * w[:, None])
    f = grid_faces(len(p), n + 0); f = f.reshape(len(p) - 1, n - 1, 4); last = np.stack([np.arange(len(p) - 1) * n + n - 1, (np.arange(len(p) - 1) + 1) * n + n - 1, (np.arange(len(p) - 1) + 1) * n, np.arange(len(p) - 1) * n], -1)
    return v.reshape(-1, 3), np.concatenate([f.reshape(-1, 4), last])
def ball(n=24, m=16):
    u = np.linspace(0, 2 * np.pi, n, endpoint=False); w = np.linspace(0, np.pi, m); U, W = np.meshgrid(u, w, indexing='ij'); return np.stack([np.cos(U) * np.sin(W), np.sin(U) * np.sin(W), np.cos(W)], -1).reshape(-1, 3), grid_faces(n, m, True)
def join(parts):
    v, f, k = [], [], 0
    for a, b in parts: v.append(a); f.append(np.asarray(b) + k); k += len(a)
    return np.concatenate(v), np.concatenate(f)
class Mat:
    """Nodes with less typing: m.n('ShaderNodeMath', op='ADD', i=[a, b]) returns a node; pass nodes or sockets as inputs."""
    def __init__(s, name):
        s.m = bpy.data.materials.new(name); s.m.use_nodes = True; s.t = s.m.node_tree; s.t.nodes.clear(); s.out = s.t.nodes.new('ShaderNodeOutputMaterial')
    def n(s, kind, i=None, **k):
        x = s.t.nodes.new('ShaderNode' + kind)
        for a, b in k.items(): setattr(x, a, b)
        for q, val in (i.items() if isinstance(i, dict) else enumerate(i or [])):
            if val is None: continue
            s.to(val, x.inputs[q])
        return x
    def to(s, val, sock):
        if isinstance(val, bpy.types.Node): val = next(o for o in val.outputs if o.enabled)
        if isinstance(val, bpy.types.NodeSocket): s.t.links.new(val, sock)
        else:
            if sock.type == 'RGBA' and hasattr(val, '__len__') and len(val) == 3: val = (*val, 1)
            sock.default_value = val
    def math(s, op, *i, clamp=False): return s.n('Math', list(i), operation=op, use_clamp=clamp)
    def mix(s, f, a, b, mode='MIX'):
        x = s.t.nodes.new('ShaderNodeMix'); x.data_type = 'RGBA'; x.blend_type = mode; s.to(f, x.inputs[0]); s.to(a, x.inputs[6]); s.to(b, x.inputs[7]); return x.outputs[2]
    def ramp(s, f, *stops):
        x = s.n('ValToRGB', [f]); e = x.color_ramp.elements
        while len(e) < len(stops): e.new(.5)
        for q, (p, c) in zip(e, stops): q.position = p; q.color = (*c, 1) if hasattr(c, '__len__') else (c, c, c, 1)
        return x.outputs[0]
    def range(s, f, a, b, c=0., d=1.): return s.n('MapRange', [f, a, b, c, d]).outputs[0]
    def noise(s, vec, scale, detail=4, rough=.55): return s.n('TexNoise', {'Vector': vec, 'Scale': scale, 'Detail': detail, 'Roughness': rough}).outputs[0]
    def attr(s, name, kind='GEOMETRY'): return s.n('Attribute', attribute_name=name, attribute_type=kind)
    def bump(s, h, strength=.3, dist=.01, normal=None): return s.n('Bump', {'Height': h, 'Strength': strength, 'Distance': dist, 'Normal': normal})
    def principled(s, **k):
        x = s.t.nodes.new('ShaderNodeBsdfPrincipled')
        for a, b in k.items(): s.to(b, x.inputs[a.replace('_', ' ')])
        return x
    def done(s, shader): s.to(shader, s.out.inputs[0]); return s.m
def scatter(name, coll, pos, rot, size, idx):
    """One object of the collection on each point."""
    n = len(pos); m = bpy.data.meshes.new(name); m.vertices.add(n); m.vertices.foreach_set('co', np.asarray(pos, np.float32).ravel())
    s = np.asarray(size, np.float32); s = np.repeat(s[:, None], 3, 1) if s.ndim == 1 else s
    for nm, a in (('rot', rot), ('siz', s)): q = m.attributes.new(nm, 'FLOAT_VECTOR', 'POINT'); q.data.foreach_set('vector', np.asarray(a, np.float32).ravel())
    q = m.attributes.new('idx', 'INT', 'POINT'); q.data.foreach_set('value', np.asarray(idx, np.int32)); o = bpy.data.objects.new(name, m); bpy.context.scene.collection.objects.link(o)
    g = bpy.data.node_groups.new(name, 'GeometryNodeTree'); g.interface.new_socket('Geometry', in_out='INPUT', socket_type='NodeSocketGeometry'); g.interface.new_socket('Geometry', in_out='OUTPUT', socket_type='NodeSocketGeometry')
    N = g.nodes; a, z = N.new('NodeGroupInput'), N.new('NodeGroupOutput'); ip = N.new('GeometryNodeInstanceOnPoints'); ci = N.new('GeometryNodeCollectionInfo'); ci.inputs['Collection'].default_value = coll; ci.inputs['Separate Children'].default_value = True; ci.inputs['Reset Children'].default_value = True
    def named(nm, t): x = N.new('GeometryNodeInputNamedAttribute'); x.data_type = t; x.inputs[0].default_value = nm; return next(o for o in x.outputs if o.enabled and o.name == 'Attribute')
    e = N.new('FunctionNodeEulerToRotation'); L = g.links.new; L(named('rot', 'FLOAT_VECTOR'), e.inputs[0]); L(a.outputs[0], ip.inputs['Points']); L(ci.outputs[0], ip.inputs['Instance']); ip.inputs['Pick Instance'].default_value = True; L(named('idx', 'INT'), ip.inputs['Instance Index']); L(e.outputs[0], ip.inputs['Rotation']); L(named('siz', 'FLOAT_VECTOR'), ip.inputs['Scale']); L(ip.outputs[0], z.inputs[0])
    o.modifiers.new('g', 'NODES').node_group = g; return o
def hidden(name):
    c = bpy.data.collections.new(name); return c
def image(name, a, color=False):
    a = np.asarray(a, np.float32); h, w = a.shape[:2]; a = a[::-1]; a = np.repeat(a[..., None], 3, 2) if a.ndim == 2 else a; i = bpy.data.images.new(name, w, h, float_buffer=True, alpha=False); i.colorspace_settings.name = 'sRGB' if color else 'Non-Color'; i.pixels.foreach_set(np.concatenate([a, np.ones((h, w, 1), np.float32)], 2).ravel()); i.update(); i.pack() if False else None; return i
def setup(samples, engine_gpu=True, view='Khronos PBR Neutral', exposure=0., look=None):
    s = bpy.context.scene; s.render.engine = 'CYCLES'; c = s.cycles; c.samples = samples; c.use_denoising = True; c.denoiser = 'OPENIMAGEDENOISE'; c.use_adaptive_sampling = True; c.adaptive_threshold = .015; c.max_bounces = 10; c.transparent_max_bounces = 24; c.transmission_bounces = 10; c.caustics_reflective = False; c.sample_clamp_indirect = 6; c.use_auto_tile = False
    if engine_gpu:
        p = bpy.context.preferences.addons['cycles'].preferences; p.compute_device_type = 'METAL'; p.get_devices()
        for d in p.devices: d.use = d.type == 'METAL'
        c.device = 'GPU'
        try: c.denoising_use_gpu = True
        except Exception: pass
    s.view_settings.view_transform = view; s.view_settings.exposure = exposure
    if look: s.view_settings.look = look
    s.render.image_settings.file_format = 'PNG'; s.render.image_settings.color_depth = '16'; s.render.image_settings.color_mode = 'RGB'; s.render.film_transparent = False; s.render.use_persistent_data = True
def ortho(size, z=200., at=(0, 0), clip=(.001, 4000)):
    cam = bpy.data.objects.get('eye')
    if not cam: cam = bpy.data.objects.new('eye', bpy.data.cameras.new('eye')); bpy.context.scene.collection.objects.link(cam); bpy.context.scene.camera = cam
    cam.data.type = 'ORTHO'; cam.data.ortho_scale = size; cam.location = (at[0], at[1], z); cam.rotation_euler = (0, 0, 0); cam.data.clip_start, cam.data.clip_end = clip; return cam
def shot(path, res, size, **k):
    ortho(size, **k); s = bpy.context.scene; s.render.resolution_x = s.render.resolution_y = res; s.render.resolution_percentage = 100; s.render.filepath = path; bpy.ops.render.render(write_still=True)
_height = {}
def height(path, res, size, lo, hi, **k):
    """A grey picture of how high everything is, for looking round corners a little."""
    s = bpy.context.scene; key = (lo, hi)
    if key not in _height:
        m = Mat('height'); g = m.n('NewGeometry'); z = m.n('SeparateXYZ', [g.outputs['Position']]).outputs[2]; _height[key] = m.done(m.n('Emission', [m.range(z, lo, hi)]))
    vl = s.view_layers[0]; keep = (vl.material_override, s.cycles.samples, s.cycles.use_denoising, s.view_settings.view_transform, s.view_settings.exposure, s.view_settings.look, s.cycles.max_bounces)
    vl.material_override = _height[key]; s.cycles.samples = 8; s.cycles.use_denoising = False; s.view_settings.look = 'None'; s.view_settings.view_transform = 'Raw'; s.view_settings.exposure = 0
    shot(path, res, size, **k); vl.material_override, s.cycles.samples, s.cycles.use_denoising, s.view_settings.view_transform, s.view_settings.exposure, _, s.cycles.max_bounces = keep; s.view_settings.look = keep[5]
def sun(az, alt, strength, color, angle=.6):
    """Azimuth clockwise from north, as on a map."""
    d = bpy.data.lights.new('sun', 'SUN'); d.energy = strength; d.color = color; d.angle = math.radians(angle); o = bpy.data.objects.new('sun', d); a, h = math.radians(az), math.radians(alt); v = Vector((math.sin(a) * math.cos(h), math.cos(a) * math.cos(h), math.sin(h))); o.rotation_euler = v.to_track_quat('Z', 'Y').to_euler(); bpy.context.scene.collection.objects.link(o); return v
def sky(zenith, horizon, ground=(.05, .06, .05), strength=1., glow=None):
    w = bpy.data.worlds.new('sky'); bpy.context.scene.world = w; w.use_nodes = True; t = w.node_tree; t.nodes.clear(); N = t.nodes.new; g = N('ShaderNodeTexCoord'); s = N('ShaderNodeSeparateXYZ'); r = N('ShaderNodeValToRGB'); m = N('ShaderNodeMapRange'); m.inputs[1].default_value = -.3; m.inputs[2].default_value = 1; t.links.new(g.outputs['Generated'], s.inputs[0]); t.links.new(s.outputs[2], m.inputs[0]); t.links.new(m.outputs[0], r.inputs[0]); e = r.color_ramp.elements; e[0].position = .20; e[0].color = (*ground, 1); e[1].position = 1; e[1].color = (*zenith, 1); q = e.new(.25); q.color = (*horizon, 1); b = N('ShaderNodeBackground'); b.inputs[1].default_value = strength; o = N('ShaderNodeOutputWorld'); t.links.new(r.outputs[0], b.inputs[0]); t.links.new(b.outputs[0], o.inputs[0]); return w
