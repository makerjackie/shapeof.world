"""python shape.py parts/ stage1.pkl out/ : one continuous outer skin for the whole heart, with the fat that real hearts carry.
Everything under the epicardium (muscle, fat, coronary vessels, roots of the great vessels) is one surface, as in life."""
import sys, os, pickle, numpy as np, trimesh, time
from scipy import ndimage as nd
import field as F
F.H = .5; F.N = np.ceil((F.HI - F.LO) / F.H).astype(int)
from field import load, solid, union, signed, grid, at, C, LO
H = F.H; N = F.N; d, st, out = sys.argv[1:4]; os.makedirs(out, exist_ok=True); t0 = time.time()
log = lambda *a: print(f'{time.time() - t0:6.1f}s', *a, flush=True)
S1 = pickle.load(open(st, 'rb')); apex, up, L = S1['apex'], S1['up'], S1['L']
def sdf(b, sigma=1.2, far=16):
    return nd.gaussian_filter(np.clip(signed(b), -far, far), sigma)
def smin(a, b, k):
    h = np.clip(.5 + .5 * (b - a) / k, 0, 1); return b * (1 - h) + a * h - k * h * (1 - h)
cl = lambda b, n=3: nd.binary_closing(b, iterations=n)
X, Y, Z = grid(); cut = lambda p, n: ((X + C[0] - p[0]) * n[0] + (Y + C[1] - p[1]) * n[1] + (Z + C[2] - p[2]) * n[2]) / np.linalg.norm(n)
lvrv = union(load(d, 'Cavity of left ventricle')), union(load(d, 'Cavity of right ventricle'))
vent = sdf(cl(union(load(d, 'Wall of ventricle')) | lvrv[0] | lvrv[1])); dL, dR = [nd.distance_transform_edt(~b).astype(np.float32) * H for b in lvrv]
ra = sdf(cl(union(load(d, 'Wall of right atrium')) | union(load(d, 'Cavity of right atrium')))); la = sdf(cl(union(load(d, 'Wall of left atrium')) | union(load(d, 'Cavity of left atrium'))))
aorta = sdf(cl(union(load(d, 'Ascending aorta', 'Arch of aorta', 'Brachiocephalic artery', 'Left common carotid', 'Left subclavian artery', skip=('Bronchial',)))))
aorta = np.maximum(aorta, np.minimum(cut((0, 1364, 0), (0, -1, 0)), -(Z + 14 + C[2]))); aorta = np.maximum(aorta, cut((0, 1405, 0), (0, 1, 0))); aorta = np.maximum(aorta, np.minimum(cut((3, 1398, 10), (-.72, .69, 0)), 13 - C[0] - X))
pulm = sdf(cl(union(load(d, 'Pulmonary trunk', 'Left pulmonary artery', 'Right pulmonary artery')))); pulm = np.maximum.reduce([pulm, cut((62, 0, 0), (1, 0, 0)), cut((-45, 0, 0), (-1, 0, 0))])
svc = np.maximum(sdf(cl(union(load(d, 'Superior vena cava')))), cut((0, 1386, 0), (0, 1, 0))); ivc = np.maximum(sdf(cl(union(load(d, 'Inferior vena cava')))), cut((0, 1245, 0), (0, -1, 0)))
pv = sdf(cl(union(load(d, 'pulmonary vein')))); pv = np.maximum.reduce([pv, cut((70, 0, 0), (1, 0, 0)), cut((-34, 0, 0), (-1, 0, 0)), cut((0, 0, -41), (0, 0, -1)), cut((0, 1346, 0), (0, 1, 0))])
log('solids')
arts = load(d, 'coronary artery', 'interventricular artery', 'interventricular branch', skip=('Septal', 'septal', 'Coronary sinus')); vns = load(d, 'Anterior interventricular vein', 'Coronary sinus', 'Posterior vein of left ventricle')
A, V = union(arts), union(vns); dA, dV = [nd.distance_transform_edt(~b).astype(np.float32) * H for b in (A, V)]; sA, sV = sdf(A, .8), sdf(V, .8); log('coronaries', A.sum() * H ** 3 / 1000, V.sum() * H ** 3 / 1000)
# ---- noise on the grid
rng = np.random.default_rng(5)
def noise(mm, seed):
    """Smooth noise with features of about mm, zero mean, unit spread."""
    r = np.random.default_rng(seed); n = [max(4, int(np.ceil(s * H / mm)) + 3) for s in N]; a = r.standard_normal(n).astype(np.float32); f = nd.zoom(a, [s / (m - 3) * 1.02 for s, m in zip(N, n)], order=3)[tuple(slice(0, s) for s in N)]; return f / f.std()
