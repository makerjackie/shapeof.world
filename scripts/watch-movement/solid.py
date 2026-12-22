"""Flat-layer solids with real polished bevels: polygons in, glTF out."""
import math
import numpy as np
import shapely
import pygltflib as gl
from shapely.geometry import LineString, MultiPolygon, Point, Polygon, box
from shapely import affinity
from shapely.ops import unary_union

SHARP = math.cos(math.radians(32))

def polys(g):
    if g.is_empty: return []
    if isinstance(g, Polygon): return [g]
    return [p for p in getattr(g, 'geoms', []) if isinstance(p, Polygon) and p.area > 1e-7]

def circle(x, y, r, n=None):
    n = n or max(28, int(56 * math.sqrt(r)))
    return Polygon([(x + r * math.cos(2 * math.pi * i / n), y + r * math.sin(2 * math.pi * i / n)) for i in range(n)])

def ring_poly(x, y, inner, outer, n=None): return circle(x, y, outer, n).difference(circle(x, y, inner, n))
def stroke(points, width, res=20): return LineString(points).buffer(width / 2, quad_segs=res)
def smooth(g, r, res=16):
    """Rounds inner and outer corners to about r."""
    return g.buffer(r, quad_segs=res).buffer(-2 * r, quad_segs=res).buffer(r, quad_segs=res)
def fillet(g, r, res=16): return g.buffer(r, quad_segs=res).buffer(-r, quad_segs=res)
def sector(r0, r1, a0, a1, n=64):
    t = np.radians(np.linspace(a0, a1, n))
    return Polygon([(r1 * math.cos(a), r1 * math.sin(a)) for a in t] + [(r0 * math.cos(a), r0 * math.sin(a)) for a in t[::-1]])
def curve(points, n=24):
    """Catmull-Rom through the points."""
    p = [np.array(q, float) for q in points]; p = [2 * p[0] - p[1]] + p + [2 * p[-1] - p[-2]]
    out = []
    for i in range(1, len(p) - 2):
        a, b, c, d = p[i - 1:i + 3]
        for k in range(n):
            t = k / n
            out.append(.5 * ((2 * b) + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3))
    return [tuple(q) for q in out] + [tuple(p[-2])]

