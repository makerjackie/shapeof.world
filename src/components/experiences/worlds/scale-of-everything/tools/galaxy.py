"""Pictures of our Galaxy from straight above, from the whole disc down to the Sun's own corner. Far side and fine detail are schematic.
   python galaxy.py MAP.png   (MAP from the arm fits of Reid et al. 2019 and the bar of Wegg et al. 2015: tools/make_galaxy_map.py)"""
import sys, numpy as np
from PIL import Image
from scipy.ndimage import map_coordinates, gaussian_filter
import frame, tifffile
KPC = 3.0857e19; R0 = 8.178; N = 2048; m = np.sqrt(0) + np.asarray(Image.open(sys.argv[1]), np.float32) / 255; m = m ** 2 * np.array([1.3, 1.2, 1, 1], np.float32); M = m.shape[0]; EXT = 18.
def grid(size): a = ((np.arange(N) + .5) / N - .5) * size / KPC; return np.meshgrid(a, -a)
def galactic(X, Y): """Picture to galactic plane, the Sun at the axis."""; ex, ey = frame.GC[:2], frame.GY[:2]; d = ex[0] * ey[1] - ex[1] * ey[0]; return (X * ey[1] - Y * ey[0]) / d, (Y * ex[0] - X * ex[1]) / d
_h = {}
def noise(x, y, seed):
    """Smooth random hills that stay the same however far one zooms."""
    r = _h.setdefault(seed, np.random.default_rng(seed).random((512, 512)).astype(np.float32)); i, j = np.floor(x).astype(int), np.floor(y).astype(int); u, v = x - i, y - j; u, v = u * u * u * (u * (u * 6 - 15) + 10), v * v * v * (v * (v * 6 - 15) + 10); g = lambda a, b: r[(i + a) % 512, (j + b) % 512]; return (g(0, 0) * (1 - u) + g(1, 0) * u) * (1 - v) + (g(0, 1) * (1 - u) + g(1, 1) * u) * v
def fbm(x, y, f, px, seed, ridge=False, rough=.55, top=14):
    s = a = 0; w = 1.; c, q = np.cos(.6), np.sin(.6)
    for k in range(top):
        if 1 / f < px * 1.6: break
        fade = min(1, (1 / f / px - 1.6) / 1.6); n = noise(x * f + 17.3 * k, y * f - 9.1 * k, seed + k) * 2 - 1; n = (1 - np.abs(n) * 2.1) if ridge else n; s = s + n * w * fade; a += w; w *= rough; f *= 2.03; x, y = x * c - y * q, x * q + y * c
    return s / a
def picture(size, name, stars=0):
    X, Y = grid(size); gx, gy = galactic(X, Y); px = size / KPC / N; x, y = gx - R0, gy   # centred on the Galaxy
    rr = np.clip(np.hypot(x, y) / 6, .15, 1.6); jx = .34 * fbm(x, y, .55, px, 201, rough=.6) + .10 * fbm(x, y, 3.1, px, 231, rough=.62); jy = .34 * fbm(x, y, .55, px, 261, rough=.6) + .10 * fbm(x, y, 3.1, px, 291, rough=.62); xs, ys = x + jx * rr, y + jy * rr; u, v = (xs + EXT) / (2 * EXT) * M - .5, (EXT - ys) / (2 * EXT) * M - .5; ch = [map_coordinates(m[..., k], [v, u], order=3 if px < .02 else 1, mode='constant') for k in range(4)]; young, dust, hii, old = [np.maximum(c, 0) for c in ch]; r = np.hypot(x, y); th = np.arctan2(y, x)
    warp = .32 * fbm(x, y, .5, px, 5); wx, wy = x + warp, y + .32 * fbm(x, y, .5, px, 25); f1 = fbm(wx, wy, 1.1, px, 40, rough=.62); f2 = fbm(wx, wy, 1.6, px, 60, True, .60); f3 = fbm(wx * 1.3, wy * 1.3, 5., px, 80, rough=.66); deep = min(1, max(0, np.log10(.02 / px)))
    ang = np.radians(-27); bx, by = x * np.cos(ang) - y * np.sin(ang), x * np.sin(ang) + y * np.cos(ang); bar = np.exp(-((np.abs(bx) / 3.4) ** 2.6 + (np.abs(by) / 1.15) ** 2) ** .7); core = np.exp(-r / .55) * 2.4 + np.exp(-(r / 1.5) ** 1.4) * .9
    disc = np.exp(-r / 3.6) * np.clip((17.5 - r) / 5, 0, 1); lump = np.exp(1.5 * f1 + .9 * deep * f3); warm = disc * (.36 + 1.15 * old) * (1 + .3 * f1); blue = young ** 1.25 * np.exp(-(r / 13.) ** 2) * (.35 + .95 * lump)
    d = dust * .74 * np.clip(.55 + 1.9 * f2 + .5 * f1, .05, 2.2) + .75 * np.clip(f2 - .10, 0, 1) * np.clip(young * 1.6 + .22, 0, 1) * np.clip(r / 3, 0, 1); d = np.clip(d, 0, 3); knots = np.clip(hii * 1.2 + 3.2 * np.clip(f3 * .6 + f1 - .40, 0, 1) * np.clip(young * 1.8, 0, 1), 0, 2.4); knots = knots + gaussian_filter(knots, .05 / px) * 1.1 if .05 / px < 90 else knots * 1.6
    ext = np.stack([np.exp(-d * k) for k in (1.05, 1.55, 2.2)], -1); I = warm[..., None] * np.array([1.0, .74, .46]) * .95 + (bar * .75 + core)[..., None] * np.array([1.0, .78, .50]); I = I + blue[..., None] * np.array([.30, .53, 1.0]) * 1.25; I = I * ext + knots[..., None] * np.array([1.0, .20, .36]) * .52 * np.exp(-d * .5)[..., None]
    # Bright grains: clusters where they can be told apart.
    rng = np.random.default_rng(int(size) % 2 ** 31); n = 70000; k = rng.integers(0, N, (n, 2)); p = np.clip(blue[k[:, 1], k[:, 0]] * 1.1 + warm[k[:, 1], k[:, 0]] * .25, 0, 1); k = k[rng.random(n) < p]; g = np.zeros((N, N, 3), np.float32); hot = rng.random(len(k)); col = np.where(hot[:, None] < .72, np.array([.62, .78, 1.]), np.array([1., .82, .58])); np.add.at(g, (k[:, 1], k[:, 0]), col * (rng.pareto(1.5, len(k)) * .5 + .15).clip(0, 5)[:, None]); g = gaussian_filter(g, (.62, .62, 0)) * 1.15 + gaussian_filter(g, (2.6, 2.6, 0)) * 1.0
    I = I * (1 + .15 * deep * f3[..., None]) + g * (.35 + .65 * (1 - deep * .4)); return I, px
def show(I, gain): I = np.maximum(I * gain, 0); L = I.max(-1, keepdims=True); s = 1 - np.exp(-L * 1.25); I = I / np.maximum(L, 1e-5) * s; I = I + (s ** 3)[...] * .25 * (1 - I); return np.where(I < .0031308, I * 12.92, 1.055 * np.maximum(I, 1e-6) ** (1 / 2.4) - .055)
if __name__ == '__main__':
    for size in (2.2e21, 8.5e20, 3.4e20, 1.35e20, 5.4e19, 2.1e19):
        I, px = picture(size, ''); a = show(I, 1.45); tifffile.imwrite(f'p/galaxy-{size:g}.tif', (np.clip(a, 0, 1) * 65535).astype(np.uint16), compression='zlib'); print(size, a.mean())
