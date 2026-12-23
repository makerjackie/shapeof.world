"""Builds the 66 Ma Earth of last-day from the PALEOMAP elevation grid (Scotese & Wright 2018, CC BY 4.0).

  python build-paleo.py <grid.nc> <out-dir> [preview]

Writes color.png + height.png (drawn, 4096 x 2048) and tsunami.bin (first arrival in minutes, 360 x 180
half floats, north first, longitude -180 first), found with the shortest path at sqrt(g * depth).
Coast detail finer than the source grid is noise, not data.
"""
import sys
import numpy as np
from netCDF4 import Dataset
from scipy.ndimage import map_coordinates, gaussian_filter, distance_transform_edt
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import dijkstra
from PIL import Image
src, out = sys.argv[1], sys.argv[2]
d = Dataset(src); names = list(d.variables)
zn = [n for n in names if d.variables[n].ndim == 2][0]
z = np.array(d.variables[zn][:], float); lat = np.array(d.variables[[n for n in names if n.startswith('lat')][0]][:])
if lat[0] < lat[-1]: z = z[::-1]
# The Yucatan was a drowned limestone shelf, 100-200 m deep where the rock fell (Gulick 2008, in Range 2022); the grid has it dry.
gy, gx = np.meshgrid(np.linspace(90, -90, z.shape[0]), np.linspace(-180, 180, z.shape[1]), indexing='ij')
near = np.hypot(gy - 24.6, (gx + 72.2) * .9); shelf = near < 5.2; z[shelf] = np.minimum(z[shelf], -140 + 90 * (near[shelf] > 4.4))
# North-west of it the sea floor fell away: 1 km deep 50 km out, 3 km deep 150 km out (Range 2022).
ry, rx = gy - 25.39, (gx + 71.08) * .903; rd = np.hypot(ry, rx); slope = (ry * .8 - rx * .6 > 0) & (rd < 4.6)
z[slope] = np.minimum(z[slope], -np.interp(rd[slope], [0, .45, 1.35], [150, 1000, 3000]))
print(zn, z.shape, z.min(), z.max())
gh, gw = z.shape
def sample(grid, la, lo, order=1):
    r = (90 - la) / 180 * (gh - 1); c = ((lo + 180) % 360) / 360 * (gw - 1)
    return map_coordinates(grid, [r, c], order=order, mode='nearest')
rng = np.random.default_rng(66)
lat3 = rng.random((64, 64, 64))
def noise(p, f):
    q = [(a * f + 7.3) for a in p]
    q = [np.floor(a) + (lambda t: t * t * (3 - 2 * t))(a - np.floor(a)) for a in q]
    return map_coordinates(lat3, q, order=1, mode='grid-wrap') - .5
def fbm(p, f, n, ridge=False):
    s = 0; a = 1; t = 0
    for i in range(n):
        v = noise(p, f)
        s = s + a * ((.5 - 2 * np.abs(v)) if ridge else v * 2); t += a; a *= .55; f *= 2.03
    return s / t
