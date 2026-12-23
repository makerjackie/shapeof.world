"""Twelve small pictures of the Earth's surface, one a month, for `earth-spin-orbit`.

Land and snow: NASA Blue Marble Next Generation with topography, 2004, 5400 x 2700.
Sea ice: NSIDC Sea Ice Index (G02135) v4, monthly mean concentration, 2004, 25 km polar grids.
Both are free to use with credit; see the world's SOURCES.md.

    python build-earth-seasons.py <folder with 01.jpg..12.jpg> <folder with N01.tif, S01.tif..> <output folder>
"""
import sys
from pathlib import Path
import numpy as np
import tifffile
from PIL import Image, ImageFilter

land, ice, out = map(Path, sys.argv[1:4])
W, H = 1024, 512
QUALITY = int(sys.argv[4]) if len(sys.argv) > 4 else 72
Image.MAX_IMAGE_PIXELS = None

# Polar stereographic grids: columns, rows, left edge, top edge (m), meridian pointing down (north) or up (south).
GRIDS = {'N': (304, 448, -3850000., 5850000., -45.), 'S': (316, 332, -3950000., 4350000., 0.)}
A, E = 6378273., .081816153  # Hughes 1980 ellipsoid, as NSIDC uses

def project(lat, lon, side):
    """Latitude and longitude in degrees to grid metres (Snyder, Map Projections, 1987, p. 161)."""
    sign = 1 if side == 'N' else -1
    phi, lam = np.radians(np.abs(lat)), np.radians(lon - GRIDS[side][4])
    t = lambda p: np.tan(np.pi / 4 - p / 2) / ((1 - E * np.sin(p)) / (1 + E * np.sin(p))) ** (E / 2)
    ts = np.radians(70.)
    rho = A * np.cos(ts) / np.sqrt(1 - (E * np.sin(ts)) ** 2) * t(phi) / t(ts)
    return rho * np.sin(lam), -sign * rho * np.cos(lam)

lon, lat = np.meshgrid((np.arange(W) + .5) / W * 360 - 180, 90 - (np.arange(H) + .5) / H * 180)

def concentration(month):
    total = np.zeros((H, W))
    for side, (cols, rows, left, top, _) in GRIDS.items():
        grid = tifffile.imread(ice / f'{side}{month:02d}.tif').astype(float)
        assert grid.shape == (rows, cols), grid.shape
        hole = grid == 2510                       # the satellites never see the pole itself
        grid = np.where(hole, 950, np.where(grid > 1000, np.nan, grid)) / 1000
        # Let the ice reach under the coast, so no dark seam is left along the shore.
        for _ in range(3):
            pad = np.pad(grid, 1, constant_values=np.nan)
            around = np.stack([pad[1 + dy:rows + 1 + dy, 1 + dx:cols + 1 + dx] for dy in (-1, 0, 1) for dx in (-1, 0, 1)])
            with np.errstate(all='ignore'):
                mean = np.nanmean(around, axis=0)
            grid = np.where(np.isnan(grid), mean, grid)
        grid = np.nan_to_num(grid)
        x, y = project(lat, lon, side)
        c, r = (x - left) / 25000 - .5, (top - y) / 25000 - .5
        inside = (c > 0) & (c < cols - 1) & (r > 0) & (r < rows - 1) & ((lat > 0) == (side == 'N'))
        c0, r0 = np.clip(c.astype(int), 0, cols - 2), np.clip(r.astype(int), 0, rows - 2)
        fc, fr = c - c0, r - r0
        value = (grid[r0, c0] * (1 - fc) + grid[r0, c0 + 1] * fc) * (1 - fr) + (grid[r0 + 1, c0] * (1 - fc) + grid[r0 + 1, c0 + 1] * fc) * fr
        total = np.where(inside, value, total)
    return total

out.mkdir(parents=True, exist_ok=True)
size = 0
for month in range(1, 13):
    # Lay the ice in at twice the final size, and a little over the shore: the dark coastal rim of the original would show through otherwise.
    picture = np.array(Image.open(land / f'{month:02d}.jpg').convert('RGB').resize((W * 2, H * 2), Image.LANCZOS)).astype(float)
    r, g, b = picture[..., 0], picture[..., 1], picture[..., 2]
    sea = Image.fromarray(((b > np.maximum(r, g) + 2) & (picture.mean(-1) < 60)).astype(np.uint8) * 255).filter(ImageFilter.MaxFilter(5)).filter(ImageFilter.GaussianBlur(1))
    ice_here = np.array(Image.fromarray(np.clip((concentration(month) - .12) / .75, 0, 1).astype(np.float32)).resize((W * 2, H * 2), Image.BILINEAR))
    cover = ice_here * np.array(sea) / 255
    white = np.array([226., 234., 241.])
    picture = np.maximum(picture, picture * (1 - cover[..., None]) + white * cover[..., None])
    picture = np.array(Image.fromarray(np.clip(picture, 0, 255).astype(np.uint8)).resize((W, H), Image.LANCZOS)).astype(float)
    total = picture if month == 1 else total + picture
    target = out / f'month-{month:02d}.webp'
    Image.fromarray(np.clip(picture, 0, 255).astype(np.uint8)).save(target, quality=QUALITY, method=6)
    size += target.stat().st_size
    print(target.name, target.stat().st_size)
# For an axis that stands up straight: the average of the twelve. A stand-in, not a climate model.
Image.fromarray(np.clip(total / 12, 0, 255).astype(np.uint8)).save(out / 'month-00.webp', quality=QUALITY, method=6)
print('total', size)
