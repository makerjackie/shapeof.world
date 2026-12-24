"""Reads the two strips of the Moon under the orbit from the LROC wide-angle mosaic (100 m a pixel), over HTTP,
and keeps only the detail: brightness divided by its own blur. The colours come from the coarser CGI Moon Kit map.

python3 fetch_wac.py <downloads> <output>     (numpy, scipy, pillow)
  Lunar_LRO_LROC-WAC_Mosaic_global_100m_June2013.tif, NASA/GSFC/Arizona State University, uncompressed, one row a strip.
  ldem64.bin, see bake_ground.py.
"""
import os, sys, urllib.request, numpy as np
from concurrent.futures import ThreadPoolExecutor
from PIL import Image
from scipy.ndimage import gaussian_filter, map_coordinates
src, out = sys.argv[1:3]
URL = 'https://planetarymaps.usgs.gov/mosaic/Lunar_LRO_LROC-WAC_Mosaic_global_100m_June2013.tif'
W, H, FIRST = 109164, 54582, 874303; PPD = W / 360
def piece(a, b):
    for k in range(8):
        try: return urllib.request.urlopen(urllib.request.Request(URL, headers={'Range': f'bytes={a}-{b - 1}', 'User-Agent': 'Mozilla/5.0'}), timeout=60).read()
        except Exception as e: last = e
    raise last
D = np.fromfile(f'{src}/ldem64.bin', '<i2').reshape(1280, 23040).astype(np.float32) * .5
def strip(name, west, east, half, wide, strength, quality, step=2, seam=None):
    keep = f'{src}/wac-{name}.npy'
    if not os.path.exists(keep):
        x0, x1 = round((west + 180) * PPD), round((east + 180) * PPD); rows = np.arange(round((90 - half) * PPD), round((90 + half) * PPD), step)
        parts = [(x0, min(x1, W))] + ([(0, x1 - W)] if x1 > W else [])
        def row(y): return np.concatenate([np.frombuffer(piece(FIRST + y * W + a, FIRST + y * W + b), np.uint8) for a, b in parts])
        with ThreadPoolExecutor(40) as pool: np.save(keep, np.stack(list(pool.map(row, rows))))
    a = np.load(keep).astype(np.float32); high = round(wide * 2 * half / (east - west)); s = a.shape[1] / wide
    a = gaussian_filter(a, (s / step * .42, s * .42)); a = np.asarray(Image.fromarray(a).resize((wide, high), Image.BICUBIC))
    d = a / np.maximum(gaussian_filter(a, wide / (east - west) * .32), 8) - 1
    # Which way was the Sun in the photographs? Compare with the slope of the ground.
    lon = west + (np.arange(wide) + .5) * (east - west) / wide; lat = half - (np.arange(high) + .5) * 2 * half / high; LO, LA = np.meshgrid(lon, lat)
    h = gaussian_filter(map_coordinates(D, [(10 - LA) * 64 - .5, LO * 64 - .5], order=1, mode='nearest'), 1); gx = np.gradient(h, axis=1); soft = gaussian_filter(d, 1)
    for k in range(6): j = slice(k * wide // 6, (k + 1) * wide // 6); print(name, 'lon', round(lon[j.start]), 'bright on slopes facing west' , round(float(np.corrcoef(np.clip(soft[:, j], -1, 1).ravel(), gx[:, j].ravel())[0, 1]), 3))
    if seam:
        # The mosaic is lit from the other side beyond the date line; turning its light and dark round makes both halves agree.
        at, turn = seam; d = np.where((LO < at) if turn == 'west' else (LO > at), -np.clip(d, -.62, .5) * 1.0, d); w = .8 * np.exp(-((LO - at) / .035) ** 2); d = d * (1 - w)
    d = np.clip(d * strength + .5, 0, 1); print(np.percentile(d, [1, 50, 99]))
    im = Image.fromarray((d * 255).astype(np.uint8)); im.save(f'{out}/{name}-land.webp', quality=quality, method=6); im.resize((wide // 2, high // 2), Image.LANCZOS).save(f'{out}/{name}-look.jpg', quality=85); print(name, im.size, os.path.getsize(f'{out}/{name}-land.webp') // 1024, 'KB', flush=True)
strip('rise', 78, 102, 4, 4096, .62, 36, step=1); strip('back', 162, 192, 9.375, 2400, .6, 45, seam=(180, sys.argv[3]) if len(sys.argv) > 3 else None)
