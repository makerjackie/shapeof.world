"""python section.py out/ dest/ : what the cut face shows. A coarse volume tells muscle from fat and vessel wall and how deep a point lies; two fine pictures hold the grain of the muscle on the two cuts; a small volume leads from the squeezed heart back to the resting one."""
import sys, os, gzip, json, pickle, numpy as np
from concurrent.futures import ThreadPoolExecutor
from scipy import ndimage as nd; from PIL import Image
import pose as M
out, dest = sys.argv[1:3]; os.makedirs(dest, exist_ok=True); A = np.load(f'{out}/fields.npz'); B = np.load(f'{out}/in/fields.npz'); H = .5; LO = np.array([-78., -72., -76.])
f = lambda z, k: z[k].astype(np.float32) / 100
skin, space = f(A, 'skin'), f(B, 'space'); others = np.minimum.reduce([f(A, k) for k in ('vent', 'ra', 'la', 'aorta', 'pulm', 'svc', 'pv')]); ves = np.minimum.reduce([f(A, k) for k in ('aorta', 'pulm', 'svc', 'pv')]); heart = np.minimum.reduce([f(A, k) for k in ('vent', 'ra', 'la')]); atr = np.minimum(f(A, 'ra'), f(A, 'la'))
ramp = lambda x, a, b: np.clip((x - a) / (b - a), 0, 1)
fat = ramp(others, .1, .7); wall = ramp(np.minimum(ves, 9) - np.minimum(heart, 9), 1, -1) * (1 - fat); thin = ramp(atr - f(A, 'vent'), 1, -1) * (1 - fat)
def pool(a, n=3): s = [k // n * n for k in a.shape]; a = a[:s[0], :s[1], :s[2]]; return a.reshape(s[0] // n, n, s[1] // n, n, s[2] // n, n).mean((1, 3, 5))
vol = np.stack([pool(np.clip(-skin / 14, 0, 1)), pool(np.clip(space / 14, 0, 1)), pool(fat), pool(np.maximum(wall, thin * .5))], 3); n = vol.shape[:3]; v8 = (vol * 255 + .5).astype(np.uint8).transpose(2, 1, 0, 3)
# back from the squeezed heart: where was the point that is at y now?
g = [np.arange(LO[i], LO[i] + 151 + (20, 0)[i > 1] + 5, 5.) for i in range(3)]; Y = np.stack(np.meshgrid(*g, indexing='ij'), -1).reshape(-1, 3)
def back(fn):
    x = Y.copy()
    for _ in range(14): x = .4 * x + .6 * (Y - fn(x))
    return (Y - x).reshape(*[len(a) for a in g], 3)
S, K = back(M.squeeze), back(M.kick); print('back', np.abs(S).max(), np.abs(K).max()); i16 = lambda a: np.clip(np.round(a * 512), -32767, 32767).astype('<i2').transpose(2, 1, 0, 3)
head = json.dumps(dict(body=list(n), bodyAt=LO.tolist(), bodyStep=1.5, back=[len(a) for a in g], backAt=[a[0] for a in g], backStep=5)).encode(); head += b' ' * (-len(head) % 4)
raw = len(head).to_bytes(4, 'little') + head + v8.tobytes() + i16(S).tobytes() + i16(K).tobytes(); open(f'{dest}/section.bin', 'wb').write(gzip.compress(raw, 9, mtime=0)); print('volume', n, len(raw), os.path.getsize(f'{dest}/section.bin'))
# ---- the grain on the two cuts
size, WIDE = 2048, 170.; pool_ = ThreadPoolExecutor(8); st = lambda x, a, b: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
def vol3(seed, sigma, m=160): a = nd.gaussian_filter(np.random.default_rng(seed).standard_normal((m, m, m)).astype(np.float32), sigma, mode='wrap'); return a / a.std()
def chunks(fn, *arrs): c = 300000; return np.concatenate(list(pool_.map(lambda i: fn(*[a[i:i + c] for a in arrs]), range(0, len(arrs[0]), c))))
def noise(p, mm, seed): a = vol3(seed, 1.25, 96); return chunks(lambda q: nd.map_coordinates(a, (q * (3.2 / mm) % 96).T, order=1, mode='grid-wrap'), p).astype(np.float32)
deep = nd.gaussian_filter(np.clip(space, -3, 16), 2.5) - nd.gaussian_filter(np.clip(skin, -16, 3), 2.5) * .0; gr = [nd.gaussian_filter(np.gradient(nd.gaussian_filter(np.clip(space, -4, 18), 3.), H, axis=i), 2) for i in range(3)]
samp = lambda a, p: nd.map_coordinates(a, ((p - LO) / H - .5).T, order=1, mode='nearest')
for name, nn, w, bend in (('rooms', (.15, .87, .47), -15, 0), ('outlet', (.06, .4, .915), 3, 17.2)):
    nn = np.array(nn) / np.linalg.norm(nn); x = np.cross([0, 1, 0], nn); q = np.array([0, 0, 1.]);
    # the same turn the page gives its cutting plane: the shortest one from +z to n
    c = nn @ q; ax = np.cross(q, nn); s = np.linalg.norm(ax); ax /= s; rot = lambda v: v * c + np.cross(ax, v) * s + ax * (ax @ v) * (1 - c); X, Yy = rot(np.array([1., 0, 0])), rot(np.array([0, 1., 0]))
    u = (np.arange(size) + .5) / size * WIDE - WIDE / 2; U, V = np.meshgrid(u, -u); p = (nn * w)[None] + U.reshape(-1, 1) * X + V.reshape(-1, 1) * Yy; p = p + nn * (bend * st(p[:, 1:2], 14, 56)); p = p.astype(np.float32)
    G = np.stack([samp(a, p) for a in gr], 1); T = np.cross(nn, G); T /= np.linalg.norm(T, axis=1, keepdims=True) + 1e-4; d_in, d_out = np.clip(samp(space, p), 0, 30), np.clip(-samp(skin, p), 0, 30); mid = np.clip(4 * d_in * d_out / (d_in + d_out + .5) ** 2, 0, 1); T = (T + np.stack([noise(p, 9, 80 + i) for i in range(3)], 1) * .22).astype(np.float32); T -= (T @ nn)[:, None] * nn; T /= np.linalg.norm(T, axis=1, keepdims=True) + 1e-4
    def lic(mm, length, seed, steps=16): a = vol3(seed, 1.); ds = length / steps; r = chunks(lambda q, v: sum(nd.map_coordinates(a, ((q + v * (ds * k)) * (2.6 / mm) % 160).T, order=1, mode='grid-wrap') * (1 - (abs(k) / (steps / 2 + 1)) ** 2) for k in range(-steps // 2, steps // 2 + 1)), p, T.astype(np.float32)); return (r / r.std()).astype(np.float32)
    l1, l2, l3 = lic(.42, 4.5, 1), lic(1.1, 10, 2), lic(.5, 12, 3); a1, a2, a3, a6, a14 = noise(p, .45, 4), noise(p, .9, 5), noise(p, 2.4, 6), noise(p, 6, 7), noise(p, 15, 8); streak = .30 + .70 * mid
    tone = streak * (.34 * l1 + .42 * l2) + (1 - .6 * streak) * (.55 * a2 + .35 * a1) + .22 * a3 + .30 * a6 + .35 * a14; fleck = np.clip((l3 * .8 + a3 * .5 - 1.55) / 1.1, 0, 1) * (.4 + .6 * mid); ht = streak * (.035 * l1 + .055 * l2) + .035 * a2 + .012 * a1 + .05 * a3 + .07 * a6 + .05 * fleck
    im = lambda a: a.reshape(size, size); gy, gx = np.gradient(im(ht), WIDE / size); N = 1 / np.sqrt(1 + gx * gx + gy * gy); e = np.stack([np.clip(im(tone) * .16 + .45, 0, 1) * (1 - im(fleck)) + im(fleck), np.clip(-gx * N * .5 + .5, 0, 1), np.clip(-gy * N * .5 + .5, 0, 1)], 2)
    Image.fromarray((e * 255 + .5).astype(np.uint8)).save(f'{dest}/grain-{name}.webp', quality=82, method=5); print(name, os.path.getsize(f'{dest}/grain-{name}.webp') // 1024, 'KB', 'slope', np.abs(gx).mean())
