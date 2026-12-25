"""Nucleosome 1KX5 and DNA 1BNA (Protein Data Bank, CC0) made ready: turned face up, one carbon of the DNA at the origin, surfaces, and a crowd of neighbours."""
import numpy as np, json, gemmi
from skimage.measure import marching_cubes
from scipy.ndimage import gaussian_filter
from scipy.spatial import cKDTree
from scipy.spatial.transform import Rotation as Ro
S = __import__('os').environ.get('SCALE_SOURCES', 'sources/')
def read(f):
    st = gemmi.read_structure(S + f); P, E, C, N, I = [], [], [], [], []
    for ch in st[0]:
        for r in ch:
            if r.name in ('HOH', 'MN', 'CL', 'MG'): continue
            for a in r:
                if a.altloc not in ('\0', 'A'): continue
                P.append(a.pos.tolist()); E.append(a.element.name); C.append(ch.name); N.append(a.name); I.append(r.seqid.num)
    return np.array(P) / 10, np.array(E), np.array(C), np.array(N), np.array(I)   # nanometres
P, E, C, N, I = read('1KX5.cif'); dna = np.isin(C, ['I', 'J']); back = dna & np.isin(N, ['P', 'OP1', 'OP2', "O5'", "C5'", "C4'", "O4'", "C3'", "O3'", "C2'", "C1'"])
ph = P[dna & (N == 'P')]; mid = ph.mean(0); w, V = np.linalg.eigh(np.cov((ph - mid).T)); ax = V[:, 0]; x = V[:, 2]; y = np.cross(ax, x); M = np.stack([x, y, ax]); Q = (P - mid) @ M.T
cls = np.where(back, 0, np.where(dna, 1, 2 + np.select([np.isin(C, ['A', 'E']), np.isin(C, ['B', 'F']), np.isin(C, ['C', 'G'])], [0, 1, 2], 3)))
# HOME: a carbon of the DNA backbone that nothing covers when seen from above, with the ring running past it.
best = None
for flip in (1, -1):
    q = Q * (1, flip, flip); t = cKDTree(q[:, :2])
    for k in np.where(back & (E == 'C') & np.isin(N, ["C5'", "C4'", "C3'"]))[0]:
        if abs(I[k]) > 60 or abs(I[k]) < 12: continue
        nb = [j for j in t.query_ball_point(q[k, :2], .30) if j != k]; clear = q[k, 2] - max(q[j, 2] for j in nb); wide = q[t.query_ball_point(q[k, :2], 1.6)][:, 2].max() - q[k, 2]; score = min(clear, .1) * 4 - wide
        if best is None or score > best[0]: best = (score, k, flip, clear, wide)
_, k, flip, clear, wide = best; q = Q * (1, flip, flip); a = np.arctan2(q[k, 1], q[k, 0]); turn = Ro.from_euler('z', np.radians(205) - a).as_matrix(); q = q @ turn.T; q -= q[k]
print('home', C[k], I[k], N[k], 'clear', round(clear, 3), 'above', round(wide, 3), 'extent', np.ptp(q, 0))
# Straight pieces of DNA lead away from both ends.
p1, e1, c1, n1, i1 = read('1BNA.cif'); b1 = np.isin(n1, ['P', 'OP1', 'OP2', "O5'", "C5'", "C4'", "O4'", "C3'", "O3'", "C2'", "C1'"])
bp = np.array([p1[((c1 == 'A') & (i1 == j)) | ((c1 == 'B') & (i1 == 25 - j))].mean(0) for j in range(1, 13)]); m1 = bp.mean(0); d = np.linalg.svd(bp - m1)[2][0]; d = d * np.sign(d @ (bp[-1] - bp[0])); u = np.cross(d, [1, 0, 0]); u /= np.linalg.norm(u); F = np.stack([u, np.cross(d, u), d]); u1 = (p1 - m1) @ F.T
arms, acls, ael = [], [], []
def base_mid(j): return q[((C == 'I') & (I == j)) | ((C == 'J') & (I == -j))].mean(0)
for sg in (-1, 1):
    end, inner = base_mid(72 * sg), base_mid(66 * sg); t = end - inner; t /= np.linalg.norm(t); t[2] *= .6; t /= np.linalg.norm(t); a = np.cross(t, [0, 0, 1.]); a /= np.linalg.norm(a); R = np.stack([a, np.cross(t, a), t])
    for n in range(2): z = 2.35 + n * 4.03; rot = Ro.from_euler('z', np.radians(411.4 * n + 40)).as_matrix(); arms.append((u1 @ rot.T + (0, 0, z)) @ R + end); acls.append(np.where(b1, 0, 1)); ael.append(e1)