class Mesh:
    def __init__(self): self.tris = {}
    def add(self, mat, pos, nor):
        self.tris.setdefault(mat, []).append((np.asarray(pos, np.float32).reshape(-1, 3), np.asarray(nor, np.float32).reshape(-1, 3)))
    def merge(self, other, at=(0, 0, 0), turn=0):
        c, s = math.cos(turn), math.sin(turn); m = np.array([[c, s, 0], [-s, c, 0], [0, 0, 1]], np.float32)
        for mat, parts in other.tris.items():
            for p, n in parts: self.add(mat, p @ m + np.array(at, np.float32), n @ m)
        return self
    # ---- faces -----------------------------------------------------------
    def cap(self, g, z, mat, up=True):
        for poly in polys(g):
            for t in shapely.constrained_delaunay_triangles(poly).geoms:
                c = list(t.exterior.coords)[:3]
                if (Polygon(c).exterior.is_ccw) != up: c = c[::-1]
                self.add(mat, [(x, y, z) for x, y in c], [(0, 0, 1 if up else -1)] * 3)
    def wall(self, g, z0, z1, mat):
        for poly in polys(g):
            for pts, nl, nr in rings(poly):
                n = len(pts)
                for i in range(n):
                    a, b = pts[i], pts[(i + 1) % n]; na, nb = nr[i], nl[(i + 1) % n]
                    p = [(*a, z0), (*b, z0), (*b, z1), (*a, z0), (*b, z1), (*a, z1)]
                    q = [(*na, 0), (*nb, 0), (*nb, 0), (*na, 0), (*nb, 0), (*na, 0)]
                    self.add(mat, p, q)
    def slope(self, outer, inner, zo, zi, mat, eo=28, ei=62):
        """Bevel between an outline and its inset; the normals bow a little, as hand polishing does."""
        sign = 1 if zi > zo else -1
        for poly in polys(outer.difference(inner)):
            look = {}
            for src, z, e in ((outer, zo, eo), (inner, zi, ei)):
                for q in polys(src):
                    for pts, nl, nr in rings(q):
                        for i, pt in enumerate(pts): look[(round(pt[0], 7), round(pt[1], 7))] = (z, e, nl[i], nr[i])
            keys = np.array(list(look.keys()))
            for t in shapely.constrained_delaunay_triangles(poly).geoms:
                c = list(t.exterior.coords)[:3]
                if not Polygon(c).exterior.is_ccw: c = c[::-1]
                info = []
                for x, y in c:
                    k = (round(x, 7), round(y, 7))
                    if k not in look: k = tuple(keys[np.argmin(((keys - k) ** 2).sum(1))])
                    info.append(look[k])
                p = np.array([(x, y, f[0]) for (x, y), f in zip(c, info)])
                g = np.cross(p[1] - p[0], p[2] - p[0]); flat = np.linalg.norm(g[:2])
                g2 = g[:2] / flat if flat > 1e-9 else np.zeros(2)
                nor = []
                for z, e, nl, nr in info:
                    n2 = nl if np.dot(nl, nr) > SHARP else (nl if np.dot(nl, g2) > np.dot(nr, g2) else nr)
                    e = math.radians(e); nor.append((n2[0] * math.cos(e), n2[1] * math.cos(e), sign * math.sin(e)))
                if sign < 0: p, nor = p[::-1], nor[::-1]
                self.add(mat, p, nor)
    def prism(self, g, z0, z1, top='steel', side='satin', bevel=None, b=0.0, under=0.0, bottom=None, drop=None):
        """b: width of the top bevel; under: of the lower one; drop: its height when not 45 degrees."""
        g = shapely.set_precision(g, 1e-5); bevel = bevel or top; h = drop or b
        inner = shapely.set_precision(g.buffer(-b, quad_segs=6), 1e-5) if b else g
        low = shapely.set_precision(g.buffer(-under, quad_segs=6), 1e-5) if under else g
        self.cap(inner, z1, top)
        if b: self.slope(g, inner, z1 - h, z1, bevel)
        self.wall(g, z0 + under, z1 - (h if b else 0), side)
        if under: self.slope(g, low, z0 + under, z0, bevel)
        self.cap(low, z0, bottom or side, up=False)
        return self
    def lathe(self, profile, mat, seg=48, at=(0, 0), crease=30):
        """Profile is (radius, z) from the bottom outside to the top; counter-clockwise from the axis."""
        p = np.array(profile, float); d = np.diff(p, axis=0); n = np.stack([d[:, 1], -d[:, 0]], 1)
        keep = np.linalg.norm(n, axis=1) > 1e-9; n[keep] /= np.linalg.norm(n[keep], axis=1)[:, None]
        cc = math.cos(math.radians(crease)); a = np.linspace(0, 2 * math.pi, seg + 1); c, s = np.cos(a), np.sin(a)
        for i in range(len(d)):
            if not keep[i]: continue
            n0 = n[i] + n[i - 1] if i and np.dot(n[i], n[i - 1]) > cc else n[i]
            n1 = n[i] + n[i + 1] if i < len(d) - 1 and np.dot(n[i], n[i + 1]) > cc else n[i]
            n0, n1 = n0 / np.linalg.norm(n0), n1 / np.linalg.norm(n1)
            (r0, z0), (r1, z1) = p[i], p[i + 1]
            for k in range(seg):
                P = lambda r, z, j: (at[0] + r * c[j], at[1] + r * s[j], z)
                N = lambda q, j: (q[0] * c[j], q[0] * s[j], q[1])
                if r0 > 1e-9: self.add(mat, [P(r0, z0, k), P(r0, z0, k + 1), P(r1, z1, k + 1)], [N(n0, k), N(n0, k + 1), N(n1, k + 1)])
                if r1 > 1e-9: self.add(mat, [P(r0, z0, k), P(r1, z1, k + 1), P(r1, z1, k)], [N(n0, k), N(n1, k + 1), N(n1, k)])
        return self
    def _mirror(self, other):
        """The same part for the other side: x reversed, faces turned back outwards."""
        flip = np.array([-1, 1, 1], np.float32)
        for mat, parts in other.tris.items():
            for p, n in parts: self.add(mat, (p * flip).reshape(-1, 3, 3)[:, ::-1].reshape(-1, 3), (n * flip).reshape(-1, 3, 3)[:, ::-1].reshape(-1, 3))
        return self
    def tilt(self, matrix):
        m = np.array(matrix, np.float32).T
        for mat in self.tris: self.tris[mat] = [(p @ m, n @ m) for p, n in self.tris[mat]]
        return self

