"""python build.py parts out.npz : the beating heart, from BodyParts3D meshes."""
import sys, numpy as np, trimesh
from scipy import ndimage as nd
from field import *
d, out = sys.argv[1:3]
# ------------------------------------------------------------ solids
cav = {k: union(load(d, f'Cavity of {n}')) for k, n in dict(lv='left ventricle', rv='right ventricle', ra='right atrium', la='left atrium').items()}
cav0 = {k: v.copy() for k, v in cav.items()}
print({k: round(v.sum() * H ** 3 / 1000, 1) for k, v in cav.items()}, 'ml')
wall = union(load(d, 'Wall of ventricle')); wra = union(load(d, 'Wall of right atrium')); wla = union(load(d, 'Wall of left atrium')); pap = union(load(d, 'papillary'))
aorta = union(load(d, 'Ascending aorta', 'Arch of aorta', 'Brachiocephalic artery', 'Left common carotid', 'Left subclavian artery', skip=('Bronchial',)))
pulm = union(load(d, 'Pulmonary trunk', 'Left pulmonary artery', 'Right pulmonary artery')); svc = union(load(d, 'Superior vena cava')); ivc = union(load(d, 'Inferior vena cava'))
pvs = [union([m]) for m in load(d, 'pulmonary vein')]
heart = nd.binary_closing(np.any([wall, wra, wla, pap, *cav.values()], 0), iterations=2)
sh = signed(heart); X, Y, Z = grid()
near = lambda b, mm: nd.distance_transform_edt(~b) * H < mm
def hollow(v, t, mouths):
    """Leaves a wall of t and opens it where it meets the heart."""
    v = nd.binary_closing(v, iterations=2); s = signed(v); lumen = s < -t; both = signed(v | heart) < -t
    for c, r in mouths: lumen |= both & near(v, 2.4) & ball(c, r)
    return v, lumen
S = lambda x, y, z: np.array([x, y, z]) - C
aorta, la1 = hollow(aorta, 1.9, [(S(18, 1320, 18), 17)]); pulm, lp1 = hollow(pulm, 1.5, [(S(26, 1334, 45), 17)])
svc, ls1 = hollow(svc, 1.5, [(S(-15, 1354, 15), 15)]); ivc, li1 = hollow(ivc, 1.5, [(S(-15, 1267, 15), 17)])
veins, lv1 = np.zeros_like(wall), np.zeros_like(wall); la_full = nd.binary_closing(wla | cav['la'], iterations=2); mouths = []
for v in pvs:
    j = near(la_full, 1.8) & v
    if not j.any(): j = near(la_full, 5) & v
    if j.any(): mouths.append((np.array(nd.center_of_mass(j)) * H + LO, 9))
    veins |= v
print('vein mouths', len(mouths)); veins, lv1 = hollow(veins, 1.2, mouths)
# Carve through the thin atrial wall behind each mouth.
for lum, m, box in ((ls1, [(S(-15, 1352, 15), 11)], cav['ra']), (li1, [(S(-15, 1268, 15), 11)], cav['ra']), (lv1, [(c, 5.5) for c, _ in mouths], cav['la'])):
    for c, r in m: lum |= near(lum & ball(c, r + 3), 3.4) & near(box, 7) & ball(c, r) & (sh < -1.2)
# Atrial walls are drawn at least 1.5 mm thick; thinner ones would vanish at this size.
open_ = ls1 | li1 | lv1; pump = wall | cav['lv'] | cav['rv']
cav['ra'] &= ~near(lv1, 2.9) # the right lung veins run behind the right atrium, not through it
cav['la'] &= ~near(cav['ra'], 1.7)
for k, w in (('ra', wra), ('la', wla)):
    own = signed(nd.binary_closing(w | cav0[k] | pump | near(open_, 2), iterations=2)); cav[k] &= own < -1.5
