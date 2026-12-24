"""Bakes the mountains across the lake into two small files (run by hand; needs numpy, scipy, pillow, tifffile).

teton-near.tif (18 km across, 10 m) and teton-far.tif (96 km across, 50 m) are the USGS 3D Elevation Program, public domain, see SOURCE.md.
  land.bin   heights on rings around the eye: 1024 directions x 256 distances, two metres a step, differences, gzip
  land-normal.webp  slopes east and north, near above far, as grey pictures side by side
The valley floor in front is lowered below the water, so the lake is made up. The mountains are not.
"""
import gzip, os, sys
import numpy as np, tifffile
from PIL import Image
from scipy.ndimage import gaussian_filter, map_coordinates, maximum_filter1d
here, out = sys.argv[1], sys.argv[2]
LAT, LON = 43.80, -110.62
load = lambda n: np.nan_to_num(tifffile.imread(f'{here}/teton-{n}.tif').astype('f4'))
near, far = load('near'), load('far'); NEAR, FAR = 9000, 48000
# The view looks west-north-west at the range. Turned so that this direction is south in the picture's own frame.
TURN = np.radians(float(os.environ.get('TURN', 288)) - 180)
def pick(maps, e, n):
    x = e * np.cos(TURN) + n * np.sin(TURN); y = -e * np.sin(TURN) + n * np.cos(TURN)
    def one(a, half): s = a.shape[0]; return map_coordinates(a, [(half - y) / (2 * half) * s - .5, (x + half) / (2 * half) * s - .5], order=1, mode='nearest')
    k = np.clip((NEAR - 200 - np.maximum(abs(x), abs(y))) / 900, 0, 1); return one(maps[0], NEAR) * k + one(maps[1], FAR) * (1 - k)
smooth = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
base = 2078.
def shape(h, e, n):
    d = np.hypot(e, n); az = np.degrees(np.arctan2(e, n)) % 360; off = abs(az - 180)
    front = 1 - smooth(62, 104, off); h = h - base
    # In front: water as far as the foot of the range. Behind: low ground that starts at the beach.
    wet = h - 60 * (1 - smooth(5600, 8200, d)); dry = np.maximum(h, 2) * smooth(150, 2600, d) + 2.2 * (1 - smooth(150, 2600, d))
    return wet * front + dry * (1 - front)
A, D = 1024, 256
az = np.arange(A) / A * 2 * np.pi; fine = 8
d = 60 * 750 ** (np.arange(D * fine) / (D * fine - 1))
e, n = np.sin(az)[:, None] * d, np.cos(az)[:, None] * d
h = shape(pick((near, far), e, n), e, n) - d ** 2 / 2 / 6371000 * 0
k = np.arange(D); idx = np.round(k / (D - 1) * (D * fine - 1)).astype(int)
crest = maximum_filter1d(h, fine, axis=1)[:, idx]; plain = h[:, idx]
q = np.clip(np.round(np.where(crest > 60, .75 * crest + .25 * plain, plain) / 2), -20, 4000).astype(np.int16)
delta = np.diff(q, axis=1, prepend=0); delta = np.diff(delta, axis=0, prepend=0)
raw = ((delta << 1) ^ (delta >> 15)).astype('<u2')
planes = np.concatenate([(raw & 255).astype('u1').ravel(), (raw >> 8).astype('u1').ravel()])
open(f'{out}/land.bin', 'wb').write(gzip.compress(planes.tobytes(), 9, mtime=0))
tiles = []
for size, half in ((1024, 11000), (1024, 45000)):
    t = ((np.arange(size) + .5) / size * 2 - 1) * half; px = 2 * half / size; e, n = np.meshgrid(t, -t)
    a = gaussian_filter(shape(pick((near, far), e, n), e, n), .6); gy, gx = np.gradient(a); se, sn = gx / px, -gy / px
    l = np.sqrt(1 + se ** 2 + sn ** 2); tiles.append(np.concatenate([se / l, sn / l], 1))
im = Image.fromarray(np.clip(np.concatenate(tiles) * 127.5 + 127.5, 0, 255).astype('u1'))
im.save(f'{out}/land-normal.webp', quality=48, method=6)
print('land', os.path.getsize(f'{out}/land.bin'), 'slopes', os.path.getsize(f'{out}/land-normal.webp'), 'top', h.max(), 'angle', np.degrees(np.arctan(h / d)).max(), 'front', [round(float(np.degrees(np.arctan(h[int((180 + o) / 360 * 1024)] / d)).max()), 1) for o in range(-45, 50, 5)])
