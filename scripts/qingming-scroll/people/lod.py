"""Turns pieces into meshes at three sizes: close, middle, far."""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from figures import *
import bpy
KINDS = dict(cloth=8, skin=14, mat=4, drawn=15, face=16, hair=17, patch=18, gauze=19, veil=20, wood=2, plain=0)
def grid_lod(p, level):
    X, W = p['X'], p['W']; nv, nu = X.shape[:2]; closed = p['closed']; big = p.get('rect') is not None
    if level == 2 and not big and not p.get('keep'): return None
    if big: nc = {0: 44 if nu > 60 else 22, 1: 18 if nu > 60 else 9, 2: 9 if nu > 60 else 5}[level]; nr = {0: max(8, int(nv * .56)), 1: max(5, int(nv * .24)), 2: max(3, int(nv * .115))}[level]
    else: f = p.get('thin', (1, .5, .3))[level]; nc = max(3 if not closed else 4, int(round(nu * f))) if nu > 3 else (3 if level == 0 else 2); nr = max(2, int(round(nv * f))); nc, nr = (min(nc, 18), min(nr, 6)) if level == 1 and closed else (nc, nr)
    if not closed: nc = min(nc, nu)
    nr = min(nr, nv); sm = {0: 0, 1: 2, 2: 6}[level] if big else 0; S = X
    if closed or big: S = blur(X, sm) if sm else X
    if sm: S[0], S[-1] = X[0], X[-1]
    br = p.get('waist')
    if sm and br: S[br] = X[br]
    N = normals(blur(X, 1 if big else 0) if closed or 'u' in p else X, closed or 'u' in p); u0, u1 = p.get('u', (0, 1)); wrap = closed or 'u' in p; t = np.linspace(0, 1, nc + 1) if wrap else np.linspace(0, 1, nc); w = np.linspace(0, 1, nr)
    # The neck keeps every row it has; it is where the cloth turns sharpest.
    if big and p['rect'][:2] == (0, 0) and level < 2: q = 4 - 2 * level; w = np.r_[np.arange(q), np.linspace(q + .4, nv - 1, nr - q + 2 - level)] / (nv - 1); nr = len(w)
    # So does the waist: without that row the coat closes over the belt.
    if br: w[1 + int(np.argmin(np.abs(w[1:-1] - br / (nv - 1))))] = br / (nv - 1)
    if br and level == 1: w = np.unique(np.r_[w, [min(nv - 1, max(0, br + q)) / (nv - 1) for q in (-3, 3)]]); nr = len(w)
    U, V = np.meshgrid(u0 + (u1 - u0) * t, w)
    if wrap: pos, nrm, wt = sample(S, U, V), sample(N, U, V), sample(W, U, V)
    else:
        b = U * (nu - 1); i = np.minimum(np.floor(b).astype(int), nu - 2); f = (b - i)[..., None]; g = lambda A: (lambda a: (lambda j, h: (a(j, i) * (1 - f) + a(j, i + 1) * f) * (1 - h) + (a(j + 1, i) * (1 - f) + a(j + 1, i + 1) * f) * h)(np.minimum(np.floor(V * (nv - 1)).astype(int), nv - 2), (V * (nv - 1) - np.minimum(np.floor(V * (nv - 1)).astype(int), nv - 2))[..., None]))(lambda j, i: A[j, i]); pos, nrm, wt = g(X), g(N), g(W)
    nrm = norm(nrm); fat = p.get('fat', (0, 0, 0))[level]
    if fat: out = norm((pos - pos.mean((0, 1))) * [1, 0, 1]); pos = pos + out * fat
    if 'on' in p:
        # The head of a sleeve borrows the light of the coat it is cut from.
        P, Q, top = p['on']; mx = np.array([-1, 1, 1]) if p.get('flip') else np.ones(3); q = Q[cKDTree(P).query((pos * mx).reshape(-1, 3))[1]].reshape(pos.shape) * mx * (-1 if p.get('flip') else 1); sg = np.sign((nrm * q).sum()) or 1; a = (1 - ss(top * .45, top * 1.25, V))[..., None]; nrm = norm(nrm * (1 - a) + q * sg * a); p['_part'] = (.10 + (-.06 if p.get('flip') else .06) * ss(top * .6, top * 2.2, V)).reshape(-1)
    m = U.shape[1]; a = (np.arange(nr - 1)[:, None] * m + np.arange(m - 1)).ravel(); T = np.concatenate([np.stack([a, a + m, a + 1], 1), np.stack([a + 1, a + m, a + m + 1], 1)])
    T = T[:, [0, 2, 1]]
    if big: x, y, w_, h_ = p['rect']; uv = np.stack([(x + .75 + (U % 1.0000001) * (w_ - 1.5)) / TILE, (y + .75 + V * (h_ - 1.5)) / TILE], -1)
    else:
        d = np.r_[0, np.cumsum(np.linalg.norm(np.diff(pos.mean(1), axis=0), axis=1))] if nr > 1 else np.zeros(nr); per = np.linalg.norm(np.diff(pos, axis=1), axis=-1).sum(1).max(); uv = np.stack([U * per * p.get('uvs', 1), np.broadcast_to(d[:, None], U.shape) * p.get('uvs', 1)], -1)
    # Which way is out: the grid was wound with columns going clockwise from above.
    fn = np.cross(pos.reshape(-1, 3)[T[:, 1]] - pos.reshape(-1, 3)[T[:, 0]], pos.reshape(-1, 3)[T[:, 2]] - pos.reshape(-1, 3)[T[:, 0]]); s = np.sign((fn * nrm.reshape(-1, 3)[T[:, 0]]).sum()); T = T if s > 0 else T[:, [0, 2, 1]]
    if p.get('flip'): nrm = -nrm; T = T[:, [0, 2, 1]]
    return pos.reshape(-1, 3), nrm.reshape(-1, 3), wt.reshape(-1, 32), uv.reshape(-1, 2), T
