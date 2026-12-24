"""Finds the hand area, takes the steps of the scan out of the glaze and leaves out what no one can see. usage: python -I brain-3.py <scan folder> <work folder>"""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np; from freesurfer import *
R, B = sys.argv[1:3]; d = np.load(B + '/brain-full.npz'); v, f, n, g, hol = (d[k] for k in ('v', 'f', 'n', 'g', 'hol')); ao = np.load(B + '/ao.npy'); c = d['counts']
print('ao', np.percentile(ao, [1, 10, 25, 50, 75, 90, 99]).round(3))
# hand area: MNI305 of the hand knob, back through the volunteer's own transform
M = np.array([l.split() for l in open(R + '/talairach.xfm').read().replace(';', '').strip().split('\n')[-3:]], float); _, _, _, cras = mgz(R + '/aseg.mgz'); ras = lambda w: np.stack([w[:, 0], -w[:, 2], w[:, 1]], 1) + cras; mni = ras(v) @ M[:, :3].T + M[:, 3]
left = np.arange(len(v)) < c[0]; crown = left & (g == 1) & (ao > .72); t = np.array([-38, -24, 62.]); k = np.where(crown)[0]; o = k[np.argsort(((mni[k] - t) ** 2).sum(1))[:12]]
for i in o: print(i, v[i].round(1), mni[i].round(1), n[i].round(2), round(ao[i], 2), round(hol[i], 3))
# a light smoothing takes the steps of the scan out of the glaze; most near the arrays, where the eye comes closest
e = np.concatenate([f[:, [0, 1]], f[:, [1, 2]], f[:, [2, 0]]]); mid = np.array([-34.2, 46.3, 13.3]); w = np.clip(1 - (np.linalg.norm(v - mid, axis=1) - 26) / 12, 0, 1)[:, None]
def nb(x): t = np.zeros_like(x); c_ = np.zeros(len(x)); np.add.at(t, e[:, 0], x[e[:, 1]]); np.add.at(t, e[:, 1], x[e[:, 0]]); np.add.at(c_, e[:, 0], 1); np.add.at(c_, e[:, 1], 1); return t / c_[:, None]
for k in range(16): lam = .5 if k % 2 == 0 else -.52; v = v + lam * (.35 + .65 * w) * (nb(v) - v)
n2 = np.zeros_like(v); a_ = np.cross(v[f[:, 1]] - v[f[:, 0]], v[f[:, 2]] - v[f[:, 0]]); [np.add.at(n2, f[:, k], a_) for k in range(3)]; n2 /= np.maximum(np.linalg.norm(n2, axis=1, keepdims=True), 1e-9); n = n2 * np.sign((n2 * n).sum(1, keepdims=True) + 1e-9) 
for _ in range(3): m = nb(n); n = n + .6 * w * (m - n); n /= np.linalg.norm(n, axis=1, keepdims=True)
s1 = np.stack([ao, hol], 1)
for _ in range(3): s1 = s1 + .5 * w * (nb(s1) - s1)
ao, hol = s1.T; print('near the arrays', int((w > 0).sum()))
np.concatenate([v, n], 1).astype('<f4').tofile(B + '/full.vn'); f.astype('<u4').tofile(B + '/full.f'); np.stack([ao, hol, g], 1).astype('<f4').tofile(B + '/full.a'); np.array(c, '<u4').tofile(B + '/full.c')
# faces that no one outside can ever see (the walls deep inside the folds) are left out
op = ao.copy()
for _ in range(2):
    for a, b in ((0, 1), (1, 2), (2, 0)): m = np.maximum(op[f[:, a]], op[f[:, b]]); np.maximum.at(op, f[:, a], m); np.maximum.at(op, f[:, b], m)
keep = op[f].max(1) > .006; print('seen faces', keep.sum(), 'of', len(f)); f[keep].astype('<u4').tofile(B + '/full.f')
