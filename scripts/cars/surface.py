"""Small surface and tool library for the cars. Metres, X longitudinal, Y up, Z lateral.

Panels are tessellated *after* defining the smooth surface. In particular a
shut line is made of two distinct boundaries returned into the panel, not
an edge selected on the tessellation. Normals at a cut are evaluated on the
uncut surface. Builds the Blender objects grouped by moving part and finish.
"""

from bisect import bisect_right
from collections import defaultdict
from math import cos, sin, pi
from mathutils import Vector as V, geometry
import bpy

X, Y, Z = V((1, 0, 0)), V((0, 1, 0)), V((0, 0, 1))
ZERO = V((0, 0, 0))
TAU = 2 * pi
parts = defaultdict(lambda: defaultdict(lambda: [[], [], []]))
instances = {}
shut_lines = []


def clamp(x, lo=0.0, hi=1.0):
    return max(lo, min(hi, x))


def mix(a, b, t):
    return a + (b - a) * t


def smooth(a, b, x):
    t = clamp((x - a) / (b - a))
    return t * t * (3 - 2 * t)


def seq(a, b, n):
    return [mix(a, b, i / n) for i in range(n + 1)]


def spline(*keys):
    """Cubic Hermite stations, with optional explicit tangent."""
    x = [p[0] for p in keys]
    y = [p[1] for p in keys]
    m = [(b - a) / (v - u) for a, b, u, v in zip(y, y[1:], x, x[1:])]
    slope = [p[2] if len(p) == 3 else (m[max(0, i - 1)] + m[min(len(m) - 1, i)]) * 0.5 for i, p in enumerate(keys)]

    def value(s):
        i = max(0, min(len(x) - 2, bisect_right(x, s) - 1))
        d = x[i + 1] - x[i]
        t = (s - x[i]) / d
        return mix(y[i], y[i + 1], t * t * (3 - 2 * t)) + d * t * (1 - t) * ((1 - t) * slope[i] - t * slope[i + 1])

    return value


def cubic(a, b, c, d, t):
    r = 1 - t
    return a * r**3 + b * (3 * r * r * t) + c * (3 * r * t * t) + d * t**3


def chain(*segments):
    """Bezier path. First segment is a point, subsequent ones (cp1, cp2, end, steps)."""
    out = [V(segments[0])]
    for a, b, c, n in segments[1:]:
        start = out[-1]
        out += [cubic(start, V(a), V(b), V(c), t) for t in seq(0, 1, n)[1:]]
    return out


def path(*points, steps=5, cyclic=False):
    nodes = [V(p) for p in points]
    get = lambda i: nodes[i % len(nodes)] if cyclic else nodes[max(0, min(len(nodes) - 1, i))]
    out = []
    for i in range(len(nodes) - (0 if cyclic else 1)):
        p, a, b, q = (get(i + j) for j in [-1, 0, 1, 2])
        ab = (b - a).length
        c = a + (b - p) * (ab / max(1e-7, 3 * (ab + (a - p).length)))
        d = b - (q - a) * (ab / max(1e-7, 3 * (ab + (b - q).length)))
        out += [cubic(a, c, d, b, j / steps) for j in range(steps)]
    if not cyclic:
        out.append(nodes[-1])
    return out


def faces(n, m, loop=False, wrap=False):
    return [
        (j * m + i, j * m + (i + 1) % m, (j + 1) % n * m + (i + 1) % m, (j + 1) % n * m + i)
        for j in range(n - int(not wrap))
        for i in range(m - int(not loop))
    ]


def mesh(part, finish, verts, polys, normals=None, reverse=False):
    pts, fs, ns = parts[part][finish]
    base = len(pts)
    pts.extend(verts)
    if reverse:
        polys = [f[::-1] for f in polys]
    fs.extend(tuple(i + base for i in f) for f in polys)
    if normals is None:
        ns.extend([ZERO] * len(verts))
    else:
        ns.extend(normals)
    assert len(ns) == len(pts), (part, finish)


