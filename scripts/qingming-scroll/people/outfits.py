"""The wardrobe. Each outfit is a list of pieces: cloth grids with a painted tile, bare skin, shoes, belts."""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from figures import *
np.seterr(all='ignore'); os.makedirs(ROOT + 'cache', exist_ok=True)
SKIN, COAT, LOWER, TRIM, SASH, HAT, HAIR, SHOE = range(8)
def memo(key, fn):
    p = ROOT + f'cache/{key}.pkl'
    if os.path.exists(p): return pickle.load(open(p, 'rb'))
    r = fn(); pickle.dump(r, open(p + f'.{os.getpid()}', 'wb')); os.rename(p + f'.{os.getpid()}', p); return r
BODY = {}
def body(n):
    if n not in BODY: BODY[n] = Body(**dict(man=dict(sex='male', muscle={'averagemuscle': .6, 'maxmuscle': .4}), woman=dict(sex='female'), child=dict(sex='male', age='child'))[n])
    return BODY[n]
class Paper:
    """The painted side of a piece of cloth: folds in ink, collars, seams and patches."""
    def __init__(s, X, w, h, ink=1., closed=True):
        s.X, s.w, s.h = X, w, h; s.a = folds(X, w, h, ink=ink, closed=closed); s.S = blur(X, 1); U, V = np.meshgrid((np.arange(w) + .5) / w, (np.arange(h) + .5) / h); s.U, s.V = U, V; s.P = sample(s.S, U, V); s.trim = np.zeros((h, w)); s.under = np.zeros((h, w)); r = np.linalg.norm(np.roll(X, -1, 1) - X, axis=-1).sum(1); s.C = float(np.median(r[len(r) // 5:])); s.H = float(np.linalg.norm(np.diff(X, axis=0), axis=-1).mean(1).sum()); s.F = np.stack([U * s.C, V * s.H], -1)
    def curve(s, path, n=300):
        p = np.array(path, float); t = np.linspace(0, 1, n); q = np.linspace(0, 1, len(p)); u, w = np.interp(t, q, p[:, 0]), np.interp(t, q, p[:, 1])
        for _ in range(n // 12 * (len(p) > 2)): u[1:-1] = (u[:-2] + 2 * u[1:-1] + u[2:]) / 4; w[1:-1] = (w[:-2] + 2 * w[1:-1] + w[2:]) / 4
        c = np.stack([u * s.C, w * s.H], 1); return np.concatenate([c, c - [s.C, 0], c + [s.C, 0]])
    def d(s, path): return cKDTree(s.curve(path)).query(s.F.reshape(-1, 2), distance_upper_bound=.12)[0].reshape(s.h, s.w)
    def line(s, path, w=.0016, a=.8): d = s.d(path); s.a *= 1 - a * (1 - ss(w * .6, w * 1.7, d))
    def band(s, path, w, edge=.85, to='trim'):
        d = s.d(path); m = 1 - ss(w / 2 - .0008, w / 2 + .0008, d); getattr(s, to)[:] = np.maximum(getattr(s, to), m); s.a = s.a * (1 - m) + (1 - (1 - s.a) * .35) * m; s.a *= 1 - edge * (1 - ss(.0010, .0026, np.abs(d - w / 2)))
    def hem(s, w=.02, a=.6, to=None):
        y = s.P[-1:, :, 1]; d = np.linalg.norm(s.P - s.P[-1:], axis=-1); s.a *= 1 - a * (1 - ss(.0008, .0024, np.abs(d - w)))
        if to: m = 1 - ss(w - .001, w + .001, d); s.trim = np.maximum(s.trim, m)
    def patch(s, u, w, a, b, tone=.86, seed=1):
        """A square of other cloth, sewn on by hand."""
        r = s.F - [u * s.C, w * s.H]; x, y = r[..., 0], r[..., 1]; near = np.linalg.norm(r, axis=-1) < (a + b); q = np.maximum(np.abs(x) - a / 2 - .003 * np.sin(y * 160 + seed), np.abs(y) - b / 2 - .003 * np.sin(x * 140 + seed)); m = near & (q < 0); s.a = np.where(m, s.a * tone, s.a); s.a *= 1 - .75 * near * (1 - ss(.0006, .0018, np.abs(q))); st = near & (np.abs(q - .005) < .0035) & (np.sin((x + y) * 900) > .55); s.a = np.where(st, s.a * .45, s.a)
    def crossed(s, w=.034, meet=.50, end=.62, low=1., brow=None, vneck=True):
        """Left over right. The wearer's left is u < .5."""
        nv = len(s.X); b = (brow if brow is not None else nv * .45) / (nv - 1); a0, a1 = 3.0 / (nv - 1), 6.5 / (nv - 1); ab = a0 * .3; L = [(0.0, ab), (.10, ab), (.18, a0 * .6), (.24, a0 * 1.15), (.34, a1), (.42, a1 + (b - a1) * .13), (.50, a1 + (b - a1) * .36), (.565, a1 + (b - a1) * .66), (end, b * low)]; R = [(1.0, ab), (.90, ab), (.82, a0 * .6), (.76, a0 * 1.15), (.66, a1), (.58, a1 + (b - a1) * .13), (.50, a1 + (b - a1) * .36)]
        if vneck:
            v = s.V; f = lambda p: np.interp(v, [q[1] for q in p[4:]], [q[0] for q in p[4:]], left=p[3][0]); inside = (s.U > f(L)) & (s.U < f(R)) & (v < L[6][1]) | (v < np.interp(np.abs(s.U - .5), [.26, .32, .4], [a0, a0 * .6, ab])); s.under = np.maximum(s.under, cloth.blur(inside[..., None].astype(float), 1)[..., 0])
        s.band(R, w); s.trim *= 1; m = s.d(L) < w / 2; s.band(L, w)
        return L
    def round_neck(s, w=.02, side=.72):
        nv = len(s.X); a = 3.4 / (nv - 1); g = lambda t: a * (.3 + .7 * ss(.10, .30, t) * ss(.10, .30, 1 - t)) + .012 * np.sin(t * math.pi) ** 6; s.band([(t, g(t)) for t in np.linspace(0, 1, 40)], w); s.line([(.56, a * 1.3), (.61, 7 / (nv - 1)), (.66, 11 / (nv - 1)), (side, 15 / (nv - 1)), (side + .01, 22 / (nv - 1))], .0014, .75); s.under = np.maximum(s.under, (s.V < g(s.U) - w * .3 / s.H) * 1.)
    def tile(s): return np.stack([np.clip(s.a, 0, 1.08) / 1.08, s.trim, s.under], -1).astype(np.float32)
RECT = dict(coat=(0, 0, 512, 288), sleeve=(0, 288, 256, 224), leg=(256, 288, 256, 224))
def shell(X, a=3, b=3, soft=3):
    """The skin a tight cloth would make over the folds."""
    from scipy.ndimage import maximum_filter
    c = X.mean(1, keepdims=True) * [1, 0, 1]; r = np.linalg.norm((X - c) * [1, 0, 1], axis=-1); q = maximum_filter(np.pad(r, ((a, a), (b, b)), mode='wrap'), (2 * a + 1, 2 * b + 1))[a:-a, b:-b]; q[:a] = r[:a]; q[-a:] = np.maximum(r, q)[-a:]
    if len(X) > 14: q[:12] = lerp(r[:12], q[:12], np.linspace(0, 1, 12)[:, None])
    q = blur(q[..., None], soft)[..., 0]; return c + (X - c) * (np.maximum(q, r) / np.maximum(r, 1e-6))[..., None] * [1, 0, 1] + X * [0, 1, 0]
def clear_of(X, inner, gap=.010, frm=0):
    """Push one layer of cloth outside others."""
    X = X.copy()
    for g in inner:
        n = normals(blur(g, 1)); c = g.mean(1, keepdims=True); n = n * np.sign(((g - c) * n).sum()); k = Skin(g.reshape(-1, 3), n.reshape(-1, 3))
        for _ in range(3): Y = k.push(X[frm:].reshape(-1, 3), gap)[0].reshape(X[frm:].shape); X[frm:] = X[frm:] + (Y - X[frm:]) * ss(0, 7, np.arange(len(Y)))[:, None, None]
    e = X[-1].copy()
    for _ in range(3): f = blur(X, 1); a = ss(frm - 5, frm + 3, np.arange(len(X)))[:, None, None]; X = X * (1 - a) + f * a
    X[-1] = X[-1] * [1, 0, 1] + e * [0, 1, 0]; return X
def crop(X, y): return X[:int(np.argmin(np.abs(X[..., 1].mean(1) - y))) + 1]
def cloth_piece(X, W, slot, at, part, **k): return grid_piece(X, W, slot, RECT[at], True, part, **k)
def seam(s, X, B, top=.26):
    """Cut in one piece with the coat: the head of the sleeve lies on the coat and is shaded as part of it."""
    s = dict(s); S = blur(X, 1); N = normals(S); c = S.mean(1, keepdims=True); N = N * np.sign(((S - c) * N).sum()); m = (S[:, :, 0].ravel() > 0); P, Q = S.reshape(-1, 3)[m], N.reshape(-1, 3)[m]; Y = s['X'].copy(); t = np.linspace(0, 1, len(Y)); d, i = cKDTree(P).query(Y.reshape(-1, 3)); h = ((Y.reshape(-1, 3) - P[i]) * Q[i]).sum(-1); lim = np.repeat(lerp(.002, .05, np.clip(t / top, 0, 1) ** 1.4), Y.shape[1]) * B.k; near = (d < .07) & (h > lim); Y = np.where(near[:, None], Y.reshape(-1, 3) - Q[i] * (h - lim)[:, None], Y.reshape(-1, 3)).reshape(Y.shape); a = (1 - ss(top * .6, top * 1.5, t))[:, None, None]; s['X'] = Y * (1 - a) + blur(Y, 2) * a; s['X'][0] = Y[0]; s['on'] = (P, Q, top); return s
def tidy(X, frm=6, least=.35):
    """The solver lets a deep fold turn over on itself, and close by it shows its inside as a black slit. Every row is opened until it runs once round the body; its folds stay as waves."""
    X = X.copy(); nv, nu = X.shape[:2]; st = 2 * math.pi / nu; even = st * np.arange(nu); c = (X[..., 2].max(1) + X[..., 2].min(1)) / 2
    for _ in range(4): c[1:-1] = (c[:-2] + 2 * c[1:-1] + c[2:]) / 4
    P = np.stack([X[..., 0], X[..., 1], X[..., 2] - c[:, None]], -1); a = math.pi - np.arctan2(P[..., 0], P[..., 2]); a = even + (a - even + math.pi) % (2 * math.pi) - math.pi; w = np.concatenate([a - 2 * math.pi, a, a + 2 * math.pi], 1); once = (np.maximum.accumulate(w, 1) + np.minimum.accumulate(w[:, ::-1], 1)[:, ::-1])[:, nu:2 * nu] / 2; to = even + blur((once - even)[..., None], 2)[..., 0] * (1 - least)
    t = np.linspace(0, 1, 6, endpoint=False)[:, None, None, None]; D = (P * (1 - t) + np.roll(P, -1, 1) * t).transpose(1, 0, 2, 3).reshape(nv, -1, 3); da = math.pi - np.arctan2(D[..., 0], D[..., 2]); dr = np.hypot(D[..., 0], D[..., 2])
    for j in range(frm, nv):
        off = np.abs((da[j][None] - to[j][:, None] + math.pi) % (2 * math.pi) - math.pi); see = np.where(off < st * .55, dr[j][None], -off); k = see.argmax(1); r, y = dr[j][k], D[j][k, 1]
        r, y = [(np.roll(q, 1) + 2 * q + np.roll(q, -1)) / 4 for q in (r, y)]
        q = min(1, (j - frm + 1) / 4); X[j] = X[j] * (1 - q) + np.stack([np.sin(math.pi - to[j]) * r, y, np.cos(math.pi - to[j]) * r + c[j]], -1) * q
    return X
def cut(key, fn): X, br = memo(key, fn); return tidy(X), br
def round_(X): z = (X[..., 2].max() + X[..., 2].min()) / 2; return z, np.hypot(X[..., 0], X[..., 2] - z)
def waisted(p, br): p['waist'] = br; return p
def cinch(X, br, w=.03, slope=1.3):
    """The belt draws the cloth in. Returns the coat and the line the belt lies on."""
    X = X.copy(); z, r = round_(X[br]); even = lambda q, n: blur(np.repeat(q[None, :, None], 3, 0), n)[1, :, 0]; q = even(r, 8) * .985; y = even(X[br, :, 1], 8)
    for j in range(max(0, br - 5), min(len(X), br + 6)): f = np.minimum(1, (q + slope * np.maximum(0, np.abs(X[j, :, 1] - y) - w * .5 - .018)) / np.maximum(1e-6, np.hypot(X[j, :, 0], X[j, :, 2] - z))); X[j, :, 0] *= f; X[j, :, 2] = z + (X[j, :, 2] - z) * f
    k = q / np.maximum(1e-6, np.hypot(X[br, :, 0], X[br, :, 2] - z)); return X, np.stack([X[br, :, 0] * k, y, z + (X[br, :, 2] - z) * k], -1)
def gird(R, N, w=.024, bite=.35, slope=1.2):
    """A belt over a roll of tucked-up cloth: it bites into the roll and is pushed out by it."""
    z, r = round_(R); a = np.arctan2(R[:, 0], R[:, 2] - z); t = np.arctan2(N[..., 0], N[..., 2] - z); n = np.hypot(N[..., 0], N[..., 2] - z); i = np.argsort(t[0]); most = np.interp(a, t[0][i], n.max(0)[i], period=2 * math.pi); q = r + bite * np.maximum(0, most - r)
    for _ in range(12): q = (np.roll(q, 1) + 2 * q + np.roll(q, -1)) / 4
    i = np.argsort(a); lim = np.interp(t, a[i], q[i], period=2 * math.pi) + slope * np.maximum(0, np.abs(N[..., 1] - R[:, 1].mean()) - w * .62); f = np.minimum(1, lim / np.maximum(1e-6, n)); N = N.copy(); N[..., 0] *= f; N[..., 2] = z + (N[..., 2] - z) * f; R = R.copy(); R[:, 0] *= q / r; R[:, 2] = z + (R[:, 2] - z) * q / r; return R, N
def trousers(B, L, low=.05, slim=1.):
    """Only what the coat does not always hide, and a little narrower where it goes in under it."""
    L = L[int(np.argmax(L[..., 1].mean(1) < B.P[21][1] - low * B.k)):]; c = L.mean(1, keepdims=True); return c + (L - c) * (slim * np.interp(np.arange(len(L)), [0, 4], [.80, 1]))[:, None, None]
def belt(B, X, W, brow, part, w=.03, slot=SASH, out=.004, knot=True, tails=(.24, .20), side=.035, on=None, over=None):
    c = (blur(X[brow - 3:brow + 4], 1)[4] if on is None else on).copy(); r = norm((c - c.mean(0)) * [1, 0, 1]); k = B.k; Y = np.stack([c + r * (out + q[0]) * k + [0, q[1] * w * k, 0] for q in ((-.004, .5), (.002, .42), (.003, 0), (.002, -.42), (-.004, -.5))], 0); P = [grid_piece(Y, np.broadcast_to(W[brow], (5, *W[brow].shape)).copy(), slot, None, True, part, kind='cloth')]; P[0]['fat'] = (0, .010 * k, .018 * k)
    if knot:
        f = c[np.argmin(np.abs(c[:, 0] - side * k) + (c[:, 2] < c[:, 2].mean()) * 9)] + [0, 0, (out + .006) * k]; w0 = one(pelvis=.7, thighL=.3)
        m = X[..., 2].ravel() > c[:, 2].mean(); front, fw = X.reshape(-1, 3)[m], W.reshape(-1, 32)[m]
        if over: front, fw = np.concatenate([front, over['X'].reshape(-1, 3)]), np.concatenate([fw, over['W'].reshape(-1, 32)])
        near = cKDTree(front[:, :2])
        for i, (dx, l) in enumerate(zip((-.018, .022), tails)):
            q = hang(f + [dx * .4, 0, .004], f + [dx * 2, -l * k, .012 + .006 * i], w0, .016 * k, .026 * k, slot, part + .21 + i * .17, bend=.012, face=(.1, 0, 1), n=8 if l < .4 else 14); Y = q['X']; g = near.query(Y[..., :2], k=6)[1]; z = np.maximum(Y[..., 2].max(1), front[g, 2].max((1, 2)) + .009 * k); q['W'] = np.repeat(fw[g].mean((1, 2))[:, None], 3, 1)
            for _ in range(2): z[1:-1] = np.maximum(z[1:-1], (z[:-2] + z[2:]) / 2)   # the ends hang on the outside of the coat
            Y[..., 2] += (z - Y[..., 2].max(1))[:, None]; P.append(q)
        a = np.linspace(0, 2 * math.pi, 9)[:-1]; P.append(grid_piece(np.stack([f + np.stack([np.cos(a) * .021 * q, np.sin(a) * .015 * q, np.full(8, z)], 1) * k for q, z in ((1, -.004), (.95, .008), (.5, .014), (.02, .015))], 0), np.broadcast_to(w0, (4, 8, 32)).copy(), slot, None, True, part + .5, kind='cloth'))
    return P
def hands(B, part=.62, more=0.): m = B.W[:, [IX[q + 'L'] for q in ('hand', 'fing', 'tip', 'thumb')]].sum(1) > .42 - more; p = flesh(B, m, SKIN, part, 520, 72, 10); return [p, mirror(p)]
def arms(B, part=.62, frm=.2): m = B.W[:, [IX[q + 'L'] for q in ('arm', 'fore', 'hand', 'fing', 'tip', 'thumb')]].sum(1) > frm; p = flesh(B, m, SKIN, part, 940, 150, 24); return [p, mirror(p)]
def calves(B, part=.44, slot=SKIN, grow=0., top=.10, bottom=0.):
    y0, y1 = B.P[25][1] + (bottom - .02) * B.k, B.P[23][1] + top * B.k; m = (B.v[:, 0] > 0) & (B.leg > .5) & (B.v[:, 1] > y0) & (B.v[:, 1] < y1); p = flesh(B, m, slot, part, 180, 40, 12, grow=grow, smooth=6 if grow else 0); p['kind'] = 'cloth' if grow else 'skin'; return [p, mirror(p)]
def feet(B, part=.29): m = (B.v[:, 0] > 0) & (B.leg > .5) & (B.v[:, 1] < B.P[25][1] + .02 * B.k); p = flesh(B, m, SKIN, part, 300, 44, 8); return [p, mirror(p)]
def shoes(B, part=.29, slot=SHOE, tall=.0, sole=True):
    k = B.k
    def prep(v):
        v = v.copy(); toe = v[:, 2] > B.P[25][2] + .06 * k; low = v[:, 1] < B.P[25][1]; m = low & (B.leg > .5); v[m & toe, 0] = v[m & toe, 0]; return v
    m = (B.v[:, 0] > 0) & (B.leg > .5) & (B.v[:, 1] < B.P[25][1] + (.012 + tall) * k); p = flesh(B, m, slot, part, 230, 44, 8, grow=.0065 * k, smooth=12, prep=prep); p['v'][:, 1] = np.maximum(p['v'][:, 1], B.floor - .001); p['kind'] = 'cloth'; out = [p, mirror(p)]
    if sole: q = soles(B, part + .3, .008, 'cloth', .55); out += q
    return out
def soles(B, part, thick=.012, kind='mat', shade=1., slot=SHOE):
    from scipy.spatial import ConvexHull
    k = B.k; m = (B.v[:, 0] > 0) & (B.leg > .5) & (B.v[:, 1] < B.floor + .03 * k); p = B.v[B.pick(m)][:, [0, 2]]; h = p[ConvexHull(p).vertices]; c = h.mean(0); a = np.arctan2(*(h - c).T); th = np.arange(16) / 16 * 2 * math.pi; r = np.array([max(((h - c) @ np.array([math.sin(t), math.cos(t)])).max() * .0 + min((n @ (h[i] - c)) / max(1e-6, n @ np.array([math.sin(t), math.cos(t)])) for i in range(len(h)) for n in [np.array([h[(i + 1) % len(h)][1] - h[i][1], -(h[(i + 1) % len(h)][0] - h[i][0])]) * 1.] if n @ np.array([math.sin(t), math.cos(t)]) > 1e-6), .02) for t in th]) + .005 * k
    d = np.stack([np.sin(th), np.cos(th)], 1); X = []
    for q, y in ((.02, thick), (.97, thick), (1, thick * .5), (.98, 0)): e = c + d * (r * q)[:, None]; X.append(np.stack([e[:, 0], np.full(16, B.floor + y * k - .004), e[:, 1]], 1))
    X = np.array(X)[:, ::-1]; toe = np.clip((X[..., 2] - B.P[25][2]) / .2, 0, 1); p = grid_piece(X, np.broadcast_to(one(footL=1), (4, 16, 32)).copy(), slot, None, True, part, kind=kind, shade=shade); return [p, mirror(p)]
def straps(B, part=.8, slot=SHOE):
    k = B.k; foot = B.v[B.pick((B.v[:, 0] > 0) & (B.leg > .5) & (B.v[:, 1] < B.P[25][1] + .03 * k))]; out = []; an = B.P[25]
    def over(z, tilt=0.):
        q = foot[np.abs(foot[:, 2] - z - tilt * (foot[:, 0] - an[0])) < .012 * k]; c = np.array([q[:, 0].mean(), B.floor + .012 * k]); a = np.linspace(-.05, math.pi + .05, 13); d = np.stack([np.cos(a), np.sin(a)], 1); r = ((q[:, None, :2] - c) @ d.T[None])[:, 0] if False else (q[:, :2] - c) @ d.T; e = r.max(0) + .003 * k; return np.stack([c[0] + d[:, 0] * e, c[1] + d[:, 1] * e, np.full(13, z) + tilt * d[:, 0] * e], 1)
    for z, t in ((an[2] + .045 * k, .5), (an[2] + .045 * k, -.5), (an[2] + .105 * k, 0)):
        L = over(z, t); X = ring(L, .0036 * k, 5); out.append(grid_piece(X, np.broadcast_to(one(footL=1), (*X.shape[:2], 32)).copy(), slot, None, True, part, kind='cloth', shade=.8, )); part += .07
    y = an[1] + .012 * k; q = foot[np.abs(foot[:, 1] - y) < .012 * k]; c = np.array([q[:, 0].mean(), q[:, 2].mean()]); a = np.linspace(0, 2 * math.pi, 15); d = np.stack([np.cos(a), np.sin(a)], 1); e = ((q[:, [0, 2]] - c) @ d.T).max(0) + .003 * k; X = ring(np.stack([c[0] + d[:, 0] * e, np.full(15, y), c[1] + d[:, 1] * e], 1), .0036 * k, 5); out.append(grid_piece(X, np.broadcast_to(one(footL=.6, shinL=.4), (*X.shape[:2], 32)).copy(), slot, None, True, part, kind='cloth', shade=.8)); return out + [mirror(p) for p in out]
def armhole(B, X, inset=.020):
    """A sleeveless coat stops flat at the shoulder, so the arm comes out of it along one clean line."""
    k = B.k; xa = B.P[9][0] - inset * k; y = X[..., 1]; a = ss(B.P[9][1] - .17 * k, B.P[9][1] - .10 * k, y); X = X.copy(); X[..., 0] = lerp(X[..., 0], np.clip(X[..., 0], -xa, xa), a); return X
def bust(B, part=.08):
    """Bare chest, back and both arms in one skin, so no outline runs round the shoulder. The arms drift to numbers of their own by the elbow, and are drawn as arms where they cross the chest."""
    armed = B.W[:, [IX[q + S] for q in ('arm', 'fore', 'hand', 'fing', 'tip', 'thumb') for S in 'LR']].sum(1) > .2; m = armed | (B.head < .3) & (B.v[:, 1] > B.P[0][1] - .02) & (B.v[:, 1] < B.P[3][1] + .03 * B.k); p = flesh(B, m, SKIN, part, 2300, 380, 62); p['drift'] = (-.045, -.075, .20 * B.k, .52 * B.k); return [p]
def tuck(R, X, gap=.022, flare=.42):
    """Take in a skirt until it hangs inside the coat over it, and let it out again below the coat's hem."""
    y1 = X[-1, :, 1].mean(); mid = lambda y: np.interp(-y, -X[..., 1].mean(1), (X[..., 2].max(1) + X[..., 2].min(1)) / 2); polar = lambda G: (np.arctan2(G[..., 0], G[..., 2] - mid(G[..., 1])), np.hypot(G[..., 0], G[..., 2] - mid(G[..., 1]))); a, r = polar(X); q = np.concatenate([np.stack([(a + t) * .2, X[..., 1]], -1).reshape(-1, 2) for t in (-2 * math.pi, 0, 2 * math.pi)]); rr = np.tile(r.ravel(), 3); b, h = polar(R); d, i = cKDTree(q).query(np.stack([b * .2, np.maximum(R[..., 1], y1)], -1).reshape(-1, 2), k=16); room = rr[i].min(1).reshape(h.shape) - gap + flare * np.maximum(0, y1 - .03 - R[..., 1]); f = blur(np.minimum(1, room / np.maximum(h, 1e-6))[..., None], 1); f = np.minimum(f, (room + gap * .4)[..., None] / np.maximum(h, 1e-6)[..., None]); c = np.stack([0 * h, 0 * h, mid(R[..., 1])], -1); return c + (R - c) * np.concatenate([f, np.ones_like(f), f], -1)
def panel(B, X, W, slot, part, u0, u1, w0, w1, lift=.012, nu=14, nv=12, kind='cloth', wave=.004):
    """A flat cloth lying on the clothes: an apron, a monk's shawl."""
    S = blur(shell(X, 4, 3, 5), 1); N = normals(S); u = np.linspace(u0, u1, nu); Y = np.zeros((nv, nu, 3)); Z = np.zeros((nv, nu, 32))
    for j in range(nv): t = j / (nv - 1); w = np.array([lerp(w0(x) if callable(w0) else w0, w1(x) if callable(w1) else w1, t) for x in np.linspace(0, 1, nu)]); Y[j] = sample(S, u, w) + norm(sample(N, u, w)) * (lift + wave * np.sin(np.linspace(0, 1, nu) * 19 + t * 2)[:, None] * t); Z[j] = sample(W, u, w)
    return grid_piece(Y, Z, slot, None, False, part, kind=kind)
def outside(X, inner, gap=.010, brow=0):
    """Keep one layer of cloth outside another."""
    t = cKDTree(np.stack([np.arctan2(inner[..., 0], inner[..., 2] - inner[..., 2].mean()) * .25, inner[..., 1]], -1).reshape(-1, 2)); zc = inner[..., 2].mean(); r = np.hypot(inner[..., 0], inner[..., 2] - zc).ravel(); a = np.arctan2(X[..., 0], X[..., 2] - zc); d, i = t.query(np.stack([a * .25, X[..., 1]], -1), k=5); need = r[i].max(-1) + gap; have = np.hypot(X[..., 0], X[..., 2] - zc); m = (d[..., 0] < .03) & (have < need); f = np.where(m, need / np.maximum(have, 1e-6), 1)[..., None]; Y = X.copy(); Y[..., [0, 2]] = (X[..., [0, 2]] - [0, zc]) * f + [0, zc]; return Y
# ---- The outfits.
def tile(coat_=None, sleeve_=None, leg_=None):
    img = np.zeros((TILE, TILE, 3), np.float32); img[..., 0] = 1 / 1.08
    for p, n in ((coat_, 'coat'), (sleeve_, 'sleeve'), (leg_, 'leg')):
        if p is not None: x, y, w, h = RECT[n]; img[y:y + h, x:x + w] = p.tile()
    return img
def waist(B): return B.P[1][1] - .01 * B.k
def m_short():
    """短褐: a crossed jacket tucked up at the waist, trousers tied at the ankle, cloth shoes."""
    B = body('man'); X, br = cut('m-coat-short', lambda: coat(B, .60, waist(B), flare=.12)); S = memo('m-sleeve', lambda: sleeve(B)); L = trousers(B, memo('m-leg', lambda: leg(B)), .10); X, R = cinch(tidy(clear_of(X, [L, L * [-1, 1, 1]], .010, br - 2)), br, .024); W = coat_w(B, X, br); p = Paper(X, 512, 288); p.crossed(brow=br); p.hem(.012); p.patch(.36, .30, .07, .08); q = Paper(S, 256, 224); q.hem(.016); q.patch(.4, .52, .07, .06, .9, 3); l = Paper(L, 256, 224); l.patch(.52, .5, .09, .1, .88, 5); s = seam(cloth_piece(S, sleeve_w(B, S), COAT, 'sleeve', .22), X, B); g = cloth_piece(L, leg_w(B, L), LOWER, 'leg', .47); R, bn = gird(R, memo('m-bundle', lambda: bundle(B, waist(B) - .012))); wb = near_w(B, bn, (B.arm < .4) & (B.head < .5), 14)
    return 'man', [waisted(cloth_piece(X, W, COAT, 'coat', .1), br), s, mirror(s), g, mirror(g), grid_piece(bn, wb, COAT, None, True, .1, kind='cloth', shade=.94)] + belt(B, X, W, br, .84, w=.024, tails=(.16, .13), side=.06, on=R) + hands(B) + shoes(B), tile(p, q, l)
def m_tunic():
    """圆领短衫: round collar, to the knee, sleeves rolled, shins wrapped, straw sandals."""
    B = body('man'); X, br = cut('m-coat-tunic', lambda: coat(B, .40, waist(B), flare=.16, skirt=1.25, seed=5)); S = memo('m-sleeve-roll', lambda: sleeve(B, end=.66, r=(.084, .074, .068), tie=1, seed=6)); L = memo('m-leg-knee', lambda: leg(B, end=.62, r=(.108, .092, .085), tie=.066, seed=7)); L = trousers(B, L, .05, .86); X, R = cinch(tidy(clear_of(X, [L, L * [-1, 1, 1]], .010, br - 2)), br); W = coat_w(B, X, br); p = Paper(X, 512, 288); p.round_neck(); p.hem(.014); p.line([(.70, br / (len(X) - 1)), (.705, .8), (.71, 1)], .002, .8); q = Paper(S, 256, 224); q.hem(.022, .7); q.hem(.040, .5); l = Paper(L, 256, 224); l.hem(.01); s = seam(cloth_piece(S, sleeve_w(B, S), COAT, 'sleeve', .22), X, B); g = cloth_piece(L, leg_w(B, L), LOWER, 'leg', .47)
    m = B.W[:, [IX[q_ + 'L'] for q_ in ('fore', 'hand', 'fing', 'tip', 'thumb')]].sum(1) > .5; a = flesh(B, m, SKIN, .62, 660, 100, 14)
    return 'man', [waisted(cloth_piece(X, W, COAT, 'coat', .1), br), s, mirror(s), g, mirror(g), a, mirror(a)] + belt(B, X, W, br, .84, on=R) + calves(B, .44, TRIM, .005, .10, .03) + feet(B) + soles(B, .59) + straps(B), tile(p, q, l)
def m_vest():
    """敞怀背心: open vest, bare arms, trousers rolled to the knee, barefoot or in sandals."""
    B = body('man'); X, br = cut('m-coat-vest', lambda: coat(B, .56, None, flare=.05, ease=1.06, seed=8)); L = memo('m-leg-roll', lambda: leg(B, end=.56, r=(.110, .100, .095), tie=.074, seed=9)); X = armhole(B, clear_of(crop(X, B.P[21][1] - .16 * B.k), [L, L * [-1, 1, 1]], .010, len(X) // 4)); W = coat_w(B, X, len(X) // 3); nu = X.shape[1]; p = Paper(X, 512, 288); p.hem(.014)
    for s in (.415, .585): p.band([(.5 + (s - .5) * .7, 2.5 / len(X)), (s, .2), (s, .6), (s, 1)], .022)
    l = Paper(L, 256, 224); l.hem(.022, .7); l.patch(.55, .6, .08, .07, .88, 2); g = cloth_piece(L, leg_w(B, L), LOWER, 'leg', .47); c = grid_piece(X, W, COAT, RECT['coat'], False, .1); c['u'] = (.590, 1.410)
    Y, b2 = cut('m-coat-short', None); return 'man', [c, g, mirror(g)] + bust(B) + belt(B, blur(Y, 3) * [.93, 1, .95] + [0, 0, .0], coat_w(B, Y, b2), b2, .84, out=.0, w=.045, tails=(.2, .16)) + calves(B) + feet(B) + soles(B, .59) + straps(B), tile(p, None, l)
def m_gown():
    """圆领袍衫: round collar, long, belted; clerks, shopkeepers, riders."""
    B = body('man'); X, br = cut('m-coat-gown', lambda: coat(B, .085, waist(B), flare=.17, skirt=1.42, seed=10)); S = memo('m-sleeve-gown', lambda: sleeve(B, r=(.088, .080, .080), wide=.05, seed=11)); X, R = cinch(X, br, .026); W = coat_w(B, X, br, .80); p = Paper(X, 512, 288); p.round_neck(.024); p.hem(.016); p.line([(.5, .74), (.5, .87), (.5, 1)], .002, .7); q = Paper(S, 256, 224); q.hem(.02); s = seam(cloth_piece(S, sleeve_w(B, S, 1), COAT, 'sleeve', .22), X, B)
    return 'man', [waisted(cloth_piece(X, W, COAT, 'coat', .1), br), s, mirror(s)] + belt(B, X, W, br, .84, w=.026, knot=False, on=R) + hands(B) + shoes(B, tall=.04), tile(p, q)
def m_robe():
    """交领大袖: scholars, physicians, Taoists; a sash with two long ends."""
    B = body('man'); X, br = cut('m-coat-robe', lambda: coat(B, .07, waist(B) + .02, ease=1.12, flare=.2, skirt=1.55, seed=12)); S = memo('m-sleeve-robe', lambda: sleeve(B, r=(.09, .09, .095), wide=.25, seed=13)); X, R = cinch(X, br, .05); W = coat_w(B, X, br, .80); p = Paper(X, 512, 288); p.crossed(.044, brow=br); p.hem(.04, .8, 1); q = Paper(S, 256, 224); q.hem(.042, .8, 1); s = seam(cloth_piece(S, sleeve_w(B, S, 1), COAT, 'sleeve', .22), X, B)
    return 'man', [waisted(cloth_piece(X, W, COAT, 'coat', .1), br), s, mirror(s)] + belt(B, X, W, br, .84, w=.05, tails=(.62, .56), side=.02, on=R) + hands(B) + shoes(B, tall=.04), tile(p, q)
def m_monk():
    """僧衣: the robe again, a patched shawl over the left shoulder."""
    B = body('man'); X, br = cut('m-coat-robe', None); S = memo('m-sleeve-robe', None); W = coat_w(B, X, br, .80); p = Paper(X, 512, 288); p.crossed(.038, brow=br); p.hem(.03); q = Paper(S, 256, 224); q.hem(.03); s = seam(cloth_piece(S, sleeve_w(B, S, 1), COAT, 'sleeve', .22), X, B); n = len(X) - 1
    # u runs from the back; the left shoulder is at .25, the right hip at .75.
    f0 = lambda x: float(np.interp(x, [0, .12, .22, .32, .44, .60, .72, .84, 1], [.23, .075, .055, .075, .15, .27, .31, .29, .23])); f1 = lambda x: float(np.interp(x, [0, .25, .5, .75, 1], [.72, .74, .72, .60, .72])); k = panel(B, X, W, TRIM, .55, 0, 1, f0, f1, .016, 40, 22, 'patch', .003); return 'man', [cloth_piece(X, W, COAT, 'coat', .1), s, mirror(s), k] + hands(B) + shoes(B), tile(p, q)
def f_lady():
    """褙子长裙: a long open jacket with narrow borders over a pleated skirt."""
    B = body('woman'); K, bk = cut('f-skirt', lambda: coat(B, .06, waist(B) + .03, ease=1.02, flare=.13, skirt=1.45, seed=14)); X, _ = cut('f-coat-lady', lambda: coat(B, .42, None, ease=1.05, flare=.10, seed=15)); X = crop(X, B.floor + .36 * B.k); S = memo('f-sleeve', lambda: sleeve(B, r=(.076, .062, .062), wide=.02, seed=16)); W = coat_w(B, X, 24, .84); p = Paper(X, 512, 288); n = len(X) - 1
    for a in (.478, .522): p.band([(0 if a < .5 else 1, 1 / n), (.10 if a < .5 else .9, 1 / n), (.25 if a < .5 else .75, 3.5 / n), (.36 if a < .5 else .64, 6 / n), (a - (.5 - a) * .8, .22), (a, .42), (a, 1)], .022)
    p.under = np.maximum(p.under, ((p.V < np.interp(np.abs(p.U - .5), [.25, .4], [3 / n, 1 / n])) | (np.abs(p.U - .5) < np.interp(p.V, [0, 6 / n, .24, .42, 1], [.2, .12, .022, .006, .004]))) * 1.); p.hem(.012); q = Paper(S, 256, 224); q.hem(.026, .8, 1); R = tuck(K[bk:], X); s = seam(cloth_piece(S, sleeve_w(B, S), COAT, 'sleeve', .22), X, B); lo = grid_piece(R, coat_w(B, K, bk, .84)[bk:], LOWER, RECT['leg'], True, .47); img = tile(p, q); l2 = Paper(R, 256, 224, 1.); x, y, w, h = RECT['leg']; img[y:y + h, x:x + w] = l2.tile(); return 'woman', [cloth_piece(X, W, COAT, 'coat', .1), s, mirror(s), lo] + hands(B) + shoes(B), img
def f_wife():
    """短襦围裙: short crossed jacket tucked into a skirt, apron over it, sleeves pushed up."""
    B = body('woman'); K, bk = cut('f-skirt', None); K, Q = cinch(K, bk, .034); W = coat_w(B, K, bk, .84); X = K[:bk + 2]; S = memo('f-sleeve-roll', lambda: sleeve(B, end=.72, r=(.078, .066, .060), tie=1, seed=17)); p = Paper(X, 512, 288); p.crossed(.030, brow=bk); q = Paper(S, 256, 224); q.hem(.02, .7); s = seam(cloth_piece(S, sleeve_w(B, S), COAT, 'sleeve', .22), X, B); R = K[bk:]; img = tile(p, q); l = Paper(R, 256, 224); l.hem(.02); x, y, w, h = RECT['leg']; img[y:y + h, x:x + w] = l.tile(); m = B.W[:, [IX[q_ + 'L'] for q_ in ('fore', 'hand', 'fing', 'tip', 'thumb')]].sum(1) > .6; a = flesh(B, m, SKIN, .62, 640, 96, 14); n = len(K) - 1; b = bk / n; ap = panel(B, K, W, TRIM, .55, .33, .67, b, lambda t: b + (1 - b) * (.72 - .05 * (2 * t - 1) ** 2), .014, 12, 12)
    return 'woman', [waisted(cloth_piece(X, W[:bk + 2], COAT, 'coat', .1), bk), s, mirror(s), grid_piece(R, W[bk:], LOWER, RECT['leg'], True, .47), a, mirror(a), ap] + belt(B, K, W, bk, .84, w=.034, out=.019, tails=(.3, .26), on=Q, over=ap) + shoes(B), img
def k_boy():
    """A child's short coat and trousers."""
    B = body('child'); X, br = cut('k-coat', lambda: coat(B, .33, waist(B), flare=.16, skirt=1.2, seed=18)); S = memo('k-sleeve', lambda: sleeve(B, r=(.082, .070, .066), seed=19)); L = memo('k-leg', lambda: leg(B, r=(.10, .086, .080), tie=None, seed=20)); L = trousers(B, L, .09); X, R = cinch(tidy(clear_of(X, [L, L * [-1, 1, 1]], .008, br)), br, .034); W = coat_w(B, X, br); p = Paper(X, 512, 288); p.crossed(.028, brow=br); p.hem(.014, .7, 1); q = Paper(S, 256, 224); q.hem(.018, .7, 1); l = Paper(L, 256, 224); l.hem(.012); s = seam(cloth_piece(S, sleeve_w(B, S), COAT, 'sleeve', .22), X, B); g = cloth_piece(L, leg_w(B, L), LOWER, 'leg', .47); return 'child', [waisted(cloth_piece(X, W, COAT, 'coat', .1), br), s, mirror(s), g, mirror(g)] + belt(B, X, W, br, .84, w=.024, out=.008, tails=(.14, .12), on=R) + hands(B) + shoes(B), tile(p, q, l)
def k_top():
    """Bare arms and a bellyband top over loose trousers: the smallest ones in warm weather."""
    B = body('child'); X, _ = cut('k-coat-top', lambda: coat(B, .52, None, flare=.05, ease=1.05, seed=21)); L = memo('k-leg', None); X = armhole(B, clear_of(crop(X, B.P[21][1] - .10 * B.k), [L, L * [-1, 1, 1]], .008, len(X) // 3)); W = coat_w(B, X, len(X) // 2); p = Paper(X, 512, 288); p.round_neck(.018); p.hem(.012, .7, 1); l = Paper(L, 256, 224); l.hem(.012); g = cloth_piece(L, leg_w(B, L), LOWER, 'leg', .47); return 'child', [cloth_piece(X, W, COAT, 'coat', .1), g, mirror(g)] + arms(B) + feet(B), tile(p, None, l)
OUTFITS = dict(short=m_short, tunic=m_tunic, vest=m_vest, gown=m_gown, robe=m_robe, monk=m_monk, lady=f_lady, wife=f_wife, boy=k_boy, top=k_top)
if __name__ == '__main__':
    import time
    for n in sys.argv[sys.argv.index('--') + 1:]: t = time.time(); r = OUTFITS[n](); pickle.dump(r, open(ROOT + f'cache/out-{n}.pkl', 'wb')); print(n, len(r[1]), round(time.time() - t, 1))
