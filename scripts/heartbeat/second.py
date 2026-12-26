"""python second.py parts out.bin.npz : valves, the electric wave, blood routes. Uses stage1.pkl and voxels.npz from build.py."""
import sys, pickle, json, numpy as np, trimesh
from scipy import ndimage as nd, sparse
from scipy.sparse.csgraph import dijkstra
from scipy.spatial import cKDTree
import re as _re
from field import *
src = open('build.py').read(); S1 = pickle.load(open('stage1.pkl', 'rb')); vz = np.load('voxels.npz'); shape = tuple(vz['shape']); B = lambda k: np.unpackbits(vz[k])[:np.prod(shape)].reshape(shape).astype(bool)
cav = {k: B(k) for k in ('lv', 'rv', 'ra', 'la')}; wall = B('wall'); pap = B('pap'); lumen = B('lumen'); slu = vz['slu']
globals().update({k: S1[k] for k in ('mc', 'tc', 'apex', 'up', 'e1', 'e2', 'L', 'kl', 'kr', 'Re', 'Ro', 'gap', 'free', 'AC', 'V0', 'SV')}); nh, na = Re.shape
exec(src[src.index('short = 13.5'):src.index('def moved(')])
# The wringing of the beat: the tip turns one way, the base a little the other way. Same numbers as skin/pose.py.
squeeze0 = squeeze
def squeeze(p, a, b):
    q = np.asarray(p, float) - apex; h = q @ up; u = np.clip(h / L, 0, 1); u = u * u * (3 - 2 * u); f = np.clip((h - L) / 55, 0, 1); t = (np.radians(-11.) * (1 - u) + np.radians(3.) * u) * (1 - f * f * (3 - 2 * f)); t = t[:, None]
    g = q + squeeze0(p, a, b); k = up[None]; par = (g @ up)[:, None] * k; return par + (g - par) * np.cos(t) + np.cross(k, g) * np.sin(t) - q
AT = {k: signed(nd.binary_closing(cav[k], iterations=1)) - 2 for k in ('ra', 'la')}
exec(src[src.index('def kick('):src.index("for k, n in dict(ra='right atrium', la")])
S = lambda x, y, z: np.array([x, y, z], float) - C
unit = lambda v: v / np.linalg.norm(v)
# ------------------------------------------------------------ valves
"""Rest is how the data has them: the big two hanging open, the outlet pockets shut. `move` carries each to its other state."""
VAL = {}
def rim(vs):
    a = np.concatenate([v for v, _, _ in vs]); return a
for k, chamber, c0 in (('mitral', 'la', mc), ('tricuspid', 'ra', tc)):
    vs = S1['valve'][k]; allv = rim(vs); axis = unit((allv.mean(0) - c0)); axis = unit(axis * .6 + (-up) * .4)
    for _ in range(3):  # centre and direction of the ring the leaflets hang from
        d = (allv - c0) @ axis; top = allv[d < np.quantile(d, .16)]; c0 = top.mean(0); u, s_, vt = np.linalg.svd(top - c0, full_matrices=False); n = vt[2] * np.sign(vt[2] @ -up); axis = unit(axis * .5 + n * .5)
    R = np.quantile(np.linalg.norm((top - c0) - ((top - c0) @ axis)[:, None] * axis, axis=1), .7); print(k, 'ring centre', c0.round(1), 'axis', axis.round(2), 'radius', round(R, 1))
    V, F, MV = [], [], []; base = 0
    for v, f, name in vs:
        m = trimesh.Trimesh(v, f, process=False); d = (v - c0) @ axis; span = np.quantile(d, .995); edge = .36 * span
        q = v - c0 - d[:, None] * axis; rho = np.linalg.norm(q, axis=1) + 1e-6; dirn = q / rho[:, None]
        w = np.where(d < edge, np.clip(d / edge, 0, 1) ** 1.15, np.clip((span - d) / (span - edge), 0, 1) ** 1.1)
        goal = np.clip(rho * .06, 0, 1.2); lift = np.clip(edge - 5.5, 0, None)
        mv = w[:, None] * (dirn * (goal - rho)[:, None] * .97 - axis * (lift * np.clip(d / edge, 0, 1))[:, None])
        V.append(v); F.append(f + base); MV.append(mv); base += len(v)
    VAL[k] = [np.concatenate(V), np.concatenate(F), np.concatenate(MV)]; S1[k + '_ring'] = (c0, axis, R)
