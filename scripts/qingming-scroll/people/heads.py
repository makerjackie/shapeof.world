"""Sixteen faces: shapes from MakeHuman targets, faces painted by hand rules (brows, lids, wrinkles, hairline) in ink and light wash."""
import sys, os; WORK = os.path.join(os.environ.get('QINGMING_WORK', 'work'), ''); sys.path.append(WORK + 'pylib'); sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np, math, mh, rigs
from scipy.spatial import cKDTree
CELL = 512; FACE0 = 72  # rows below hold the eye and the mouth
INK = np.array([0.115, 0.085, 0.07]); LIP = np.array([0.62, 0.33, 0.26]); HAIR = np.array([0.135, 0.11, 0.095])
both = lambda name, w: {f'{name.split("/")[0]}/{s}-{name.split("/")[1]}': w for s in 'lr'}
def X(*ds, **k):
    out = {}
    for d in ds: out.update(d)
    for n, w in k.items(): g, t = n.split('__'); out[f'{g}/{t.replace("_", "-")}'] = w
    return out
A, C = 'asian', 'caucasian'
"""brow: shape, thickness, length, tilt; eye: how open; lines: wrinkles on brow, at the eyes, beside the mouth, on the cheek; stub: stubble; hair: how the hairline runs; skin: wash."""
HEADS = [
  dict(id='m1', sex='male', mix=dict(age={'young': 1}), ex=X(both('cheek/cheek-bones-incr', .5), nose__nose_scale_horiz_incr=.4, nose__nose_volume_incr=.3, head__head_square=.4), brow=(1.0, 1.0, .1), eye=0, lines=(0, .3, .35, .2), stub=.25, skin=(.80, .585, .40)),
  dict(id='m2', sex='male', mix=dict(age={'young': .75, 'old': .25}, weight={'averageweight': .4, 'maxweight': .6}), ex=X(both('cheek/cheek-volume-incr', .9), head__head_round=.8, head__head_fat_incr=.8, nose__nose_volume_incr=.9, nose__nose_scale_horiz_incr=.7, neck__neck_double_incr=.6, chin__chin_width_incr=.5), brow=(1.35, .85, .02), eye=-.3, lines=(.3, .5, .7, 0), stub=.1, skin=(.83, .62, .44)),
  dict(id='m3', sex='male', mix=dict(age={'young': .55, 'old': .45}, weight={'minweight': 1}), ex=X(both('cheek/cheek-bones-incr', 1), both('cheek/cheek-volume-decr', .7), nose__nose_hump_incr=.5, nose__nose_scale_vert_incr=.4, head__head_oval=.4, chin__chin_prominent_incr=.4, mouth__mouth_scale_horiz_incr=.4), brow=(.9, 1.1, .16), eye=-.1, lines=(.7, .8, .8, .7), stub=.5, skin=(.74, .52, .345)),
  dict(id='m4', sex='male', mix=dict(age={'young': .6, 'old': .4}, muscle={'maxmuscle': 1}), ex=X(both('cheek/cheek-bones-incr', .6), head__head_square=.9, chin__chin_width_incr=.8, nose__nose_volume_incr=1, nose__nose_nostrils_width_incr=.8, mouth__mouth_scale_horiz_incr=.7, mouth__mouth_lowerlip_volume_incr=.5, forehead__forehead_trans_forward=.3), brow=(1.7, 1.15, .12), eye=.1, lines=(.6, .5, .6, .2), stub=1, skin=(.735, .505, .33)),
  dict(id='m5', sex='male', mix=dict(age={'young': 1}, weight={'minweight': .5, 'averageweight': .5}), ex=X(head__head_oval=.8, nose__nose_scale_horiz_decr=.3, nose__nose_greek_incr=.3, chin__chin_width_decr=.3, mouth__mouth_scale_horiz_decr=.3), brow=(.75, 1.15, .1), eye=0, lines=(0, .1, .25, .1), stub=0, skin=(.865, .67, .49)),
  dict(id='m6', sex='male', mix=dict(age={'young': .8, 'old': .2}), ex=X(both('cheek/cheek-bones-incr', .3), head__head_rectangular=.6, nose__nose_scale_vert_incr=.5, nose__nose_curve_convex=.4, chin__chin_height_incr=.5), brow=(1.0, 1.25, .2), eye=-.15, lines=(.35, .4, .5, .2), stub=.15, skin=(.835, .63, .445)),
  dict(id='m7', sex='male', mix=dict(age={'young': .9, 'old': .1}), ex=X(both('cheek/cheek-volume-incr', .4), head__head_triangular=.4, nose__nose_point_up=.6, nose__nose_volume_incr=.6, mouth__mouth_scale_horiz_incr=.8, mouth__mouth_angles_up=.8), brow=(1.1, .9, .22), eye=-.45, lines=(.2, .9, .7, .2), stub=.3, skin=(.785, .565, .385)),
  dict(id='old1', sex='male', mix=dict(age={'old': 1}), ex=X(both('cheek/cheek-bones-incr', .7), both('cheek/cheek-volume-decr', .8), nose__nose_volume_incr=.5, nose__nose_point_down=.4, head__head_age_incr=.6), brow=(1.2, 1.2, -.12), eye=-.35, lines=(1, 1, 1, 1), stub=0, skin=(.77, .56, .39), gray=.75),
  dict(id='old2', sex='male', mix=dict(age={'old': 1}, weight={'maxweight': .7, 'averageweight': .3}), ex=X(both('cheek/cheek-volume-incr', .4), head__head_round=.6, nose__nose_volume_incr=.8, neck__neck_double_incr=.4), brow=(1.4, 1.0, -.2), eye=-.5, lines=(.9, 1, .9, .3), stub=0, skin=(.82, .62, .45), gray=.55),
  dict(id='monk', sex='male', mix=dict(age={'young': .5, 'old': .5}, weight={'averageweight': .5, 'maxweight': .5}), ex=X(both('cheek/cheek-volume-incr', .5), head__head_round=.7, nose__nose_volume_incr=.5, mouth__mouth_angles_up=.4), brow=(1.0, 1.1, -.05), eye=-.4, lines=(.5, .5, .6, .1), stub=.05, skin=(.825, .62, .45), shave=1),
  dict(id='hu', sex='male', mix=dict(age={'young': .6, 'old': .4}, race={A: .3, C: .7}), ex=X(both('cheek/cheek-bones-incr', .5), nose__nose_scale_vert_incr=.7, nose__nose_hump_incr=.8, nose__nose_scale_depth_incr=.9, forehead__forehead_trans_forward=.4), brow=(1.7, 1.2, .05), eye=.3, lines=(.6, .6, .7, .6), stub=1, skin=(.72, .50, .335)),
  dict(id='w1', sex='female', mix=dict(age={'young': 1}), ex=X(both('cheek/cheek-volume-incr', .5), head__head_oval=.7, mouth__mouth_scale_horiz_decr=.5), brow=(.5, 1.15, -.02), eye=0, lines=(0, 0, 0, 0), stub=0, skin=(.91, .735, .565), lip=1, blush=1),
  dict(id='w2', sex='female', mix=dict(age={'young': .7, 'old': .3}, weight={'averageweight': .5, 'maxweight': .5}), ex=X(both('cheek/cheek-volume-incr', .8), head__head_round=.7), brow=(.65, 1.0, 0), eye=-.2, lines=(0, .3, .4, 0), stub=0, skin=(.865, .67, .49), lip=.7, blush=.7),
  dict(id='w3', sex='female', mix=dict(age={'old': 1}), ex=X(both('cheek/cheek-volume-decr', .3), head__head_age_incr=.4), brow=(.6, .9, -.15), eye=-.35, lines=(.8, 1, .9, .6), stub=0, skin=(.80, .60, .435), gray=.6, lip=.2),
  dict(id='k1', sex='male', mix=dict(age={'child': 1}), ex=X(both('cheek/cheek-volume-incr', 1), head__head_round=.8, nose__nose_volume_decr=.3), brow=(.55, .75, 0), eye=.1, lines=(0, 0, 0, 0), stub=0, skin=(.90, .71, .54), kid=1, blush=1, lip=.5),
  dict(id='k2', sex='female', mix=dict(age={'child': .8, 'baby': .2}), ex=X(both('cheek/cheek-volume-incr', 1), head__head_round=1, head__head_fat_incr=.6), brow=(.45, .7, -.04), eye=.15, lines=(0, 0, 0, 0), stub=0, skin=(.91, .725, .555), kid=1, blush=1, lip=.6),
]
def smooth(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
rng = np.random.default_rng(3)
def vnoise(p, seed=0):
    """value noise on n x k points"""
    i = np.floor(p).astype(int); f = p - i; f = f * f * (3 - 2 * f); out = 0
    def h(q):
        s = np.full(q.shape[0], seed * 7919, np.int64)
        for k in range(q.shape[1]): s = (s * 73856093 ^ (q[:, k] * [19349663, 83492791, 49979687][k])) & 0x7fffffff
        s = (s ^ (s >> 13)) * 1274126177 & 0x7fffffff; return (s & 0xffff) / 65535
    for c in range(2 ** p.shape[1]):
        o = np.array([(c >> k) & 1 for k in range(p.shape[1])]); out = out + h(i + o) * np.prod(np.where(o, f, 1 - f), 1)
    return out
def span(t):  # angle share -> width share: the front gets most of the paper
    return np.where(t < .5, t / .5 * .345, .345 + (t - .5) / .5 * .125)
def project(p, c):
    th = np.arctan2(p[:, 0], p[:, 2] - c['zc']); t = np.abs(th) / math.pi; return np.stack([.5 + np.sign(th) * span(t), (p[:, 1] - c['y0']) / (c['y1'] - c['y0']) * (CELL - FACE0) / CELL + FACE0 / CELL], 1)
def raster(uv, tris, attrs, w, h):
    out = np.zeros((h, w, attrs.shape[1]), np.float32); hit = np.zeros((h, w), bool); P = uv * [w, h] - .5
    for a, b, c in tris:
        A_, B, C_ = P[a], P[b], P[c]; x0, x1 = int(max(0, math.floor(min(A_[0], B[0], C_[0])))), int(min(w - 1, math.ceil(max(A_[0], B[0], C_[0])))); y0, y1 = int(max(0, math.floor(min(A_[1], B[1], C_[1])))), int(min(h - 1, math.ceil(max(A_[1], B[1], C_[1]))))
        if x1 < x0 or y1 < y0 or x1 - x0 > w * .5: continue
        d = (B[0] - A_[0]) * (C_[1] - A_[1]) - (B[1] - A_[1]) * (C_[0] - A_[0])
        if abs(d) < 1e-9: continue
        X_, Y = np.meshgrid(np.arange(x0, x1 + 1), np.arange(y0, y1 + 1)); u = ((X_ - A_[0]) * (C_[1] - A_[1]) - (Y - A_[1]) * (C_[0] - A_[0])) / d; v = ((B[0] - A_[0]) * (Y - A_[1]) - (B[1] - A_[1]) * (X_ - A_[0])) / d
        m = (u >= -.02) & (v >= -.02) & (u + v <= 1.02)
        if not m.any(): continue
        val = attrs[a] * (1 - u - v)[..., None] + attrs[b] * u[..., None] + attrs[c] * v[..., None]
        # The outermost skin wins, so the inside of the mouth and nose stays hidden.
        cur = out[y0:y1 + 1, x0:x1 + 1]; hh = hit[y0:y1 + 1, x0:x1 + 1]; m &= ~hh | (val[..., 6] > cur[..., 6]); cur[m] = val[m]; hh[m] = True
    # Grow into the gaps.
    for _ in range(12):
        if hit.all(): break
        s = np.zeros_like(out); n = np.zeros((h, w))
        for dy, dx in [(0, 1), (0, -1), (1, 0), (-1, 0)]: r = np.roll(hit, (dy, dx), (0, 1)); s += np.roll(out, (dy, dx), (0, 1)) * r[..., None]; n += r
        g = ~hit & (n > 0); out[g] = s[g] / n[g][..., None]; hit |= g
    return out, hit
class Sheet:
    """Paint on the skin itself: every texel knows where on the head it is."""
    def __init__(s, P, N, zc, col):
        s.P, s.N, s.c = P.reshape(-1, 3), N.reshape(-1, 3), col.reshape(-1, 3); m = (s.P[:, 2] > zc + .015) & (s.N[:, 2] > .02); m[:CELL * FACE0] = False; s.pts = s.P[m]; s.tree = cKDTree(s.pts[:, :2]); s.near = cKDTree(s.pts)
    def on(s, x, y):
        """nearest point of the face at (x, y), looking from the front"""
        d, i = s.tree.query([x, y], k=4); w = 1 / (d + 1e-5); return np.array([x, y, (s.pts[i, 2] * w).sum() / w.sum()])
    def snap(s, q): return s.pts[s.near.query(q)[1]]
    def stroke(s, line, w, dark=1., color=INK, taper=(.35, .2), flat=False, seg=5):
        L = np.array([p if len(p) == 3 else s.on(*p) for p in line], float)
        if len(L) > 2:  # round the corners
            t = np.linspace(0, len(L) - 1, (len(L) - 1) * seg + 1); i = np.clip(t.astype(int), 0, len(L) - 2); f = (t - i)[:, None]; a, b = np.maximum(i - 1, 0), np.minimum(i + 2, len(L) - 1); p0, p1, p2, p3 = L[a], L[i], L[i + 1], L[b]; L = .5 * (2 * p1 + (p2 - p0) * f + (2 * p0 - 5 * p1 + 4 * p2 - p3) * f ** 2 + (3 * p1 - p0 - 3 * p2 + p3) * f ** 3)
        lo, hi = L.min(0) - 3 * w - .002, L.max(0) + 3 * w + .002; k = np.where(((s.P > lo) & (s.P < hi)).all(1))[0]
        if not len(k): return
        q = s.P[k]; best = np.full(len(k), 9.); at = np.zeros(len(k)); sl = np.r_[0, np.cumsum(np.linalg.norm(np.diff(L, axis=0), axis=1))]
        for i in range(len(L) - 1):
            d = L[i + 1] - L[i]; l2 = d @ d + 1e-12; t = np.clip((q - L[i]) @ d / l2, 0, 1); r = np.linalg.norm(q - L[i] - t[:, None] * d, axis=1); m = r < best; best[m] = r[m]; at[m] = (sl[i] + t[m] * math.sqrt(l2)) / sl[-1]
        W = w * np.minimum(np.minimum(1, (at + .02) / taper[0] if taper[0] else 1), np.minimum(1, (1.02 - at) / taper[1] if taper[1] else 1)); a = (1 - smooth(W * .55 - .0001, W + .00042, best)) * dark; s.c[k] = s.c[k] * (1 - a[:, None]) + color * a[:, None]
    def wash(s, center, r, color, k, power=1.5):
        c = np.array(center if len(center) == 3 else s.on(*center)); d = np.linalg.norm((s.P - c) / np.array(r), axis=1); a = np.clip(1 - d, 0, 1) ** power * k; s.c[:] = s.c * (1 - a[:, None]) + s.c * np.array(color) * a[:, None]
def build(h):
    b = mh.base(); v = mh.morph(mh.person(h['sex'], extra=h['ex'], **h['mix'])); P, tips, J = rigs.joints(v)
    body = np.array(mh.verts_of('body')); faces = [b.f[i] for i in b.g['body']]
    low = P[3][1] - .012; plane = lambda p: p[:, 1] - low + (p[:, 2] - P[3][2]) * .22; keep = [f for f in faces if (plane(v[f]) > 0).all() and abs(v[f, 0]).max() < .12]
    # Split quads.
    T = np.array([t for f in keep for t in ((f[0], f[1], f[2]), (f[0], f[2], f[3]))]); used = np.unique(T); back = np.full(len(v), -1); back[used] = np.arange(len(used)); T = back[T]; hv = v[used]; W = rigs.weights()[used]; earv = np.zeros(len(v)); [earv.__setitem__(mh.target(f'ears/{s}-ear-scale-incr')[0], (lambda d: np.clip(d / d.max() * 2.6 - .75, 0, 1))(np.linalg.norm(mh.target(f'ears/{s}-ear-scale-incr')[1], axis=1))) for s in 'lr']; earv = earv[used]
    # Normals and how hollow each spot is, at two sizes.
    n = np.zeros_like(hv); fn = np.cross(hv[T[:, 1]] - hv[T[:, 0]], hv[T[:, 2]] - hv[T[:, 0]])
    for k in range(3): np.add.at(n, T[:, k], fn)
    n /= np.linalg.norm(n, axis=1)[:, None] + 1e-12
    E = np.unique(np.sort(np.concatenate([T[:, [0, 1]], T[:, [1, 2]], T[:, [2, 0]]]), 1), axis=0); deg = np.bincount(E.ravel(), minlength=len(hv))[:, None]
    def soft(x, k):
        for _ in range(k): s = np.zeros_like(x); np.add.at(s, E[:, 0], x[E[:, 1]]); np.add.at(s, E[:, 1], x[E[:, 0]]); x = x * .4 + .6 * s / deg
        return x
    fine = ((soft(hv, 2) - hv) * n).sum(1); broad = ((soft(hv, 14) - hv) * n).sum(1)
    c = dict(zc=float(P[4][2]) - .004, y0=float(low) - .012, y1=float(hv[:, 1].max()) + .003); uv = project(hv, c); rad = np.hypot(hv[:, 0], hv[:, 2] - c['zc'])
    g, hit = raster(uv, T, np.concatenate([hv, n, rad[:, None], fine[:, None], broad[:, None], earv[:, None]], 1), CELL, CELL); earM = g[..., 9].ravel()
    Pm = g[..., :3].astype(float); Nm = g[..., 3:6].astype(float); fineM = g[..., 7].ravel(); broadM = g[..., 8].ravel()
    skin = np.array(h['skin']); skin = skin * .86 + .14 * skin.mean() * np.array([1.06, 1.0, .9]); col = np.tile(skin, (CELL, CELL, 1)).astype(float); S = Sheet(Pm, Nm, c['zc'], col); p = S.P; th = np.arctan2(p[:, 0], p[:, 2] - c['zc']); ink = lambda a, color=INK: S.c.__setitem__(slice(None), S.c * (1 - a[:, None]) + color * a[:, None])
    sc = (J['head____tail'][1] - J['jaw____tail'][1]) / .231; e = J['orbicularis03.L____tail']; eyeL = J['eye.L____head']; H = lambda y: J['eye.L____head'][1] + y * sc
    blot = vnoise(p * 55, 1) * .6 + vnoise(p * 160, 2) * .4; S.c *= (.955 + .09 * blot)[:, None]
    # Warm wash: cheeks, nose, ears, under the lids.
    warm = (1.0, .84, .78); bl = h.get('blush', .55)
    for x in (1, -1):
        S.wash((x * .042 * sc, H(-.045)), (.036 * sc,) * 3, warm, .55 * bl + .15); S.wash((x * .078, H(-.018), c['zc'] - .005), (.022, .035, .03), warm, .7)
        S.wash((x * .031 * sc, H(-.012)), (.02, .009, .03), (.86, .76, .72), .8 * (.4 + h['lines'][1] * .6))
    S.wash((0, H(-.038)), (.017, .018, .03), warm, .8)
    # Ink gathers in the hollows, as a brush would leave it.
    chin = J['jaw____tail'][1]; hollow = smooth(.0004, .0019, fineM) * .62 * (Nm.reshape(-1, 3)[:, 2] > -.35) * smooth(chin - .012, chin + .006, p[:, 1]); nose = np.exp(-((np.abs(p[:, 0]) - .018) / .011) ** 2 - ((p[:, 1] - H(-.030)) / .017) ** 2); ink(hollow * (p[:, 1] < H(.05)) * (1 - .85 * nose)); S.c *= (1 - .16 * smooth(.0008, .006, broadM))[:, None]
    young = 1 - h['lines'][2]; dark = lambda k: INK * k + (1 - k) * skin * .6
    # Lids: the line of the lash roots, thick above, thin below.
    for x, side in ((1, 'l'), (-1, 'r')):
        ctr = J[f'eye.{side.upper()}____head']; lash = {}
        for part, up in (('2', 1), ('1', 0)):
            i = np.array(mh.verts_of(f'helper-{side}-eyelashes-{part}')); q = v[i]; dx = np.abs(q[:, 0]); bins = np.linspace(dx.min(), dx.max(), 10); L = []
            for a, z in zip(bins[:-1], bins[1:]):
                m = (dx >= a - 1e-6) & (dx <= z + 1e-6)
                if m.any(): r = np.linalg.norm(q[m] - ctr, axis=1); L.append(q[m][np.argmin(r)])
            lash[up] = np.array(L)
        up, dn = S.snap(lash[1] + [0, .0012 * sc, .001]), S.snap(lash[0]); tail = up[-1] + [x * .0045 * sc, (-.0012 - .001 * h['lines'][1]) * sc, -.004]; w = .0011 * sc * (1.25 if h['sex'] == 'male' else 1.0)
        S.stroke([*up, S.snap(tail)], w * 1.6, .98, taper=(.35, .3)); S.stroke([*dn[1:], up[-1]], w * .42, .62, taper=(.5, .1))
        fold = up + np.array([0, .0042 * sc, 0.001]); fold[0] += [x * .001, -.002 * sc, 0]; S.stroke([tuple(q[:2]) for q in fold], w * .4, .5 if not h.get('kid') else .3, taper=(.4, .3))
        # Brow: a wash, then single hairs combed outwards.
        th_, ln, tilt = h['brow']; gray = h.get('gray', 0); bc = INK * (1 - gray) + np.array([.62, .58, .52]) * gray; x0, x1 = .0145 * sc, (.0145 + .036 * ln) * sc; y0 = H(.0195)
        arc = lambda t: (x * (x0 + (x1 - x0) * t), y0 + (tilt * .024 * t + .0062 * math.sin(math.pi * min(1, t * 1.02) ** .85) - .0035 * t) * sc)
        S.stroke([arc(t) for t in (0, .2, .4, .6, .8, 1)], .0027 * th_ * sc, .46, bc, taper=(.25, .55)); r = np.random.default_rng(sum(map(ord, h['id'])) + (x > 0))
        for i in range(int(34 * ln * (.7 + .3 * th_))):
            t = r.random() ** .9 * .95; a = arc(t); of = (r.random() - .5) * .0044 * th_ * sc * (1 - t * .55); l = (.0042 + r.random() * .003) * sc * (.75 + .3 * th_); an = .95 - t * 1.0 + (r.random() - .5) * .3; S.stroke([(a[0], a[1] + of), (a[0] + x * l * math.cos(an), a[1] + of + l * math.sin(an))], .00042 * sc, .85, bc, taper=(.1, .7), seg=1)
        # Crow's feet, bags, the fold beside the mouth, hollow cheeks.
        lw = .00055 * sc
        for i in range(int(round(h['lines'][1] * 3.4))): a = up[-1] + [x * .006 * sc, (.002 - i * .0036) * sc, -.004]; S.stroke([S.snap(a), S.snap(a + np.array([x * (.0045 + .001 * i) * sc, (.0014 - i * .002) * sc, -.005])), S.snap(a + np.array([x * (.009 + .002 * i) * sc, (.0035 - i * .004) * sc, -.011]))], lw, .62, taper=(.2, .6))
        if h['lines'][1] > .4: S.stroke([(x * .019 * sc + 0, H(-.0135)), (x * .031 * sc, H(-.0185)), (x * .043 * sc, H(-.0125))], lw, .5 * h['lines'][1], taper=(.3, .4))
        a, m, z, y = (J[f'levator0{k}.{side.upper()}____{q}'] for k, q in ((3, 'head'), (4, 'head'), (5, 'head'), (5, 'tail')))
        if h['lines'][2] > .05: S.stroke([a, m, z, y][:3 if h['lines'][2] < .6 else 4], lw * (1 + .5 * h['lines'][2]), .28 + .5 * h['lines'][2], taper=(.15, .5))
        if h['lines'][3] > .1: q = J[f'risorius03.{side.upper()}____head']; S.stroke([q + [x * .007, .012 * sc, -.004], q + [x * .002, -.004 * sc, 0], q + [-x * .004, -.02 * sc, .0]], lw * 1.1, .4 * h['lines'][3], taper=(.4, .5)); S.wash(q + [x * .004, -.004, 0], (.02, .03, .03), (.80, .72, .66), .7 * h['lines'][3])
        # Wing of the nose.
        w_ = J[f'levator06.{side.upper()}____tail']; S.stroke([w_ + [x * .0018, .0062 * sc, -.003], w_ + [x * .0042, .0005, -.0035], w_ + [x * .0022, -.0052 * sc, -.002], w_ + [-x * .003, -.0052 * sc, .001]], .0009 * sc, .72, taper=(.45, .3)); nb = J['special03____tail']; S.wash((x * .0062 * sc, nb[1] - .0062 * sc), (.0042, .003, .02), (.25, .2, .18), 1, .6)
    # Forehead lines.
    r = np.random.default_rng(5 + len(h['id']))
    for i in range(int(round(h['lines'][0] * 3.3))):
        y = H(.040 + i * .0098); half = (.036 - .004 * i) * sc; S.stroke([(half * t, y + (.0014 * math.sin(t * 7 + i) - .0022 * t * t) * sc) for t in np.linspace(-1, 1, 7)], .0006 * sc, .5, taper=(.3, .3))
    if h['lines'][0] > .4:
        for x in (1, -1): S.stroke([(x * .0052 * sc, H(.0135)), (x * .0058 * sc, H(.0225))], .0006 * sc, .55)
    # Lips: soft colour, a firm line between.
    m0 = J['oris05____tail']; top = J['oris05____head']; bot = J['oris01____head']; mid = (m0[1] + J['oris01____tail'][1]) / 2; wide = abs(J['oris03.L____tail'][0]) * 1.62; seam = [(wide * t, mid + (.0012 * math.cos(t * 9) - .0010 * (1 - abs(t)) + (.0016 * h['ex'].get('mouth/mouth-angles-up', -.3) * t * t)) * sc) for t in np.linspace(-1, 1, 9)]
    q = np.stack([p[:, 0] / (wide * .96), (p[:, 1] - mid) / np.where(p[:, 1] > mid, top[1] - mid + .0004, mid - bot[1] + .0002)], 1); lip = (1 - smooth(.72, 1.02, np.abs(q[:, 1]) + np.abs(q[:, 0]) ** 2.4)) * (p[:, 2] > .06); lc = skin * (1 - .55 * (.45 + .55 * h.get('lip', .25))) + LIP * .55 * (.45 + .55 * h.get('lip', .25)); S.c[:] = S.c * (1 - lip[:, None] * .85) + lc * lip[:, None] * .85
    S.stroke(seam, .0010 * sc, .9, taper=(.22, .22)); S.stroke([(-.011 * sc, bot[1] - .0012 * sc), (0, bot[1] - .0026 * sc), (.011 * sc, bot[1] - .0012 * sc)], .0006 * sc, .38)
    # Stubble.
    if h['stub'] > .04:
        jaw = smooth(H(-.040), H(-.056), p[:, 1]) * smooth(H(-.150), H(-.118), p[:, 1]) * (1 - smooth(1.15, 1.75, np.abs(th))); edge = smooth(.018, .034, np.hypot(p[:, 0], (p[:, 1] - m0[1]) * .75)); lipz = ((np.abs(p[:, 0]) < .034 * sc) & (p[:, 1] > top[1] + .001) & (p[:, 1] < H(-.047))) * .9; z = np.maximum(jaw * edge, lipz * jaw) + jaw * .35; dots = smooth(.60, .80, vnoise(p * 1150, 9)); ink(np.clip(z * h['stub'] * (.26 + .5 * dots), 0, .75), INK * .75 + np.array([.05, .06, .07]))
    # Hair: a combed wash with a soft edge along the brow, temples and nape.
    a = np.abs(th); hair_y = np.interp(a, [0, .45, .8, 1.02, 1.18, 1.42, 1.62, 1.95, 2.4, math.pi], [H(.071), H(.069), H(.058), H(.034), H(-.004), H(-.022), H(.012), H(.0), H(-.040), H(-.050)]); wob = (vnoise(np.stack([th * 60, th * 0], 1), 4) - .5) * .005; m = smooth(-.0045, .0045, p[:, 1] - hair_y - wob)
    comb = vnoise(np.stack([th * 46 + p[:, 1] * 8, p[:, 1] * 24], 1), 6) * .6 + vnoise(np.stack([th * 105 + p[:, 1] * 14, p[:, 1] * 30], 1), 7) * .4; gray = h.get('gray', 0); hc = HAIR * (1 - gray) + np.array([.60, .565, .51]) * gray; hc = hc[None] * (.62 + .85 * comb)[:, None]; ear = smooth(.25, .6, earM)
    if h.get('shave'): k = m * .34 * (.8 + .4 * vnoise(p * 700, 12)); S.c[:] = S.c * (1 - k[:, None]) + np.array([.36, .35, .35]) * k[:, None]
    elif h.get('kid'):
        k = m * .22; S.c[:] = S.c * (1 - k[:, None]) + np.array([.34, .33, .33]) * k[:, None]
    else: k = m * (1 - ear) * .97; S.c[:] = S.c * (1 - k[:, None]) + hc * k[:, None]
    # Bottom strip: an eye seen from the front, then the dark of the mouth, then teeth.
    im = S.c.reshape(CELL, CELL, 3); yy, xx = np.mgrid[0:64, 0:64]; r_ = np.hypot(xx - 31.5, yy - 31.5) / 32; white = np.array([.86, .77, .63]) * (.92 if gray else 1); eye = np.tile(white, (64, 64, 1)); op = np.clip(1 - smooth(.47, .52, r_), 0, 1)[..., None]; iris = np.array([.17, .11, .075]); eye = eye * (1 - op) + (iris * (1.0 + 1.3 * smooth(.18, .44, r_))[..., None]) * op; rim = (smooth(.41, .47, r_) * (1 - smooth(.47, .54, r_)))[..., None]; eye = eye * (1 - rim * .8) + INK * rim * .8; pu = (1 - smooth(.18, .24, r_))[..., None]; eye = eye * (1 - pu) + np.array([.05, .04, .035]) * pu; gl = (1 - smooth(.05, .1, np.hypot(xx - 24, yy - 41) / 32))[..., None]; eye = eye * (1 - gl * .8) + .95 * gl * .8
    eye *= (1 - .42 * smooth(34, 60, yy))[..., None]; im[0:FACE0] = [.23, .10, .08]; im[4:68, 4:68] = eye; im[0:FACE0, 0:4] = white; im[0:FACE0, 68:72] = white; im[4:68, 150:214] = np.array([.84, .76, .62]) * (.9 + .1 * np.cos(np.arange(64) * 1.1))[None, :, None]
    return dict(h=h, v=hv, t=T, w=W, n=n, uv=uv, c=c, img=np.clip(im, 0, 1), P=P, tips=tips, full=v, J=J, sc=sc)
def eyeballs(H):
    """Front caps of the two eyeballs, mapped straight onto the painted eye."""
    b = mh.base(); out = []
    for side in 'lr':
        i = np.array(mh.verts_of(f'helper-{side}-eye')); q = H['full'][i]; c = q.mean(0); f = [b.f[k] for k in b.g[f'helper-{side}-eye']]; R = (q[:, 1].max() - q[:, 1].min()) / 2; back = {a: k for k, a in enumerate(i)}
        keep = [[back[a] for a in g] for g in f if H['full'][g][:, 2].mean() > c[2] + R * .1]; uv = np.stack([(q[:, 0] - c[0]) / R * .5 + .5, (q[:, 1] - c[1]) / R * .5 + .5], 1); out.append((q, keep, (uv * 64 + 4) / CELL))
    return out
if __name__ == "__main__":
    np.seterr(all="ignore")
    import view, time
    args = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []; L = [h for h in HEADS if not args or h['id'] in args]; view.clear(); t = time.time()
    for i, h in enumerate(L):
        H = build(h); im = view.image(h['id'], H['img']); y = H['P'][4][1] + .03; at = ((i % 8) * .27, 0, -(i // 8) * .62)
        for k, turn in enumerate((0, .85)):
            a = (at[0], 0, at[2] - k * .3); view.mesh(h['id'] + str(k), H['v'] - [0, y, .04], H['t'], H['uv'], im, at=a, turn=turn)
            for q, f, uv in eyeballs(H): view.mesh('e', q - [0, y, .04], f, uv, im, at=a, turn=turn)
    print('built', time.time() - t); n = min(8, len(L)); rows = (len(L) + 7) // 8; view.shoot(WORK + 'heads.jpg', ((n - 1) * .135, -.15 - (rows - 1) * .31), max(n * .27, .6), (1900, int(1900 * (rows * .6 + .02) / max(n * .27, .6))))
    from PIL import Image; Image.fromarray((H['img'][::-1] * 255).astype('uint8')).save(WORK + 'face-tile.jpg', quality=90)
