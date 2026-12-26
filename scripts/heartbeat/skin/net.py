"""python net.py out/ : the small vessels on the surface. Shortest paths over the skin, away from the coronary vessels, that prefer ways already taken: they branch like real ones."""
import sys, pickle, numpy as np, time
from scipy import sparse; from scipy.sparse.csgraph import dijkstra; from scipy.spatial import cKDTree; from scipy import ndimage as nd
out = sys.argv[1]; t0 = time.time(); S = pickle.load(open(f'{out}/skin.pkl', 'rb')); v, f, n = S['mid']; v = v.astype(np.float64); F = np.load(f'{out}/fields.npz'); H = .5; LO = np.array([-78., -72., -76.])
at = lambda k, p, per=100.: nd.map_coordinates(F[k].astype(np.float32) / per, ((p - LO) / H - .5).T, order=1, mode='nearest')
e = np.unique(np.sort(np.concatenate([f[:, [0, 1]], f[:, [1, 2]], f[:, [2, 0]]]), 1), axis=0); l = np.linalg.norm(v[e[:, 0]] - v[e[:, 1]], axis=1); nv = len(v); print('vertices', nv, 'edge', l.mean().round(2))
vent, atria, great = at('vent', v), np.minimum(at('ra', v), at('la', v)), np.minimum(at('aorta', v), at('pulm', v)); dA, dV = at('dA', v), at('dV', v); heart = np.minimum(vent, atria)
def noise(p, mm, seed):
    r = np.random.default_rng(seed); a = nd.gaussian_filter(r.standard_normal((48, 48, 48)).astype(np.float32), 1.1, mode='wrap'); a /= a.std(); return nd.map_coordinates(a, (p / mm * 3 % 48).T, order=1, mode='grid-wrap')
rng = np.random.default_rng(3); out_ = []
def grow(kind, seeds, ends, rounds, reuse, wander, seed, r0, rmax):
    on = heart < 7; mid = (v[e[:, 0]] + v[e[:, 1]]) / 2; w0 = l * np.exp(wander * (noise(mid, 5, seed) * .6 + noise(mid, 2.2, seed + 1) * .5)) * np.where(on[e[:, 0]] & on[e[:, 1]], 1, 30)
    used = np.zeros(nv, bool); used[seeds] = True; par = np.full(nv, -1); order = rng.permutation(ends); parts = np.array_split(order, rounds)
    for part in parts:
        w = w0 * np.where(used[e[:, 0]] & used[e[:, 1]], reuse, 1.); g = sparse.coo_matrix((np.r_[w, w], (np.r_[e[:, 0], e[:, 1]], np.r_[e[:, 1], e[:, 0]])), (nv, nv)).tocsr(); root = np.flatnonzero(used)
        _, pre, _ = dijkstra(g, indices=root, min_only=True, return_predecessors=True)
        for b in part:
            while not used[b]:
                a = pre[b]
                if a < 0: break
                par[b] = a; used[b] = True; b = a
    # how many ends hang on each point decides how thick it is
    kids = [[] for _ in range(nv)]; have = np.flatnonzero(par >= 0)
    for b in have: kids[par[b]].append(b)
    load = np.zeros(nv); roots = [a for a in np.unique(par[have]) if par[a] < 0]; stack = [(a, 0) for a in roots]
    while stack:
        a, s = stack.pop()
        if s == 0: stack.append((a, 1)); stack.extend((k, 0) for k in kids[a])
        else: load[a] = max(1, sum(load[k] for k in kids[a]))
    lines = []; st = [(a, k) for a in roots for k in kids[a]]
    while st:
        a, k = st.pop(); line = [a, k]
        while kids[line[-1]]:
            ks = sorted(kids[line[-1]], key=lambda q: -load[q]); st.extend((line[-1], q) for q in ks[1:]); line.append(ks[0])
        lines.append(np.array(line))
    P, R = [], []
    for q in lines:
        if len(q) < 4: continue
        p = v[q].copy(); r = np.minimum(r0 * np.maximum(load[q], 1) ** .42, rmax)
        for _ in range(5): p[1:-1] = (p[:-2] + 2 * p[1:-1] + p[2:]) / 4
        for _ in range(2): r[1:-1] = (r[:-2] + 2 * r[1:-1] + r[2:]) / 4
        s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(p, axis=0), axis=1))]; m = max(3, int(s[-1] / .12)); u = np.linspace(0, s[-1], m); p = np.stack([np.interp(u, s, p[:, i]) for i in range(3)], 1); r = np.interp(u, s, r) * np.clip((s[-1] - u) / 3., .5, 1)
        p = p + np.stack([noise(p, 3.2, seed + 7 + i) for i in range(3)], 1) * .16 + np.stack([noise(p, 1.4, seed + 17 + i) for i in range(3)], 1) * .05; P.append(p); R.append(r)
    P, R = np.concatenate(P), np.concatenate(R); print(kind, 'ends', len(ends), 'lines', len(lines), 'points', len(P), 'radius', R.min().round(2), R.max().round(2), round(time.time() - t0), 's', flush=True); return P.astype(np.float32), R.astype(np.float32)
area = np.zeros(nv); a3 = np.linalg.norm(np.cross(v[f[:, 1]] - v[f[:, 0]], v[f[:, 2]] - v[f[:, 0]]), axis=1) / 6; [np.add.at(area, f[:, i], a3) for i in range(3)]
def ends(count, seed, where):
    p = area * where; r = np.random.default_rng(seed); return r.choice(nv, count, replace=False, p=p / p.sum())
face = (heart < 4.5) & (great > 1.5)
sa = np.flatnonzero((dA < 2.2) & (heart < 6)); sv = np.flatnonzero((dV < 2.2) & (heart < 6))
A = grow('arteries', sa, ends(5200, 1, face), 16, .25, .7, 11, .070, .62)
V = grow('veins', sv, ends(3600, 2, face), 16, .22, .8, 41, .095, .95)
np.savez(f'{out}/net.npz', aP=A[0], aR=A[1], vP=V[0], vR=V[1])