for k, out in (('aortic', S(8, 1352, 22)), ('pulmonary', S(28, 1356, 34))):
    vs = S1['valve'][k]; allv = rim(vs); c0 = allv.mean(0); axis = unit(out - c0)
    n = np.zeros(3)
    d = (allv - c0) @ axis; top = allv[d > np.quantile(d, .8)]; ct = top.mean(0); vt = np.linalg.svd(top - ct, full_matrices=False)[2]; axis = unit(axis + vt[2] * np.sign(vt[2] @ axis)); d = (allv - c0) @ axis; lo, hi = np.quantile(d, .02), np.quantile(d, .98)
    q = allv - c0 - d[:, None] * axis; R = np.quantile(np.linalg.norm(q, axis=1), .93); print(k, 'centre', c0.round(1), 'axis', axis.round(2), 'radius', round(R, 1), 'height', round(hi - lo, 1))
    V, F, MV = [], [], []; base = 0
    for v, f, name in vs:
        d = (v - c0) @ axis; q = v - c0 - d[:, None] * axis; rho = np.linalg.norm(q, axis=1) + 1e-6; own = unit(q.mean(0)); dirn = q / rho[:, None]
        h = np.clip((d - lo) / (hi - lo), 0, 1); w = np.clip(h * 1.5, 0, 1) ** .8; target = R * .93 + (rho - R) * .1
        side = unit(np.cross(axis, own)); ang = np.arctan2(q @ side, q @ own); ang2 = np.clip(ang, -1.02, 1.02) ; wide = own * np.cos(ang2)[:, None] + side * np.sin(ang2)[:, None]
        mv = w[:, None] * (wide * np.maximum(target, rho)[:, None] - q); V.append(v); F.append(f + base); MV.append(mv); base += len(v)
    VAL[k] = [np.concatenate(V), np.concatenate(F), np.concatenate(MV)]; S1[k + '_ring'] = (c0, axis, R)
# ------------------------------------------------------------ the electric wave, milliseconds after the sinus node fires
def graph(m):
    e = m.edges_unique; l = np.linalg.norm(m.vertices[e[:, 0]] - m.vertices[e[:, 1]], axis=1) + 1e-6; n = len(m.vertices); return sparse.coo_matrix((np.r_[l, l], (np.r_[e[:, 0], e[:, 1]], np.r_[e[:, 1], e[:, 0]])), (n, n)).tocsr()
mesh = {k: trimesh.Trimesh(*S1['M'][k], process=True) for k in S1['M']}
SA, tr, tax, tR = S(-27, 1347, 17), *S1['tricuspid_ring']; T = {}
mr = S1['mitral_ring'][0]; AV = tr + unit((mr - tr) - ((mr - tr) @ tax) * tax) * tR * .95 - tax * 3
ra, la = mesh['ra'], mesh['la']; tree = cKDTree(ra.vertices); sa = tree.query(SA)[1]; SA = ra.vertices[sa]; g = graph(ra); T['ra'] = dijkstra(g, indices=sa) / .95
bridge = cKDTree(la.vertices).query(ra.vertices); hop = np.argsort(T['ra'] + bridge[0] * 2.2)[0]; T['la'] = T['ra'][hop] + bridge[0][hop] / 1 + dijkstra(graph(la), indices=bridge[1][hop]) / 1.15
print('atria', T['ra'].max().round(), T['la'].min().round(), T['la'].max().round(), 'SA', SA.round(1), 'AV', AV.round(1))
ve = mesh['vent']; Dlv, Drv = [nd.distance_transform_edt(~cav[k]).astype(np.float32) * H for k in ('lv', 'rv')]
def ventricle_time(p):
    """Quick along the inner surface, reached by the Purkinje fibres; slow outwards through the muscle."""
    h = np.clip((p - apex) @ up / L, 0, 1.2); dl, dr = at(Dlv, p), at(Drv, p); r = (p - apex) - ((p - apex) @ up)[:, None] * up; right = r @ unit((tr - mr) - ((tr - mr) @ up) * up)
    sept = np.clip(right / 22, -1, 1); left = 164 + 22 * np.abs(h - .42) - 5 * sept + 4; rgt = 168 + 26 * np.abs(h - .35); return np.minimum(left + dl / .55, rgt + dr / .55)