def loft(part, mat, rows, loop=False, wrap=False, reverse=False, normals=None, caps=False):
    n, m = len(rows), len(rows[0])
    assert all(len(row) == m for row in rows)
    fs = faces(n, m, loop, wrap)
    if caps:
        fs.extend([tuple(reversed(range(m))), tuple(range(m * (n - 1), m * n))])
    mesh(part, mat, [p for row in rows for p in row], fs, normals, reverse)


def normal(fn, u, v, step=0.00015):
    du = fn(u + step, v) - fn(u - step, v)
    dv = fn(u, v + step) - fn(u, v - step)
    return du.cross(dv).normalized()


def patch(part, mat, fn, us, vs, flip=False, shading=None):
    sample = shading or (lambda u, v: normal(fn, u, v) * (-1 if flip else 1))
    ns = [sample(u, v) for v in vs for u in us]
    loft(part, mat, [[fn(u, v) for u in us] for v in vs], reverse=flip, normals=ns)


def loop_edges(points):
    return [(p, points[(i + 1) % len(points)]) for i, p in enumerate(points)]


def offset(loop, amount):
    """Offset a CCW 2D loop in its own plane. Positive is outwards."""
    out = []
    for i, (p, q) in enumerate(loop_edges(loop)):
        a, b = (p - loop[i - 1]).normalized(), (q - p).normalized()
        out.append(p + V((a.y + b.y, -a.x - b.x)) * (amount / max(0.4, 1 + a.dot(b))))
    return out


def ccw(loop):
    vs = [V(x) for x in loop]
    if sum(p.x * q.y - q.x * p.y for p, q in loop_edges(vs)) < 0:
        vs.reverse()
    return vs


def trimmed(part, mat, fn, outer, holes=(), samples=(), flip=False, shading=None):
    """Blender's constrained Delaunay in the parameter plane. Interior
    holes are true cuts, independent of the curvature of the panel."""
    points, loops = [], []
    for ring in [outer, *holes]:
        loops.append(list(range(len(points), len(points) + len(ring))))
        points.extend(V(p) for p in ring)
    points.extend(V(p) for p in samples)
    vertices, _, fs, _, _, origins = geometry.delaunay_2d_cdt(points, [], loops, 1, 1e-6)
    fs = [f for f, inside in zip(fs, origins) if inside == [0]]
    ns = [shading(*p) if shading else normal(fn, *p) * (-1 if flip else 1) for p in vertices]
    mesh(part, mat, [fn(*p) for p in vertices], fs, ns, flip)


def basis(axis):
    a = V(axis).normalized()
    u = X if abs(a.x) < 0.89 else Y
    u = (u - a * u.dot(a)).normalized()
    return u, a.cross(u), a


def circle(n):
    return [(cos(i * TAU / n), sin(i * TAU / n)) for i in range(n)]


def lathe(part, mat, center, axis, rings, n=32, wrap=False, caps=False):
    """Ordered (axial distance, radius) stations, seen from the +axis end."""
    u, v, a = basis(axis)
    around = [u * c + v * s for c, s in circle(n)]
    rows = [[V(center) + a * x + t * r for t in around] for x, r in rings]
    loft(part, mat, rows, True, wrap, caps=caps)


def rod(part, mat, start, end, radius, n=12, bevel=0):
    d = V(end) - V(start)
    l = d.length
    b = min(radius * 0.6, bevel, l * 0.4)
    rings = (
        [(0, radius), (l, radius)]
        if not b
        else [
            (0, radius - b),
            (0.24 * b, radius - 0.24 * b),
            (b, radius),
            (l - b, radius),
            (l - 0.24 * b, radius - 0.24 * b),
            (l, radius - b),
        ]
    )
    lathe(part, mat, start, d, rings, n, caps=True)