def rings(poly):
    """Each ring as points with outward normals for the edge before and after every point."""
    out = []
    for r, ccw in [(poly.exterior, True)] + [(h, False) for h in poly.interiors]:
        pts = np.array(r.coords)[:-1]
        if r.is_ccw != ccw: pts = pts[::-1]
        d = np.roll(pts, -1, 0) - pts; ln = np.linalg.norm(d, axis=1); pts, d, ln = pts[ln > 1e-9], d[ln > 1e-9], ln[ln > 1e-9]
        n = np.stack([d[:, 1], -d[:, 0]], 1) / ln[:, None]; before = np.roll(n, 1, 0)
        soft = (n * before).sum(1) > SHARP
        m = n + before; m /= np.maximum(np.linalg.norm(m, axis=1), 1e-9)[:, None]
        nl, nr = before.copy(), n.copy(); nl[soft] = m[soft]; nr[soft] = m[soft]
        out.append((pts, nl, nr))
    return out

def write(path, nodes):
    """nodes: list of (name, (x, y, z), Mesh). One primitive per material."""
    doc = gl.GLTF2(asset=gl.Asset(generator='shapeof.world build-watch-movement')); blob = bytearray(); mats = {}
    doc.scenes = [gl.Scene(nodes=[])]; doc.scene = 0; total = 0
    def view(data, target):
        while len(blob) % 4: blob.append(0)
        doc.bufferViews.append(gl.BufferView(buffer=0, byteOffset=len(blob), byteLength=len(data), target=target)); blob.extend(data)
        return len(doc.bufferViews) - 1
    for name, at, mesh in nodes:
        prims = []
        for mat, parts in sorted(mesh.tris.items()):
            pos = np.concatenate([p for p, _ in parts]); nor = np.concatenate([n for _, n in parts])
            nor /= np.maximum(np.linalg.norm(nor, axis=1), 1e-9)[:, None]
            key = np.concatenate([np.round(pos * 1e4), np.round(nor * 60)], 1).astype(np.int32); tint = getattr(mesh, 'color', None)
            _, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True); inv = inv.reshape(-1, 3)
            bad = (inv[:, 0] == inv[:, 1]) | (inv[:, 1] == inv[:, 2]) | (inv[:, 0] == inv[:, 2]); inv = inv[~bad]
            pos, nor = pos[first].astype(np.float32), nor[first].astype(np.float32); total += len(inv)
            if mat not in mats:
                mats[mat] = len(doc.materials); doc.materials.append(gl.Material(name=mat))
            kind = np.uint16 if len(pos) < 65535 else np.uint32
            doc.accessors += [
                gl.Accessor(bufferView=view(pos.tobytes(), 34962), componentType=5126, count=len(pos), type='VEC3', min=pos.min(0).tolist(), max=pos.max(0).tolist()),
                gl.Accessor(bufferView=view(nor.tobytes(), 34962), componentType=5126, count=len(nor), type='VEC3'),
                gl.Accessor(bufferView=view(inv.astype(kind).tobytes(), 34963), componentType=5123 if kind is np.uint16 else 5125, count=inv.size, type='SCALAR')]
            k = len(doc.accessors); look = gl.Attributes(POSITION=k - 3, NORMAL=k - 2)
            if tint is not None:
                rgba = np.concatenate([np.round(np.clip(tint[first], 0, 1) * 255), np.full((len(first), 1), 255)], 1).astype(np.uint8)
                doc.accessors.append(gl.Accessor(bufferView=view(rgba.tobytes(), 34962), componentType=5121, normalized=True, count=len(first), type='VEC4')); look.COLOR_0 = k
            prims.append(gl.Primitive(attributes=look, indices=k - 1, material=mats[mat]))
        doc.meshes.append(gl.Mesh(name=name, primitives=prims))
        doc.nodes.append(gl.Node(name=name, mesh=len(doc.meshes) - 1, translation=list(map(float, at)))); doc.scenes[0].nodes.append(len(doc.nodes) - 1)
    doc.buffers = [gl.Buffer(byteLength=len(blob))]; doc.set_binary_blob(bytes(blob)); doc.save_binary(path)
    print(f'{path}: {total} triangles, {len(blob) / 1e6:.2f} MB, {len(nodes)} parts, {sorted(mats)}')
