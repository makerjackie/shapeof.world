# How far each point of a vessel is from the heart, along the vessels. The page lets light run along this distance.
from geo import *; import re, sys; import scipy.sparse as sp; from scipy.sparse.csgraph import dijkstra, connected_components
SEED = {'arterial': r'^(ascending aorta|pulmonary trunk|trunk of (left|right) coronary artery|(left|right) coronary artery)$', 'venous': r'^(superior vena cava|inferior vena cava|coronary sinus)$'}
for who in ('him', 'her'):
    body = load('body-' + who); heart = KD(np.vstack([m['pos'] for m in body if m['system'] == 'cardiac']))
    for s, seed in SEED.items():
        l = [m for m in body if m['system'] == s]; at = np.cumsum([0] + [len(m['pos']) for m in l]); p = np.vstack([m['pos'] for m in l]); I = np.vstack([m['idx'] + a for m, a in zip(l, at)]); own = np.repeat(np.arange(len(l)), np.diff(at)); n = len(p)
        e = np.vstack([I[:, [0, 1]], I[:, [1, 2]], I[:, [2, 0]]]); t = KD(p); d, j = t.query(p, 12, distance_upper_bound=.0022); a = np.repeat(np.arange(n), 12); b = j.ravel(); ok = b < n; a, b = a[ok], b[ok]; k = own[a] != own[b]; e = np.vstack([e, np.c_[a[k], b[k]]])
        names = [m['name'] for m in l]; s0 = np.concatenate([np.arange(at[i], at[i + 1]) for i, x in enumerate(names) if re.search(seed, x, re.I)]); h = heart.query(p[s0])[0]; start = s0[h < np.quantile(h, .04) + .002]; print(who, s, 'starts at', sorted({names[own[i]] for i in start}))
        for r in range(12):
            G = sp.coo_matrix((np.linalg.norm(p[e[:, 0]] - p[e[:, 1]], axis=1) + 1e-7, (e[:, 0], e[:, 1])), (n, n)).tocsr(); G = G.maximum(G.T); g = dijkstra(G, indices=start, min_only=True); miss = np.where(~np.isfinite(g))[0]
            if not len(miss): break
            have = np.where(np.isfinite(g))[0]; d, j = KD(p[have]).query(p[miss]); c = connected_components(G, directed=False)[1][miss]; o = np.lexsort((d, c)); first = o[np.r_[True, c[o][1:] != c[o][:-1]]]; near = first[d[first] < max(.004 * 1.6 ** r, np.quantile(d[first], .2))]; e = np.vstack([e, np.c_[miss[near], have[j[near]]]])
        print('   links', r, 'farthest', round(float(g[np.isfinite(g)].max()), 2), 'm, unreached', (~np.isfinite(g)).sum()); g = np.where(np.isfinite(g), g, 0)
        for m, x, y in zip(l, at, at[1:]): m['w'] = g[x:y]
    save('body-' + who, body)
