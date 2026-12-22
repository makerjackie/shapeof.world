"""Step 2 of the wrist: stand the arm under the watch, lay the strap round it, press it in, add a cuff.

  python arm_fit.py arm-raw.npz arm.npz strap.json

World frame: x towards the hand, y up through the dial, z towards the thumb; millimetres; the dial's centre is the origin.
"""
import json, sys, numpy as np
from shapely.geometry import MultiPoint, Point, LineString, Polygon
from shapely.ops import unary_union

BACK, PIN = -6.0, (20.5, -1.3)      # underside of the case; spring bars (z, y)
HALF, THICK = 9.6, 1.05             # strap half width and half thickness
raw = np.load(sys.argv[1]); v, f = raw['v'], raw['f']
a = np.array([.32520475, -.31146486, -.89287822]); d = np.array([.91, -.14, .38])
hand = v[v[:, 2] < v[:, 2].min() + 60].mean(0); up = v[v[:, 2] > v[:, 2].max() - 40].mean(0)
def frame(a, d):
    a = a / np.linalg.norm(a); d = d - a * (d @ a); d /= np.linalg.norm(d); return np.stack([a, d, np.cross(a, d)])
M = frame(a, d); ring = v[np.abs((v - up) @ a - 238) < 2]; at = ring.mean(0)
for _ in range(8):                  # lie the case back flat on the skin
    p = (v - at) @ M.T; top = (p[:, 1] > 0) & (np.hypot(p[:, 0], p[:, 2]) < 15)
    A = np.stack([p[top, 0], p[top, 2], np.ones(top.sum())], 1); k = np.linalg.lstsq(A, p[top, 1], rcond=None)[0]
    d2 = M[1] - M[0] * k[0] - M[2] * k[1]; M = frame(M[0] + M[1] * k[0], d2)
p = (v - at) @ M.T
sec = p[np.abs(p[:, 0]) < 9]; p[:, 2] -= (sec[:, 2].min() + sec[:, 2].max()) / 2
top = (p[:, 1] > 0) & (np.hypot(p[:, 0], p[:, 2]) < 15); p[:, 1] += BACK + .5 - np.percentile(p[top, 1], 85)
print('fingertips', p[:, 0].max(), 'elbow', p[:, 0].min(), 'wrist', np.ptp(sec[:, 2]), np.ptp(sec[:, 1]))

# ---- strap line round the wrist ---------------------------------------------
sec = p[np.abs(p[:, 0]) < HALF]; wrist = MultiPoint(sec[:, [2, 1]]).convex_hull
line = wrist.buffer(.25, quad_segs=32); band = unary_union([line, Point(PIN), Point(-PIN[0], PIN[1])]).convex_hull
band = band.buffer(9, quad_segs=48).buffer(-9, quad_segs=48).simplify(.01)
def walk(side):
    """Tangent angle every millimetre from the spring bar outwards; 0 points away from the case, minus is down."""
    ext = band.exterior; pts = [np.array(ext.interpolate(t).coords[0]) for t in np.arange(0, ext.length, .25)]
    pts = np.array(pts); pts[:, 0] *= side; o = np.arctan2(pts[:, 1] + 28, pts[:, 0]); i = np.argmin(np.hypot(pts[:, 0] - PIN[0], pts[:, 1] - PIN[1]))
    pts = np.roll(pts, -i, 0); c = pts.mean(0)
    u, w = pts[4] - pts[0], c - pts[0]
    if u[0] * w[1] - u[1] * w[0] > 0: pts = np.roll(pts[::-1], 1, 0)       # clockwise: out, down, under
    way = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(pts, axis=0), axis=1))]); s = np.arange(0, 116)
    q = np.stack([np.interp(s, way, pts[:, k]) for k in (0, 1)], 1); g = np.gradient(q, axis=0); t = np.unwrap(np.arctan2(g[:, 1], g[:, 0]))
    t = np.convolve(np.pad(t, 3, 'edge'), np.ones(7) / 7, 'valid'); return t
