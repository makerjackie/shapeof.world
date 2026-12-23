# Our own additions: plain shorts for both, a plain top, short hair and brows for her. Also marks the skin that lies under cloth.
from geo import *; import scipy.sparse as sp
def clip(p, I, f):
    """keeps the part of a mesh where f > 0, cutting triangles along f = 0"""
    P, keep, cut = [*p], [], {}
    def mid(a, b):
        k = (a, b) if a < b else (b, a)
        if k not in cut: a, b = k; t = f[a] / (f[a] - f[b]); cut[k] = len(P); P.append(p[a] + (p[b] - p[a]) * t)
        return cut[k]
    s = f > 0
    for a, b, c in I:
        n = int(s[a]) + int(s[b]) + int(s[c])
        if n == 3: keep.append((a, b, c))
        elif n:
            while s[a] != (n == 1) or s[b] == s[a]: a, b, c = b, c, a
            u, v = mid(a, b), mid(a, c)
            if n == 1: keep.append((a, u, v))
            else: keep += [(u, b, c), (u, c, v)]
    P, K = np.array(P), np.array(keep); used, inv = np.unique(K, return_inverse=True); return P[used], inv.reshape(-1, 3)
def around(p, I): e = np.vstack([I[:, [0, 1]], I[:, [1, 2]], I[:, [2, 0]]]); A = sp.coo_matrix((np.ones(len(e)), (e[:, 0], e[:, 1])), (len(p),) * 2).tocsr(); A = ((A + A.T) > 0).astype(float); return sp.diags(1 / np.maximum(np.asarray(A.sum(1)).ravel(), 1)) @ A
def finer(p, I):
    e = np.sort(np.vstack([I[:, [0, 1]], I[:, [1, 2]], I[:, [2, 0]]]), axis=1); u, k = np.unique(e, axis=0, return_inverse=True); n = len(I); k = k.ravel(); a, b, c = k[:n] + len(p), k[n:2 * n] + len(p), k[2 * n:] + len(p)
    return np.vstack([p, p[u].mean(1)]), np.vstack([np.c_[I[:, 0], a, c], np.c_[a, I[:, 1], b], np.c_[c, b, I[:, 2]], np.c_[a, b, c]])
