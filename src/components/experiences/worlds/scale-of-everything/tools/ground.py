"""The lake, the city, the delta: Sentinel-2 at 10 m, then the Blue Marble, all seen from straight above HOME (orthographic), in late-afternoon colours."""
import numpy as np, sys
from PIL import Image
Image.MAX_IMAGE_PIXELS = None
from scipy.ndimage import map_coordinates, gaussian_filter, zoom
import geo
N = 2048; OUT = 'p/'
def srgb(a): a = np.clip(a, 0, 1); return np.where(a < .0031308, a * 12.92, 1.055 * a ** (1 / 2.4) - .055)
def linear(a): return np.where(a < .04045, a / 12.92, ((a + .055) / 1.055) ** 2.4)
def save(a, name): import tifffile; tifffile.imwrite(OUT + name + '.tif', (np.clip(a, 0, 1) * 65535).astype(np.uint16), compression='zlib')
def curve(src, dst, share):
    """One tone curve per colour that gives src the light of dst, the same place painted by the Blender scene."""
    q = np.linspace(.004, .996, 60); out = []
    for k in range(3): x, y = np.quantile(src[..., k], q), np.quantile(dst[..., k], q); x = np.maximum.accumulate(x + np.arange(60) * 1e-6); out.append((np.r_[0, x, 1.01], np.r_[0, x + (y - x) * share, 1.]))
    return out
def apply(a, c): return np.stack([np.interp(a[..., k], *c[k]) for k in range(3)], -1)
def crop(a, share): n = a.shape[0]; h = int(n * share / 2); return a[n // 2 - h:n // 2 + h, n // 2 - h:n // 2 + h]
bm = np.asarray(Image.open(geo.SRC + 'world.200410.3x21600x21600.D1.jpg').crop((0, 7800, 14400, 21600)))   # 90-150 E, 0-57.5 N
def pick(im, r, c, mode='nearest'):
    """Only the part that is needed becomes numbers."""
    a, b = int(max(0, np.floor(r.min()) - 2)), int(np.ceil(r.max()) + 3); d, e = int(max(0, np.floor(c.min()) - 2)), int(np.ceil(c.max()) + 3); part = im[a:b, d:e]
    if part.ndim == 2: return map_coordinates(part.astype(np.float32) / 255, [r - a, c - d], order=1, mode=mode)
    return np.stack([map_coordinates(part[..., k].astype(np.float32) / 255, [r - a, c - d], order=1, mode=mode) for k in range(3)], -1)
def marble(lon, lat):
    """500 m tile D1 covers 90 to 180 E, 0 to 90 N; its neighbour C1 lies to the west of it."""
    H = 21600 / 90; return pick(bm, (90 - lat) * H - .5 - 7800, (lon - 90) * H - .5)
lake = np.asarray(Image.open('lake8.png'), np.float32)[..., :3] / 255; last = None; made = {}
for size, shrink in ((6500, 1), (16000, 1), (40000, 1), (100000, 4)):
    X, Y = geo.grid(size, N); lon, lat = geo.lonlat(X, Y); v, ok = geo.sentinel(lon, lat, 3 if size < 20000 else 1, shrink); v = srgb(np.clip(v / 255 * .3558 * 1.5, 0, 1))
    if size == 6500: tone = curve(gaussian_filter(crop(v, 2600 / 6500), (1, 1, 0)), gaussian_filter(lake, (2, 2, 0)), .82)
    if not ok.all(): b = marble(lon, lat); w = np.clip(gaussian_filter(ok.astype(np.float32), 25)[..., None] * 2 - 1, 0, 1); b = b * (v[ok].mean(0) / b[ok].mean(0)); v = v * w + b * (1 - w)
    a = apply(v, tone); a = a + (v * 1.05 - a) * min(.35, max(0, np.log10(size / 6500) * .3)); L = a.mean(-1, keepdims=True); a = L + (a - L) * 1.12; save(a, f'ground-{size}'); made[size] = a; print(size, a.mean((0, 1)))
for size in (250000, 650000, 1700000, 4600000):
    X, Y = geo.grid(size, N); lon, lat = geo.lonlat(X, Y)
    if size < 2e6: v = marble(lon, lat)
    else: bm = None; geo._tiles.clear(); W = np.asarray(Image.open(geo.SRC + 'world.200410.3x21600x10800.jpg').resize((10800, 5400), Image.BOX)); v = pick(W, (90 - lat) * 30 - .5, ((lon + 180) % 360) * 30 - .5)
    if size == 250000: tone = curve(crop(v, .4), made[100000][::2, ::2], .62)
    a = apply(v, tone); share = {250000: 0., 650000: .3, 1700000: .55, 4600000: .8}[size]; a = a + (v - a) * share; save(a, f'ground-{size}'); print(size, a.mean((0, 1)))
# The whole globe around HOME for the live sphere: equal-area, out to 110 degrees; clouds, night lights and water beside it.
M = 3072; ax = (np.arange(M) + .5) / M * 2 - 1; X, Y = np.meshgrid(ax * 1.6383, -ax * 1.6383); r = np.hypot(X, Y); th = 2 * np.arcsin(np.clip(r / 2, 0, 1)); sn = np.where(r > 1e-6, np.sin(th) / np.maximum(r, 1e-6), 1); e, n, u = X * sn, Y * sn, np.cos(th); la, lo = np.radians(geo.LAT), np.radians(geo.LON); up = np.array([np.cos(la) * np.cos(lo), np.cos(la) * np.sin(lo), np.sin(la)]); east = np.array([-np.sin(lo), np.cos(lo), 0]); north = np.cross(up, east); p = [u * up[k] + e * east[k] + n * north[k] for k in range(3)]; lon, lat = np.degrees(np.arctan2(p[1], p[0])), np.degrees(np.arcsin(np.clip(p[2], -1, 1)))
def world(im, h): H = im.shape[0] / 180; W = im.shape[1] / 360; return pick(im, (90 - lat[::h, ::h]) * H - .5, ((lon[::h, ::h] + 180) % 360) * W - .5)
day = world(W, 1); Image.fromarray((np.clip(day, 0, 1) * 255).astype(np.uint8)).save(OUT + 'earth-day.png')
night = np.asarray(Image.open(geo.SRC + 'BlackMarble_2016_3km.jpg').convert('L').resize((6750, 3375), Image.BOX)); clouds = np.asarray(Image.open('clouds.webp').convert('L')); sea = ((day[::2, ::2, 2] > day[::2, ::2, 0] * 1.15) & (day[::2, ::2].mean(-1) < .30)).astype(np.float32)
Image.fromarray((np.clip(np.stack([world(night, 2), world(clouds, 2), gaussian_filter(sea, 1)], -1), 0, 1) * 255).astype(np.uint8)).save(OUT + 'earth-more.png')
