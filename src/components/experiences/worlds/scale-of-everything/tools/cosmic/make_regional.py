#!/usr/bin/env python3
"""
Regional imagery around the field (Hangzhou, West Lake) from Sentinel-2 (run on the M4).

  python3 -I make_regional.py SRC_DIR OUT_DIR

Inputs in SRC_DIR:
- tci_51RTP_20250916.tif, tci_50RQU_20250916.tif   Sentinel-2 L2A true-colour (TCI, 10 m)
  tiles T51RTP and T50RQU of 2025-09-16, GeoTIFF (UTM 51N / 50N), from the Copernicus
  Sentinel-2 archive (Copernicus Sentinel data are free and open; credit
  "Contains modified Copernicus Sentinel data 2025").
- world.200410.3x21600x21600.D1.jpg   Blue Marble NG tile D1 (see make_earth_textures.py), the
  colour reference: the Sentinel-2 colours are matched to it at 1 km, so the hand-over to the
  globe imagery near s ≈ 6 keeps its colour.

Outputs (RGBA PNG, then cwebp): the ground's tangent plane at the field, east → +x (column),
north → up (row 0 = north edge); alpha = data present (feathered by the shader at the edges).
- s2-a.png  ±10.24 km at 10 m (2048²)
- s2-b.png  ±40.96 km at 40 m (2048²; the tiles box-filtered 4× first)

Geometry follows the engine: the Earth is a sphere and the field's (lat, lon) are taken as
the sphere's (the BMNG lookup does the same), the plane point (e, n) is the direction of
HOME·R + E·e + N·n.
"""
import sys
from pathlib import Path

import numpy as np
from PIL import Image
from pyproj import Transformer
from scipy.ndimage import gaussian_filter, map_coordinates

Image.MAX_IMAGE_PIXELS = None
LAT0, LON0 = 30.25, 120.12
R = 6371008.8
TILES = [
    ('tci_51RTP_20250916.tif', 'EPSG:32651', 199980.0, 3400020.0),
    ('tci_50RQU_20250916.tif', 'EPSG:32650', 699960.0, 3400020.0),
]


def basis():
    la, lo = np.radians(LAT0), np.radians(LON0)
    up = np.array([np.cos(la) * np.cos(lo), np.cos(la) * np.sin(lo), np.sin(la)])
    east = np.array([-np.sin(lo), np.cos(lo), 0.0])
    north = np.cross(up, east)
    return up, east, north


def grid_latlon(half, n):
    up, east, north = basis()
    c = (np.arange(n) + 0.5) / n * 2 * half - half
    e, nn = np.meshgrid(c, c[::-1])  # row 0 = north
    p = up[None, None, :] * R + east[None, None, :] * e[..., None] + north[None, None, :] * nn[..., None]
    p /= np.linalg.norm(p, axis=-1, keepdims=True)
    return np.degrees(np.arcsin(p[..., 2])), np.degrees(np.arctan2(p[..., 1], p[..., 0]))


def box(a, k):
    h, w = a.shape[0] // k * k, a.shape[1] // k * k
    return a[:h, :w].reshape(h // k, k, w // k, k, -1).mean(axis=(1, 3))


def sample_tiles(src, lat, lon, px_m, down):
    out = np.zeros(lat.shape + (3,), np.float32)
    alpha = np.zeros(lat.shape, np.float32)
    for name, crs, x0, y0 in TILES:
        rgb = np.asarray(Image.open(src / name).convert('RGB'), dtype=np.float32) / 255.0
        valid = (rgb.sum(axis=-1) > 0.0).astype(np.float32)
        lin = rgb ** 2.2
        if down > 1:
            num = box(np.concatenate([lin * valid[..., None], valid[..., None]], axis=-1), down)
            lin = num[..., :3] / np.maximum(num[..., 3:], 1e-6)
            valid = (num[..., 3] > 0.99).astype(np.float32)
        t = Transformer.from_crs('EPSG:4326', crs, always_xy=True)
        x, y = t.transform(lon, lat)
        col = (x - x0) / (10.0 * down) - 0.5
        row = (y0 - y) / (10.0 * down) - 0.5
        v = map_coordinates(valid, [row, col], order=1, cval=0.0)
        take = (v > 0.999) & (alpha < 0.5)
        for ch in range(3):
            s = map_coordinates(lin[..., ch], [row, col], order=1, cval=0.0)
            out[..., ch] = np.where(take, s, out[..., ch])
        alpha = np.where(take, 1.0, alpha)
        print(name, 'covers', round(float(take.mean()) * 100, 1), '%')
    return out, alpha


def bmng_at(src, lat, lon):
    d1 = np.asarray(Image.open(src / 'world.200410.3x21600x21600.D1.jpg').convert('RGB'), dtype=np.float32) / 255.0
    ppd = d1.shape[1] / 90.0
    col = (lon - 90.0) * ppd - 0.5
    row = (90.0 - lat) * ppd - 0.5
    return np.stack([map_coordinates(d1[..., ch] ** 2.2, [row, col], order=1) for ch in range(3)], axis=-1)


def main():
    src, out = Path(sys.argv[1]), Path(sys.argv[2])
    out.mkdir(parents=True, exist_ok=True)
    # The wide level first: its colour fit (against the BMNG over ±41 km) serves both levels.
    levels = [('s2-b', 40960.0, 2048, 4), ('s2-a', 10240.0, 2048, 1)]
    fit = None
    for name, half, n, down in levels:
        lat, lon = grid_latlon(half, n)
        img, a = sample_tiles(src, lat, lon, 2 * half / n, down)
        if fit is None:
            # Colour reference at ~1 km: per channel, match the mean and the spread of the
            # Sentinel-2 image (blurred to the BMNG's resolution) to the BMNG, in linear light.
            ref = bmng_at(src, lat, lon)
            sig = 500.0 / (2 * half / n)
            m = a > 0.5
            fit = []
            for ch in range(3):
                s_blur = gaussian_filter(img[..., ch], sig)[m]
                r_blur = gaussian_filter(ref[..., ch], sig)[m]
                k = r_blur.std() / max(s_blur.std(), 1e-6)
                fit.append((s_blur.mean(), r_blur.mean(), k))
            print('colour fit (s2 mean, bmng mean, spread ratio)', [tuple(round(float(v), 4) for v in f) for f in fit])
        res = np.empty_like(img)
        for ch in range(3):
            sm, rm, k = fit[ch]
            # Large-scale contrast follows the BMNG; the 10 m detail keeps its own relative contrast.
            res[..., ch] = np.clip(rm + (img[..., ch] - sm) * k, 0.0, 1.0)
        srgb = np.clip(res, 0, 1) ** (1 / 2.2)
        rgba = np.concatenate([srgb, a[..., None]], axis=-1)
        Image.fromarray((rgba * 255 + 0.5).astype(np.uint8), 'RGBA').save(out / f'{name}.png')
        print(name, 'written')
    print('then: cwebp -q 84 -alpha_q 50 -m 6 s2-a.png -o s2-a.webp (and s2-b)')


if __name__ == '__main__':
    main()
