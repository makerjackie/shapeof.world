"""From our neighbours to the edge of what can be seen. Near us the places of galaxies follow the 2MASS Redshift Survey (Huchra et al. 2012);
beyond it, an N-body simulation of the universe we live in (Planck 2018). Everything is a cut 42-84 Mpc thick through home, square to the line of the flight.
   python web.py FILM_DATA OUT live|plates [SIZE ...]"""
import numpy as np, sys, json, os, struct
from scipy.spatial import cKDTree
from scipy.ndimage import gaussian_filter as G, map_coordinates
from PIL import Image
import frame, tifffile
D, OUT, WHAT = sys.argv[1] + '/', sys.argv[2] + '/', sys.argv[3]; N = 2048; MPC = 3.0857e22; os.makedirs(OUT, exist_ok=True)
ss = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
# ---- where the film looked from, to turn its directions into ours
la, lo = np.radians(39.4344), np.radians(192.85948); up = np.array([np.cos(la) * np.cos(lo), np.cos(la) * np.sin(lo), np.sin(la)]); ea = np.array([-np.sin(lo), np.cos(lo), 0]); FILM = np.stack([ea, np.cross(up, ea), up]); R = frame.VIEW @ FILM.T
u, _, vt = np.linalg.svd(R[:2, :2]); FLAT = u @ vt      # the model web is a sheet across the film's line of flight: it only turns in its own plane
zof = lambda r: .2335 * r + .0145 * r ** 2 + .00355 * r ** 3 + 60. * (r / 14) ** 14 + 1000. * (r / 14) ** 60    # r in Gpc
meta = json.load(open(D + 'web.json')); L_ = meta['lod']
def stored():
    k = np.linspace(2.85, 4.10, 40); W = 10 ** (1 + 4 * np.arange(2000) / 1999); out = []
    for r in 10 ** k: ok = W >= r / .62; out.append((np.minimum(1, (L_['W1'] / W) ** 2) * (1 - L_['phiA'] * ss(L_['phi0'], L_['phi1'], r / W)))[ok].max())
    return k, np.maximum.accumulate(np.array(out)[::-1])[::-1]
KG, FG = stored()
def load():
    P, L, E, M = [], [], [], []
    src = np.fromfile(D + 'galaxies.bin', '<f4').reshape(-1, 4); at = np.fromfile(D + 'survey_attr.bin', np.uint8).reshape(-1, 4); p = np.fromfile(D + 'survey_pos.bin', '<f4').reshape(-1, 3) @ R.T
    w = 1 - ss(21, 42, np.abs(p[:, 2])); k = w > .02; lum = 10 ** (-.4 * (np.maximum(src[:, 3], -27) + 24.3)); P.append(p[k]); L.append((lum * w)[k]); E.append(at[k, 1] / 255); M.append(np.zeros(k.sum(), np.int8)); print('survey in the cut', k.sum())
    for i, s in enumerate(meta['sets']):
        raw = np.memmap(D + s['file'], np.uint8, 'r'); n = s['count']; q = np.frombuffer(raw[:n * 8], '<i2').reshape(-1, 4)[:, :3].astype(np.float32) * s['q']; a = np.frombuffer(raw[n * 8:n * 10], np.uint8).reshape(-1, 2) / np.float32(255)
        r2, r3 = np.hypot(q[:, 0], q[:, 1]), np.linalg.norm(q, axis=1); z = zof(r3 / 1000); m = 1 / (np.interp(np.log10(np.maximum(r2, 1)), KG, FG) * (1 + z) ** -L_['psi']); lum = (.32 + 1.35 * a[:, 0] ** 2) * m * (1 - ss(21, 42, np.abs(q[:, 2]))) / (1 + .45 * z) * (1 - ss(9.3, 11.2, r3 / 1000)); q[:, :2] = q[:, :2] @ FLAT.T
        k = lum > 1e-4; P.append(q[k]); L.append(lum[k].astype(np.float32)); E.append(a[k, 1]); M.append(np.full(k.sum(), i + 1, np.int8)); print(s['file'], k.sum(), flush=True)
    return np.concatenate(P).astype(np.float32), np.concatenate(L).astype(np.float32), np.concatenate(E).astype(np.float32), np.concatenate(M)
