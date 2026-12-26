"""python inner.py out/ : the inside of the heart as one closed surface, with the muscle ridges (trabeculae) that real chambers have. Scans of whole bodies are too coarse to show them, so they are drawn: which way they run and how thick they are follows anatomy, where each one lies does not."""
import sys, os, pickle, numpy as np, trimesh, time
from scipy import ndimage as nd
import field as F
F.H = .5; F.N = np.ceil((F.HI - F.LO) / F.H).astype(int)
from field import C, LO
H, N = F.H, F.N; out = sys.argv[1]; t0 = time.time(); log = lambda *a: print(f'{time.time() - t0:6.1f}s', *a, flush=True)
S1 = pickle.load(open('../b0/stage1.pkl', 'rb')); apex, up, L, mc, tc, e1, e2 = [S1[k].astype(np.float32) if hasattr(S1[k], 'astype') else S1[k] for k in ('apex', 'up', 'L', 'mc', 'tc', 'e1', 'e2')]
R = np.load(f'{out}/rooms.npz'); h6 = .6; n6 = R['lv'].shape
ax = [((np.arange(N[i]) + .5) * H) / h6 - .5 for i in range(3)]
def finer(a):
    """From the 0.6 mm grid to the 0.5 mm one."""
    for i in range(3):
        c = np.clip(ax[i], 0, a.shape[i] - 1); lo = np.minimum(c.astype(int), a.shape[i] - 2); f = (c - lo).astype(np.float32); sh = [1, 1, 1]; sh[i] = -1; a = np.take(a, lo, i) * (1 - f.reshape(sh)) + np.take(a, lo + 1, i) * f.reshape(sh)
    return a.astype(np.float32)
g = lambda k: finer(R[k].astype(np.float32) / 1000)
skin = np.load(f'{out}/fields.npz')['skin'].astype(np.float32) / 100
lv, rv, ra, la, pap = g('lv'), g('rv'), g('ra'), g('la'), g('pap'); pipe = np.minimum.reduce([g(k) for k in ('p_aorta', 'p_pulm', 'p_svc', 'p_ivc', 'p_veins')]); arteries = np.minimum(g('p_aorta'), g('p_pulm'));
def far(a, cap=40): return np.where(a < 0, np.maximum(-nd.distance_transform_edt(a < 0).astype(np.float32) * H, -cap), np.minimum(np.maximum(nd.distance_transform_edt(a > 0).astype(np.float32) * H, a * (a < 1)), cap)).astype(np.float32)
artD, rvD, lvD, raD = far(arteries), far(rv), far(lv), far(ra); log('rooms')
X, Y, Z = np.meshgrid(*[(LO[i] + (np.arange(N[i]) + .5) * H).astype(np.float32) for i in range(3)], indexing='ij', sparse=True)
ridge = np.zeros(tuple(N), np.float32); rods = np.full(tuple(N), 9, np.float32)
def vol(seed, m=64): a = nd.gaussian_filter(np.random.default_rng(seed).standard_normal((m, m, m)).astype(np.float32), 1.3, mode='wrap'); return a / a.std()
def chamber(field, true, big, seed, low, top):
    """Ridges and rods in one chamber. They run from the tip to the base, lean to the side, join and part again."""
    band = np.flatnonzero((field < 1.5) & (true > -8)); i = np.unravel_index(band, tuple(N)); p = np.stack([X[i[0], 0, 0], Y[0, i[1], 0], Z[0, 0, i[2]]], 1); d = true.reshape(-1)[band]; q = p - apex; h = q @ up; u = h / L
    ok = (u > low - .1) & (u < top + .1); band, p, d, q, h, u = band[ok], p[ok], d[ok], q[ok], h[ok], u[ok]; warp = vol(seed + 9); W = np.stack([nd.map_coordinates(warp, ((p + 40 * k) * (3.4 / 22) % 64).T, order=1, mode='grid-wrap') for k in range(3)], 1)
    lean = unit(up[None] + W * .42); side = q - (q * lean).sum(1, keepdims=True) * lean; n = lambda s, mm, long: nd.map_coordinates(vol(s), ((side / mm + ((q * lean).sum(1) / long)[:, None] * up[None]) * 3.4 % 64).T, order=1, mode='grid-wrap')
    ease = lambda x, a, b: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1)); art = artD.reshape(-1)[band]; m = ease(u, low - .06, low + .06) * ease(u, top + .08, top - .08) * ease(art, 5, 17)
    a = n(seed, big, big * 6.5); b = n(seed + 1, big * .55, big * 3.6); r = np.clip(1 - np.abs(a) * 1.25, 0, 1) ** 1.0 * .85 + np.clip(1 - np.abs(b) * 1.1, 0, 1) * .16; ridge.reshape(-1)[band] = np.maximum(ridge.reshape(-1)[band], m * r * big * .78)
    c1, c2 = n(seed + 2, big * 1.7, big * 6), n(seed + 3, big * 1.7, big * 6); tube = (np.hypot(c1, c2) * big * .68 - big * .21); shell = np.clip(np.maximum(d + 1.0, -6.4 - d), 0, None); rods.reshape(-1)[band] = np.minimum(rods.reshape(-1)[band], tube + shell * .8 + (1 - m) * 5)
