"""One real brain (volunteer 0002 of AOMIC-PIOP1, CC0): both hemispheres, cerebellum and brainstem, in millimetres. x right, y up, z towards the back; written as npz.
usage: python -I brain-1.py <folder with lh.pial, rh.pial, lh.aparc.annot, rh.aparc.annot, aseg.mgz, talairach.xfm> <work folder>"""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np; from freesurfer import *; from scipy.ndimage import gaussian_filter, zoom; from skimage.measure import marching_cubes
R, OUT = sys.argv[1:3]; parts = []
GROUP = {**dict.fromkeys(['precentral', 'paracentral'], 1), **dict.fromkeys(['postcentral', 'supramarginal'], 2), **dict.fromkeys(['pericalcarine', 'cuneus', 'lingual', 'lateraloccipital'], 3), **dict.fromkeys(['superiortemporal', 'transversetemporal', 'bankssts'], 4), **dict.fromkeys(['parsopercularis', 'parstriangularis'], 5), **dict.fromkeys(['superiorfrontal', 'rostralmiddlefrontal', 'caudalmiddlefrontal', 'frontalpole', 'lateralorbitofrontal', 'medialorbitofrontal', 'parsorbitalis'], 6), **dict.fromkeys(['superiorparietal', 'inferiorparietal', 'precuneus'], 7), **dict.fromkeys(['middletemporal', 'inferiortemporal', 'fusiform', 'temporalpole', 'entorhinal', 'parahippocampal'], 8)}
for h in 'lr':
    v, f = surf(f'{R}/{h}h.pial'); lab, names = annot(f'{R}/{h}h.aparc.annot'); g = np.array([GROUP.get(names.get(l, ''), 0) for l in lab]); parts.append((v, f, g + (16 if h == 'r' else 0)))
vol, *_ = mgz(f'{R}/aseg.mgz')
for ids, tag, sg in [((7, 8, 46, 47), 9, .9), ((16, 28, 60), 10, 1.1)]:
    m = np.isin(vol, ids).astype('f4'); lo = np.argwhere(m).min(0) - 6; hi = np.argwhere(m).max(0) + 7; c = m[lo[0]:hi[0], lo[1]:hi[1], lo[2]:hi[2]]; g = gaussian_filter(c, sg)
    p, f, *_ = marching_cubes(g, .46); p = p + lo; v = np.stack([128 - p[:, 0], p[:, 2] - 128, 128 - p[:, 1]], 1)
    # skimage orders faces outwards for a falling field only after the axis change is checked by volume
    vol6 = np.einsum('ij,ij->i', v[f[:, 0]], np.cross(v[f[:, 1]], v[f[:, 2]])).sum(); f = f if vol6 > 0 else f[:, ::-1]
    from collections import defaultdict
    e = np.unique(np.sort(np.concatenate([f[:, [0, 1]], f[:, [1, 2]], f[:, [2, 0]]]), 1), axis=0)
    for k in range(24):
        lam = .5 if k % 2 == 0 else -.52; s = np.zeros_like(v); n = np.zeros(len(v)); np.add.at(s, e[:, 0], v[e[:, 1]]); np.add.at(s, e[:, 1], v[e[:, 0]]); np.add.at(n, e[:, 0], 1); np.add.at(n, e[:, 1], 1); v = v + lam * (s / n[:, None] - v)
    parts.append((v, f, np.full(len(v), tag)))
V, F, G, o = [], [], [], 0
for v, f, g in parts: V.append(v); F.append(f + o); G.append(g); o += len(v); print(len(v), len(f), v.min(0).round(1), v.max(0).round(1))
V, F, G = np.concatenate(V), np.concatenate(F), np.concatenate(G)
n = normals(V, F); 
# how hollow the surface is here: the mean of neighbours seen along the normal, smoothed
e = np.concatenate([F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 0]]]); s = np.zeros_like(V); c = np.zeros(len(V)); np.add.at(s, e[:, 0], V[e[:, 1]]); np.add.at(s, e[:, 1], V[e[:, 0]]); np.add.at(c, e[:, 0], 1); np.add.at(c, e[:, 1], 1); hol = np.einsum('ij,ij->i', s / c[:, None] - V, n)
for _ in range(6): t = np.zeros(len(V)); np.add.at(t, e[:, 0], hol[e[:, 1]]); np.add.at(t, e[:, 1], hol[e[:, 0]]); hol = .4 * hol + .6 * t / c
W = np.stack([V[:, 0], V[:, 2], -V[:, 1]], 1); N = np.stack([n[:, 0], n[:, 2], -n[:, 1]], 1)
np.savez(OUT + '/brain-full.npz', v=W, f=F, n=N, g=G, hol=hol, counts=[len(p[0]) for p in parts]); print('all', len(V), len(F), np.percentile(hol, [1, 25, 50, 75, 99]).round(3))