def deep(p, c, by=.034): d, _ = KD(p[~c]).query(p[c]); r = c.copy(); r[np.where(c)[0][d < by]] = False; return r
def shorts(p, TOP, SPLIT, HEM, wide, cx=0., skip=lambda x: np.zeros(len(x), bool), N=96):
    q = p[(p[:, 1] > HEM - .03) & (p[:, 1] < TOP + .03) & (np.abs(p[:, 0] - cx) < wide)]; q = q[~skip(q)]; T = np.arange(N * 4) / (N * 4) * 2 * np.pi; U = np.c_[np.cos(T), np.sin(T)]; t = np.arange(N) / N * 2 * np.pi
    def tube(ys, side):
        C, R = [], []
        for y in ys:
            s = q[(np.abs(q[:, 1] - y) < .014) & ((side == 0) | ((q[:, 0] - cx) * side > 0))]; c = np.array([cx if side == 0 else s[:, 0].mean(), (s[:, 2].min() + s[:, 2].max()) / 2]); h = ((s[:, [0, 2]] - c) @ U.T).max(0); d = np.cos(T[None] - t[:, None]); C.append(c); R.append(np.where(d > .05, h[None] / np.maximum(d, .05), 9).min(1))
        C, R = np.array(C), np.array(R); k = np.arange(len(ys)); up, dn = np.maximum(k - 1, 0), np.minimum(k + 1, len(ys) - 1); mix = lambda a: (a[up] + 2 * a + a[dn]) / 4; R = mix((np.roll(R, 1, 1) + 2 * R + np.roll(R, -1, 1)) / 4) + .004; C = mix(C)
        return np.stack([C[:, None, 0] + R * np.cos(t), np.repeat(np.array(ys)[:, None], N, 1), C[:, None, 1] + R * np.sin(t)], 2)
    from matplotlib.path import Path; from skimage.measure import marching_cubes; from scipy.ndimage import distance_transform_edt as edt, gaussian_filter as blur
    # One smooth cloth: a taut outline at every height, one ring above and two below, melted into each other where they meet.
    st = .003; yh, yl = np.arange(SPLIT, TOP + .021, st), np.arange(HEM - .02, SPLIT + 1e-9, st); hip = tube(np.maximum(yh, yh[0]), 0); legs = [tube(yl, k) for k in (-1, 1)]; X = np.arange(cx - wide - .03, cx + wide + .03, st); Z = np.arange(q[:, 2].min() - .05, q[:, 2].max() + .05, st); G = np.stack(np.meshgrid(X, Z, indexing='ij'), 2).reshape(-1, 2); Y = np.r_[yl[:-1], yh]
    def field(rings): m = np.zeros(len(G), bool); [m.__ior__(Path(r[:, [0, 2]]).contains_points(G)) for r in rings]; m = m.reshape(len(X), len(Z)); return (edt(~m) - edt(m)) * st
    F = []; dh0 = field([hip[0]]); dl0 = field([l[-1] for l in legs])
    for y in Y:
        t = np.clip((y - (SPLIT - .03)) / .055, 0, 1); t = t * t * (3 - 2 * t); dh = dh0 if y <= SPLIT else field([hip[np.abs(yh - y).argmin()]]); dl = dl0 if y >= SPLIT else field([l[np.abs(yl - y).argmin()] for l in legs]); F.append(dl * (1 - t) + dh * t)
    F = blur(np.array(F), (1.6, 1.2, 1.2)) - .0045; P, I, _, _ = marching_cubes(F, 0.); P = np.c_[X[0] + P[:, 1] * st, Y[0] + P[:, 0] * st, Z[0] + P[:, 2] * st]; I = I.astype(int); A = around(P, I)
    for _ in range(5): P = P * .5 + (A @ P) * .5
    P, I = clip(P, I, np.minimum(TOP - P[:, 1], P[:, 1] - HEM)); I = I[:, ::-1] if ((normals(P, I) * (P - P.mean(0)))[:, [0, 2]].sum() < 0) else I
    from scipy.interpolate import RegularGridInterpolator as RGI; at = RGI((Y, X, Z), F, bounds_error=False, fill_value=1.)
    return P, I, lambda x: (at(x[:, [1, 0, 2]]) < 0) & (x[:, 1] < TOP) & (x[:, 1] > HEM), lambda x: at(x[:, [1, 0, 2]])
def looser(P, I): x, y, _ = P.T; return P + normals(P, I) * (.0025 * np.clip((.1 - np.abs(x)) / .03, 0, 1) * np.clip((.78 - y) / .03, 0, 1))[:, None]  # his inner thighs: 2.5 mm of air, or the simplified skin shows through
# His skin is a sheet with two sides, so it cannot give way: what lies deep under the cloth is not drawn. Hers can.
def graded(p, c, at):
    """0: bare, .5: lies under cloth and gives way a little, 1: would still show through the cloth, not drawn"""
    r = c * .5; out = c & (at(p) > .004) & (at(p) < .5); r[out] = 1; print('   under cloth', c.sum(), 'not drawn', out.sum()); return r
