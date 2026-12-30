"""Geometry shared by the two original Blender sets. Dimensions are in set units."""
from math import cos, sin, tau, pi
from random import Random
from pathlib import Path

import bpy
from mathutils import Vector, Matrix

v = Vector
rng = Random(1956)
rand, pick = rng.uniform, rng.choice
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene


def linear(hex_code):
    rgb = bytes.fromhex(hex_code)
    def decode(c):
        return c / 3294.6 if c <= 10 else ((c / 255 + .055) / 1.055) ** 2.4
    return (*map(decode, rgb), 1)


def nodes_for(name):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    tree = mat.node_tree
    tree.nodes.clear()
    return mat, tree.nodes.new, tree.links.new


def ink(hex_code):
    material = bpy.data.materials.get(hex_code)
    if material:
        return material
    material, node, link = nodes_for(hex_code)
    out = node("ShaderNodeOutputMaterial")
    diffuse = node("ShaderNodeBsdfDiffuse")
    emit = node("ShaderNodeEmission")
    both = node("ShaderNodeAddShader")
    color = linear(hex_code[:6])
    emit.inputs['Color'].default_value = color
    # Flat printed key on top of gently lit, opaque colour blocks.
    amt = 1.0 if hex_code.endswith('!') else .62
    emit.inputs['Strength'].default_value = amt
    diffuse.inputs[0].default_value = (*[c * (1 - amt) for c in color[:3]], 1)
    link(diffuse.outputs[0], both.inputs[0])
    link(emit.outputs[0], both.inputs[1])
    link(both.outputs[0], out.inputs[0])
    return material


class Batch:
    """Join the faces of a family before handing it to Blender."""
    def __init__(self):
        self.vertices, self.faces = [], []
        self.materials, self.indices, self.smooth = {}, [], []
        self.transform = Matrix.Identity(4)

    def face(self, points, material, smooth=False):
        start = len(self.vertices)
        self.vertices.extend(self.transform @ v(p) for p in points)
        self.faces.append(tuple(range(start, len(self.vertices))))
        self.indices.append(self.materials.setdefault(material, len(self.materials)))
        self.smooth.append(smooth)

    def flush(self, name, bevel=0, weld=False):
        if not self.faces:
            return
        mesh = bpy.data.meshes.new(name)
        mesh.from_pydata(self.vertices, [], self.faces)
        for m in self.materials:
            mesh.materials.append(ink(m) if isinstance(m, str) else m)
        mesh.polygons.foreach_set('material_index', self.indices)
        mesh.polygons.foreach_set('use_smooth', self.smooth)
        if weld or bevel:
            import bmesh
            bm = bmesh.new()
            bm.from_mesh(mesh)
            bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=.000008)
            bm.to_mesh(mesh)
            bm.free()
        mesh.update()
        ob = bpy.data.objects.new(name, mesh)
        scene.collection.objects.link(ob)
        if bevel:
            b = ob.modifiers.new('Eased edges', 'BEVEL')
            b.width = bevel
            b.segments = 4
            b.harden_normals = True
            ob.modifiers.new('Normals', 'WEIGHTED_NORMAL')
        self.__init__()
        return ob


batch = Batch()
face, finish = batch.face, batch.flush


def box(p, size, mat, rot=None):
    x, y, z = [d / 2 for d in size]
    center = v(p)
    corners = [(-x,-y,-z), (x,-y,-z), (x,y,-z), (-x,y,-z),
               (-x,-y,z), (x,-y,z), (x,y,z), (-x,y,z)]
    pts = [center + (rot @ v(q) if rot is not None else v(q)) for q in corners]
    for i, idx in enumerate(((0,3,2,1), (0,1,5,4), (1,2,6,5), (2,3,7,6), (3,0,4,7), (4,5,6,7))):
        face([pts[j] for j in idx], mat[i] if isinstance(mat, tuple) else mat)


def beam(a, b, w, d, mat):
    a, b = v(a), v(b)
    axis = b - a
    box((a + b) / 2, (w, d, axis.length), mat, axis.to_track_quat('Z', 'Y').to_matrix())


def basis(axis):
    z = v(axis).normalized()
    x = v((0, 1, 0)) if abs(z.y) < .99 else v((0, 0, 1))
    x = x.cross(z).normalized()
    return x, z.cross(x), z


