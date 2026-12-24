"""Bakes the land around the beach at Ersfjordbotn into three small files (run by hand; needs numpy, scipy, pillow, tifffile).

near.tif (14 km across, 10 m) and far.tif (100 km across, 100 m) come from Kartverket's height service, see SOURCE.md.
  land.bin     heights on rings around the eye: 1024 directions x 256 distances, two metres a step, differences, gzip
  land-normal.webp slopes east and north and the coast, near above far, as grey pictures side by side
"""
import gzip, os, sys
import numpy as np, tifffile
from PIL import Image
from scipy.ndimage import gaussian_filter, map_coordinates, maximum_filter1d
here, out = sys.argv[1], sys.argv[2]
CX, CY = 640110.01, 7736292.58          # middle of both height maps, UTM 33
OX, OY = 640122., 7736110.              # the eye
TURN = np.radians((18.62 - 15) * np.sin(np.radians(69.696)))   # grid north is this far east of true north
load = lambda n: np.where((a := np.nan_to_num(tifffile.imread(f'{here}/{n}.tif').astype('f4'))) < -50, 0, a)
near, far = load('near'), load('far')
def pick(maps, e, n):
    """e, n: metres east and north (true) of the eye."""
    x = OX + e * np.cos(TURN) - n * np.sin(TURN); y = OY + e * np.sin(TURN) + n * np.cos(TURN)
    a = map_coordinates(maps[0], [(CY + 7000 - y) / 10 - .5, (x - CX + 7000) / 10 - .5], order=1, mode='nearest')
    b = map_coordinates(maps[1], [(CY + 50000 - y) / 100 - .5, (x - CX + 50000) / 100 - .5], order=1, mode='nearest')
    k = np.clip((6900 - np.maximum(abs(x - CX), abs(y - CY))) / 500, 0, 1)
    return a * k + b * (1 - k)
A, D = 1024, 256
az = np.arange(A) / A * 2 * np.pi; fine = 8
d = 45 * 1000 ** (np.arange(D * fine) / (D * fine - 1))
h = pick((near, far), np.sin(az)[:, None] * d, np.cos(az)[:, None] * d)
# Keep the crest inside every ring, so the skyline stays where it is.
k = np.arange(D); idx = np.round(k / (D - 1) * (D * fine - 1)).astype(int)
crest = maximum_filter1d(h, fine, axis=1)[:, idx]; plain = h[:, idx]
rise = (crest > .6) | (plain > .6); q = np.where(rise, np.maximum(1, np.round(np.where(crest > 25, .7 * crest + .3 * plain, plain) / 2)), 0).astype(np.int16)
delta = np.diff(q, axis=1, prepend=0); delta = np.diff(delta, axis=0, prepend=0)
raw = ((delta << 1) ^ (delta >> 15)).astype('<u2')
planes = np.concatenate([(raw & 255).astype('u1').ravel(), (raw >> 8).astype('u1').ravel()])
open(f'{out}/land.bin', 'wb').write(gzip.compress(planes.tobytes(), 9, mtime=0))
def slope(a, px, s): b = gaussian_filter(a, s); gy, gx = np.gradient(b); return gx / px, -gy / px
sn, sf = slope(near, 10, .7), slope(far, 100, .6)
# Land is white and sea is black, with a soft edge, so the coast stays smooth when enlarged.
coast = [gaussian_filter((a > .4).astype('f4'), 1.) for a in (near, far)]
tiles = []
for size, half in ((1024, 6500), (1024, 45000)):
    t = ((np.arange(size) + .5) / size * 2 - 1) * half; e, n = np.meshgrid(t, -t)
    gx, gy = pick((sn[0], sf[0]), e, n), pick((sn[1], sf[1]), e, n)
    se, sn_ = gx * np.cos(TURN) + gy * np.sin(TURN), -gx * np.sin(TURN) + gy * np.cos(TURN)
    l = np.sqrt(1 + se ** 2 + sn_ ** 2); tiles.append(np.concatenate([se / l, sn_ / l, np.clip((pick(coast, e, n) - .5) * 1.6, -.5, .5) * 1.6], 1))
im = Image.fromarray(np.clip(np.concatenate(tiles) * 127.5 + 127.5, 0, 255).astype('u1'))
for quality in (40, 55, 70): im.save(f'/tmp/slopes{quality}.webp', quality=quality, method=6); print(quality, os.path.getsize(f'/tmp/slopes{quality}.webp'))
im.save(f'{out}/land-normal.webp', quality=int(sys.argv[3]) if len(sys.argv) > 3 else 45, method=6)
print('land', os.path.getsize(f'{out}/land.bin'), 'top', h.max())