T['vent'] = np.clip(ventricle_time(ve.vertices), 160, 232); print('ventricles', T['vent'].min().round(), np.quantile(T['vent'], .5).round(), T['vent'].max().round())
np.savez('when.npz', p=np.concatenate([mesh[k].vertices for k in ('vent', 'ra', 'la')]), t=np.concatenate([T[k] for k in ('vent', 'ra', 'la')]), k=np.concatenate([np.full(len(mesh[k].vertices), i) for i, k in enumerate(('vent', 'ra', 'la'))]))
# ------------------------------------------------------------ the wiring
WIRES = []
def on(m, pts): return cKDTree(m.vertices).query(pts)[1]
def path(m, g, a, b):
    d, pre = dijkstra(g, indices=a, return_predecessors=True); o = [b]
    while o[-1] != a and pre[o[-1]] >= 0: o.append(pre[o[-1]])
    return np.array(o[::-1])
def smooth(p, k=5):
    for _ in range(k): p = np.concatenate([p[:1], (p[:-2] + 2 * p[1:-1] + p[2:]) / 4, p[-1:]])
    return p
def resample(p, step=1.6):
    s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(p, axis=0), axis=1))]; n = max(3, int(s[-1] / step) + 1); return np.stack([np.interp(np.linspace(0, s[-1], n), s, p[:, i]) for i in range(3)], 1)
def inward(p, by=.9):
    e = .8; gr = np.stack([at(slu, p + np.eye(3)[i] * e) - at(slu, p - np.eye(3)[i] * e) for i in range(3)], 1); gr /= np.linalg.norm(gr, axis=1, keepdims=True) + 1e-6; return p - gr * (at(slu, p) + by)[:, None]
inner = np.flatnonzero(at(slu, ra.vertices) < 1.2); av = inner[cKDTree(ra.vertices[inner]).query(AV)[1]]
import numpy.random as nr_; G0 = g
sub = sparse.diags(np.isin(np.arange(len(ra.vertices)), inner).astype(float)); gi = (sub @ G0 @ sub).tocsr(); gi.eliminate_zeros(); s_in = inner[cKDTree(ra.vertices[inner]).query(SA)[1]]
for bias in ([0, 0, 1.], [0, 0, -1.], [-1., 0, 0]):
    co = gi.tocoo(); mid = (ra.vertices[co.row] + ra.vertices[co.col]) / 2; pen = np.exp(-((mid - ra.vertices[inner].mean(0)) @ np.array(bias)) / 13); gb = sparse.coo_matrix((co.data * (1 + pen), (co.row, co.col)), co.shape).tocsr()
    p = path(ra, gb, s_in, av); p = inward(smooth(resample(ra.vertices[p]))); WIRES.append(('atrial', p, 4., 52.))