def lathe(base, axis, profile, material, segments=32, smooth=True, cap=True, turn=0):
    """Surface of revolution. Profile runs from bottom to top, (height, radius)."""
    x, y, z = basis(axis)
    rays = [x*cos(turn+tau*i/segments) + y*sin(turn+tau*i/segments) for i in range(segments)]
    rings = [[v(base)+z*h+ray*r for ray in rays] for h, r in profile]
    if cap and profile[0][1]:
        face(rings[0][::-1], material[0] if isinstance(material, list) else material)
    for i,(lo,hi) in enumerate(zip(rings, rings[1:])):
        m = material[i] if isinstance(material, list) else material
        for j in range(segments):
            pts = [lo[j-1],lo[j],hi[j],hi[j-1]]
            if not profile[i][1]:
                pts.pop(0)
            if not profile[i+1][1]:
                pts.pop()
            face(pts, m[j % len(m)] if isinstance(m, tuple) else m, smooth)
    if cap and profile[-1][1]:
        face(rings[-1], material[-1] if isinstance(material, list) else material)


def tube(a, b, r, mat, n=9, top=None, smooth=False):
    axis = v(b) - v(a)
    if axis.length < 1e-7:
        return
    lathe(a, axis, [(0, r), (axis.length, r if top is None else top)], mat, n, smooth)


def line(points, r, mat, n=5):
    for a, b in zip(points, points[1:]):
        tube(a, b, r, mat, n)


def oval(c, radii, mat, n=16, levels=9, rot=None):
    c = v(c)
    rx, ry, rz = radii
    def pt(t, p):
        q = v((rx*cos(t)*sin(p), ry*sin(t)*sin(p), -rz*cos(p)))
        return c + (rot @ q if rot is not None else q)
    rows = [[pt(tau*j/n, pi*i/levels) for j in range(n)] for i in range(levels + 1)]
    for i,(lo,hi) in enumerate(zip(rows, rows[1:])):
        for j in range(n):
            pts = [lo[j-1],lo[j],hi[j],hi[j-1]]
            face(pts[1:] if i == 0 else pts[:-1] if i == levels-1 else pts, mat, True)


def lamp(name, kind, location, target, power, color, size):
    data = bpy.data.lights.new(name, kind)
    ob = bpy.data.objects.new(name, data)
    scene.collection.objects.link(ob)
    ob.location = location
    ob.rotation_euler = (v(target) - v(location)).to_track_quat('-Z', 'Y').to_euler()
    data.energy = power
    data.color = linear(color)[:3]
    if kind == 'AREA':
        data.shape = 'DISK'
        data.size = size
    elif kind == 'SUN':
        data.angle = size
    return ob


def setup(location, target, width, height, ortho=None, samples=8, ambient=.22):
    scene.render.engine = 'CYCLES'
    scene.cycles.device = 'CPU'
    scene.render.threads_mode = 'FIXED'
    scene.render.threads = 5
    scene.render.resolution_x, scene.render.resolution_y = width, height
    scene.render.resolution_percentage = 100
    scene.render.image_settings.file_format = 'PNG'
    scene.render.image_settings.color_mode = 'RGB'
    scene.cycles.use_denoising = False
    scene.cycles.samples = samples
    scene.cycles.max_bounces = 3
    scene.cycles.glossy_bounces = 2
    scene.cycles.transmission_bounces = 3
    scene.cycles.diffuse_bounces = 1
    scene.world = bpy.data.worlds.new("Skylight")
    scene.world.use_nodes = True
    scene.world.node_tree.nodes.get('Background').inputs[1].default_value = ambient
    data = bpy.data.cameras.new('Camera')
    camera = bpy.data.objects.new('Camera', data)
    scene.collection.objects.link(camera)
    scene.camera = camera
    camera.location = location
    camera.rotation_euler = (v(target) - v(location)).to_track_quat('-Z', 'Y').to_euler()
    if ortho:
        data.type = 'ORTHO'
        data.ortho_scale = ortho
    else:
        data.lens = abs(location[1]) * data.sensor_width / 12
    return camera


def render(path):
    Path(path).parent.mkdir(parents=True, exist_ok=True)
    scene.render.filepath = path
    print('Total faces', sum(len(o.data.polygons) for o in scene.objects if o.type == 'MESH'), flush=True)
    bpy.ops.render.render(write_still=True)
