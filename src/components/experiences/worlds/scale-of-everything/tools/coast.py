"""After ground.py: Sentinel-2 as far as its two tiles reach in the 250 km picture, river mud in its own yellow, and city lights that survive being packed beside clouds and sea."""
import numpy as np, os, shutil, tifffile
from PIL import Image
from scipy.ndimage import gaussian_filter, map_coordinates
import geo
Image.MAX_IMAGE_PIXELS = None; N = 2048; os.makedirs('p/raw', exist_ok=True)
def raw(name):
    if not os.path.exists(f'p/raw/{name}'): shutil.copy(f'p/{name}', f'p/raw/{name}')
    return f'p/raw/{name}'
def load(n): return tifffile.imread(raw(f'ground-{n}.tif')).astype(np.float32) / 65535
def save(a, n): tifffile.imwrite(f'p/ground-{n}.tif', (np.clip(a, 0, 1) * 65535).astype(np.uint16), compression='zlib'); print(n, a.mean((0, 1)), flush=True)
def mud(a): d = a[..., 0] - a[..., 1]; k = np.clip(d - .035, 0, 1); a = a.copy(); a[..., 0] -= k * .30; a[..., 1] += k * .34; a[..., 2] -= k * .10; return a
def tiles(size, shrink):
    X, Y = geo.grid(size, N); lon, lat = geo.lonlat(X, Y); out = np.zeros((N, N, 3), np.float32); near = np.zeros((N, N), np.float32)
    for name in ('tci_51RTP_20250916.tif', 'tci_50RQU_20250916.tif'):
        im, tie, sc, T = geo.tile(name); small = np.asarray(Image.fromarray(im).reduce(shrink)); geo._tiles.clear(); del im
        e, n = T.transform(lon, lat); c = (e - tie[3]) / sc[0] / shrink - .5; r = (tie[4] - n) / sc[1] / shrink - .5; h, w = small.shape[:2]
        inside = np.clip(np.minimum(np.minimum(c, w - 1 - c), np.minimum(r, h - 1 - r)) / w, 0, 1); full = map_coordinates((small.sum(-1) > 3).astype(np.float32), [r, c], order=1, mode='constant'); put = (inside * (full > .99) > near)
        v = np.stack([map_coordinates(small[..., k].astype(np.float32), [r, c], order=1, mode='nearest') for k in range(3)], -1); out[put] = v[put]; near[put] = inside[put]
    return out, near
def srgb(a): a = np.clip(a, 0, 1); return np.where(a < .0031308, a * 12.92, 1.055 * a ** (1 / 2.4) - .055)
base = mud(load(250000)); v, near = tiles(250000, 8); v = srgb(v / 255 * .3558 * 1.5); inner = load(100000).reshape(1024, 2, 1024, 2, 3).mean((1, 3)); h = int(N * .2); mid = v[N // 2 - h:N // 2 + h, N // 2 - h:N // 2 + h]; q = np.linspace(.003, .997, 80)
v = np.stack([np.interp(v[..., k], np.maximum.accumulate(np.quantile(mid[..., k], q) + np.arange(80) * 1e-6), np.quantile(inner[..., k], q)) for k in range(3)], -1).astype(np.float32)
# Broad colour of the marble, fine detail of Sentinel, more and more so towards the edge of what the tiles cover.
X, Y = geo.grid(250000, N); hold = np.clip((82e3 - np.hypot(X, Y)) / 60e3, 0, 1); hold = (hold * hold * (3 - 2 * hold))[..., None]; has = (near > 0).astype(np.float32); fog = lambda a: gaussian_filter(a * has[..., None], (45, 45, 0)) / (gaussian_filter(has, 45)[..., None] + 1e-4)
fb, fv = fog(base), fog(v); v = np.clip(v + (fb - fv) * (1 - hold), 0, 1)
w = np.clip(gaussian_filter((near > 0).astype(np.float32), 34) * 2 - 1, 0, 1); w = (w * w * (3 - 2 * w))[..., None]; save(base * (1 - w) + v * w, 250000)
for n in (650000, 1700000): save(mud(load(n)), n)
a = np.asarray(Image.open(raw('earth-more.png'))).copy(); l = np.clip((a[..., 0] / 255. - .075) / .75, 0, 1) ** .5; a[..., 0] = (l * 255).astype(np.uint8); Image.fromarray(a).save('p/earth-more.png')
