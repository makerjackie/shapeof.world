"""Eleven sets of clothes, each cut as tubes of cloth, hung on the body and left to settle."""
import sys, os; WORK = os.path.join(os.environ.get('QINGMING_WORK', 'work'), ''); sys.path.append(WORK + 'pylib'); sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np, math, mh, rigs, cloth, pickle
from cloth import norm, Skin, drape, normals, folds, blur
from rigs import IX
from scipy.spatial import cKDTree
ROOT = WORK; TILE = 512
lerp = lambda a, b, t: a + (b - a) * t
def ss(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
class Body:
    def __init__(s, **k):
        s.v = mh.morph(mh.person(**k)); s.P, s.tips, s.J = rigs.joints(s.v); s.W = rigs.weights(); b = mh.base(); s.f = [b.f[i] for i in b.g['body']]; s.ids = np.array(mh.verts_of('body')); T = np.array([t for f in s.f for t in ((f[0], f[1], f[2]), (f[0], f[2], f[3]))]); s.T = T
        n = np.zeros_like(s.v); fn = np.cross(s.v[T[:, 1]] - s.v[T[:, 0]], s.v[T[:, 2]] - s.v[T[:, 0]]); [np.add.at(n, T[:, k_], fn) for k_ in range(3)]; s.n = norm(n); s.arm = s.W[:, [IX[q + S] for q in ('arm', 'fore', 'hand', 'fing', 'tip', 'thumb') for S in 'LR']].sum(1); s.leg = s.W[:, [IX[q + S] for q in ('thigh', 'shin', 'foot') for S in 'LR']].sum(1); s.head = s.W[:, [IX['head'], IX['jaw'], IX['lids']]].sum(1); s.k = float(s.v[s.ids, 1].max() - s.v[s.ids, 1].min()) / 1.628; s.floor = float(s.v[s.ids, 1].min())
    def pick(s, m): i = s.ids[m[s.ids]]; return i
def reach(points, C, D, win, q=.92):
    """How far the body goes from C in each direction."""
    r = points[None] - C[:, None] if C.ndim == 2 else points[None] - C; l = np.linalg.norm(r, axis=-1); a = (r * D[:, None]).sum(-1); ok = a > l * math.cos(win); return np.where(ok.any(1), np.where(ok, a, 0).max(1), .05)
def fill(R):
    for _ in range(3): R = cloth.blur(R[..., None], 1)[..., 0]
    return R
def coat(B, hem, belt=None, ease=1.1, flare=.32, nu=96, skirt=1.15, collar=.0, low=0., step=.0155, blouse=1.03, seed=1, steps=130, sleeveless=False, loose=0., gather=0.):
    """From the neck down. Returns the settled grid and the row of the belt."""
    k = B.k; P = B.P; m = (B.arm < .2) & (B.head < .5); pts = B.v[B.pick(m)]; pts = pts[np.abs(pts[:, 0]) < P[9][0] + .012 * k]; C = np.array([0, P[2][1] + .15 * k, P[2][2] + .02 * k]); th = math.pi - 2 * math.pi * np.arange(nu) / nu; S, Co = np.sin(th), np.cos(th)
    el = np.radians(np.concatenate([np.linspace(66, 24, 11), np.linspace(16, 0, 3)])); rows, rest = [], []
    for j, e in enumerate(el):
        D = np.stack([S * math.cos(e), np.full(nu, math.sin(e)), Co * math.cos(e)], 1); r = reach(pts, C, D, .12); 
        if j < 1: r = np.minimum(r, .150 * k)
        rows.append(C + D * (r + .010 * k + collar * (j < 2))[:, None])
    y1 = C[1]; ys = np.arange(y1 - step * k, B.floor + hem, -step * k); hip = P[21][1]; by = belt if belt is not None else None; circ = 0; brow = None
    for y in ys:
        near = pts[np.abs(pts[:, 1] - max(y, hip - .03 * k)) < .022 * k]; c = np.array([0, y, near[:, 2].mean()]); D = np.stack([S, S * 0, Co], 1); q = near.copy(); q[:, 1] = y; r = reach(q, c, D, .16); r = np.maximum(r, .085 * k)
        if y < hip - .03 * k: r = r + 0
        dn = max(0, (by if by is not None else P[1][1]) - y); r = r * 1.0 + .014 * k + flare * dn * (1 + .10 * np.cos(th * 2)) + loose * ss(y1, y1 - .2, y)
        if by is not None and abs(y - by) < step * k * .51: brow = len(rows); r = reach(q, c, D, .16) + .010 * k
        rows.append(c + D * r[:, None])
    X = np.array(rows); X = np.concatenate([X[:2], blur(X, 1)[2:]], 0) if brow is None else X; per = np.linalg.norm(np.roll(X, -1, 1) - X, axis=-1).sum(1); chest = per[13]; want = per * 1.02; want[11:] = np.maximum(want[11:], chest * ease)
    if brow is not None:
        want[brow:] = np.maximum(per[brow:] * 1.02, chest * skirt); want[brow] = chest * min(ease, skirt) * .96
        # Cloth taken up by the belt already stands in pleats.
        for j in range(brow - 3, len(X)):
            if j < 12: continue
            amp = .010 * k * math.exp(-abs(j - brow) / 9); X[j] += norm(X[j] - X[j].mean(0)) * (amp * (np.sin(th * 13 + j * .05) + .7 * np.sin(th * 21 + 1.3)))[:, None]
    # Every column of threads is cut to its own length: over the shoulder blades a straight fall, or the back hangs over the belt.
    rv = np.linalg.norm(np.diff(X, axis=0), axis=-1); rv = np.stack([np.roll(rv, q, 1) for q in range(-3, 4)]).mean(0); rv = np.maximum(rv, step * k * .6) * .975
    if brow is not None: fall = np.linalg.norm(X[brow] - X[12], axis=-1) * (1.012 + (blouse - 1.012) * ss(-.2, .6, Co)); rv[12:brow] *= np.minimum(blouse, fall / rv[12:brow].sum(0))
    pin = np.zeros(len(X)); pin[:2] = 1; pin[2:7] = .06; pin[7:10] = .02
    if brow is not None: pin[brow] = .8
    mm = (B.arm < .35) & (B.head < .5); i = B.pick(mm); X = drape(X, want / nu, rv, pin, Skin(B.v[i], B.n[i]), .0075 * k, steps, seed=seed); f = X.copy()
    for _ in range(4): f[1:12] = blur(f, 1)[1:12]
    a = np.interp(np.arange(len(X)), [0, 2, 8, 12], [0, 1, .8, 0])[:, None, None]; X = X * (1 - a) + f * a; y0 = X[-1, :, 1].mean(); want_y = B.floor + hem
    if brow is not None and y0 < want_y: top = X[brow, :, 1].mean(); s_ = (top - want_y) / (top - y0); X[brow:, :, 1] = top + (X[brow:, :, 1] - top) * s_
    # The nape stands as high as the pit of the throat.
    aim = P[3][1] + .010 * k * np.maximum(0, -Co); up = np.maximum(0, aim - X[1, :, 1]); on_ = .020 * k * np.maximum(0, -Co) ** 1.5
    for _ in range(3): up = (np.roll(up, 1) + 2 * up + np.roll(up, -1)) / 4
    for j in range(12): q = 1 - ss(1, 12, j); X[j, :, 1] += up * q; X[j, :, 2] += on_ * q
    # The neck goes in through a funnel, so its edge is one clean line.
    c0 = X[0].mean(0); X[0] = c0 + (X[0] - c0) * [.45, 1, .45] + [0, .006 * k, 0]
    return X, brow
def tube_path(points, n):
    p = np.array(points, float); t = np.r_[0, np.cumsum(np.linalg.norm(np.diff(p, axis=0), axis=1))]; u = np.linspace(0, t[-1], 60); L = np.stack([np.interp(u, t, p[:, k]) for k in range(3)], 1)
    for _ in range(12): L[1:-1] = (L[:-2] + 2 * L[1:-1] + L[2:]) / 4
    t = np.r_[0, np.cumsum(np.linalg.norm(np.diff(L, axis=0), axis=1))]; u = np.linspace(0, t[-1], n); L = np.stack([np.interp(u, t, L[:, k]) for k in range(3)], 1); return L, t[-1]
def ring(L, r, nu, ref=(0, -1, 0)):
    d = norm(np.gradient(L, axis=0)); a = np.array(ref, float); out = []; nv = len(L); r = np.broadcast_to(np.asarray(r, float), (nv,))
    for j in range(nv):
        a = norm(a - d[j] * (a @ d[j])); b = np.cross(d[j], a); t = 2 * math.pi * np.arange(nu) / nu; out.append(L[j] + (np.cos(t)[:, None] * a + np.sin(t)[:, None] * b) * r[j])
    return np.array(out)
def sleeve(B, end=1., r=(.082, .066, .058), wide=0, cuff=None, nu=48, extra=1.1, seed=2, steps=120, tie=None):
    """Left arm. `wide` lets the lower half open into a hanging bag."""
    k = B.k; P = B.P; sh, el, wr = P[9] + [-.034 * k, -.004 * k, 0], P[11], P[13]; tip = wr + norm(wr - el) * .05 * k * (end > 1); full = [sh, P[9] + [.03 * k, -.03 * k, 0], el, tip]; L, ln = tube_path(full, 100); cut = int(100 * min(end, 1)); L = L[:cut]; n = max(12, int(ln * min(1, end) / (.0145 * k))); L, ln = tube_path(L[::3], n); t = np.linspace(0, 1, n); R = np.interp(t, [0, .5, 1], np.array(r) * k); R = np.minimum(R, np.interp(t, [0, .06, .2, .3], [.052, .058, .074, .2]) * k); X = ring(L, R, nu); rest = 2 * math.pi * R * 1.02
    if wide: g = ss(.38, 1, t); rest = rest + wide * k * 2 * g; X = X + (np.maximum(0, np.cos(2 * math.pi * np.arange(nu) / nu)) ** .6)[None, :, None] * np.array([0, -1, 0]) * (wide * k * g)[:, None, None]
    rv = np.linalg.norm(np.diff(X, axis=0), axis=-1).mean(1); rv = ln / (n - 1) * (1 + (extra - 1) * 1.5 * ss(.25, .6, t[1:])); pin = np.zeros(n); pin[:3] = [1, .5, .15]
    if tie: pin[-1] = .7; pin[-2] = .2
    i = B.pick(B.arm > .5); i = i[B.v[i, 0] > 0]; X = drape(X, rest / nu, rv, pin, Skin(B.v[i], B.n[i]), .006 * k, steps, seed=seed, stiff=(1, 1, .3, .10), g=5, grip=.85); return X
def leg(B, end=1., r=(.108, .088, .072), nu=40, extra=1.03, tie=.05, top=.05, seed=3, steps=120):
    """Left leg, hip to ankle or to wherever it is tied."""
    k = B.k; P = B.P; hp, kn, an = P[21] + [-.012 * k, top * k, .0], P[23], P[25] + [0, .045 * k, 0]; L, ln = tube_path([hp, P[21] + [0, -.05 * k, .008], kn, an], 100); L = L[:int(100 * end)]; n = max(12, int(ln * end / (.0155 * k))); L, ln = tube_path(L[::3], n); t = np.linspace(0, 1, n); R = np.interp(t * end, [0, .48, 1], np.array(r) * k); X = ring(L, R, nu, (0, 0, -1)); rest = 2 * math.pi * R; pin = np.zeros(n); pin[:3] = [1, .4, .1]; X[..., 0] = np.maximum(X[..., 0], .004)
    if tie: X[-2:] = ring(L, np.full(n, tie * k), nu, (0, 0, -1))[-2:]; pin[-2:] = .8
    i = B.pick(B.leg > .4); i = i[B.v[i, 0] > 0]; X = drape(X, rest / nu, np.full(n - 1, ln / (n - 1)) * extra, pin, Skin(B.v[i], B.n[i]), .006 * k, steps, seed=seed, stiff=(1, 1, .3, .1)); low = L[-1][1]; m = X[-1, :, 1].mean(); X[..., 1] = L[0][1] + (X[..., 1] - L[0][1]) * (1 if tie or m > low else (L[0][1] - low) / (L[0][1] - m)); return X
def bundle(B, y, r=.03, h=.055, seed=4, nu=72, nv=18, sag=.03):
    """The hem pulled up and stuffed into the belt."""
    k = B.k; m = (B.arm < .4) & (np.abs(B.v[:, 1] - y) < .03 * k); pts = B.v[B.pick(m)]; th = math.pi - 2 * math.pi * np.arange(nu) / nu; c = np.array([0, y, pts[:, 2].mean()]); q = pts.copy(); q[:, 1] = y; R = reach(q, c, np.stack([np.sin(th), th * 0, np.cos(th)], 1), .16); rng = np.random.default_rng(seed); ph = rng.random(8) * 6.28; X = np.zeros((nv, nu, 3))
    for i in range(nu):
        a = th[i]; front = math.exp(-(a / .8) ** 2); w = 1 + .28 * math.sin(3 * a + ph[0]) + .22 * math.sin(5 * a + ph[1]) + .5 * front; drop = sag * k * (front + .35 * math.sin(2 * a + ph[2]) + .25 * math.sin(4 * a + ph[3]))
        for j in range(nv):
            t = j / (nv - 1); b = math.pi * (.06 + .94 * t); fold = .0045 * k * math.sin(a * 17 + t * 7 + ph[4]) + .003 * k * math.sin(a * 29 - t * 9 + ph[5]); o = (r * w * math.sin(b) ** .8 + fold * math.sin(b)) * k; X[j, i] = c + np.array([math.sin(a), 0, math.cos(a)]) * (R[i] + .012 * k + o) + [0, (h * math.cos(b) * (1 + .25 * front) - h * .55) * k - drop * math.sin(b) ** 2, 0]
    return X
# ---- Weights.
def near_w(B, X, m, k=10):
    i = B.pick(m); d, q = cKDTree(B.v[i]).query(X.reshape(-1, 3), k=k); w = 1 / (d + .004) ** 2; w /= w.sum(1, keepdims=True); return (B.W[i][q] * w[..., None]).sum(1).reshape(*X.shape[:2], 32)
def coat_w(B, X, brow, follow=1.):
    W = near_w(B, X, (B.arm < .5) & (B.head < .5), 14); P = B.P; y = X[..., 1]; x = X[..., 0]; hip, knee, ank = P[21][1], P[23][1], P[25][1]; h = hip + .05 * B.k; t = ss(h, hip - .16 * B.k, y); th = lerp(.10, follow, t); L = ss(-.075 * B.k, .075 * B.k, x); shin = ss(knee + .06 * B.k, ank, y) * .5; S = np.zeros_like(W); S[..., 0] = 1 - th; S[..., IX['thighL']] = th * L * (1 - shin); S[..., IX['thighR']] = th * (1 - L) * (1 - shin); S[..., IX['shinL']] = th * L * shin; S[..., IX['shinR']] = th * (1 - L) * shin; m = ss(h + .04 * B.k, h - .01, y)[..., None]; W = W * (1 - m) + S * m; return soft_w(W, 3)
def soft_w(W, k):
    for _ in range(k): W = blur(W, 1)
    return W / W.sum(-1, keepdims=True)
def sleeve_w(B, X, wide=0):
    W = near_w(B, X, (B.v[:, 0] > 0) & (B.arm + B.W[:, IX['clavL']] > .5) & (B.W[:, IX['handL']] < .5), 14); hand = [IX[q + 'L'] for q in ('hand', 'fing', 'tip', 'thumb')]; W[..., IX['foreL']] += W[..., hand].sum(-1); W[..., hand] = 0; W[..., IX['chest']] *= .3; W = soft_w(W, 3)
    if wide:
        el, wr = B.P[11], B.P[13]; d = norm(wr - el); r = X - el; a = (r @ d); off = np.linalg.norm(r - a[..., None] * d, axis=-1); g = ss(.065 * B.k, .16 * B.k, off) * ss(-.12 * B.k, .06 * B.k, a); m = W[..., IX['foreL']] + W[..., IX['armL']]; W = W * (1 - g[..., None]); W[..., IX['sleeveL']] += m * g
    return W / W.sum(-1, keepdims=True)
def leg_w(B, X): W = near_w(B, X, (B.v[:, 0] > 0) & (B.leg > .4), 14); f = IX['footL']; W[..., IX['shinL']] += W[..., f]; W[..., f] = 0; W[..., IX['thighR']] = 0; return soft_w(W, 2)
# ---- Pieces: grids at full size, thinned later.
def grid_piece(X, W, tint, rect=None, closed=True, part=0, flip=False, kind='drawn', shade=1., dup=True):
    return dict(type='grid', X=X, W=W, tint=tint, rect=rect, closed=closed, part=part, flip=flip, kind=kind, shade=shade)
MIR = np.array([IX[n[:-1] + ('R' if n[-1] == 'L' else 'L')] if n[-1] in 'LR' and n[:-1] in ('clav', 'arm', 'fore', 'hand', 'fing', 'tip', 'thumb', 'thigh', 'shin', 'foot', 'sleeve') else i for i, n in enumerate(rigs.NAMES)])
def mirror(p):
    q = dict(p); q['flip'] = not p.get('flip', False); q['part'] = p['part'] + .13
    if p['type'] == 'grid': q['X'] = p['X'] * [-1, 1, 1]; q['W'] = p['W'][..., MIR]
    else: q['v'] = p['v'] * [-1, 1, 1]; q['n'] = p['n'] * [-1, 1, 1]; q['W'] = p['W'][:, MIR]
    return q
def sample(X, u, w):
    """Point on a grid at column share u (wraps) and row share w."""
    nv, nu = X.shape[:2]; a = (np.asarray(u) % 1) * nu; b = np.clip(np.asarray(w), 0, 1) * (nv - 1); i = np.floor(a).astype(int); j = np.minimum(np.floor(b).astype(int), nv - 2); f, g = (a - i)[..., None], (b - j)[..., None]; i0, i1 = i % nu, (i + 1) % nu; return (X[j, i0] * (1 - f) + X[j, i1] * f) * (1 - g) + (X[j + 1, i0] * (1 - f) + X[j + 1, i1] * f) * g
def strip(X, W, path, width, tint, part, lift=.004, n=26, cols=3, shade=1., side=0):
    """A band laid along a path on a garment: collars, hems, sashes."""
    S = blur(X, 2); N = normals(S); t = np.linspace(0, 1, n); p = np.array(path, float); q = np.linspace(0, 1, len(p)); u, w = np.interp(t, q, p[:, 0]), np.interp(t, q, p[:, 1]); 
    for _ in range(3): u[1:-1] = (u[:-2] + 2 * u[1:-1] + u[2:]) / 4; w[1:-1] = (w[:-2] + 2 * w[1:-1] + w[2:]) / 4
    c, nn, ww = sample(S, u, w), norm(sample(N, u, w)), sample(W, u, w); d = norm(np.gradient(c, axis=0)); a = norm(np.cross(nn, d)); Y = np.stack([c + a * width * (s + side) + nn * (lift - abs(s) * .002) for s in np.linspace(-.5, .5, cols)], 1); return grid_piece(Y, np.repeat(ww[:, None], cols, 1), tint, None, False, part, kind='cloth', shade=shade)
def hang(p0, p1, W, w0, w1, tint, part, bend=.02, n=8, face=(0, 0, 1), shade=1.):
    """A loose end of cloth."""
    p0, p1 = np.array(p0, float), np.array(p1, float); t = np.linspace(0, 1, n); f = norm(np.array(face, float)); d = norm(p1 - p0); a = norm(np.cross(f, d)); c = p0 + (p1 - p0) * t[:, None] + f * (bend * np.sin(t * math.pi))[:, None]; Y = np.stack([c + a * (s * (w0 + (w1 - w0) * t))[:, None] + f * (.004 * math.cos(s * 6)) for s in (-.5, 0, .5)], 1); return grid_piece(Y, np.broadcast_to(np.asarray(W), (n, 3, 32)).copy(), tint, None, False, part, kind='cloth', shade=shade)
def one(**k): w = np.zeros(32); [w.__setitem__(IX[n], x) for n, x in k.items()]; return w / w.sum()
def flesh(B, m, tint, part, near, mid, far=0, grow=0, smooth=0, shade=1., prep=None):
    """A piece of the body itself."""
    v = B.v.copy(); 
    if prep: v = prep(v)
    if smooth or grow:
        E = np.unique(np.sort(np.concatenate([B.T[:, [0, 1]], B.T[:, [1, 2]], B.T[:, [2, 0]]]), 1), axis=0); deg = np.maximum(1, np.bincount(E.ravel(), minlength=len(v)))[:, None]
        for _ in range(smooth): s = np.zeros_like(v); np.add.at(s, E[:, 0], v[E[:, 1]]); np.add.at(s, E[:, 1], v[E[:, 0]]); v = np.where(deg > 1, v * .4 + .6 * s / deg, v)
        v = v + B.n * grow
    T = B.T[m[B.T].all(1)]; u = np.unique(T); back = np.full(len(v), -1); back[u] = np.arange(len(u)); return dict(type='mesh', v=v[u], n=B.n[u], T=back[T], W=B.W[u], tint=tint, part=part, lod=(near, mid, far), flip=False, kind='skin', shade=shade)
def paint_tile(rects):
    img = np.ones((TILE, TILE), np.float32)
    for (x, y, w, h), a in rects: img[y:y + h, x:x + w] = a
    return img
