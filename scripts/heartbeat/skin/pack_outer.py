"""python pack_outer.py out/ raw/ : the skin with its poses, for pack.mjs"""
import sys, os, json, numpy as np
import pose as M
out, raw = sys.argv[1:3]; os.makedirs(raw, exist_ok=True); U = np.load(f'{out}/uv.npz'); V, N, T, uv = U['V'].astype(np.float64), U['N'], U['T'], U['uv']
s, k = M.squeeze(V), M.kick(V); print('moves', np.abs(s).max(0).round(1), np.abs(k).max(0).round(1))
def normals(P):
    # one normal per place, also across the seams of the unwrapping
    m = U['src']; fn = np.cross(P[T[:, 1]] - P[T[:, 0]], P[T[:, 2]] - P[T[:, 0]]); a = np.zeros((m.max() + 1, 3)); [np.add.at(a, m[T[:, i]], fn) for i in range(3)]; a /= np.linalg.norm(a, axis=1, keepdims=True) + 1e-12; return a[m]
n0, n1 = normals(V), normals(V + s); ao = np.load(f'{out}/ao.npy')[..., 0].astype(np.float32) if os.path.exists(f'{out}/ao.npy') else np.ones((8, 8), np.float32); z = ao.shape[0]
c = np.clip((uv * z).astype(int), 0, z - 1); A = ao[c[:, 1], c[:, 0]]
F = np.load(f'{out}/fields.npz'); from scipy import ndimage as nd
fd = lambda k: nd.map_coordinates(F[k].astype(np.float32) / 100, ((V - np.array([-78., -72., -76.])) / .5 - .5).T, order=1, mode='nearest')
off = np.minimum.reduce([fd(k) for k in ('vent', 'ra', 'la')]); st = lambda x, a, b: np.clip((x - a) / (b - a), 0, 1); own = st(np.minimum.reduce([fd('pulm'), fd('aorta'), fd('svc'), fd('pv')]), 2., .5)
y = V[:, 1]; far = np.maximum.reduce([own * st(y, 50, 80), st(fd('svc'), 2, .5) * np.maximum(st(y, 42, 70), st(-y, 46, 60)), st(fd('pulm'), 2, .5) * np.maximum(st(V[:, 0], -34, -50) * st(V[:, 2], 8, -6), st(V[:, 0], 22, 37) * st(V[:, 2], 14, -8)), st(fd('pv'), 2, .5) * st(off, .5, 5)]); far = far * far * (3 - 2 * far)
W = np.load('../b0/when.npz'); from scipy.spatial import cKDTree
d, i = cKDTree(W['p']).query(V); when = np.where(d < 9, W['t'][i], -1.); ves = np.minimum.reduce([fd('aorta'), fd('pulm'), fd('svc')]) < np.minimum.reduce([fd('vent'), fd('ra'), fd('la')]) - 1; when[ves] = -1
# where the muscle carries the signal, with a soft edge; the times are carried on a little way past it
live = (when >= 0).astype(float); m = U['src']; E = m[np.concatenate([T[:, [0, 1]], T[:, [1, 2]], T[:, [2, 0]]])]; E = np.concatenate([E, E[:, ::-1]]); n_ = m.max() + 1; import scipy.sparse as sp; G = sp.csr_matrix((np.ones(len(E)), (E[:, 0], E[:, 1])), (n_, n_)); G = sp.diags(1 / np.maximum(np.asarray(G.sum(1)).ravel(), 1)) @ G; a = np.zeros(n_); a[m] = live
# upper and lower rooms do not touch electrically: the groove between them stays dark
tw = np.full(n_, -1.); tw[m] = when; jump = (np.abs(tw[E[:, 0]] - tw[E[:, 1]]) > 22) & (tw[E] >= 0).all(1); gap = np.zeros(n_, bool); gap[E[jump].ravel()] = True; a[gap] = 0; a[np.unique(E[gap[E[:, 0]], 1])] = 0; print('groove', gap.sum())
for _ in range(6): a = .4 * a + .6 * (G @ a)
live = a[m]; ok = when >= 0; when[~ok] = when[ok][cKDTree(V[ok]).query(V[~ok])[1]]
for name, a, t in (('v', V, 'f4'), ('n', n0, 'f4'), ('q', n1, 'f4'), ('s', s, 'f4'), ('k', k, 'f4'), ('u', uv, 'f4'), ('a', A, 'f4'), ('w', far, 'f4'), ('t', when, 'f4'), ('l', live, 'f4'), ('f', T, 'u4')): np.asarray(a, t).tofile(f'{raw}/outer.{name}')
json.dump([dict(name='outer', n=len(V), f=len(T), uv=True, when=True)], open(f'{raw}/skins.json', 'w'))
