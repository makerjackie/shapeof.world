"""Cloth on a round grid: a small position-based solver, so folds fall where cloth is really gathered, bent or hung."""
import numpy as np, math
from scipy.spatial import cKDTree
def norm(a): return a / (np.linalg.norm(a, axis=-1, keepdims=True) + 1e-12)
class Skin:
    """What the cloth must stay outside of."""
    def __init__(s, v, n): s.v, s.n, s.t = np.asarray(v), np.asarray(n), cKDTree(v)
    def push(s, X, thick):
        d, i = s.t.query(X, distance_upper_bound=.09, workers=2); ok = np.isfinite(d); i = np.where(ok, i, 0); dn = ((X - s.v[i]) * s.n[i]).sum(-1); m = ok & (dn < thick) & (dn > -.08); return np.where(m[..., None], X + s.n[i] * (thick - dn)[..., None], X), m
def drape(X, ru, rv, pin=None, skin=None, thick=.006, steps=140, iters=10, g=9.8, damp=.975, stiff=(1, 1, .35, .12), push=None, seed=1, closed=True, noise=.004, vmax=.012, grip=.5):
    """X: rows x columns x 3. ru: resting width of each column step per row, rv: resting height of each row step. pin: 0 free .. 1 fixed."""
    rng = np.random.default_rng(seed); nv, nu = X.shape[:2]; X = X.copy(); pin = np.zeros(nv) if pin is None else np.asarray(pin, float); wt = np.broadcast_to((1 - np.clip(pin, 0, 1))[:, None], (nv, nu)).copy(); goal = X.copy(); X += norm(X - X.mean(1, keepdims=True)) * (rng.random((nv, nu, 1)) - .5) * 2 * noise * wt[..., None]; old = X.copy()
    ru = np.broadcast_to(np.asarray(ru, float).reshape(-1, 1), (nv, nu)); rv = np.asarray(rv, float); rv = np.broadcast_to(rv if rv.ndim == 2 else rv.reshape(-1, 1), (nv - 1, nu)); J, I = np.mgrid[0:nv, 0:nu]; fam = []
    def add(a, b, rest, k): fam.append((a[0], a[1], b[0], b[1], rest, k))
    lim = nu if closed else nu - 1
    for c in (0, 1): i = np.arange(c, lim, 2); jj, ii = np.meshgrid(np.arange(nv), i, indexing='ij'); add((jj, ii), (jj, (ii + 1) % nu), ru[jj, ii], stiff[0])
    for c in (0, 1): j = np.arange(c, nv - 1, 2); jj, ii = np.meshgrid(j, np.arange(nu), indexing='ij'); add((jj, ii), (jj + 1, ii), rv[jj, ii], stiff[1])
    for s in (1, -1):
        for c in (0, 1):
            j = np.arange(c, nv - 1, 2); i = np.arange(nu) if closed else np.arange(max(0, -s), nu - max(0, s)); jj, ii = np.meshgrid(j, i, indexing='ij'); add((jj, ii), (jj + 1, (ii + s) % nu), np.hypot(ru[jj, ii], rv[jj, ii]), stiff[2])
    if closed and nu % 4 == 0:
        for c in (0, 1): i = np.array([k for k in range(nu) if (k // 2) % 2 == c]); jj, ii = np.meshgrid(np.arange(nv), i, indexing='ij'); add((jj, ii), (jj, (ii + 2) % nu), ru[jj, ii] * 2, stiff[3])
    for c in (0, 1): j = np.array([k for k in range(nv - 2) if (k // 2) % 2 == c]); jj, ii = np.meshgrid(j, np.arange(nu), indexing='ij'); add((jj, ii), (jj + 2, ii), rv[jj, ii] + rv[jj + 1, ii], stiff[3])
    dt = 1 / 60; W = [(wt[a, b][..., None], wt[c, d][..., None]) for a, b, c, d, _, _ in fam]; P = pin[:, None, None]
    for n in range(steps):
        v = np.clip((X - old) * damp, -vmax, vmax); old = X.copy(); X = X + (v + np.array([0, -g * dt * dt, 0])) * wt[..., None]
        if push is not None: X = X + push * dt * dt * wt[..., None]
        for it in range(iters):
            for (a, b, c, d, r, k), (w0, w1) in zip(fam, W):
                p, q = X[a, b], X[c, d]; e = q - p; l = np.linalg.norm(e, axis=-1, keepdims=True) + 1e-9; m = e * ((l - r[..., None]) / l / (w0 + w1 + 1e-9) * k); X[a, b] = p + m * w0; X[c, d] = q - m * w1
            if skin is not None and (it % 4 == 3 or it == iters - 1):
                Y, hit = skin.push(X.reshape(-1, 3), thick); Y = Y.reshape(X.shape); hit = hit.reshape(nv, nu); X = X + (Y - X) * np.where(wt > 0, 1, 0)[..., None]; hit &= wt > 0; X[hit] = X[hit] * (1 - grip) + skin.push(old[hit], thick)[0] * grip; old[hit] = X[hit]
            X = X + (goal - X) * P
    return X
def normals(X, closed=True):
    if closed: du = np.roll(X, -1, 1) - np.roll(X, 1, 1)
    else: du = np.gradient(X, axis=1)
    dv = np.gradient(X, axis=0); return norm(np.cross(du, dv))
def blur(a, k, closed=True):
    for _ in range(k):
        a = (np.roll(a, 1, 1) + np.roll(a, -1, 1) + 2 * a) / 4 if closed else a; p = np.concatenate([a[:1], a, a[-1:]], 0); a = (p[:-2] + p[2:] + 2 * p[1:-1]) / 4
    return a
def folds(X, w, h, seed=0, ink=1., closed=True):
    """Folds as a brush sees them: a dark line down each valley, a light wash beside it. Returns h x w, row 0 = first grid row."""
    from PIL import Image
    n = normals(X, closed); s2 = blur(X, 2, closed); s6 = blur(X, 9, closed); valley = ((s6 - X) * n).sum(-1); fine = ((s2 - X) * n).sum(-1)
    up = lambda a: np.asarray(Image.fromarray(np.concatenate([a, a[:, :1]], 1).astype(np.float32) if closed else a.astype(np.float32)).resize((w, h), Image.BICUBIC))
    V, F = up(valley), up(fine); sv = np.quantile(np.abs(valley), .9) + 1e-5
    # Ridges of the valley field, thinned to lines.
    gy, gx = np.gradient(V); r = np.hypot(np.roll(V, 1, 1) + np.roll(V, -1, 1) - 2 * V, 0); lx = -(np.roll(V, 2, 1) + np.roll(V, -2, 1) - 2 * V); ly = -(np.roll(V, 2, 0) + np.roll(V, -2, 0) - 2 * V); line = np.maximum(np.maximum(lx, ly), 0); line = line / (np.quantile(line, .97) + 1e-9)
    t = np.clip((V / sv - .25) / 1.0, 0, 1); a = np.clip(line * 1.25 - .28, 0, 1) * t; from scipy.ndimage import gaussian_filter
    a = np.minimum(gaussian_filter(a, (4, .7), mode=('nearest', 'wrap' if closed else 'nearest')) ** .9 * ink, .30); wash = np.clip(V / sv, -1, 1.4); return np.clip(1 - .05 * np.maximum(wash, 0) + .04 * np.maximum(-wash, 0), 0, 1.1) * (1 - .78 * np.clip(a, 0, 1))