worn = {k: walk(s) for k, s in (('six', 1), ('twelve', -1))}
s = np.arange(0, 116); loose = np.radians(-(34 + 52 * (1 - np.exp(-s / 46))))
json.dump({'step': 1, 'pin': PIN, 'worn': {k: np.round(t, 4).tolist() for k, t in worn.items()}, 'open': np.round(loose, 4).tolist()}, open(sys.argv[3], 'w'))
for k, t in worn.items(): print(k, np.round(np.degrees(t[::10])).tolist())

# ---- press the strap and the case into the skin -----------------------------
inner = band.buffer(-THICK - .12, quad_segs=32); c = np.array(inner.centroid.coords[0]); ang = np.linspace(-np.pi, np.pi, 721)
def ray(poly, c):
    out = []
    for t in ang:
        hit = LineString([c, c + 90 * np.array([np.cos(t), np.sin(t)])]).intersection(poly); out.append(hit.length)
    return np.array(out)
lim = ray(inner, c); q = p[:, [2, 1]] - c; r = np.hypot(*q.T); t = np.arctan2(q[:, 1], q[:, 0]); allow = np.interp(t, ang, lim)
near = np.clip(1 - (np.abs(p[:, 0]) - HALF) / 5, 0, 1); near = near * near * (3 - 2 * near)
over = np.maximum(0, r - allow) * near; k = np.where(r > 0, (r - over) / np.maximum(r, 1e-6), 1); p[:, 2] = c[0] + q[:, 0] * k; p[:, 1] = c[1] + q[:, 1] * k
rad = np.hypot(p[:, 0], p[:, 2]); near = np.clip(1 - (rad - 17.6) / 5, 0, 1); near = near * near * (3 - 2 * near)
p[:, 1] = np.where(p[:, 1] > -30, p[:, 1] - np.maximum(0, p[:, 1] - (BACK - .06)) * near, p[:, 1])

# ---- trim, normals, colour ---------------------------------------------------
keep = p[:, 0] > -72; use = keep[f].all(1); f = f[use]; ids = np.unique(f); back = np.full(len(p), -1); back[ids] = np.arange(len(ids)); f = back[f]; p = p[ids]
def normals(p, f):
    n = np.zeros_like(p); fn = np.cross(p[f[:, 1]] - p[f[:, 0]], p[f[:, 2]] - p[f[:, 0]])
    for i in range(3): np.add.at(n, f[:, i], fn)
    return n / np.maximum(np.linalg.norm(n, axis=1), 1e-9)[:, None]
n = normals(p, f)
if ((p - p.mean(0)) * n).sum() < 0: f = f[:, ::-1]; n = -n
e = np.concatenate([f[:, [0, 1]], f[:, [1, 2]], f[:, [2, 0]]]); deg = np.zeros(len(p)); np.add.at(deg, e[:, 0], 1)
def spread(x, times):
    for _ in range(times):
        o = np.zeros_like(x); np.add.at(o, e[:, 0], x[e[:, 1]]); x = .5 * x + .5 * o / (deg[:, None] if x.ndim > 1 else deg)
    return x
soft = spread(p.copy(), 12); hollow = np.clip(((soft - p) * n).sum(1) / .5, -1, 1)
print('arm', len(p), len(f), 'hollow', np.percentile(hollow, [5, 50, 95]))

