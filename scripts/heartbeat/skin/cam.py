import bpy
from mathutils import Vector, Matrix
def aim(o, frm, at=(0, 0, 0), up=(0, 1, 0)):
    """Points a camera or lamp from frm at at, y up, as three.js does."""
    f, a = Vector(frm), Vector(at); z = (f - a).normalized(); x = Vector(up).cross(z).normalized(); y = z.cross(x)
    o.matrix_world = Matrix(((x.x, y.x, z.x, f.x), (x.y, y.y, z.y, f.y), (x.z, y.z, z.z, f.z), (0, 0, 0, 1)))
def gpu(s):
    s.render.engine = 'CYCLES'; s.cycles.device = 'GPU'; p = bpy.context.preferences.addons['cycles'].preferences; p.compute_device_type = 'METAL'; p.get_devices(); [setattr(x, 'use', x.type == 'METAL') for x in p.devices]
def lamp(s, p, power, size, color=(1, 1, 1), at=(0, 0, 0), shape='SQUARE', size_y=None):
    l = bpy.data.lights.new('l', 'AREA'); l.energy = power; l.shape = 'RECTANGLE' if size_y else shape; l.size = size; l.color = color
    if size_y: l.size_y = size_y
    q = bpy.data.objects.new('l', l); s.collection.objects.link(q); aim(q, p, at); return q
