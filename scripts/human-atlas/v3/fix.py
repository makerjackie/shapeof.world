# Last adjustments to her own surfaces: the skin gives way where a bone would show, the brain sits inside her skull, hair and brows are borrowed.
from geo import *; import re, sys
sys.argv = ['x']; import scipy.sparse as sp
H = load('hra-female'); P = load('pose2'); W = load('warped'); skin = [m for m in H if m['name'] == 'VH_F_skin'][0]; p, I = skin['pos'].copy(), skin['idx']; p0 = p.copy()
e = np.vstack([I[:, [0, 1]], I[:, [1, 2]], I[:, [2, 0]]]); A = sp.coo_matrix((np.ones(len(e)), (e[:, 0], e[:, 1])), (len(p),) * 2).tocsr(); A = ((A + A.T) > 0).astype(float); deg = np.asarray(A.sum(1)).ravel(); A = sp.diags(1 / np.maximum(deg, 1)) @ A
soft = re.compile('skull|mandible', re.I); inner = np.vstack([m['pos'] for m in P] + [m['pos'][::2] for m in W if m['system'] in ('muscular', 'arterial', 'venous', 'connective') and not re.search('hepatovenous', m['name'], re.I)])
for r in range(14):
    n = normals(p, I); t = KD(p); d, j = t.query(inner); depth = ((p[j] - inner) * n[j]).sum(1); bad = (depth < .0018) & (d < .02); 
    if r % 4 == 0: print('round', r, 'near the surface', bad.sum(), 'worst', round(-depth[d < .02].min() * 1000, 1), 'mm')
    if bad.sum() < 5: break
    want = np.zeros(len(p)); np.maximum.at(want, j[bad], .0022 - depth[bad]); s = want
    for _ in range(3): s = np.maximum(s * .9, A @ s)
    p += n * s[:, None] * .8
for _ in range(2): moved = np.linalg.norm(p - p0, axis=1) > 2e-4; p[moved] = .6 * p[moved] + .4 * (A @ p)[moved]
print('skin moved at', (np.linalg.norm(p - p0, axis=1) > 5e-4).mean().round(3), 'of its points, at most', round(np.linalg.norm(p - p0, axis=1).max() * 1000, 1), 'mm')
# brain in skull: room in every direction
sk = [m for m in P if m['name'] == 'SKULL_CRANIAL_MAXILLA'][0]['pos']; B = [m for m in H if 'Allen_brain' in m['path']]; b = np.vstack([m['pos'] for m in B]); c = (b.min(0) + b.max(0)) / 2 + [0, .01, 0]
def rmap(x, c, f): v = x - c; r = np.linalg.norm(v, axis=1); u = v / r[:, None]; k = (np.round(np.arctan2(u[:, 0], u[:, 2]) / .16).astype(int) + 40) * 100 + np.round(np.arcsin(np.clip(u[:, 1], -1, 1)) / .16).astype(int) + 40; o = np.full(9000, np.nan); s = np.argsort(r) if f == 'max' else np.argsort(-r); o[k[s]] = r[s]; return o
best = None
for dx in np.arange(-.004, .0041, .002):
    for dy in np.arange(-.006, .0081, .002):
        for dz in np.arange(-.008, .0081, .002):
            q = c + [dx, dy, dz]; ro = rmap(sk, q, 'max') - .0055; rb = rmap(b + [dx, dy, dz], q, 'max'); up = (np.arange(9000) % 100 - 40) * .16 > .25; ok = np.isfinite(ro) & np.isfinite(rb) & up; s = np.quantile(ro[ok] / rb[ok], .06)
            if best is None or s > best[0]: best = (s, dx, dy, dz)
s = min(1, best[0]); print('brain scale', round(s, 3), 'shift', np.round(best[1:], 3)); mid = c
fit = lambda x: (x - mid) * s + mid + best[1:]
out = [{'name': 'skin', 'pos': p, 'idx': I}] + [{**m, 'pos': fit(m['pos'])} for m in B]
# hair and brows of the male figure, at the same height above her skin as they had above his
M = {m['name']: m for m in load('male')}; w = {m['name']: m for m in W}; mp, mn = M['Skin']['pos'], normals(M['Skin']['pos'], M['Skin']['idx']); tm, tf = KD(mp), KD(p); fn = normals(p, I)
for k in ('Hair of head', 'Eyebrow'):
    x, y = M[k]['pos'], w[k]['pos']; j = tm.query(x)[1]; high = np.maximum(((x - mp[j]) * mn[j]).sum(1), .0012 if k == 'Hair of head' else .0004); d, i = tf.query(y, 6); a = 1 / np.maximum(d, 1e-5); a /= a.sum(1, keepdims=True); q, n = (p[i] * a[..., None]).sum(1), (fn[i] * a[..., None]).sum(1); n /= np.linalg.norm(n, axis=1, keepdims=True)
    print(k, 'height', np.round(np.quantile(high, [.05, .5, .95]) * 1000, 1)); z = q + n * high[:, None]
    e = M[k]['idx']; e = np.vstack([e[:, [0, 1]], e[:, [1, 2]], e[:, [2, 0]]]); G = sp.coo_matrix((np.ones(len(e)), (e[:, 0], e[:, 1])), (len(z),) * 2).tocsr(); G = ((G + G.T) > 0).astype(float); G = sp.diags(1 / np.maximum(np.asarray(G.sum(1)).ravel(), 1)) @ G
    for _ in range(4 if k == 'Hair of head' else 1): z = .5 * z + .5 * (G @ z)
    out.append({**M[k], 'pos': z, 'from': 'bent'})
save('f-own', out)