endoL = np.flatnonzero(at(Dlv, ve.vertices) < 1.3); endoR = np.flatnonzero(at(Drv, ve.vertices) < 1.3); gv = graph(ve)
def only(idx): d_ = sparse.diags(np.isin(np.arange(len(ve.vertices)), idx).astype(float)); o = (d_ @ gv @ d_).tocsr(); o.eliminate_zeros(); return o
AVp = inward(ra.vertices[[av]])[0]; his_end = AVp + (-up) * 13 + unit(mr - tr) * 5
sepL = endoL[cKDTree(ve.vertices[endoL]).query(his_end + unit(mr - tr) * 5)[1]]; sepR = endoR[cKDTree(ve.vertices[endoR]).query(his_end - unit(mr - tr) * 5)[1]]
WIRES.append(('his', resample(smooth(np.stack([AVp, AVp + (his_end - AVp) * .5, his_end]), 1), 1.2), 125., 146.))
for side, idx, root, n in (('L', endoL, sepL, 26), ('R', endoR, sepR, 20)):
    WIRES.append(('his', resample(np.stack([his_end, inward(ve.vertices[[root]])[0]]), 1.), 146., 150.)); G = only(idx); dist, pre = dijkstra(G, indices=root, return_predecessors=True); ok = idx[np.isfinite(dist[idx])]; h = ((ve.vertices[ok] - apex) @ up) / L; cand = ok[(h < .8)]
    chosen = [root]; seen = set([root])  # farthest points first, so that the net covers the whole inside
    dmin = np.linalg.norm(ve.vertices[cand] - ve.vertices[root], axis=1); order = []
    a = cand[np.argmin(np.linalg.norm(ve.vertices[cand] - (apex + up * 14), axis=1))]; order.append(a); dmin = np.minimum(dmin, np.linalg.norm(ve.vertices[cand] - ve.vertices[a], axis=1))
    for _ in range(n - 1): a = cand[np.argmax(dmin)]; order.append(a); dmin = np.minimum(dmin, np.linalg.norm(ve.vertices[cand] - ve.vertices[a], axis=1))
    # Branches prefer wires that are already there.
    cost = G.copy().tocsr(); used = np.zeros(len(ve.vertices), bool); reach = np.full(len(ve.vertices), np.inf); reach[root] = 150.
    for k_, e in enumerate(order):
        co = cost.tocoo(); w = co.data * np.where(used[co.row] & used[co.col], .3, 1.); gg = sparse.coo_matrix((w, (co.row, co.col)), co.shape).tocsr(); p = path(ve, gg, root, e)
        j = max(0, np.flatnonzero(used[p])[-1] if used[p].any() else 0); q = p[j:]; used[p] = True
        if len(q) < 4: continue
        seg = np.r_[0, np.cumsum(np.linalg.norm(np.diff(ve.vertices[q], axis=0), axis=1))]; t0 = reach[q[0]] if np.isfinite(reach[q[0]]) else 150.; reach[q] = np.minimum(reach[q], t0 + seg / 3.2)
        WIRES.append(('branch' if k_ == 0 else 'purkinje', inward(smooth(resample(ve.vertices[q]), 4), .7), t0, t0 + seg[-1] / 3.2))
print('wires', len(WIRES), 'last', max(w[3] for w in WIRES).round())
# ------------------------------------------------------------ where the blood goes
def settle(p, n=60, free_=None):
    """Pulls the points to the middle of the space, square to their own direction."""
    p = p.copy()
    for _ in range(n):
        t = np.gradient(p, axis=0); t /= np.linalg.norm(t, axis=1, keepdims=True); gr = np.stack([at(slu, p + np.eye(3)[i] * 1.2) - at(slu, p - np.eye(3)[i] * 1.2) for i in range(3)], 1) / 2.4
        gr -= (gr * t).sum(1, keepdims=True) * t; q = p - gr * .5; q[1:-1] = (q[:-2] + 4 * q[1:-1] + q[2:]) / 6; q[0], q[-1] = p[0] - gr[0] * .5, p[-1] - gr[-1] * .5; p = q
    return p
from scipy.interpolate import splprep, splev
def curve(ps, n):
    ps = np.array(ps); tck, _ = splprep(ps.T, s=0, k=3); return np.stack(splev(np.linspace(0, 1, n), tck), 1)
R_ = S1; tri_c, tri_a, _ = R_['tricuspid_ring']; mit_c, mit_a, _ = R_['mitral_ring']; ao_c, ao_a, _ = R_['aortic_ring']; pu_c, pu_a, _ = R_['pulmonary_ring']; cen = lambda k: np.array(nd.center_of_mass(cav[k])) * H + LO
low = lambda k, f: (lambda q: q[((q - apex) @ up) / L < f].mean(0))(np.argwhere(cav[k])[::7] * H + LO)
ROUTES = {}
def route(name, pts, marks):
    """marks: index in pts of the inlet valve and the outlet valve."""
    p = resample(curve(pts, 400), 1.); p = settle(p); p = resample(smooth(p, 12), 1.5); s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(p, axis=0), axis=1))]; m = [int(np.argmin(np.linalg.norm(p - q, axis=1))) for q in marks]
    r = np.clip(-at(slu, p), 1.5, 22); print(name, 'length', s[-1].round(), 'mm, valves at', s[m].round(), 'radius', r[::12].round(1)); ROUTES[name] = (p, r, m)
