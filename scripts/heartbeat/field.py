"""Voxel helpers: solids from closed meshes, distances, and surfaces back out of them. Millimetres, centred on the heart."""
import json, glob, numpy as np, trimesh
from scipy import ndimage as nd
C = np.array([22., 1310., 25.]); H = .6
LO = np.array([-78., -72., -76.]); HI = np.array([72., 98., 62.]); N = np.ceil((HI - LO) / H).astype(int)

def load(d, *keys, skip=()):
    out = []
    for e in json.load(open(d + '/list.json')):
        n = e['name']
        if any(k.lower() in n.lower() for k in keys) and not any(k.lower() in n.lower() for k in skip):
            m = trimesh.load(f"{d}/{e['file']}"); m.merge_vertices(); m.apply_translation(-C); m.metadata['name'] = n; out.append(m)
    assert out, keys
    return out

def solid(m):
    """Counts crossings along z for every column of the grid."""
    flip = np.zeros(tuple(N[:2]) + (N[2] + 1,), np.int16); T = m.triangles
    P = (T - LO) / H - .5 + np.array([1.7e-4, 2.3e-4, 0])
    for a, b, c in P:
        x0, x1 = max(0, int(np.ceil(min(a[0], b[0], c[0])))), min(N[0] - 1, int(np.floor(max(a[0], b[0], c[0]))))
        y0, y1 = max(0, int(np.ceil(min(a[1], b[1], c[1])))), min(N[1] - 1, int(np.floor(max(a[1], b[1], c[1]))))
        if x0 > x1 or y0 > y1: continue
        det = (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1])
        if abs(det) < 1e-9: continue
        X, Y = np.meshgrid(np.arange(x0, x1 + 1), np.arange(y0, y1 + 1), indexing='ij')
        u = ((X - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (Y - a[1])) / det; v = ((b[0] - a[0]) * (Y - a[1]) - (X - a[0]) * (b[1] - a[1])) / det
        ok = (u >= 0) & (v >= 0) & (u + v <= 1); z = a[2] + u * (b[2] - a[2]) + v * (c[2] - a[2])
        k = np.clip(np.ceil(z[ok]).astype(int), 0, N[2]); np.add.at(flip, (X[ok], Y[ok], k), 1 if det > 0 else -1)
    return np.cumsum(flip, 2)[:, :, :-1] != 0

def union(ms):
    out = np.zeros(tuple(N), bool)
    for m in ms: out |= solid(m)
    return out
def signed(b):
    """Negative inside, in millimetres."""
    return (nd.distance_transform_edt(~b) - nd.distance_transform_edt(b)).astype(np.float32) * H
def grid():
    return np.meshgrid(*[LO[i] + (np.arange(N[i]) + .5) * H for i in range(3)], indexing='ij', sparse=True)
def ball(c, r):
    x, y, z = grid(); return (x - c[0]) ** 2 + (y - c[1]) ** 2 + (z - c[2]) ** 2 < r * r
def at(f, p, order=1):
    q = (np.asarray(p) - LO) / H - .5; return nd.map_coordinates(f, q.T, order=order, mode='nearest')

def soft(b, sigma=1.0):
    """A smooth distance field, so that thin walls can be cut out of it without crumbling."""
    return nd.gaussian_filter(np.clip(signed(b), -6, 6), sigma)
def surface(f, faces, name=''):
    import fast_simplification as fs
    from skimage.measure import marching_cubes
    v, t, _, _ = marching_cubes(np.pad(f, 1, constant_values=4), 0); m = trimesh.Trimesh((v - .5) * H + LO, t[:, ::-1], process=True)
    keep = [p for p in m.split(only_watertight=False) if len(p.faces) > 500]; m = trimesh.util.concatenate(keep) if keep else m
    trimesh.smoothing.filter_taubin(m, iterations=16)
    if len(m.faces) > faces: v, t = fs.simplify(m.vertices.astype(np.float32), m.faces.astype(np.int32), target_reduction=1 - faces / len(m.faces), agg=6); m = trimesh.Trimesh(v, t)
    if m.volume < 0: m.invert()
    print(f'{name:12s} {len(m.faces):6d} faces  {m.volume / 1000:6.1f} ml  closed {m.is_watertight}  pieces {len(keep)}', flush=True); return m
