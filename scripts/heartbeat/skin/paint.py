"""python paint.py out/ size : colour, bumps, shine and what lies where, for every texel of the skin."""
import sys, numpy as np, time
from concurrent.futures import ThreadPoolExecutor
from scipy import ndimage as nd; from scipy.spatial import cKDTree
out, size = sys.argv[1], int(sys.argv[2]); t0 = time.time(); log = lambda *a: print(f'{time.time() - t0:6.1f}s', *a, flush=True)
import pickle; S1 = pickle.load(open('../b0/stage1.pkl', 'rb')); apex, up, L, mc = S1['apex'], S1['up'], S1['L'], S1['mc']
P = np.load(f'{out}/P.npy'); Q = np.load(f'{out}/Q.npy').astype(np.float32); hit = np.unpackbits(np.load(f'{out}/hit.npy')).astype(bool).reshape(size, size); n = len(P)
H = .5; LO = np.array([-78., -72., -76.], np.float32); pool = ThreadPoolExecutor(8); CH = 400000
def chunks(fn, *arrs):
    k = range(0, n, CH); return np.concatenate(list(pool.map(lambda i: fn(*[a[i:i + CH] for a in arrs]), k)))
Z = np.load(f'{out}/fields.npz'); F = {}
for k in ('vent', 'ra', 'la', 'aorta', 'pulm', 'svc', 'pv', 'dA', 'dV', 'fat', 'dL', 'dR'):
    a = Z[k].astype(np.float32) / (1000 if k == 'fat' else 100); F[k] = chunks(lambda p: nd.map_coordinates(a, ((p - LO) / H - .5).T, order=1, mode='nearest'), P)
log('fields')
VOL = {}
def vol(seed, sigma, m=96):
    if (seed, sigma, m) not in VOL: a = nd.gaussian_filter(np.random.default_rng(seed).standard_normal((m, m, m)).astype(np.float32), sigma, mode='wrap'); VOL[(seed, sigma, m)] = a / a.std()
    return VOL[(seed, sigma, m)]
def noise(p, mm, seed):
    """Smooth 3D noise with blobs about mm across, zero mean, unit spread."""
    a = vol(seed, 1.25); m = a.shape[0]; return chunks(lambda q: nd.map_coordinates(a, (q * (3.2 / mm) % m).T, order=1, mode='grid-wrap'), p).astype(np.float32)