unit = lambda a: a / (np.linalg.norm(a, axis=1, keepdims=True) + 1e-9)
chamber(lv, lvD, 3.3, 20, .02, .70); chamber(rv, rvD, 4.7, 40, .04, .82); log('ridges')
# comb muscles of the right atrium
band = np.flatnonzero((ra < 1.5) & (raD > -5)); i = np.unravel_index(band, tuple(N)); p = np.stack([X[i[0], 0, 0], Y[0, i[1], 0], Z[0, 0, i[2]]], 1); W = np.stack([nd.map_coordinates(vol(77), ((p + 40 * k) * (3.4 / 26) % 64).T, order=1, mode='grid-wrap') for k in range(3)], 1); k_ = p[:, 1] * .75 + p[:, 2] * .35 + W[:, 0] * 3.2; comb = np.clip(np.cos(k_ * 2 * np.pi / 5.2) * .5 + .5, 0, 1) ** 1.6; front = np.clip((p[:, 2] + 6) / 14, 0, 1) * np.clip((artD.reshape(-1)[band] - 3) / 8, 0, 1) * np.clip((rvD.reshape(-1)[band] - 4) / 9, 0, 1); ridge.reshape(-1)[band] = np.maximum(ridge.reshape(-1)[band], comb * front * 2.1); log('comb')
room = np.minimum.reduce([lv, rv, ra, la, pipe]); space = np.maximum(room + ridge, -(np.minimum(np.maximum(pap, -9), 9))); space = np.maximum(space, -rods); space = np.maximum(space, skin + 1.5); space = nd.gaussian_filter(space, .85)
from skimage.measure import marching_cubes
v, t, _, _ = marching_cubes(np.pad(space, 1, constant_values=4), 0); m = trimesh.Trimesh((v - .5) * H + LO, t[:, ::-1], process=True); ps = sorted(m.split(only_watertight=False), key=lambda q: -len(q.faces)); print('pieces', [len(q.faces) for q in ps[:8]]); keep = [q for q in ps if len(q.faces) > 1500 and q.is_watertight]; m = trimesh.util.concatenate(keep); trimesh.smoothing.filter_taubin(m, iterations=6)
if m.volume < 0: m.invert()
import fast_simplification as fs


def closed(t):
    # no open rim: every edge is walked as often one way as the other. That is all the cut face needs.
    e = np.concatenate([t[:, [0, 1]], t[:, [1, 2]], t[:, [2, 0]]]).astype(np.int64); n_ = e.max() + 1; one, two = np.sort(e[:, 0] * n_ + e[:, 1]), np.sort(e[:, 1] * n_ + e[:, 0]); return bool((one == two).all())
low = trimesh.Trimesh(m.vertices.astype(np.float32), m.faces.astype(np.int32), process=False)
for step in range(40):
    if len(low.faces) <= 140000: break
    best = None
    for agg in (4, 3, 2, 5, 1, 6, 7):
        v, t = fs.simplify(low.vertices.astype(np.float32), low.faces.astype(np.int32), target_reduction=1 - max(130000, len(low.faces) * .6) / len(low.faces), agg=agg); q_ = trimesh.Trimesh(v, t)
        if closed(q_.faces) and len(q_.faces) < .97 * len(low.faces): best = q_; break
    if best is None: break
    low = best
print('kept', len(low.faces), closed(low.faces));  log('inside', len(m.faces), '->', len(low.faces), round(low.area), 'mm2', round(low.volume / 1000), 'ml', low.is_watertight)
low.invert()   # its outer side looks into the room
os.makedirs(f'{out}/in', exist_ok=True); pickle.dump(dict(low=(np.asarray(low.vertices, np.float32), np.asarray(low.faces, np.int32), np.asarray(low.vertex_normals, np.float32))), open(f'{out}/in/skin.pkl', 'wb'))
q = lambda a, per=100: np.clip(np.round(np.clip(a, -300, 300) * per), -32767, 32767).astype(np.int16)
np.savez(f'{out}/in/fields.npz', lv=q(lvD), rv=q(rvD), ra=q(ra), la=q(la), pipe=q(pipe), art=q(artD), aorta=q(g('p_aorta')), pap=q(pap), ridge=q(ridge), rods=q(rods), space=q(space))
low.export(f'{out}/in/low.ply'); log('done')