def decimate(v, T, count, uv=None, keep_edges=True):
    """Blender's collapse. Returns vertices, triangles and corner uvs."""
    if len(T) <= count and uv is None: return v, T, None
    m = bpy.data.meshes.new('d'); m.from_pydata(v.tolist(), [], T.tolist()); m.update()
    if uv is not None: l = m.uv_layers.new(name='uv'); l.data.foreach_set('uv', uv[T].ravel())
    o = bpy.data.objects.new('d', m); bpy.context.scene.collection.objects.link(o); q = o.modifiers.new('d', 'DECIMATE'); q.ratio = min(1, count / len(T)); q.use_collapse_triangulate = True; dg = bpy.context.evaluated_depsgraph_get(); dg.update(); e = o.evaluated_get(dg).to_mesh(); V = np.zeros(len(e.vertices) * 3); e.vertices.foreach_get('co', V); e.calc_loop_triangles(); F = np.zeros(len(e.loop_triangles) * 3, int); e.loop_triangles.foreach_get('vertices', F); C = None
    if uv is not None: Lp = np.zeros(len(e.loop_triangles) * 3, int); e.loop_triangles.foreach_get('loops', Lp); u = np.zeros(len(e.loops) * 2); e.uv_layers[0].data.foreach_get('uv', u); C = u.reshape(-1, 2)[Lp]
    bpy.data.objects.remove(o); bpy.data.meshes.remove(m); return V.reshape(-1, 3), F.reshape(-1, 3), C
def mesh_lod(p, level):
    v, n, T, W = p['v'], p['n'], p['T'], p['W']; k = p['lod'][level]
    if not k: return None
    V, F, C = decimate(v, T if not p.get('flip') else T[:, [0, 2, 1]], k, p.get('uv')); fn = norm(np.cross(v[T[:, 1]] - v[T[:, 0]], v[T[:, 2]] - v[T[:, 0]])) * (-1 if p.get('flip') else 1); sn = np.zeros_like(v); [np.add.at(sn, T[:, i], fn) for i in range(3)]; sn = norm(sn)
    if C is not None:
        key = np.round(np.concatenate([F.reshape(-1, 1).astype(float), C * 4096], 1)).astype(int); u, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True); V = V[F.reshape(-1)[first]]; uv = C[first]; F = inv.reshape(-1, 3)
    else: uv = np.stack([V[:, 0] + V[:, 2], V[:, 1]], 1)
    d, i = cKDTree(v).query(V, k=min(3, len(v))); w = 1 / (d + 1e-4) ** 2; w /= w.sum(1, keepdims=True); return V, norm((sn[i] * w[..., None]).sum(1)), (W[i] * w[..., None]).sum(1), uv, F
def lod(p, level): return (grid_lod if p['type'] == 'grid' else mesh_lod)(p, level)