# ---- ribbed cuff --------------------------------------------------------------
full = (v - at) @ M.T; full[:, 2] += p[:, 2].mean() * 0
shift = np.array([0, 0, 0.]); full[:, 2] -= (lambda q: (q[:, 2].min() + q[:, 2].max()) / 2)(full[np.abs(full[:, 0]) < 9]); topf = (full[:, 1] > 0) & (np.hypot(full[:, 0], full[:, 2]) < 15); full[:, 1] += BACK + .5 - np.percentile(full[topf, 1], 85)
X = np.arange(-46, -205, -1.0); N = 420; th = np.linspace(0, 2 * np.pi, N, endpoint=False); R, C = [], []
for x in X:
    m = full[np.abs(full[:, 0] - max(x, full[:, 0].min() + 6)) < 2.5][:, [2, 1]]; h = MultiPoint(m).convex_hull; c = np.array(h.centroid.coords[0]); C.append(c)
    b = np.array(h.exterior.coords); a_ = np.unwrap(np.arctan2(b[:, 1] - c[1], b[:, 0] - c[0])); r_ = np.hypot(b[:, 0] - c[0], b[:, 1] - c[1])
    dens = np.array([Point(q).xy for q in [h.exterior.interpolate(w) for w in np.linspace(0, h.exterior.length, 900, endpoint=False)]])[:, :, 0]
    a_ = np.arctan2(dens[:, 1] - c[1], dens[:, 0] - c[0]) % (2 * np.pi); o = np.argsort(a_); R.append(np.interp(th, a_[o], np.hypot(*(dens - c).T)[o], period=2 * np.pi))
R, C = np.array(R), np.array(C)
def blur(x, w): k = np.hanning(w); k /= k.sum(); return np.apply_along_axis(lambda q: np.convolve(np.pad(q, w // 2, 'edge'), k, 'valid'), 0, x)
R, C = blur(R, 21), blur(C, 21); along = -46 - X
rng = np.random.default_rng(4); fold = np.zeros_like(R)
for _ in range(16):
    w = rng.uniform(.045, .11); m = rng.integers(1, 4); fold += np.sin(along[:, None] * w + rng.uniform(0, 6.3) + m * th[None] * rng.choice([-1, 1]) + .8 * np.sin(2 * th[None] + rng.uniform(0, 6))) * rng.uniform(.25, .7)
loose = np.clip((along - 44) / 30, 0, 1)[:, None]; rib = np.abs(np.sin(th * 42)) ** .7
deep = .95 * (1 - loose) + .3 * loose
outer = R + 1.9 + 1.6 * loose + deep * rib[None] + fold * loose * .9 + .5 * np.exp(-((along[:, None] - 46) / 5) ** 2)
grid = [np.stack([np.full(N, x), c[1] + r * np.sin(th), c[0] + r * np.cos(th)], 1) for x, c, r in zip(X, C, outer)]
lip = [np.stack([np.full(N, X[0] + dx), C[0][1] + (outer[0] - dr) * np.sin(th), C[0][0] + (outer[0] - dr) * np.cos(th)], 1) for dx, dr in ((-9, 2.75), (-3, 2.7), (-.6, 2.6), (.55, 2.1), (1.1, 1.35), (1.0, .6), (.55, .12))]
g = np.array(lip + grid); m = len(g); sp = g.reshape(-1, 3); i, j = np.meshgrid(np.arange(m - 1), np.arange(N), indexing='ij'); A = i * N + j; B = i * N + (j + 1) % N
sf = np.concatenate([np.stack([A, B, B + N], -1).reshape(-1, 3), np.stack([A, B + N, A + N], -1).reshape(-1, 3)]); sn = normals(sp, sf)
mid = np.repeat(np.concatenate([[C[0]] * len(lip), C]), N, 0); outw = (sp[:, 2] - mid[:, 0]) * sn[:, 2] + (sp[:, 1] - mid[:, 1]) * sn[:, 1]
if outw[len(lip) * N:].sum() < 0: sf = sf[:, ::-1]; sn = -sn
move = lambda q: np.stack([q[:, 0], q[:, 2], -q[:, 1]], 1)      # into the movement's own frame (y towards six o'clock, z towards the case back)
np.savez_compressed(sys.argv[2], v=move(p), n=move(n), f=f, tint=np.stack([hollow * .5 + .5, np.clip((p[:, 0] - 40) / 130, 0, 1), np.zeros(len(p))], 1), sv=move(sp), sn=move(sn), sf=sf)
print('sleeve', len(sp), len(sf))
