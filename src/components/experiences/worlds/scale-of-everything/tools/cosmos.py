"""From our neighbour galaxies to the edge of what can be seen. Places of the named galaxies are real (McConnachie 2012 and NED); the web is computed, its places are made up."""
import numpy as np, sys, tifffile
from PIL import Image
from scipy.ndimage import gaussian_filter as G, map_coordinates, affine_transform
import frame
N = 2048; MPC = 3.0857e22; rng = np.random.default_rng(9)
def show(I): I = np.maximum(I, 0); L = I.max(-1, keepdims=True); s = 1 - np.exp(-L * 1.2); I = I / np.maximum(L, 1e-6) * s; I = I + s ** 3 * .3 * (1 - I); return np.where(I < .0031308, I * 12.92, 1.055 * np.maximum(I, 1e-6) ** (1 / 2.4) - .055)
def save(I, name): tifffile.imwrite(f'p/{name}.tif', (np.clip(show(I), 0, 1) * 65535).astype(np.uint16), compression='zlib'); print(name, I.mean(), flush=True)
def linear(a): return np.where(a < .04045, a / 12.92, ((a + .055) / 1.055) ** 2.4)
def unshow(a): return -np.log(1 - np.clip(linear(a), 0, .985)) / 1.2
SP = unshow(tifffile.imread('p/galaxy-2.2e+21.tif').astype(np.float32) / 65535)   # our own galaxy, as a pattern for others
c = frame.GC * 8.178e-3 * MPC; S0 = 2.2e21; cx, cy = N / 2 + c[0] / S0 * N, N / 2 - c[1] / S0 * N; HALF = 18e-3 * MPC / S0 * N
def stamp(I, size, x, y, d, incl, pa, kind, gain=1., flip=1):
    """One galaxy: x, y and diameter in metres; seen at an angle."""
    px = size / N; u0, v0 = N / 2 + x / px, N / 2 - y / px; R = d / 2 / px
    if R < .9: iu, iv = int(round(u0)), int(round(v0)); return I[iv, iu].__iadd__(np.array([1., .86, .66]) * min(2., .5 + R * 1.2)) if 0 <= iu < N and 0 <= iv < N else None
    h = int(R * 2.1) + 3; a, b = max(0, int(v0) - h), min(N, int(v0) + h); e, f = max(0, int(u0) - h), min(N, int(u0) + h)
    if a >= b or e >= f: return
    V, U = np.mgrid[a:b, e:f]; dx, dy = (U - u0) / R, -(V - v0) / R; t = np.radians(pa); p, q = dx * np.cos(t) + dy * np.sin(t), (-dx * np.sin(t) + dy * np.cos(t)); ci = max(np.cos(np.radians(incl)), .13); w = q / ci
    if kind == 'S':
        r = np.hypot(p, w); arms = np.stack([map_coordinates(SPB[lev][..., k], [(cy + w * flip * HALF * .93) / 2 ** lev, (cx + p * HALF * .93) / 2 ** lev], order=1, mode='constant') for k in range(3)], -1); bulge = np.exp(-(np.hypot(p, q * 1.35) / .11) ** .9)[..., None] * np.array([1., .80, .52]) * 1.3; lane = 1 - .55 * np.exp(-((q - ci * .10) / (ci * .22 + .02)) ** 2)[..., None] * (incl > 62) * np.clip(1.4 - r, 0, 1)[..., None]; I[a:b, e:f] += (arms * (1 + .5 * (1 - ci)) + bulge) * lane * gain
    elif kind == 'E': r = np.hypot(p, q / ci if ci > .5 else q / .6); I[a:b, e:f] += (np.exp(-(r / .075) ** .62) * 2.6)[..., None] * np.array([1., .80, .54]) * gain
    else: r = np.hypot(p, q / max(ci, .5)); n = G(rng.standard_normal(r.shape), max(R * .10, .7)); n = n / (n.std() + 1e-6); I[a:b, e:f] += (np.exp(-(r / .42) ** 1.5) * np.clip(.6 + .35 * n, .18, 3))[..., None] * np.array([.55, .72, 1.]) * gain * .8 + (np.exp(-(r / .55) ** 2) * np.clip(n - 1.7, 0, 2))[..., None] * np.array([1., .25, .42]) * gain