cr, cl = cen('ra'), cen('la')
route('right_upper', [S(-15, 1383, 14), S(-15, 1362, 15), cr + [0, 14, 0], cr + (tri_c - cr) * .55, tri_c, tri_c + tri_a * 14, low('rv', .5), (low('rv', .5) + pu_c) / 2 + [2, 0, 8], pu_c - pu_a * 10, pu_c, pu_c + pu_a * 14, S(26, 1362, 22), S(42, 1358, 2), S(57, 1343, -12)], (tri_c, pu_c))
route('right_lower', [S(-15, 1248, 15), S(-15, 1266, 15), cr + [0, -16, 0], cr + (tri_c - cr) * .5, tri_c, tri_c + tri_a * 14, low('rv', .45), (low('rv', .5) + pu_c) / 2 + [2, 0, 8], pu_c - pu_a * 10, pu_c, pu_c + pu_a * 14, S(22, 1361, 16), S(0, 1354, -8), S(-24, 1347, -18), S(-41, 1336, -24)], (tri_c, pu_c))
vein = lambda i: None
pv = trimesh.Trimesh(*S1['M']['veins'], process=True); ends = []
for c in pv.split(only_watertight=False):
    v = c.vertices; f_ = v[np.argmax(np.linalg.norm(v - cl, axis=1))]; ne = v[np.argmin(np.linalg.norm(v - cl, axis=1))]; sel = lambda p: v[np.linalg.norm(v - p, axis=1) < 5].mean(0); ends.append((sel(f_), sel(ne), c.area))
ends.sort(key=lambda e: -e[2]); print('veins', [(e[0].round().tolist(), e[1].round().tolist()) for e in ends])
lefts = [e for e in ends if e[0][0] > 0]; rights = [e for e in ends if e[0][0] <= 0]
arch = [ao_c + ao_a * 16, S(2, 1352, 22), S(4, 1372, 16), S(16, 1383, -2), S(24, 1377, -22), S(25, 1366, -30)]
for name, e in (('left_a', lefts[0]), ('left_b', (rights or lefts[1:])[0])):
    route(name, [e[0], e[1], cl, cl + (mit_c - cl) * .55, mit_c, mit_c + mit_a * 15, low('lv', .5), low('lv', .55) * .5 + ao_c * .5 + [-2, 0, 4], ao_c - ao_a * 9, ao_c, *arch], (mit_c, ao_c))
# ------------------------------------------------------------ everything together
P = {}
def put(name, v, f, t=None, move=None):
    m = trimesh.Trimesh(v, f, process=False); P[name] = dict(v=v, f=f, n=m.vertex_normals.copy(), s=squeeze(v, kl, kr), k=kick(v, {'ra': 'ra', 'la': 'la'}.get(name)) if name not in ('vent',) else kick(v) * 0, t=np.full(len(v), -1.) if t is None else t, m=np.zeros_like(v) if move is None else move)
for k in ('vent', 'ra', 'la', 'aorta', 'pulm', 'cava', 'veins', 'arteries', 'cveins'): m = mesh[k]; put(k, m.vertices.view(np.ndarray), m.faces, T.get(k))
for k in VAL: put(k, VAL[k][0], VAL[k][1], None, VAL[k][2])
line = lambda p: dict(p=p, s=squeeze(p, kl, kr), k=kick(p))
pickle.dump(dict(parts=P, wires=[(k, line(p), a, b) for k, p, a, b in WIRES], routes={k: (line(p), r, m) for k, (p, r, m) in ROUTES.items()}, rings={k: S1[k + '_ring'] for k in VAL}, apex=apex, up=up, L=L, SA=SA, AV=AVp, centres={k: cen(k) for k in cav}, volumes=dict(edv={k: float(v) for k, v in V0.items()}, stroke=SV)), open(sys.argv[2], 'wb'))
for k in VAL: trimesh.Trimesh(VAL[k][0] + VAL[k][2] + squeeze(VAL[k][0], kl, kr) * (k in ('mitral', 'tricuspid', 'aortic', 'pulmonary')), VAL[k][1], process=False).export(f'stage/{k}_es.stl'); trimesh.Trimesh(VAL[k][0] + VAL[k][2], VAL[k][1], process=False).export(f'stage/{k}_mv.stl')