great = np.minimum(aorta, pulm); at_ = np.minimum(ra, la)
g = lambda a, s: np.exp(-(np.maximum(a, 0) / s) ** 2)
n5, n9, n16 = noise(5.5, 1), noise(10, 2), noise(18, 3)
right = np.clip((dL - dR) / 12, -1, 1) * .5 + .5  # 1 over the right ventricle, 0 over the left
high = ((X * up[0] + Y * up[1] + Z * up[2]) - apex @ up) / L  # 0 at the tip, 1 at the valve plane
base = np.clip((high - .62) / .4, 0, 1); base = base * base * (3 - 2 * base)
fat = 5.2 * g(at_, 5.5) * g(vent, 6.5)                                # the groove between atria and ventricles, always packed with fat
fat = np.maximum(fat, 4.2 * g(great, 7) * g(vent, 9))                 # around the roots of the great vessels
trunk = [m for m in arts if any(k in m.metadata['name'] for k in ('Trunk of', 'Circumflex', 'Posterior interventricular'))]; Tb = union(trunk); dT = nd.distance_transform_edt(~Tb).astype(np.float32) * H; sT = sdf(Tb, 1.0); MAIN = union([m for m in trunk if 'Trunk of' in m.metadata['name']]); sM = sdf(MAIN, 1.0)
fat = np.maximum(fat, 2.9 * g(dT, 4.6 + 3.5 * base) * (vent < 9)); fat = np.maximum(fat, 1.15 * g(dA, 2.6) * (vent < 9)); fat = np.maximum(fat, 1.25 * g(dV, 2.8) * (vent < 9))   # along the coronary vessels
fat = fat + (.55 * right * (.25 + .6 * np.clip(n16, -1.2, 1.6)) + 1.0 * base * (.55 + .5 * n9)).clip(0) * (vent < 7)   # over the right ventricle and near the base
fat = np.maximum(fat * (1 + .22 * n5 + .20 * n9), 0) * g(pv, 40); log('fat', float(fat[np.abs(vent) < 1].mean()))
ear = g(np.sqrt((X + C[0] - 2) ** 2 + (Y + C[1] - 1338) ** 2 + (Z + C[2] - 52) ** 2), 20); at_ = at_ - ear * (1.1 * noise(6.5, 7) + .8 * noise(3.6, 8) + .6)
fat = fat * (1 - .42 * g(dT, 1.7))   # the main vessels lie half sunk between two banks of fat
heart = smin(vent - .72 * fat, at_, 2.4); heart = smin(heart, great, 4.2); heart = smin(heart, np.minimum(svc, ivc), 4.); heart = smin(heart, pv, 3.)
fill = np.minimum(at_, great) - .55 * fat; heart = smin(heart, fill, 2.5)
# ---- the coronary vessels, laid along their scanned course so that they lie half sunk in the surface
from scipy import sparse; from scipy.sparse.csgraph import dijkstra; from scipy.spatial import cKDTree
def middle(m):
    v, e = np.asarray(m.vertices), m.edges_unique; l = np.linalg.norm(v[e[:, 0]] - v[e[:, 1]], axis=1) + 1e-6; n = len(v); gr = sparse.coo_matrix((np.r_[l, l], (np.r_[e[:, 0], e[:, 1]], np.r_[e[:, 1], e[:, 0]])), (n, n)).tocsr()
    q = dijkstra(gr, indices=0); q[~np.isfinite(q)] = -1; one = int(np.argmax(q)); q = dijkstra(gr, indices=one); ok = np.isfinite(q); k = np.floor(q[ok] / 1.6).astype(int); c = np.stack([np.bincount(k, v[ok, i]) for i in range(3)], 1) / np.maximum(np.bincount(k), 1)[:, None]; c = c[np.bincount(k) > 2]; r = np.median(np.linalg.norm(v[ok] - c[np.clip(k, 0, len(c) - 1)], axis=1)) if len(c) else 1
    return c, r
grad = lambda f, p: np.stack([at(f, p + np.eye(3)[i] * .8) - at(f, p - np.eye(3)[i] * .8) for i in range(3)], 1) / 1.6
def lay(p, r, sunk, wander, seed):
    """Smooth, slightly winding, and pulled to the surface."""
    s_ = np.r_[0, np.cumsum(np.linalg.norm(np.diff(p, axis=0), axis=1))]; n = max(6, int(s_[-1] / .5)); u = np.linspace(0, s_[-1], n); p = np.stack([np.interp(u, s_, p[:, i]) for i in range(3)], 1)
    for _ in range(24): p[1:-1] = (p[:-2] + 2 * p[1:-1] + p[2:]) / 4
    rr = np.random.default_rng(seed); w = sum(a_ * np.sin(u / l_ * 2 * np.pi + rr.random() * 6.28) for a_, l_ in ((1, 17), (.55, 8.5), (.25, 4.6)))
    for it in range(14):
        g_ = grad(heart, p); g_ /= np.linalg.norm(g_, axis=1, keepdims=True) + 1e-6
        if it == 6: t_ = np.gradient(p, axis=0); side = np.cross(t_, g_); side /= np.linalg.norm(side, axis=1, keepdims=True) + 1e-6; p = p + side * (w * wander * np.clip(np.minimum(u, u[-1] - u) / 6, 0, 1))[:, None]
        p = p - g_ * np.clip(at(heart, p) + sunk * r, -1.5, 1.5)[:, None] * .7
        if it < 11: p[1:-1] = (p[:-2] + 2 * p[1:-1] + p[2:]) / 4
    return p
