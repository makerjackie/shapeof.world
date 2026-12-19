"""An open paperback lying face-down on the student's chest (spine along his body, halves draped
left and right), with a procedural cover and page-edge texture. Plain design, no text or brand."""
import math

import bmesh
import bpy
import numpy as np
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree

HALF_W = 0.148  # one half (cover width), across the spine
LEN = 0.21  # along the spine
PAGES = 0.009  # page block of one half
COVER = 0.0012
YAW_DEG = -9.0


def _image(name, w, h, rgba):
    img = bpy.data.images.new(name, w, h, alpha=False)
    img.pixels.foreach_set(rgba.astype(np.float32).ravel())
    img.pack()
    return img


def cover_image():
    w, h = 512, 1024  # u across both halves + spine, v along the spine
    u = (np.arange(w) + 0.5) / w
    v = (np.arange(h) + 0.5) / h
    U, Vv = np.meshgrid(u, v)
    base = np.array([0.08, 0.20, 0.17])  # deep teal (linear)
    col = np.ones((h, w, 3)) * base
    # Front cover is the half at u > 0.5: a cream title panel and a thin ochre rule; back cover plain.
    panel = (U > 0.6) & (U < 0.92) & (Vv > 0.58) & (Vv < 0.8)
    col[panel] = [0.62, 0.56, 0.42]
    rule = (U > 0.6) & (U < 0.92) & (np.abs(Vv - 0.52) < 0.006)
    col[rule] = [0.55, 0.33, 0.08]
    # a few dark "title" bars on the panel (unreadable at any scale: no text)
    for k, (v0, len_) in enumerate(((0.74, 0.22), (0.69, 0.16), (0.63, 0.1))):
        bar = (U > 0.64) & (U < 0.64 + len_) & (np.abs(Vv - v0) < 0.012 - 0.003 * k)
        col[bar] = [0.06, 0.08, 0.08]
    spine = np.abs(U - 0.5) < 0.03
    col[spine] *= 0.8
    # wear: soft noise and lighter worn corners
    rng = np.random.default_rng(7)
    n = rng.normal(0, 1, (h // 16, w // 16))
    n = np.kron(n, np.ones((16, 16)))[:h, :w]
    col *= (1 + 0.03 * n)[..., None]
    rgba = np.concatenate([col, np.ones((h, w, 1))], axis=2)
    return _image("book_cover", w, h, rgba)


def pages_image():
    w, h = 64, 512
    v = (np.arange(h) + 0.5) / h
    lines = 0.9 + 0.1 * np.sin(np.arange(w) * 2.7)[None, :] * np.ones((h, 1))
    col = np.ones((h, w, 3)) * np.array([0.78, 0.74, 0.62]) * lines[..., None]
    rgba = np.concatenate([col, np.ones((h, w, 1))], axis=2)
    return _image("book_pages", w, h, rgba)


def material(name, img):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    bs = nt.nodes["Principled BSDF"]
    t = nt.nodes.new("ShaderNodeTexImage")
    t.image = img
    nt.links.new(t.outputs["Color"], bs.inputs["Base Color"])
    bs.inputs["Roughness"].default_value = 0.8
    return m


def make_book(center, surfaces, skip=lambda o, v: False):
    """center: (x, y) of the spine middle. surfaces: mesh objects the book lies on; skip(obj, vertex)
    leaves out vertices that must not hold the book up (the hand that rests on it)."""
    tris = []
    verts = []
    dg = bpy.context.evaluated_depsgraph_get()
    for o in surfaces:
        ev = o.evaluated_get(dg)
        me = ev.to_mesh()
        base = len(verts)
        verts += [ev.matrix_world @ v.co for v in me.vertices]
        me.calc_loop_triangles()
        names = {g.index: g.name for g in o.vertex_groups}
        bad = {v.index for v in o.data.vertices if skip(o, v)}
        tris += [tuple(base + i for i in t.vertices) for t in me.loop_triangles if not bad.intersection(t.vertices)]
        ev.to_mesh_clear()
    bvh = BVHTree.FromPolygons(verts, tris)

    def top(x, y):
        hit = bvh.ray_cast(Vector((x, y, 2.0)), Vector((0, 0, -1)))
        return hit[0].z if hit[0] is not None else 0.0

    cx, cy = center
    xs = np.linspace(cx - LEN / 2, cx + LEN / 2, 9)
    # spine height: highest surface along the spine line
    # A tent: both halves fall away from the spine at TENT; the spine sits as low as it can while
    # every part of the book clears the chest.
    TENT = -0.05
    zs, arg = -1e9, None
    for x in xs:
        for t in np.linspace(0.0, HALF_W, 14):
            for sgn in (-1, 1):
                z = top(x, cy + sgn * t) + 0.0015 - TENT * t
                if z > zs:
                    zs, arg = z, (round(x, 3), round(cy + sgn * t, 3), round(top(x, cy + sgn * t), 3))
    print("BOOK support point", arg, "centre top", round(top(cx, cy), 3))
    halves = [TENT, TENT]
    print("BOOK spine z", round(zs, 4))

    bm = bmesh.new()
    uv = bm.loops.layers.uv.new("UVMap")
    mat_cover, mat_pages = 0, 1

    def quad(ps, uvs, mi):
        vs = [bm.verts.new(p) for p in ps]
        f = bm.faces.new(vs)
        f.material_index = mi
        for l, t in zip(f.loops, uvs):
            l[uv].uv = t
        return f

    x0, x1 = cx - LEN / 2, cx + LEN / 2
    for sgn, slope in zip((-1, 1), halves):
        # half as a rigid slab: bottom (page edges) on the plane z = zs + slope*t, top = +PAGES+COVER
        ang = math.atan(slope)
        nrm = Vector((0, -sgn * math.sin(ang), math.cos(ang)))
        nrm = Vector((0, -sgn * slope, 1)).normalized()

        def P(x, t, up):
            p = Vector((x, cy + sgn * t, zs + slope * t))
            return p + nrm * up

        th = PAGES + COVER
        ua, ub = (0.5, 0.5 + 0.5 * sgn)  # cover u: spine at 0.5
        # top (cover)
        ps = [P(x0, 0.0, th), P(x1, 0.0, th), P(x1, HALF_W, th), P(x0, HALF_W, th)]
        uvs = [(ua, 0), (ua, 1), (ub, 1), (ub, 0)]
        if sgn < 0:
            ps, uvs = ps[::-1], uvs[::-1]
        quad(ps, uvs, mat_cover)
        # outer edge (page edges)
        ps = [P(x0, HALF_W, 0), P(x0, HALF_W, th), P(x1, HALF_W, th), P(x1, HALF_W, 0)]
        uvs = [(0, 0), (1, 0), (1, 1), (0, 1)]
        if sgn < 0:
            ps, uvs = ps[::-1], uvs[::-1]
        quad(ps, uvs, mat_pages)
        # head and foot edges
        for x, flip in ((x0, sgn > 0), (x1, sgn < 0)):
            ps = [P(x, 0, 0), P(x, 0, th), P(x, HALF_W, th), P(x, HALF_W, 0)]
            uvs = [(0, 0), (1, 0), (1, 1), (0, 1)]
            if flip:
                ps, uvs = ps[::-1], uvs[::-1]
            quad(ps, uvs, mat_pages)
    # spine ridge: a narrow rounded cap between the two covers
    r = PAGES + COVER
    ring = []
    for k in range(7):
        a = math.pi * k / 6
        ring.append((math.cos(a), math.sin(a)))
    for k in range(6):
        (c0, s0), (c1, s1) = ring[k], ring[k + 1]
        ps = [Vector((x0, cy + c0 * 0.004, zs + 0.5 * r + s0 * 0.5 * r)), Vector((x1, cy + c0 * 0.004, zs + 0.5 * r + s0 * 0.5 * r)),
              Vector((x1, cy + c1 * 0.004, zs + 0.5 * r + s1 * 0.5 * r)), Vector((x0, cy + c1 * 0.004, zs + 0.5 * r + s1 * 0.5 * r))]
        quad(ps, [(0.49, 0), (0.49, 1), (0.51, 1), (0.51, 0)], mat_cover)
    me = bpy.data.meshes.new("book")
    bm.to_mesh(me)
    bm.free()
    ob = bpy.data.objects.new("book", me)
    bpy.context.scene.collection.objects.link(ob)
    me.materials.append(material("book.cover", cover_image()))
    me.materials.append(material("book.pages", pages_image()))
    # not quite square to his body
    for v in me.vertices:
        d = v.co.xy - Vector((cx, cy))
        v.co.xy = Vector((cx, cy)) + Matrix.Rotation(math.radians(YAW_DEG), 2) @ d
    return ob


def top_of(ob, x, y):
    """Height of the book's upper surface at (x, y) (None off the book)."""
    bvh = BVHTree.FromObject(ob, bpy.context.evaluated_depsgraph_get())
    hit = bvh.ray_cast(Vector((x, y, 2.0)), Vector((0, 0, -1)))
    return hit[0].z if hit[0] is not None else None
