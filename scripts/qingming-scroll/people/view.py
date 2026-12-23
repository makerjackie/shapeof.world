"""Contact sheets: lays meshes out in a row and photographs them."""
import bpy, numpy as np, math
def clear():
    bpy.ops.wm.read_factory_settings(use_empty=True)
def mesh(name, v, f, uv=None, image=None, color=None, col=None, at=(0, 0, 0), turn=0, smooth=True):
    """y-up in, z-up out."""
    c, s = math.cos(turn), math.sin(turn); v = np.asarray(v); x = v[:, 0] * c + v[:, 2] * s; z = -v[:, 0] * s + v[:, 2] * c
    p = np.stack([x + at[0], -z + at[1], v[:, 1] + at[2]], 1)
    m = bpy.data.meshes.new(name); m.from_pydata(p.tolist(), [], [list(map(int, q)) for q in f]); m.update()
    if smooth: m.polygons.foreach_set('use_smooth', [True] * len(m.polygons))
    if uv is not None:
        l = m.uv_layers.new(name='uv'); vi = np.zeros(len(m.loops), int); m.loops.foreach_get('vertex_index', vi); l.data.foreach_set('uv', np.asarray(uv)[vi].ravel())
    mat = bpy.data.materials.new(name); mat.use_nodes = True; n = mat.node_tree.nodes; b = n['Principled BSDF']; b.inputs['Roughness'].default_value = 0.95; b.inputs['Specular IOR Level'].default_value = 0.1
    if image is not None:
        t = n.new('ShaderNodeTexImage'); t.image = image; mat.node_tree.links.new(t.outputs['Color'], b.inputs['Base Color'])
    elif col is not None:
        a = m.color_attributes.new(name='c', type='FLOAT_COLOR', domain='POINT'); c4 = np.ones((len(v), 4)); c4[:, :3] = col; a.data.foreach_set('color', c4.ravel()); t = n.new('ShaderNodeVertexColor'); t.layer_name = 'c'; mat.node_tree.links.new(t.outputs['Color'], b.inputs['Base Color'])
    else: b.inputs['Base Color'].default_value = (*(color or (0.72, 0.6, 0.46)), 1)
    o = bpy.data.objects.new(name, m); m.materials.append(mat); bpy.context.scene.collection.objects.link(o); return o
def image(name, a):
    """float array h x w x 3, first row at the bottom (v = 0)."""
    h, w = a.shape[:2]; im = bpy.data.images.new(name, w, h, float_buffer=False); p = np.ones((h, w, 4), np.float32); p[:, :, :3] = a if a.ndim == 3 else a[:, :, None]; im.pixels.foreach_set(p.ravel()); im.update(); return im
def save(im, path):
    im.filepath_raw = path; im.file_format = 'PNG'; im.save()
def shoot(path, center, width, size=(1500, 900), engine='BLENDER_EEVEE_NEXT', pitch=0.05):
    s = bpy.context.scene; cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); s.collection.objects.link(cam); cam.data.type = 'ORTHO'; cam.data.ortho_scale = width; cam.location = (center[0], -20 * math.cos(pitch), center[1] + 20 * math.sin(pitch)); cam.rotation_euler = (math.pi / 2 - pitch, 0, 0); s.camera = cam
    sun = bpy.data.objects.new('sun', bpy.data.lights.new('sun', 'SUN')); sun.data.energy = 3.2; sun.data.angle = 0.2; sun.rotation_euler = (0.9, 0.15, -0.6); s.collection.objects.link(sun)
    w = bpy.data.worlds.new('w'); s.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (0.85, 0.8, 0.7, 1); w.node_tree.nodes['Background'].inputs[1].default_value = 0.7
    s.render.engine = engine; s.render.resolution_x, s.render.resolution_y = size; s.render.image_settings.file_format = 'JPEG'; s.render.image_settings.quality = 88; s.view_settings.view_transform = 'Standard'; s.render.filepath = path
    if engine == 'CYCLES': s.cycles.samples = 24; s.cycles.use_denoising = False
    bpy.ops.render.render(write_still=True)