if __name__ == '__main__':
    out = []
    # him
    s = [m for m in load('male') if m['name'] == 'Skin'][0]['pos']; t = lambda x: np.clip((x[:, 1] - .84) / .07, 0, 1)
    bulge = lambda x: (np.abs(x[:, 0]) < .055) & (x[:, 1] > .73) & (x[:, 1] < .91) & (x[:, 2] > .066 + .02 * t(x)) | (np.abs(x[:, 0]) < .045) & (x[:, 1] < .81) & (x[:, 2] > .02)
    P, I, under, at = shorts(s, .985, .8, .7, .18, 0., bulge); P = looser(P, I); c = under(s) | (s[:, 1] < .92) & (s[:, 1] > .73) & (np.abs(s[:, 0]) < .06) & (s[:, 2] > -.02); c = deep(s, c); np.save(D + '/cache/m-covered.npy', c * 1.); save('m-dress', [{'name': 'Shorts', 'pos': P, 'idx': I}]); print('his shorts', len(I), 'covers', c.sum())
    # her
    own = load('f-own'); p, I0 = own[0]['pos'], own[0]['idx']; n = normals(p, I0); cx = -.006
    P, I, under, at = shorts(p, .1, -.088, -.18, .25, cx); cov = under(p) | (p[:, 1] < -.05) & (p[:, 1] > -.12) & (np.abs(p[:, 0] - cx) < .03); out.append({'name': 'Shorts', 'pos': P, 'idx': I})
    s01 = lambda a, b, v: (lambda t: t * t * (3 - 2 * t))(np.clip((v - a) / (b - a), 0, 1))
    # top: straight lower edge, round neck, straps
    def cut(q): x, y, z = q.T; X = np.abs(x - cx); fr = s01(-.115, -.045, z); neck = fr * (.468 + .09 * (X / .075) ** 2.2) + (1 - fr) * (.50 + .05 * (X / .075) ** 2.2); arm = np.interp(y, [.27, .36, .39, .43, .47, .52, .62], [.2, .175, .172, .158, .142, .126, .118]); return np.minimum.reduce([y - .285, neck - y, arm - X])
    tp, tI = clip(p, I0, np.minimum.reduce([p[:, 1] - .25, .64 - p[:, 1], .235 - np.abs(p[:, 0] - cx)])); tp, tI = finer(tp, tI); tn = normals(tp, tI); A = around(tp, tI); f = cut(tp); body = f > -.02; r = tp + tn * .0032
    for _ in range(3): f = A @ f
    # a taut cloth: flatten small hollows
    for _ in range(40): m = A @ r; r = np.where(body[:, None], r * .4 + m * .6, r)
    low = ((r - tp) * tn).sum(1); r += tn * np.maximum(0, .0028 - low)[:, None]
    for _ in range(6): r = r * .5 + (A @ r) * .5
    low = ((r - tp) * tn).sum(1); r += tn * np.maximum(0, .0024 - low)[:, None]; T, TI = clip(r, tI, cut(r)); out.append({'name': 'Top', 'pos': T, 'idx': TI}); cov |= (cut(p) > .004); print('her shorts', len(I), 'top', len(TI))
    # hair: a close cap with a clean hairline and a small bun
    hp, hI = clip(p, I0, np.where(p[:, 1] > .66, 1., -1.)); hp, hI = finer(hp, hI); hn = normals(hp, hI); hA = around(hp, hI); hx, hy, hz = hp.T; phi = np.degrees(np.arctan2(np.abs(hx - cx), hz + .055)); line = np.interp(phi, [0, 22, 42, 58, 72, 84, 98, 112, 128, 145, 165, 180], [.833, .832, .826, .806, .787, .779, .789, .785, .757, .736, .724, .721]); f = hy - line; f = np.where(np.abs(hx - cx) > .083, -.02, f)
    for _ in range(6): f = hA @ f
    r = hp + hn * (.0008 + .0085 * s01(0, .035, f) + .004 * s01(.02, .08, f))[:, None]
    for _ in range(10): r = np.where((f > -.004)[:, None], r * .5 + (hA @ r) * .5, r)
    low = ((r - hp) * hn).sum(1); r += hn * np.maximum(0, .0012 - low)[:, None]; H, HI = clip(r, hI, f)
    u, v = np.meshgrid(np.linspace(0, 2 * np.pi, 49)[:-1], np.linspace(0, np.pi, 25)); b = np.stack([np.sin(v) * np.cos(u), np.cos(v), np.sin(v) * np.sin(u)], 2).reshape(-1, 3); sw = 1 + .035 * np.sin(5 * np.arctan2(b[:, 1], b[:, 0]) + 9 * b[:, 2]); back = hp[(np.abs(hx - cx) < .02) & (np.abs(hy - .815) < .015)]; zb = back[:, 2].min(); B = b * [.031, .029, .023] * sw[:, None] + [cx, .815, zb - .012]; k = (np.arange(24)[:, None] * 48 + np.arange(48)).ravel(); k2 = (np.arange(24)[:, None] * 48 + (np.arange(48) + 1) % 48).ravel(); BI = np.vstack([np.c_[k, k + 48, k2], np.c_[k2, k + 48, k2 + 48]])
    out.append({'name': 'Hair of head', 'pos': np.vstack([H, B]), 'idx': np.vstack([HI, BI + len(H)])})
    # hair to the jaw, parted at the side: a shell around the head, melted into the cap above
    from skimage.measure import marching_cubes; from scipy.ndimage import gaussian_filter as blur; from scipy.spatial import cKDTree
    st = .0022; head = p[p[:, 1] > .64]; hn2 = normals(p, I0)[p[:, 1] > .64]; tr = cKDTree(head); X, Y, Z = np.arange(cx - .13, cx + .13, st), np.arange(.655, .912, st), np.arange(head[:, 2].min() - .05, head[:, 2].max() + .03, st); G = np.stack(np.meshgrid(X, Y, Z, indexing='ij'), 3).reshape(-1, 3)
    d, j = tr.query(G); d = d * np.sign(((G - head[j]) * hn2[j]).sum(1)); x, y, z = G.T; z0 = -.052; ph = np.degrees(np.arctan2(np.abs(x - cx), z - z0)); part = (x - cx) > .022
    front_ = np.interp(ph, [0, 20, 40, 55, 66, 74, 82, 180], [.836, .834, .826, .806, .775, .735, .69, .69]) + .0025 * np.sin(ph / 2.1)
    thick = .0125 + .006 * s01(.80, .85, y) - .009 * np.exp(-((x - cx - .024) / .004) ** 2) * (z > -.09); cap = np.maximum(d - thick, (front_ - y))
    lev = [q for q in np.arange(.69, .86, .004)]; hull = {}
    ell = lambda yy: np.interp(yy, [.69, .72, .75, .78, .81, .84], [.079, .0815, .0835, .083, .078, .062]); deepz = lambda yy: np.interp(yy, [.69, .72, .75, .78, .81, .84], [.079, .086, .095, .099, .094, .076])
    rr = np.sqrt(((x - cx) / ell(y)) ** 2 + ((z - z0) / deepz(y)) ** 2); shell = np.maximum.reduce([np.abs(rr - 1.0) * .083 - .0075, np.interp(ph, [0, 60, 70, 180], [.05, .02, -.004, -.02]) + .010 * s01(.76, .70, y) * (ph < 90), y - .82, np.interp(ph, [60, 100, 180], [.692, .688, .684]) - y])
    k = .012; h = np.clip(.5 + .5 * (shell - cap) / k, 0, 1); F = shell + (cap - shell) * h - k * h * (1 - h); F = np.maximum(F, -(d - .0009)); F = blur(F.reshape(len(X), len(Y), len(Z)), 1.0); HV, HF, _, _ = marching_cubes(F, 0.); HV = np.c_[X[0] + HV[:, 0] * st, Y[0] + HV[:, 1] * st, Z[0] + HV[:, 2] * st]; HF = HF.astype(int); HA = around(HV, HF)
    for _ in range(4): HV = HV * .5 + (HA @ HV) * .5
    # keep the outer sheet only, and give it strands
    HN = normals(HV, HF); HN *= np.sign((HN * (HV - [cx, .77, z0])).sum(1).mean()); az = np.arctan2(HV[:, 0] - cx - .02, HV[:, 2] - z0); HV = HV + HN * (.0008 * np.sin(az * 46 + HV[:, 1] * 40) + .0005 * np.sin(az * 97 + 2.))[:, None]; out[-1] = {'name': 'Hair of head', 'pos': HV, 'idx': HF}; print('hair', len(HF))
    # brows: two short bands on the ridge
    front = p[(p[:, 1] > .74) & (p[:, 1] < .82) & (p[:, 2] > 0)]; ft = KD(front[:, :2]); BP, BI = [], []; m, w = 26, 5
    for sd in (-1, 1):
        a = np.linspace(0, 1, m); bx = cx + sd * (.0135 + .034 * a); by = .7805 + .0055 * np.sin(np.pi * (.15 + .72 * a)) - .004 * a ** 2; th = .0036 * (1 - a) ** .5 * (.35 + .65 * s01(0, .12, a)) + .0005; o = len(np.vstack(BP)) if BP else 0
        g = np.array([[bx[i], by[i] + th[i] * (j / (w - 1) * 2 - 1), 0] for i in range(m) for j in range(w)]); d, j = ft.query(g[:, :2], 5); ww = 1 / np.maximum(d, 1e-4); g[:, 2] = (front[j, 2] * ww).sum(1) / ww.sum(1) + .0009; BP.append(g); q = np.array([[i * w + j, i * w + j + 1, (i + 1) * w + j, (i + 1) * w + j + 1] for i in range(m - 1) for j in range(w - 1)]) + o; BI += [q[:, [0, 2, 1]], q[:, [1, 2, 3]]]
    out.append({'name': 'Eyebrow', 'pos': np.vstack(BP), 'idx': np.vstack(BI)}); save('f-dress', out); cov = deep(p, cov); np.save(D + '/cache/f-covered.npy', graded(p, cov, at)); print('hair', len(HI), 'covered', cov.sum())