# name, ra, dec, distance Mpc, diameter kpc, tilt, angle in our picture's own terms (from north through east), kind
GAL = [('LMC', 80.89, -69.76, .0499, 9.9, 34, 170, 'I'), ('SMC', 13.19, -72.83, .0617, 5.8, 55, 45, 'I'), ('M31', 10.685, 41.269, .776, 46, 77, 38, 'S'), ('M33', 23.462, 30.660, .859, 18.5, 54, 23, 'S'), ('M32', 10.674, 40.866, .785, 2.0, 30, 170, 'E'), ('M110', 10.092, 41.685, .81, 5., 55, 170, 'E'), ('NGC6822', 296.24, -14.80, .459, 2.6, 40, 10, 'I'), ('IC10', 5.07, 59.30, .794, 2.0, 40, 130, 'I'), ('IC1613', 16.20, 2.12, .755, 3.6, 30, 50, 'I'), ('WLM', .49, -15.46, .933, 3.2, 70, 4, 'I'), ('NGC185', 9.74, 48.34, .617, 2.4, 30, 40, 'E'), ('NGC147', 8.30, 48.51, .676, 2.6, 50, 30, 'E'), ('NGC3109', 150.78, -26.16, 1.30, 7., 80, 93, 'I'), ('SexA', 152.75, -4.69, 1.43, 2.4, 20, 0, 'I'), ('SexB', 150., 5.33, 1.43, 2.2, 40, 110, 'I'), ('Leo A', 149.86, 30.75, .80, 1.2, 50, 104, 'I'), ('NGC55', 3.72, -39.2, 1.93, 18, 81, 108, 'S'), ('NGC300', 13.72, -37.68, 1.86, 12, 42, 111, 'S'), ('IC342', 56.70, 68.10, 3.3, 20, 25, 40, 'S'), ('Maffei1', 39.15, 59.65, 2.85, 14, 30, 90, 'E'), ('Maffei2', 40.48, 59.60, 2.8, 12, 60, 26, 'S'), ('M81', 148.888, 69.065, 3.63, 27, 58, 157, 'S'), ('M82', 148.968, 69.680, 3.53, 12, 80, 65, 'I'), ('NGC2403', 114.21, 65.60, 3.22, 19, 56, 126, 'S'), ('NGC253', 11.888, -25.288, 3.50, 28, 78, 52, 'S'), ('NGC247', 11.785, -20.76, 3.65, 21, 74, 174, 'S'), ('CenA', 201.365, -43.019, 3.8, 30, 40, 35, 'E'), ('M83', 204.254, -29.866, 4.9, 18, 24, 44, 'S'), ('NGC4945', 196.36, -49.47, 3.6, 21, 78, 43, 'S'), ('Circinus', 213.29, -65.34, 4.2, 12, 65, 40, 'S'), ('M94', 192.72, 41.12, 4.4, 14, 38, 105, 'S'), ('NGC4449', 187.05, 44.09, 4.0, 6, 50, 45, 'I'), ('NGC4244', 184.37, 37.81, 4.4, 21, 84, 48, 'S'), ('M64', 194.18, 21.68, 5.3, 16, 60, 115, 'S'), ('M101', 210.80, 54.35, 6.65, 52, 18, 39, 'S'), ('M51', 202.47, 47.20, 8.4, 28, 22, 163, 'S'), ('M63', 198.96, 42.03, 8.6, 32, 56, 105, 'S'), ('M106', 184.74, 47.30, 7.4, 40, 68, 150, 'S'), ('NGC6946', 308.72, 60.15, 7.0, 24, 33, 60, 'S'), ('NGC891', 35.64, 42.35, 9.1, 36, 84, 22, 'S'), ('M96', 161.69, 11.82, 10.6, 24, 46, 168, 'S'), ('M66', 170.06, 12.99, 9.6, 26, 60, 173, 'S'), ('M74', 24.17, 15.78, 9.5, 29, 8, 25, 'S'), ('M104', 190.00, -11.62, 9.5, 24, 84, 90, 'S'), ('M77', 40.67, -.01, 11., 27, 40, 70, 'S'), ('NGC1291', 49.33, -41.11, 9., 27, 30, 90, 'S'), ('M87', 187.71, 12.39, 16.4, 40, 20, 150, 'E'), ('M49', 187.44, 8.00, 16.7, 46, 25, 155, 'E'), ('M86', 186.55, 12.95, 16.8, 40, 40, 130, 'E'), ('M100', 185.73, 15.82, 16.4, 33, 30, 30, 'S'), ('NGC1365', 53.40, -36.14, 18., 60, 46, 32, 'S'), ('NGC1399', 54.62, -35.45, 20., 38, 15, 90, 'E'), ('NGC4565', 189.09, 25.99, 11.9, 50, 86, 136, 'S'), ('NGC2903', 143.04, 21.50, 9.2, 32, 60, 17, 'S'), ('NGC7331', 339.27, 34.42, 14.2, 43, 75, 171, 'S'), ('NGC3628', 170.07, 13.59, 10., 36, 86, 104, 'S'), ('NGC628b', 27., 5.9, 11, 14, 40, 10, 'I')]
SPB = [SP]
for _ in range(9): q = SPB[-1]; h = q.shape[0] // 2; SPB.append(q[:2 * h, :2 * h].reshape(h, 2, h, 2, 3).mean((1, 3)))
def paint(rho, hot): v = np.log1p(rho * 1.6); v = np.clip(v - .42, 0, None); t = np.clip(hot * 1.15, 0, 1)[..., None]; col = (1 - t) * np.array([.16, .13, .46]) + t * np.array([1.0, .56, .24]); return v[..., None] ** 1.55 * col * .52 + np.clip(v - 2.1, 0, 3)[..., None] ** 1.3 * np.array([1., .80, .55]) * .8 + np.array([.0035, .003, .010])
def specks(rho, hot, size, dens):
    """A galaxy is a grain of light; they gather where the web is thick."""
    I = np.zeros((N, N, 3), np.float32); w = np.clip(rho, 0, 60) ** .9; w = w / w.sum(); n = int(dens); f = rng.choice(N * N, n, p=(w / w.sum()).ravel().astype(np.float64) / (w / w.sum()).ravel().astype(np.float64).sum()); L = np.clip(rng.pareto(1.3, n) * .5 + .12, 0, 7); col = np.where(rng.random(n)[:, None] < .55, np.array([1., .78, .52]), np.array([.62, .76, 1.])); np.add.at(I, (f // N, f % N), col * L[:, None]); return G(I, (.6, .6, 0)) * 1.5 + G(I, (1.9, 1.9, 0)) * 1.2
def group(size, bg, dwarfs=0):
    I = bg.copy()
    if size < 4e22: k = S0 / size; m = affine_transform(np.pad(SP, ((2, 2), (2, 2), (0, 0)))[..., 0], [1 / k, 1 / k], [N / 2 * (1 - 1 / k) + 2] * 2, order=1) if False else None
    lev = int(np.clip(np.log2(size / S0), 0, 6)); Q = SPB[lev]; h = Q.shape[0]; k = size / S0; a = (np.arange(N) + .5 - N / 2) * k / 2 ** lev + h / 2 - .5; I += np.stack([map_coordinates(Q[..., c], np.meshgrid(a, a, indexing='ij'), order=1, mode='constant') for c in range(3)], -1)
    for n, ra, de, d, kpc, inc, pa, kind in GAL:
        p = frame.look(ra, de, d * MPC); w = frame.look(ra, de) ; e = np.array([-np.sin(np.radians(ra)), np.cos(np.radians(ra)), 0]) @ frame.VIEW.T; nn = np.cross(w, e); ax = nn * np.cos(np.radians(pa)) + e * np.sin(np.radians(pa)); ang = np.degrees(np.arctan2(ax[1], ax[0]))
        global lev_; stamp_(I, size, p[0], p[1], kpc * 1e-3 * MPC, inc, ang, kind)
    return I
def stamp_(I, size, x, y, d, incl, ang, kind):
    global lev; R = d / 2 / (size / N); big = min(max((15. if kind == 'S' else 7.) / max(R, .1), 1), 40); lev = int(np.clip(np.log2(max(HALF / max(R * big, .5), 1)), 0, 8)); globals()['lev'] = lev; stamp(I, size, x, y, d * big, incl, ang, kind, 1.05 if kind == 'S' else 1.)
def deep_field(size, n, seed):
    r = np.random.default_rng(seed); I = np.zeros((N, N, 3), np.float32); L = np.clip(r.pareto(1.5, n) * .12 + .02, 0, 1.6); col = np.where(r.random(n)[:, None] < .6, np.array([1., .72, .48]), np.array([.6, .75, 1.])); np.add.at(I, (r.integers(0, N, n), r.integers(0, N, n)), col * L[:, None]); I = G(I, (.62, .62, 0)) * 2.2
    for _ in range(620): x, y, a, t = *r.integers(12, N - 12, 2), min(r.uniform(1.2, 3.2) * r.uniform(.6, 1) ** -2.2, 5.6), r.uniform(0, 3.14); V, U0 = np.mgrid[-21:22, -21:22]; p, q = U0 * np.cos(t) + V * np.sin(t), -U0 * np.sin(t) + V * np.cos(t); x, y = np.clip([x, y], 22, N - 23); I[y - 21:y + 22, x - 21:x + 22] += (np.clip(1 - (np.hypot(U0, V) / 21.) ** 4, 0, 1))[..., None] * np.exp(-(np.hypot(p / a, q / (a * r.uniform(.25, .9)))) ** 1.3)[..., None] * (np.array([1., .70, .42]) if r.random() < .6 else np.array([.55, .72, 1.])) * r.uniform(.03, .30)
    return I
what = sys.argv[1:] or ['group', 'all']
if 'all' in what: exec(open('edge.py').read())
if 'group' in what:
    # The soft light of the web around us goes on into these, ever fainter.
    H = np.load('haze.npy')
    for size, n, soft in ((6e21, 2600, 0.), (1.7e22, 3000, .0), (5e22, 3400, 0.), (1.5e23, 3400, 1.)): a = (np.arange(N) + .5 - N / 2) * size / 4.5e23 + N / 2 - .5; hz = np.stack([map_coordinates(G(H[..., k], 2.5), np.meshgrid(a, a, indexing='ij'), order=1, mode='nearest') for k in range(3)], -1); save(group(size, deep_field(size, n, int(np.log10(size) * 100)) * 1.5 + np.array([.0030, .0028, .0075]) + hz * soft), f'group-{size:g}')