rooms = {k: soft(v, 1.3) for k, v in cav.items()}; pipes = {k: soft(v) for k, v in dict(aorta=la1, pulm=lp1, svc=ls1, ivc=li1, veins=lv1).items()}
lumen = np.any([*cav.values(), la1, lp1, ls1, li1, lv1], 0) & ~pap
void = np.minimum.reduce([*rooms.values(), *pipes.values()])
# Cut ends, so that the vessels are open tubes: each is a half-space, positive on the side that goes.
cut = lambda p, n: ((X + C[0] - p[0]) * n[0] + (Y + C[1] - p[1]) * n[1] + (Z + C[2] - p[2]) * n[2]) / np.linalg.norm(n)
fa = np.maximum(soft(aorta), np.minimum(cut((0, 1364, 0), (0, -1, 0)), -(Z + 14 + C[2])))
fa = np.maximum(fa, cut((0, 1403, 0), (0, 1, 0))); fa = np.maximum(fa, np.minimum(cut((3, 1398, 10), (-.72, .69, 0)), 13 - C[0] - X))
fp = np.maximum.reduce([soft(pulm), cut((60, 0, 0), (1, 0, 0)), cut((-43, 0, 0), (-1, 0, 0))]); fs_ = np.maximum(soft(svc), cut((0, 1384, 0), (0, 1, 0))); fi = np.maximum(soft(ivc), cut((0, 1247, 0), (0, -1, 0)))
fv = np.maximum.reduce([soft(veins), cut((70, 0, 0), (1, 0, 0)), cut((-32, 0, 0), (-1, 0, 0)), cut((0, 0, -39), (0, 0, -1)), cut((0, 1346, 0), (0, 1, 0))])
sp = soft(pap, .8); minus = lambda f, *g: np.maximum.reduce([f, *[-x for x in g]])
fvent = np.minimum(minus(soft(nd.binary_closing(wall, iterations=1), 1.7), void), minus(sp, np.minimum(pipes['aorta'], pipes['pulm'])))
fra = minus(soft(nd.binary_closing(wra | cav0['ra'], iterations=2)), void, fvent, soft(cav['rv'] | cav['lv'])); fla = minus(soft(nd.binary_closing(wla | cav0['la'], iterations=2)), void, fvent, fra, soft(cav['rv'] | cav['lv']))
faorta = minus(fa, void, fvent, fra, fla); fpulm = minus(fp, void, fvent, fra, fla, faorta); fcava = minus(np.minimum(fs_, fi), void, fvent, fra, faorta); fveins = minus(fv, void, fvent, fla, fra, fpulm, faorta)
vent = fvent < 0
M = {k: surface(f, n, k) for k, f, n in (('vent', fvent, 46000), ('ra', fra, 15000), ('la', fla, 17000), ('aorta', faorta, 11000), ('pulm', fpulm, 11000), ('cava', fcava, 7000), ('veins', fveins, 10000))}
slu = signed(lumen)
# ------------------------------------------------------------ small parts, as they come
def join(ms, faces=None):
    m = trimesh.util.concatenate(ms)
    if faces and len(m.faces) > faces:
        import fast_simplification as fs; v, t = fs.simplify(m.vertices.astype(np.float32), m.faces.astype(np.int32), target_reduction=1 - faces / len(m.faces), agg=3); m = trimesh.Trimesh(v, t)
    return m