def tube(part, mat, points, radius, n=8, closed=False, up=None):
    points = [V(p) for p in points]
    rows = []
    u = V(up) if up is not None else None
    for i, p in enumerate(points):
        a = points[i - 1] if i or closed else p
        b = points[(i + 1) % len(points)] if i < len(points) - 1 or closed else p
        tangent = ((p - a).normalized() + (b - p).normalized()).normalized()
        if u is None:
            u, _, _ = basis(tangent)
        u = (u - tangent * tangent.dot(u)).normalized()
        v = tangent.cross(u)
        r = radius if isinstance(radius, (float, int)) else radius[i]
        rows.append([p + (u * c + v * s) * r for c, s in circle(n)])
    loft(part, mat, rows, True, closed, caps=not closed)


def round_rect(w, h, r, n=4):
    r = min(r, w * 0.499, h * 0.499)
    return [
        V((a * (w / 2 - r) + r * cos(t), b * (h / 2 - r) + r * sin(t)))
        for j, (a, b) in enumerate([(1, 1), (-1, 1), (-1, -1), (1, -1)])
        for t in seq(j * pi / 2, (j + 1) * pi / 2, n)
    ]


def beam(part, mat, centres, size, fillet, up=Y, n=3):
    """Transport a filleted rectangular section along a sill or a rail."""
    rows = []
    centres = [V(p) for p in centres]
    for i, p in enumerate(centres):
        a = (centres[min(i + 1, len(centres) - 1)] - centres[max(0, i - 1)]).normalized()
        u = V(up).cross(a).normalized()
        v = a.cross(u)
        w, h = size if isinstance(size[0], (float, int)) else size[i]
        rows.append([p + u * q.x + v * q.y for q in round_rect(w, h, fillet, n)])
    loft(part, mat, rows, True, caps=True)


def box(part, mat, center, size, r=0.006, n=3, axis=Y, side=X):
    w, h, d = size
    u, a = V(side).normalized(), V(axis).normalized()
    v = a.cross(u).normalized()
    u = v.cross(a)
    r = min(r, min(size) * 0.48)
    rows = []
    for y, k in [
        (-h / 2, 0.97),
        (-h / 2 + 0.28 * r, 0.28),
        (-h / 2 + r, 0),
        (h / 2 - r, 0),
        (h / 2 - 0.28 * r, 0.28),
        (h / 2, 0.97),
    ]:
        rows.append(
            [V(center) + a * y + u * p.x + v * p.y for p in round_rect(w - 2 * k * r, d - 2 * k * r, r * (1 - k), n)]
        )
    loft(part, mat, rows, True, caps=True)


def subd(part, mat, rows, steps=2, loop=True, caps=True):
    """Use Catmull-Clark on a small cage and insert its evaluated surface."""
    data = bpy.data.meshes.new('cage')
    n, m = len(rows), len(rows[0])
    polygons = faces(n, m, loop)
    if caps:
        polygons += [tuple(reversed(range(m))), tuple(range(m * (n - 1), m * n))]
    data.from_pydata([v for row in rows for v in row], [], polygons)
    obj = bpy.data.objects.new('cage', data)
    bpy.context.collection.objects.link(obj)
    mod = obj.modifiers.new('limit', 'SUBSURF')
    mod.levels = steps
    mod.use_limit_surface = True
    ev = obj.evaluated_get(bpy.context.evaluated_depsgraph_get()).data
    mesh(part, mat, [v.co.copy() for v in ev.vertices], [tuple(f.vertices) for f in ev.polygons])
    bpy.data.objects.remove(obj, do_unlink=True)
    bpy.data.meshes.remove(data)


def mirror(src, dst=None):
    for mat, (pts, faces_, ns) in list(parts[src].items()):
        mesh(
            dst or src, mat, [V((x, y, -z)) for x, y, z in pts], faces_.copy(), [V((x, y, -z)) for x, y, z in ns], True
        )