def fbm(p, mm, seed, o=3): return sum(noise(p, mm / 2 ** i, seed + i) * .55 ** i for i in range(o)) / 1.3
sm = lambda x, a, b: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
unit = lambda a: a / (np.linalg.norm(a, axis=1, keepdims=True) + 1e-9)
# ---- directions along the surface
q = P - apex; h = q @ up; rr = unit(q - h[:, None] * up); circ = unit(np.cross(up, rr)); c, s = np.cos(np.radians(52)), np.sin(np.radians(52))
def flat(d): return unit(d - (d * Q).sum(1, keepdims=True) * Q)
fibre = flat((circ * c - up * s).astype(np.float32)); down = flat((-up + .0 * circ).astype(np.float32)); hl = (h / L).astype(np.float32)
# round the atria the strands go every way: follow a slow swirl
at_ = np.minimum(F['ra'], F['la']); onA = sm(F['vent'] - at_, -1, 3); sw = np.stack([noise(P, 26, 70 + i) for i in range(3)], 1); fibre = flat(fibre * (1 - onA[:, None]) + unit(np.cross(Q, sw)) * onA[:, None])
great = np.minimum(F['aorta'], F['pulm'])
def lic(d, mm, length, seed, steps=14):
    """Noise smeared along the direction d: long fine strands."""
    a = vol(seed, 1., 160); m = a.shape[0]; ds = length / steps
    def one(p, v): return sum(nd.map_coordinates(a, ((p + v * (ds * k)) * (2.6 / mm) % m).T, order=1, mode='grid-wrap') * (1 - (abs(k) / (steps / 2 + 1)) ** 2) for k in range(-steps // 2, steps // 2 + 1))
    r = chunks(one, P, d); return (r / r.std()).astype(np.float32)
bend = np.stack([noise(P, 9, 80 + i) for i in range(3)], 1) * .22
str1 = lic(flat(fibre + bend), .55, 9, 1); str2 = lic(flat(fibre + bend * .7), 1.5, 18, 2); brush = lic(flat(down + bend * 1.3), 1.5, 22, 3); brush2 = lic(flat(down + bend * 1.6), .55, 9, 4); log('strands')
n1, n2, n3, n6, n12, n24 = noise(P, .5, 21), noise(P, 1.1, 22), noise(P, 2.6, 23), noise(P, 6, 24), noise(P, 13, 25), noise(P, 26, 26); log('noise')
# ---- lobes of the fat: a cell pattern
def lobes(mm, seed):
    r = np.random.default_rng(seed); box = np.array([152., 172., 140.]); pts = (r.random((int(np.prod(box) / mm ** 3), 3)) * box + LO - 1).astype(np.float32); tr = cKDTree(pts); warp = np.stack([noise(P, mm * 2.2, seed + 40 + i) for i in range(3)], 1) * mm * .2
    def one(x): d, _ = tr.query(x, k=2, workers=1); return np.stack([d[:, 0], d[:, 1]], 1).astype(np.float32)
    d = chunks(one, P + warp); return (d[:, 1] - d[:, 0]) / mm
lob, lob2 = lobes(4.2, 5), lobes(1.7, 6); crease = np.exp(-(lob / .10) ** 2), np.exp(-(lob2 / .16) ** 2); puff = np.sqrt(np.clip(lob, 0, .9) / .9), np.sqrt(np.clip(lob2, 0, .8) / .8); log('lobes')
wr = np.abs(lic(flat(np.cross(Q, fibre) + bend * 2), .8, 4, 9, 8)); wrinkle = np.exp(-(wr / .16) ** 2) * sm(n12 + .5 * n6, .3, 1.4)
TB = np.load(f'{out}/tubes.npz')
def tube(kind):
    k = TB['K'] == kind; tr = cKDTree(TB['P'][k]); r = TB['R'][k]
    def one(x): d, i = tr.query(x, workers=1, distance_upper_bound=8); ok = np.isfinite(d); return np.where(ok, d - r[np.where(ok, i, 0)], 8).astype(np.float32)
    return chunks(one, P)
tA, tV, tM = tube(0), tube(1), tube(2)
# ---- where fat is seen: thick fat hides the muscle, thin fat shows as strokes drawn towards the tip
t = F['fat']; bank = 1.5 * np.exp(-(np.maximum(tM - .4, 0) / 5.5) ** 2) + .7 * np.exp(-(np.maximum(np.minimum(tA, tV), 0) / 2.2) ** 2); seen = t * .92 + bank + .32 * brush + .10 * brush2 + .20 * n6 + .16 * n3 + .55 * (puff[0] - .62) - .1; fat = sm(seen, .95, 1.9); veil = sm(seen, .05, 1.2) * (1 - fat)
onG = sm(great - np.minimum(F['vent'], at_), 2.2, -2.2) ; sv_ = np.minimum(F['svc'], F['pv']); onG = onG * sm(great - sv_, 1.6, -1.6); ofV = sm(sv_ - np.minimum(at_, F['vent']), 2.5, -2.5) * (1 - onG)
rootfat = sm(np.minimum(F['vent'], at_) + 1.4 * brush2 + 2.2 * n6 + 1.2 * n3, 15, 5) * onG * .9; fatA = np.maximum(fat * (1 - onG) * (1 - ofV), rootfat)
# ---- the small vessels
net = np.load(f'{out}/net.npz')
def vessels(p, r):
    tr = cKDTree(p); w = .11
    def one(x):
        d, i = tr.query(x, k=3, distance_upper_bound=2.2, workers=1); ok = np.isfinite(d); i = np.where(ok, i, 0); rad = r[i]; m = np.where(ok, np.clip((rad + w - d) / (2 * w) , 0, 1), 0); hgt = np.where(ok, np.sqrt(np.clip(1 - (d / (rad * 1.35 + .05)) ** 2, 0, 1)) * rad, 0); halo = np.where(ok, np.exp(-(d / (rad * 2.2 + .25)) ** 2) * np.minimum(rad / .3, 1), 0); big = np.where(ok, rad, 0)
        return np.stack([m.max(1), hgt.max(1), halo.max(1), (big * m).max(1)], 1).astype(np.float32)
    return chunks(one, P)
mA, mV = vessels(net['aP'], net['aR']), vessels(net['vP'], net['vR']); log('vessels')
off = 1 - np.maximum(onG, ofV)
# ---- colour, in linear light
lin = lambda *c: np.power(np.array(c, np.float32) / 255, 2.2)
col = lambda a: np.broadcast_to(a, (n, 3)).copy()
mix = lambda a, b, k: a + (b - a) * np.clip(k, 0, 1)[:, None]
right = sm(F['dL'] - F['dR'], -6, 8)
C = col(lin(142, 40, 34)); C = mix(C, lin(112, 26, 27), .5 + .32 * n24 + .16 * n12); C = mix(C, lin(120, 40, 48), right * .5 + .1 * n12); C = mix(C, lin(178, 74, 60), sm(str2 + .5 * str1, .3, 2.6) * .55); C = mix(C, lin(78, 14, 18), sm(-str1 - .4 * str2, .5, 2.6) * .5)
C *= np.exp(.05 * n2 + .07 * n3 + .08 * n6)[:, None]
milk = sm(.45 * brush + .30 * brush2 + .9 * n12 + .6 * n24 + .3 * n6, -.2, 2.8) * (1 - onA); C = mix(C, lin(172, 104, 104), milk * .30); C = mix(C, lin(206, 138, 122), veil * (.34 + .14 * n6))                                             # a thin milky film
RA = col(lin(112, 40, 46)); RA = mix(RA, lin(76, 24, 36), .5 + .35 * n12); RA = mix(RA, lin(158, 84, 80), sm(.5 * str1 + str2 + .8 * n6, .8, 2.8) * .45); C = mix(C, RA, onA * sm(F['la'] - F['ra'], -2, 2)); LA = mix(col(lin(152, 72, 66)), lin(196, 142, 128), sm(n6 + .6 * n12 + .4 * str1, -.4, 1.4) * .7); C = mix(C, LA, onA * sm(F['ra'] - F['la'], -2, 2))
Fa = col(lin(226, 142, 58)); Fa = mix(Fa, lin(240, 188, 104), sm(n6 + .5 * n12, -.2, 1.7) * .8); Fa = mix(Fa, lin(208, 92, 40), sm(n12 * .7 + n24 * .7 - .3 * n3, .1, 1.8) * .75); Fa = mix(Fa, lin(236, 196, 140), sm(fbm(P, 9, 151), .5, 1.9) * .55)
some = sm(n12 + .6 * n6, -.5, 1.3); Fa = mix(Fa, lin(142, 48, 28), (crease[0] * .62 + crease[1] * .20) * some); Fa = mix(Fa, lin(246, 208, 136), puff[1] * .16)
blush = sm(noise(P, 3.5, 91) + .7 * n12 + .35 * n1, .8, 2.3); Fa = mix(Fa, lin(170, 40, 32), blush * .6)
C = mix(C, Fa, fatA * (.93 + .05 * n3))
AO = col(lin(168, 74, 60)); along = flat(np.where((F['aorta'] < F['pulm'])[:, None], np.array([.1, 1, .15], np.float32), np.array([.5, .8, -.3], np.float32))); vv = lic(flat(along + bend * 1.2), .5, 16, 12, 18); vv2 = lic(flat(np.cross(Q, along) + bend * 1.5), .45, 9, 13)
nA, nB = fbm(P, 15, 131), fbm(P, 5, 141); AO = mix(AO, lin(212, 146, 116), sm(-nA - .4 * nB, .1, 1.6) * .75); AO = mix(AO, lin(120, 24, 26), sm(nA + .55 * nB + .16 * vv, .0, 1.3) * .88)
AO = mix(AO, lin(196, 116, 92), sm(vv2 + .5 * nB, .9, 2.8) * .3); AO = mix(AO, lin(128, 26, 24), sm(vv - .3 * vv2 + .5 * nB, 1.0, 2.6) * .5); AO *= np.exp(.05 * n2 + .05 * n3)[:, None]
C = mix(C, AO, onG * (1 - rootfat)); VE = mix(col(lin(134, 62, 72)), lin(176, 112, 112), sm(vv + n6, 0, 2.4) * .6); VE = mix(VE, lin(92, 34, 50), sm(n12, .2, 1.8) * .6); C = mix(C, VE, ofV * (1 - fatA))
hide = sm(n12 + .6 * n6 + .4 * fatA, .6, 2.2)   # here and there fat closes over them
cor, cov, main = sm(tA, .30, -.10) * off * (.82 - .5 * hide), sm(tV, .30, -.10) * off * (.80 - .5 * hide), sm(tM, .30, -.10) * off * (.94 - .35 * hide)
under = 1 - .85 * main; deep = under * (.72 + .22 * n6 + .12 * n3).clip(.2, 1) * off                                              # some run deeper and look paler
C = mix(C, lin(186, 80, 58), sm(np.minimum(tM, tA + .5), 1.8, 0) * off * .3); C = mix(C, lin(82, 28, 48), cov * (1 - main)); C = mix(C, lin(150, 34, 30), cor * (1 - main))
C = mix(C, lin(178, 48, 38), main); C = mix(C, lin(226, 122, 96), main * sm(tM, -.05, -.8) * (.45 + .15 * n3)); C = mix(C, lin(112, 18, 18), sm(tM, .35, .05) * sm(tM, -.35, .05) * off * .35)
C = mix(C, lin(150, 46, 36), mA[:, 2] * .28 * deep); C = mix(C, lin(96, 34, 48), mV[:, 2] * .30 * deep)
C = mix(C, lin(150, 28, 24), mA[:, 0] * deep * (.6 + .35 * fatA)); C = mix(C, lin(82, 20, 34), mV[:, 0] * deep * (.62 + .3 * fatA))
C = np.clip(C, .003, .9); log('colour')
# ---- height in millimetres
wet = sm(.7 * n12 + .6 * noise(P, 7, 160), -.5, 1.1); film = 1 - np.abs(noise(P, 2.0, 161) + .3 * noise(P, .9, 162)); film2 = 1 - np.abs(noise(P, 1.05, 163))
Ht = .10 * cor + .10 * cov + .16 * main + .42 * fatA + fatA * (.34 * puff[0] * some + .10 * puff[1] * some + .07 * n3 + .10 * n6) + (1 - fatA) * off * ((1 - .8 * onA) * (.004 * str1 + .010 * str2) + .055 * n3 + .06 * n6) + wet * (.030 * film + .026 * film2) * (.7 + .5 * fatA) + .012 * n2 + .006 * n1 - .035 * wrinkle + off * (.42 * mA[:, 1] + .46 * mV[:, 1]) * (.45 + .55 * deep) + onG * (.016 * vv + .012 * vv2 + .07 * n3 + .14 * n6 + .035 * film * sm(nB, -.6, 1.))
dry = sm(.7 * noise(P, 4.5, 170) + .5 * n12 + .35 * n2, -.6, 1.5); R = .16 + .30 * dry + .03 * n3 + .02 * n2 + .04 * onG; R = np.clip(R, .10, .62)   # wet here, nearly dry there
soak = np.clip(.5 + .5 * fatA + .15 * veil, 0, 1)                                                  # how far light travels: far in fat
def spread(a):
    """Fills the gaps between the pieces, so that no seam shows."""
    ch = 1 if a.ndim == 1 else a.shape[1]; o = np.zeros((size, size, ch), np.float32); o[hit] = a.reshape(n, ch); _, i = nd.distance_transform_edt(~hit, return_indices=True); return o[i[0], i[1]].squeeze()
np.save(f'{out}/height.npy', spread(Ht).astype(np.float32)); np.save(f'{out}/colour.npy', spread(C).astype(np.float16)); np.save(f'{out}/rough.npy', spread(np.stack([R, soak, fatA, np.maximum(onG, ofV)], 1)).astype(np.float16)); log('maps')