TP, TR, TK = [], [], []
for i, m in enumerate(arts + vns):
    nm = m.metadata['name']; vein = i >= len(arts); c, r0 = middle(m)
    if len(c) < 4: continue
    big = 'Trunk of' in nm; r1 = 1.95 if big else 1.35 if 'Circumflex' in nm or 'Posterior interventricular' in nm else min(max(r0 * .8, .6), .95)
    if vein: r1 = 1.7 if 'Coronary sinus' in nm else 1.25 if len(m.vertices) > 400 else .95
    if heart_far := at(vent, c).mean() > 9: continue
    root = at(np.minimum(great, at_), c); c = c if root[0] < root[-1] else c[::-1]; p = lay(c, r1, .42 if big else .62 if not vein else .8, .55 if big else .4, i); u = np.linspace(0, 1, len(p)); TP.append(p); TR.append(r1 * (1 - .45 * u ** 1.3 if big else 1 - .35 * u)); TK.append(np.full(len(p), 2 if big else 1 if vein else 0)); print(nm[:60], 'r', round(r1, 2), 'length', round(len(p) * .5), 'mm') if big or vein else None
TP, TR, TK = np.concatenate(TP), np.concatenate(TR), np.concatenate(TK); np.savez(f'{out}/tubes.npz', P=TP.astype(np.float32), R=TR.astype(np.float32), K=TK)
near_ = np.flatnonzero(np.abs(heart) < 4); ii = np.unravel_index(near_, tuple(N)); q = np.stack([LO[k] + (ii[k] + .5) * H for k in range(3)], 1); dd, jj = cKDTree(TP).query(q, workers=8, distance_upper_bound=6); ok = np.isfinite(dd); tube = np.full(tuple(N), 5, np.float32); tube.reshape(-1)[near_[ok]] = dd[ok] - TR[jj[ok]]
heart = smin(heart, tube, .9); log('laid', len(TP), 'points')
muscle = np.minimum(np.minimum(vent, ra), la)
heart = nd.gaussian_filter(heart, .6); log('field')
def skin(f, h=H):
    from skimage.measure import marching_cubes
    v, t, _, _ = marching_cubes(np.pad(f, 1, constant_values=4), 0); m = trimesh.Trimesh((v - .5) * h + LO, t[:, ::-1], process=True); p = max(m.split(only_watertight=False), key=lambda q: len(q.faces))
    trimesh.smoothing.filter_taubin(p, iterations=10)
    if p.volume < 0: p.invert()
    return p
hi = skin(heart); log('skin', len(hi.faces), 'faces', round(hi.area), 'mm2', round(hi.volume / 1000), 'ml', hi.is_watertight)
import fast_simplification as fs
def less(m, faces): v, t = fs.simplify(m.vertices.astype(np.float32), m.faces.astype(np.int32), target_reduction=1 - faces / len(m.faces), agg=5); return trimesh.Trimesh(v, t)
low = less(hi, 90000); log('low', len(low.faces), low.is_watertight)
mid = skin(nd.zoom(heart, .5, order=1), h=H * N[0] / nd.zoom(heart[:, :1, :1], (.5, 1, 1), order=1).shape[0]) if False else less(hi, 260000)
pickle.dump({k: (np.asarray(m.vertices, np.float32), np.asarray(m.faces, np.int32), np.asarray(m.vertex_normals, np.float32)) for k, m in dict(hi=hi, mid=mid, low=low).items()}, open(f'{out}/skin.pkl', 'wb'))
q = lambda a, per: np.clip(np.round(a * per), -32767, 32767).astype(np.int16)
np.savez(f'{out}/fields.npz', vent=q(vent, 100), ra=q(ra, 100), la=q(la, 100), aorta=q(aorta, 100), pulm=q(pulm, 100), svc=q(np.minimum(svc, ivc), 100), pv=q(pv, 100), dA=q(np.minimum(dA, 60), 100), dV=q(np.minimum(dV, 60), 100), fat=q(fat, 1000), dL=q(np.minimum(dL, 60), 100), dR=q(np.minimum(dR, 60), 100), skin=q(heart, 100))
pickle.dump(dict(art=[(np.asarray(m.vertices), np.asarray(m.faces), m.metadata['name']) for m in arts], vein=[(np.asarray(m.vertices), np.asarray(m.faces), m.metadata['name']) for m in vns]), open(f'{out}/cor.pkl', 'wb'))
hi.export(f'{out}/hi.ply'); log('done')