W, H = 4096, 2048
lo, la = np.meshgrid((np.arange(W) + .5) / W * 360 - 180, 90 - (np.arange(H) + .5) / H * 180)
c = np.cos(np.radians(la)); P = [c * np.cos(np.radians(lo)), c * np.sin(np.radians(lo)), np.sin(np.radians(la))]
warp = 1.1 if gh < 400 else .35
la2 = np.clip(la + warp * fbm(P, 22, 4), -90, 90); lo2 = lo + warp * fbm(P, 23.7, 4) / np.maximum(c, .15)
e = sample(gaussian_filter(z, .5, mode=('nearest', 'wrap')) if gh < 400 else z, la2, lo2)
rough = np.clip((np.abs(e) - 0) / 1500, .06, 1)
e = e + rough * 520 * fbm(P, 34, 6, True) * (e > -300) + 70 * fbm(P, 60, 5) * np.exp(-(e / 250) ** 2)
land = 1 / (1 + np.exp(-e / 9))
def mix(a, b, t): return a * (1 - t[..., None]) + np.array(b) * t[..., None]
def ss(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
n1, n2, n3 = fbm(P, 5, 5), fbm(P, 14, 5), fbm(P, 70, 4)
# Land: forest from pole to pole (no ice sheets, no grass), dry belts in the subtropics.
inland = distance_transform_edt(sample(z, la, lo) > 0) / 11.4 * 111
dry = np.exp(-((np.abs(la) - 24) / 9.5) ** 2) * ss(-.35, .5, n1 + .25 * n2 + .45 * ss(200, 1500, inland) - .1)
col = np.zeros((H, W, 3)) + np.array([.050, .098, .034])
col = mix(col, [.078, .125, .045], ss(-.3, .4, n2)); col = mix(col, [.105, .118, .060], ss(48, 72, np.abs(la) + 8 * n1))
col = mix(col, [.36, .235, .125], np.clip(dry * 1.25, 0, 1)); col = mix(col, [.21, .165, .10], ss(700, 2200, e + 500 * n2) * .85)
col = mix(col, [.36, .33, .30], ss(2600, 4300, e + 700 * n2)); col = mix(col, [.17, .14, .085], np.exp(-(e / 45) ** 2) * .5)
col *= (1 + .34 * n3 + .22 * n2)[..., None]
sea = np.zeros((H, W, 3)) + np.array([.0065, .024, .062])
dep = -e + 60 * n2
sea = mix(sea, [.010, .046, .092], ss(4600, 1600, dep)); sea = mix(sea, [.018, .125, .165], ss(900, 60, dep) * .85)
warm = np.exp(-(la / 38) ** 4); sea = mix(sea, [.075, .30, .31], ss(170, 0, dep) * warm * .8); sea = mix(sea, [.30, .42, .33], ss(28, 0, dep) * warm * .5)
img = mix(sea, [0, 0, 0], land) + col * land[..., None]
srgb = np.where(img <= .0031308, img * 12.92, 1.055 * np.clip(img, 0, None) ** (1 / 2.4) - .055)
Image.fromarray((np.clip(srgb, 0, 1) * 255).astype('uint8')).save(f'{out}/color.png')
# 0..127 sea floor to coast, 128..255 coast to 6 km, square root so low ground keeps its steps
h = np.where(e < 0, 127 - 127 * np.sqrt(np.clip(-e / 6000, 0, 1)), 128 + 127 * np.sqrt(np.clip(e / 6000, 0, 1)))
Image.fromarray(h.astype('uint8')).save(f'{out}/height.png')

# --- tsunami: first arrival from the crater
IM = (25.39, -71.08); N, M = 540, 1080
la1 = 90 - (np.arange(N) + .5) / N * 180; lo1 = (np.arange(M) + .5) / M * 360 - 180
LO, LA = np.meshgrid(lo1, la1); E = sample(z, LA, LO); wet = E < 0
dist = np.degrees(np.arccos(np.clip(np.sin(np.radians(LA)) * np.sin(np.radians(IM[0])) + np.cos(np.radians(LA)) * np.cos(np.radians(IM[0])) * np.cos(np.radians(LO - IM[1])), -1, 1)))
wet |= dist < 2
# in and round the Gulf the wave itself stands over 100 m high (Range 2022) and is that much faster in the shallows
speed = np.sqrt(9.81 * (np.maximum(-E, 25) + 110 * (dist < 14))); speed[dist < 2] = 366 # 220 km in the first 10 minutes (Range et al. 2022)
idx = np.arange(N * M).reshape(N, M); I, J, V = [], [], []; R = 6371e3
for dy, dx in [(0,1),(1,0),(1,1),(1,-1),(1,2),(1,-2),(2,1),(2,-1),(1,3),(1,-3),(3,1),(3,-1)]:
    r0 = np.arange(N - dy); a = idx[r0]; b = np.roll(idx, -dx, axis=1)[r0 + dy]
    ok = wet.ravel()[a] & wet.ravel()[b]
    if max(abs(dy), abs(dx)) > 1:
        for s in (.34, .67):
            mid = np.roll(wet, -int(round(dx * s)), axis=1)[np.minimum(r0 + int(round(dy * s)), N - 1)]; ok &= mid
    cm = np.cos(np.radians((la1[r0] + la1[r0 + dy]) / 2))[:, None]
    L = R * np.radians(180 / N) * np.sqrt(dy ** 2 + (dx * cm) ** 2) * np.ones(a.shape)
    t = L * .5 * (1 / speed.ravel()[a] + 1 / speed.ravel()[b])
    I.append(a[ok]); J.append(b[ok]); V.append(t[ok])
G = coo_matrix((np.concatenate(V), (np.concatenate(I), np.concatenate(J))), shape=(N * M, N * M)).tocsr()
start = idx[int((90 - IM[0]) / 180 * N), int((IM[1] + 180) / 360 * M)]
T = dijkstra(G, directed=False, indices=start).reshape(N, M) / 60
reach = np.isfinite(T); near = distance_transform_edt(~reach, return_distances=False, return_indices=True); F = T[tuple(near)]
small = F.reshape(180, 3, 360, 3).mean(axis=(1, 3)); small.astype('<f2').tofile(f'{out}/tsunami.bin')
PL = {'tanis': (51.91, -78.61), 'gulf': (36.13, -77.08), 'europe': (35.2, .07), 'india': (-23.6, 57.6)}
for k, (a, b) in PL.items():
    d2 = np.hypot(LA - a, (LO - b) * np.cos(np.radians(a))); near = (d2 < 6) & reach
    i = np.argmin(np.where(near, d2, 99)) if near.any() else None
    print(k, 'elev', round(float(sample(z, np.array([a]), np.array([b]))[0])), 'dist deg', round(float(dist[int((90 - a) / 180 * N), int((b + 180) / 360 * M)]), 1), 'sea at deg', None if i is None else round(float(d2.ravel()[i]), 1), LA.ravel()[i], LO.ravel()[i], 'tsunami min', None if i is None else round(float(T.ravel()[i])))
print('impact elev', sample(z, np.array([IM[0]]), np.array([IM[1]])), 'reached', reach.sum() / wet.sum(), 'p50/p90 h', np.percentile(T[reach], [50, 90, 99]) / 60)
if len(sys.argv) > 3:
    im = Image.open(f'{out}/color.png').resize((1600, 800)); im.save(f'{out}/preview.png')
    k = np.where(wet, (F / 60) % 4 / 4, 0); Image.fromarray((k * 255).astype('uint8')).resize((1600, 800)).save(f'{out}/t.png')