P, L, E, M = load(); r = np.hypot(P[:, 0], P[:, 1])
# ---- the galaxies that are drawn one by one on the page: all that are near, fewer and fewer farther out. A survey galaxy is not given at its own
# place but somewhere close by, as far off as its neighbours are: the crowd is as measured, the single dots are ours.
g = np.random.default_rng(11); near = M <= 1; T = cKDTree(P[near][:, :2]); d5 = np.full(len(P), 0, np.float32); d5[near] = T.query(P[near][:, :2], k=6)[0][:, 5]
want = np.clip((62 / np.maximum(r, 1)) ** 1.75, 0, 1) * (r < 640) * near * (r > 6); want = np.where(L > 1, np.minimum(want * 1.8, 1), want); live = g.random(len(P)) < want; print('live', live.sum(), 'survey', (live & (M == 0)).sum())
if WHAT == 'live':
    k = np.where(live)[0]; q = P[k].copy(); s = M[k] == 0; q[s, :2] += (g.normal(0, 1, (s.sum(), 2)) * (.45 * np.minimum(d5[k][s], 3.))[:, None]).astype(np.float32); q[s, 2] += g.normal(0, 4, s.sum())
    o = np.argsort(-np.hypot(q[:, 0], q[:, 1])); q, l, e = q[o], np.clip(L[k][o], .02, 12), E[k][o]
    b = np.zeros(len(k), dtype=[('p', '<i2', 3), ('l', 'u1'), ('e', 'u1')]); rr = np.hypot(q[:, 0], q[:, 1]); f = np.sign(q) * np.sqrt(np.abs(q) / 700) * 32767; b['p'] = np.round(f).clip(-32767, 32767); b['l'] = np.round(np.log(l / .02) / np.log(600) * 255); b['e'] = np.round(e * 255); open(OUT + 'galaxies.bin', 'wb').write(b.tobytes()); print('galaxies.bin', b.nbytes // 1024, 'KB'); sys.exit()
np.save(OUT + 'live.npy', live)
# ---- the glow of the crowd: every galaxy's light spread as wide as the space to its neighbours, the same at every size of picture
if os.path.exists(OUT + 'h13.npy'): h = np.load(OUT + 'h13.npy')
else:
    h = np.zeros(len(P), np.float32)
    for part in (M <= 1, M == 2, M == 3):
        X = P[part][:, :2]; h[part] = cKDTree(X).query(X, k=13, workers=4)[0][:, 12]; print('neighbours', part.sum(), np.median(h[part]), flush=True)
    np.save(OUT + 'h13.npy', h)
SIG = np.clip(h * .55, .8, 12.); MEAN = L[(r > 150) & (r < 500)].sum() / (np.pi * (500 ** 2 - 150 ** 2)); print('mean light', MEAN)
# The survey sees fewer and fewer galaxies with distance: the light per place is evened out over wide rings, as it must be in a universe that is the same everywhere.
q0 = np.geomspace(40, 11000, 40); c0, _ = np.histogram(r, np.r_[0, q0], weights=L); a0 = np.pi * (np.r_[q0] ** 2 - np.r_[0, q0[:-1]] ** 2); z0 = zof(q0 / 1000); f0 = c0 / a0 / MEAN * (1 + .45 * z0); RR, FR = np.r_[0, q0], np.r_[f0[0], G(f0, 2.)]; RR, FR = RR[RR < 7500], np.clip(FR[RR < 7500], .3, 4); FR[RR < 90] = np.interp(90, RR, FR); print('light in rings', FR.round(2))
def splat(x, y, w):
    i0, j0 = np.floor(y).astype(np.int64), np.floor(x).astype(np.int64); fi, fj = y - i0, x - j0; out = np.zeros(N * N)
    for a in (0, 1):
        for b in (0, 1): i, j = i0 + a, j0 + b; ok = (i >= 0) & (j >= 0) & (i < N) & (j < N); out += np.bincount((i * N + j)[ok], (w * (fi if a else 1 - fi) * (fj if b else 1 - fj))[ok], N * N)
    return out.reshape(N, N).astype(np.float32)
def field(size):
    """Light and warmth per place, in units of the mean."""
    s = size / MPC; px = s / N; far = s * .5 + 40; k = (np.abs(P[:, 0]) < far) & (np.abs(P[:, 1]) < far); x, y, l, e, sg = P[k, 0] / px + N / 2 - .5, N / 2 - .5 - P[k, 1] / px, L[k], E[k], np.maximum(SIG[k] / px, .55)
    F = np.zeros((N, N), np.float32); H = np.zeros((N, N), np.float32); edge = np.geomspace(.55, max(sg.max() * 1.01, .6), max(3, int(np.log2(sg.max() / .55) * 2.5) + 2))
    for a, b in zip(edge[:-1], edge[1:]):
        m = (sg >= a) & (sg < b)
        if not m.any(): continue
        t = np.sqrt(a * b); pad = 0
        # Wide spots are laid on a coarser sheet, with room around the picture so that nothing is lost at its edge.
        c = max(1, int(t / 3)); n = N // c + 1; ext = int(4 * t / c) + 2; Q = n + 2 * ext; gx, gy = x[m] / c + ext, y[m] / c + ext; ok = (gx > 0) & (gy > 0) & (gx < Q - 1) & (gy < Q - 1)
        for A, w in ((F, l[m]), (H, l[m] * e[m])):
            i0, j0 = np.floor(gy[ok]).astype(np.int64), np.floor(gx[ok]).astype(np.int64); fi, fj = gy[ok] - i0, gx[ok] - j0; w = w[ok]; z = np.zeros(Q * Q)
            for p in (0, 1):
                for q in (0, 1): z += np.bincount((i0 + p) * Q + j0 + q, w * (fi if p else 1 - fi) * (fj if q else 1 - fj), Q * Q)
            z = G(z.reshape(Q, Q).astype(np.float32), t / c) / (c * c)
            if c == 1: A += z[ext:ext + N, ext:ext + N]
            else: v = np.arange(N) / c + ext; A += map_coordinates(z, np.meshgrid(v, v, indexing='ij'), order=1)
    return F / (px * px * MEAN), H / np.maximum(F, 1e-9)
cm = np.asarray(Image.open(D + '../tex/cmb_wmap9_ilc.png').convert('L'), np.float32) / 255
def edge(size, I):
    """No galaxies yet, then, at 13.87 billion parsecs, the first light, with the hot and cold spots WMAP measured in each direction."""
    px = size / MPC / 1000 / N; yy, xx = np.mgrid[0:N, 0:N]; X, Y = (xx + .5 - N / 2) * px, (N / 2 - yy - .5) * px; rr = np.hypot(X, Y); RC, RH = 13.87, 14.2
    v = np.stack([X / np.maximum(rr, 1e-6), Y / np.maximum(rr, 1e-6), (rr - RC) / RC * 6], -1); v /= np.linalg.norm(v, axis=-1, keepdims=True); gz, gx, gy = v @ frame.NGP, v @ frame.GC, v @ frame.GY; hh, ww = cm.shape
    T = map_coordinates(cm, [np.clip((.5 - np.arcsin(np.clip(gz, -1, 1)) / np.pi) * hh - .5, 0, hh - 1), (np.arctan2(gy, gx) / 2 / np.pi) % 1 * ww - .5], order=1, mode='grid-wrap'); t = np.clip(.5 + (T - .5019) * 1.25, 0, 1)[..., None]
    A, B, C = np.array([.42, .06, .02]), np.array([1., .46, .13]), np.array([1., .93, .72]); col = np.where(t < .5, A + (B - A) * t * 2, B + (C - B) * (t * 2 - 1)) * (.55 + .9 * t)
    inner = ss(RC - 1.5 * px, RC + 1.5 * px, rr); back = np.exp(-np.maximum(rr - RC, 0) / (.42 * (RH - RC))) * (1 - ss(RH - 2 * px, RH + px, rr)); glow = np.exp(-np.maximum(RC - rr, 0) / .45) * .035 * (rr < RC) + np.exp(-np.maximum(rr - RH, 0) / .45) * .045 * (rr >= RH)
    return I + col * ((inner * back * 1.5) + glow)[..., None]
def paint(F, H, size):
    v = np.log1p(F * 1.35); v = np.clip(v - .30, 0, None); hot = np.clip((np.log10(F + .2) * .55 + .16) * .75 + (H - .45) * .45, 0, 1)[..., None]
    col = (1 - hot) * np.array([.17, .135, .46]) + hot * np.array([1., .53, .20]); return v[..., None] ** 1.6 * col * .34 + np.clip(v - 2.2, 0, 3)[..., None] ** 1.3 * np.array([1., .68, .34]) * .42
def specks(size, all_):
    """The galaxies themselves, too many to be drawn one by one on the page."""
    s = size / MPC; px = s / N; k = (np.abs(P[:, 0]) < s / 2) & (np.abs(P[:, 1]) < s / 2) & (all_ | ~live | (r > 90)); x, y, l, e = P[k, 0] / px + N / 2 - .5, N / 2 - .5 - P[k, 1] / px, L[k], E[k]; mean = MEAN * px * px; b = np.minimum(l, 14) ** .8 / (1 + 2.2 * mean) * .34; w = np.clip(.10 + .85 * e + .15 * (l > 1.2), 0, 1); I = np.zeros((N, N, 3), np.float32)
    for c, (cool, warm) in enumerate(((.56, 1.), (.58, .64), (1., .28))): I[..., c] = splat(x, y, b * (cool + (warm - cool) * w))
    return G(I, (.62, .62, 0)) * 1.25 + G(I, (1.9, 1.9, 0)) * .8
def show(I): I = np.maximum(I, 0); t = I.max(-1, keepdims=True); s = 1 - np.exp(-t * 1.2); I = I / np.maximum(t, 1e-6) * s; I = I + s ** 3 * .3 * (1 - I); return np.where(I < .0031308, I * 12.92, 1.055 * np.maximum(I, 1e-6) ** (1 / 2.4) - .055)
lit = lambda I: float((1 - np.exp(-np.maximum(I, 0).max(-1) * 1.2)).mean()); was = None
SIZES = [float(v) for v in sys.argv[4:]] or [1.3e24, 4e24, 1.4e25, 2.5e25, 4.6e25, 8.5e25, 1.5e26, 2.5e26, 4.2e26, 7e26, 1.15e27]; AT = [25.66, 26.18, 26.62, 27.06]
for size in SIZES:
    F, H = field(size); F = F / np.interp(np.hypot(*np.meshgrid(np.arange(N) - N / 2 + .5, np.arange(N) - N / 2 + .5)) * size / MPC / N, RR, FR); px = size / MPC / N; yy, xx = np.mgrid[0:N, 0:N]; rr = np.hypot(xx + .5 - N / 2, yy + .5 - N / 2) * px / 1000; z = zof(np.minimum(rr, 13.8))
    I = paint(F * (1 + .45 * z), H, size) + specks(size, size > 1e26) * float(ss(23.9, 25.0, np.log10(size)))
    # What stands out from its surroundings is kept, the even part is held back, so that the farther pictures do not fill up with light.
    if size > 2e25: L0 = I @ np.array([.3, .5, .2]); I = I * (np.clip(L0 / (G(L0, 9) + 1e-3), .10, 2.4)[..., None] ** np.interp(np.log10(size), AT, [.25, .75, 1.5, 1.3]))
    # Seen from this far the threads are finer than a dot, and what is left to see are the great lumps and hollows, a hundred million light-years and more across. They are really there; here they stand out more than they would.
    if size > 3e25: s0 = 34 / px; broad = G(F, s0) / (G(F, s0 * 7) + 1e-3); I = I * (np.clip(broad, .3, 2.6)[..., None] ** np.interp(np.log10(size), [25.5, 26., 26.45], [0, 1.1, 2.1]))
    # Far is long ago: dimmer and redder, and nothing before the first galaxies.
    t = ss(.15, 4., z)[..., None]; lum = I @ np.array([.3, .5, .2]); I = I * (1 - t) + lum[..., None] * np.array([1.95, .60, .28]) * t; I = I * ((1 / (1 + .55 * z)) * (1 - ss(8.0, 11.2, rr)))[..., None]
    if size > 1e26: w = float(ss(26.0, 26.7, np.log10(size))) * .8; l0 = I @ np.array([.3, .5, .2]); I = I * (1 - w) + w * l0[..., None] * ((1 - t) * np.array([1.42, .88, .52]) + t * np.array([1.95, .60, .28]))
    # The same stretch of sky is about equally bright in every picture of it.
    if was and size > 5e24:
        c = int(N * was[0] / size / 2); k = 1.
        for _ in range(6): k *= was[1] * (size / was[0]) ** (.195 if size > 1e26 else .16) / lit(I[N // 2 - c:N // 2 + c, N // 2 - c:N // 2 + c] * k)
        I = I * k; print('level %.2f' % k)
    was = (size, lit(I))
    if size > 3e26: I = edge(size, I)
    a = show(I); print('%g' % size, 'light', a.mean((0, 1)).round(4), 'field', np.percentile(F, [5, 50, 95, 99.9]).round(2), flush=True); tifffile.imwrite(f'{OUT}web-{size:g}.tif', (np.clip(a, 0, 1) * 65535).astype(np.uint16), compression='zlib')