A = np.concatenate([q] + arms); AC = np.concatenate([cls] + acls); AE = np.concatenate([E] + ael)
def surface(p, c, h, sig, lev):
    lo = p.min(0) - .8; n = np.ceil((p.max(0) + .8 - lo) / h).astype(int); g = np.zeros(n, np.float32); ij = np.round((p - lo) / h).astype(int); np.add.at(g, tuple(ij.T), 1); g = gaussian_filter(g, sig / h); v, f, _, _ = marching_cubes(g, lev * g[g > 0].mean() if lev < 0 else lev * g.max(), spacing=(h, h, h)); v += lo; near = cKDTree(p).query(v)[1]; return v.astype(np.float32), f.astype(np.int32), c[near]
sv, sf, sc = surface(A, AC, .11, .155, .16); lv, lf, lc = surface(A, AC, .26, .34, .17); print('surface', len(sf), len(lf))
el = {'C': 0, 'N': 1, 'O': 2, 'P': 3, 'S': 4}
# ---- a crowd: fibres of nucleosomes, thick in some places and open in others
rng = np.random.default_rng(31); W, Z0, Z1 = 2600., -215., -4.; dens = 78000 / 1e9 * 1.45; want = int(dens * (2 * W) ** 2 * (Z1 - Z0)); L = 420; ch = want // L + 1; pos = np.stack([rng.uniform(-W, W, ch), rng.uniform(-W, W, ch), rng.uniform(Z0, Z1, ch)], 1); d = rng.normal(0, 1, (ch, 3)); d /= np.linalg.norm(d, axis=1)[:, None]; pts, dirs = [], []
G = 128
def field(sig, seed): f = gaussian_filter(np.random.default_rng(seed).standard_normal((G, G)), sig, mode='wrap'); return f / f.std()
f1, f2 = field(5, 1), field(2, 2)
for j in range(L):
    d = d + rng.normal(0, .42, d.shape) - np.c_[np.zeros((ch, 2)), .25 * np.sign(pos[:, 2] - (Z0 + Z1) / 2) * (np.abs(pos[:, 2] - (Z0 + Z1) / 2) > (Z1 - Z0) * .38)]; d /= np.linalg.norm(d, axis=1)[:, None]; pos = pos + d * 11.5; pos[:, :2] = (pos[:, :2] + W) % (2 * W) - W; pos[:, 2] = np.clip(pos[:, 2], Z0, Z1); s = np.cross(d, rng.normal(0, .3, d.shape) + [0, 0, 1]); s /= np.linalg.norm(s, axis=1)[:, None] + 1e-9; pts.append(pos + s * 5.5 * (1 if j % 2 else -1)); dirs.append(d.copy())
pts, dirs = np.concatenate(pts), np.concatenate(dirs); iu = ((pts[:, 0] + W) / (2 * W) * G).astype(int) % G; iv = ((pts[:, 1] + W) / (2 * W) * G).astype(int) % G; thick = f1[iv, iu] * .8 + f2[iv, iu] * .6; home = np.exp(-(np.hypot(pts[:, 0], pts[:, 1]) / 170) ** 2); thick = thick * (1 - home) + 1.1 * home; keep = rng.random(len(pts)) < np.clip(.62 + thick * .42, .07, 1); pts, dirs = pts[keep], dirs[keep]
ctr = (q[dna].max(0) + q[dna].min(0)) / 2; tr = cKDTree(pts); bad = set()
# Room around HOME; nobody may stand on anybody.
r = np.hypot(pts[:, 0] - ctr[0], pts[:, 1] - ctr[1]); bad |= set(np.where((r < 9.5) & (pts[:, 2] > ctr[2] - 10))[0]); bad |= set(np.where((np.hypot(pts[:, 0] - ctr[0] * .5, pts[:, 1] - ctr[1] * .5) < 13.5) & (pts[:, 2] > ctr[2] - 5))[0]); near = np.where(np.abs(pts).max(1) < 340)[0]
for a, b in tr.query_pairs(7.6): bad.add(b)
ok = np.ones(len(pts), bool); ok[list(bad)] = False; pts, dirs = pts[ok], dirs[ok]; n = len(pts); print('nucleosomes', n)
eul = Ro.random(n, random_state=3).as_euler('xyz'); inside = np.abs(pts[:, :2]).max(1)
np.savez_compressed('chroma.npz', atoms=A.astype(np.float32), cls=AC.astype(np.int8), el=np.array([el[e] for e in AE], np.int8), sv=sv, sf=sf, sc=sc.astype(np.int8), lv=lv, lf=lf, lc=lc.astype(np.int8), ctr=ctr, pts=pts.astype(np.float32), eul=eul.astype(np.float32))
m = (np.hypot(A[:, 0], A[:, 1]) < 1.35) & (A[:, 2] > -1.5); o = np.argsort(np.linalg.norm(A[m], axis=1)); B = A[m][o]; json.dump({'xyz': np.round(B, 4).tolist(), 'el': [el[e] for e in AE[m][o]], 'cls': AC[m][o].tolist()}, open('near-atoms.json', 'w')); print('near atoms', m.sum(), B[:4], AE[m][o][:4])