M['arteries'] = join(load(d, 'coronary artery', 'interventricular artery', skip=('Septal', 'septal', 'Coronary sinus')), 13000)
M['cveins'] = join(load(d, 'Anterior interventricular vein', 'Coronary sinus', 'Posterior vein of left ventricle'), 6500)
valve = dict(mitral=load(d, 'leaflet of mitral'), tricuspid=load(d, 'leaflet of tricuspid'), aortic=load(d, 'cusp of aortic'), pulmonary=load(d, 'cusp of pulmonary'))
# ------------------------------------------------------------ how the ventricles squeeze
def centre(b): return np.array(nd.center_of_mass(b)) * H + LO
lvp = np.argwhere(cav['lv']) * H + LO + H / 2; lvc = lvp.mean(0)
ann = {k: np.concatenate([m.vertices for m in v]) for k, v in valve.items()}
mit = np.argwhere(near(cav['la'], 1.6) & near(cav['lv'], 1.6)) * H + LO; tri = np.argwhere(near(cav['ra'], 1.6) & near(cav['rv'], 1.6)) * H + LO
mc, tc = mit.mean(0), tri.mean(0); print('mitral centre', mc.round(1), 'tricuspid', tc.round(1), len(mit), len(tri))
axis = lvc - mc; axis /= np.linalg.norm(axis); far = lvp[np.argmax((lvp - mc) @ axis)]; axis = (far - mc) / np.linalg.norm(far - mc)
apex = mc + axis * (((np.argwhere(wall) * H + LO - mc) @ axis).max()); up = -axis; L = np.linalg.norm(mc - apex); print('apex', apex.round(1), 'length', round(L, 1))
e1 = np.cross(up, [0, 0, 1.]); e1 /= np.linalg.norm(e1); e2 = np.cross(up, e1)
nh, na, nr = 60, 96, 170; hs = np.linspace(0, L, nh); th = np.arange(na) / na * 2 * np.pi - np.pi; rs = np.arange(nr) * .6
HH, TT, RR = np.meshgrid(hs, th, rs, indexing='ij'); P = apex + up * HH[..., None] + (e1 * np.cos(TT)[..., None] + e2 * np.sin(TT)[..., None]) * RR[..., None]
s = lambda b: at(b.astype(np.float32), P.reshape(-1, 3)).reshape(P.shape[:3]) > .5
lv, rv, tis = s(cav['lv'] | (pap & near(cav['lv'], 2))), s(cav['rv'] | (pap & near(cav['rv'], 2))), s(vent)
last = lambda b: np.where(b.any(2), (nr - 1 - np.argmax(b[:, :, ::-1], 2)) * .6, 0.)
Re = last(lv); past = rs[None, None] > Re[..., None]
R1 = last(rv & past); hasrv = R1 > 0
first = np.where((rv & past).any(2), np.argmax(rv & past, 2) * .6, 0); R2 = np.maximum(last(tis), Re + 2)
Ro = np.where(hasrv, first, R2)
blur = lambda f, w=None: (nd.gaussian_filter(f, (1.6, 2.2), mode=('nearest', 'wrap')))
gap = np.where(hasrv, R1 - Ro, 0); Re, Ro, gap, R2 = blur(Re), blur(Ro), blur(gap), blur(R2); Ro = np.maximum(Ro, Re + 1.5); free = np.maximum(R2 - Ro - gap, .5)
short = 13.5
def lengthwise(h):
    """Displacement along the axis: the tip stays, the valve plane comes down, the atria stretch."""
    u = np.clip(h / L, 0, 1); below = -short * u * u * (3 - 2 * u) * .35 - short * u * .65; v = np.clip((h - L) / 62, 0, 1); return np.where(h < L, below, -short * (1 - v * v * (3 - 2 * v)))
def squeeze(p, kl, kr):
    q = p - apex; h = q @ up; a, b = q @ e1, q @ e2; r = np.hypot(a, b) + 1e-6; t = np.arctan2(b, a)
    c = np.array([np.clip(h / L * (nh - 1), 0, nh - 1), (t + np.pi) / (2 * np.pi) * na]); g = lambda f: nd.map_coordinates(f, c, order=1, mode='grid-wrap') if False else nd.map_coordinates(np.concatenate([f, f[:, :1]], 1), c, order=1, mode='nearest')
    re, ro, gp, r2 = g(Re), g(Ro), g(gap), g(Ro + gap + free); lam = 1 - short / L
    re2 = re * kl; o = lambda x: np.sqrt(np.maximum(re2 ** 2 + (np.maximum(x, re) ** 2 - re ** 2) / lam, 1e-6)); ro2 = o(ro)
    new = np.where(r < re, r * kl, o(r)); rv0 = ro2 + np.clip(r - ro, 0, gp) * kr; ri, ri2 = ro + gp, ro2 + gp * kr
    fw = np.sqrt(np.maximum(ri2 ** 2 + (np.maximum(r, ri) ** 2 - ri ** 2) / lam, 1e-6)); new = np.where((r > ro) & (gp > .8), np.where(r < ri, rv0, fw), new)
    edge = np.sqrt(np.maximum(ri2 ** 2 + (r2 ** 2 - ri ** 2) / lam, 1e-6)); edge = np.where(gp > .8, edge, o(r2)); new = np.where(r > r2, r + (edge - r2) * np.exp(-(r - r2) / 14), new)
    # No sideways squeeze right at the tip or above the valve plane.
    w = np.clip((L * 1.16 - h) / (L * .42), 0, 1); w = w * w * (3 - 2 * w); w0 = np.clip(h / 9, 0, 1); w *= .35 + .65 * w0 * w0 * (3 - 2 * w0); dr = (new - r) * w
    return up * lengthwise(h)[:, None] + (e1 * (a / r)[:, None] + e2 * (b / r)[:, None]) * dr[:, None]
def moved(b, kl, kr):
    m = SURF[b]; v = m.vertices + squeeze(m.vertices, kl, kr); return trimesh.Trimesh(v, m.faces, process=False).volume / 1000
SURF = {k: load(d, f'Cavity of {n}')[0] for k, n in dict(lv='left ventricle', rv='right ventricle').items()}
V0 = {k: SURF[k].volume / 1000 for k in SURF}
def solve(which, target, other):
    a, b = .1, .98
    for _ in range(24): m = (a + b) / 2; v = moved(which, m, other) if which == 'lv' else moved(which, other, m); a, b = (a, m) if v > target else (m, b)
    return m
SV = 60.; kl = solve('lv', V0['lv'] - SV, .5); kr = solve('rv', V0['rv'] - SV, kl); print('stroke', SV, 'kl', round(kl, 3), 'kr', round(kr, 3), {k: (round(V0[k], 1), round(moved(k, kl, kr), 1)) for k in SURF})
# ------------------------------------------------------------ how the atria squeeze
AT = {k: signed(nd.binary_closing(cav[k] | w, iterations=2)) for k, w in (('ra', wra), ('la', wla))}; AC = dict(ra=centre(cav['ra']) * .55 + tc * .45, la=centre(cav['la']) * .55 + mc * .45)
def kick(p, only=None):
    dist = np.stack([at(AT[k], p) for k in ('ra', 'la')]); w = np.exp(-(np.maximum(dist, 0) / 4.5) ** 2)
    if only: w[:] = 0; w[('ra', 'la').index(only)] = np.exp(-(np.maximum(dist[('ra', 'la').index(only)], 0) / 4.5) ** 2)
    tot = np.maximum(w.sum(0), 1); out = 0
    for i, k in enumerate(('ra', 'la')): out = out - .13 * (p - AC[k]) * (w[i] / tot)[:, None]
    low = np.clip(((p - apex) @ up - L * .93) / 9, 0, 1); return out * low[:, None]
for k, n in dict(ra='right atrium', la='left atrium').items():
    m = load(d, f'Cavity of {n}')[0]; print(k, round(m.volume / 1000, 1), '→ kick', round(trimesh.Trimesh(m.vertices + kick(m.vertices), m.faces, process=False).volume / 1000, 1), '→ ventricles squeezed', round(trimesh.Trimesh(m.vertices + squeeze(m.vertices, kl, kr), m.faces, process=False).volume / 1000, 1))
np.savez_compressed('field.npz', slu=slu)
import pickle; pickle.dump(dict(M={k: (m.vertices, m.faces) for k, m in M.items()}, valve={k: [(m.vertices, m.faces, m.metadata['name']) for m in v] for k, v in valve.items()}, mc=mc, tc=tc, apex=apex, up=up, e1=e1, e2=e2, L=L, kl=kl, kr=kr, V0=V0, SV=SV, mit=mit, tri=tri, Re=Re, Ro=Ro, gap=gap, free=free, AC=AC), open('stage1.pkl', 'wb'))
for k, m in M.items(): m.export(f'stage/{k}.stl'); trimesh.Trimesh(m.vertices + squeeze(m.vertices, kl, kr), m.faces, process=False).export(f'stage/{k}_es.stl')
for k, v in valve.items(): m = trimesh.util.concatenate(v); m.export(f'stage/{k}.stl'); trimesh.Trimesh(m.vertices + squeeze(m.vertices, kl, kr), m.faces, process=False).export(f'stage/{k}_es.stl')
np.savez_compressed('voxels.npz', slu=slu, **{k: np.packbits(v) for k, v in cav.items()}, wall=np.packbits(wall), pap=np.packbits(pap), lumen=np.packbits(lumen), shape=N)
