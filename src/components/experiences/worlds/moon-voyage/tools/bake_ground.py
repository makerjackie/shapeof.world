"""Cuts the real shape of the Moon into the five height tiles the world loads.

python3 bake_ground.py <folder with the downloads> <output folder>     (numpy, scipy, tifffile)

Needs, all NASA and free to use:
  nac.tif     NAC_DTM_APOLLO11.TIF, 2 m heights from the LRO narrow-angle cameras (NASA/GSFC/Arizona State University)
  sl_n.bin    rows for 4..0 N of SLDEM2015_512_00N_30N_000_045_FLOAT.IMG (LOLA and Kaguya, NASA/GSFC/MIT/JAXA)
  sl_s.bin    rows for 0..3 S of SLDEM2015_512_30S_00S_000_045_FLOAT.IMG
  ldem64.bin  rows for 10 N..10 S of LDEM_64.IMG (LOLA, NASA/GSFC/MIT)
A tile is: 'MOON', width, height, step in metres (2 floats: east, north), height unit, west edge, north edge,
then the heights as differences from their neighbours, two byte planes, deflated.
"""
import struct, sys, zlib
import numpy as np, tifffile
from scipy.ndimage import map_coordinates, gaussian_filter
src, out = sys.argv[1], sys.argv[2]
R = 1737400.0; RAD = np.pi / 180; LAT, LON = 0.67416, 23.47314            # Eagle, in the frame of the LRO maps
K = np.cos(LAT * RAD)

def save(name, h, sx, sy, unit, west, north):
    q = np.round(h / unit).astype(np.int64); q -= q.min(); base = float(np.round(h / unit).min() * unit)
    d = q.copy(); d[:, 1:] -= q[:, :-1]; e = d.copy(); e[1:] -= d[:-1]                 # each height guessed from left, up and up-left
    z = np.where(e >= 0, 2 * e, -2 * e - 1).astype(np.uint16); body = (z & 255).astype(np.uint8).tobytes() + (z >> 8).astype(np.uint8).tobytes()
    c = zlib.compressobj(9, zlib.DEFLATED, -15); packed = c.compress(body) + c.flush()
    open(f'{out}/{name}.bin', 'wb').write(b'MOON' + struct.pack('<II6f', h.shape[1], h.shape[0], sx, sy, unit, base, west, north) + packed)
    print(name, h.shape, 'range', h.min(), h.max(), 'KB', len(packed) // 1024)

nac = tifffile.TiffFile(f'{src}/nac.tif').pages[0].asarray().astype(np.float64); nac[nac < -1e30] = np.nan
def nac_at(x, y):
    lon, lat = LON + x / (R * K) / RAD, LAT + y / R / RAD
    return map_coordinates(nac, [(37496.0 - lat * RAD * R) / 2 - .5, ((lon - 180) * RAD * R + 4748754.0) / 2 - .5], order=1, cval=np.nan)
S = np.concatenate([np.fromfile(f'{src}/sl_n.bin', '<f4').reshape(-1, 23040), np.fromfile(f'{src}/sl_s.bin', '<f4').reshape(-1, 23040)]) * 1000.0
def sl_at(x, y, blur=0):
    lon, lat = LON + x / (R * K) / RAD, LAT + y / R / RAD; a = SB.get(blur)
    if a is None: a = SB[blur] = gaussian_filter(S, blur) if blur else S
    return map_coordinates(a, [(4 - lat) * 512 - .5, lon * 512 - .5], order=1, mode='nearest')
SB = {}
def grid(cx, cy, w, h, step): x = cx + (np.arange(w) - (w - 1) / 2) * step; y = cy - (np.arange(h) - (h - 1) / 2) * step; return x, y, np.meshgrid(x, y)

x, y, (X, Y) = grid(300, 0, 1024, 768, 2.0); fine = nac_at(X, Y); print('holes', np.isnan(fine).sum()); base = float(np.nanmean(fine[380:388, 358:366])); print('landing height', base)
off = float(np.nanmean(sl_at(X, Y) - fine)); print('SLDEM minus NAC', off)
fine = np.where(np.isnan(fine), sl_at(X, Y) - off, fine) - base; save('site', fine, 2, 2, 0.02, x[0], y[0])
x, y, (X, Y) = grid(9000, 0, 800, 640, 60.0); near = sl_at(X, Y) - off - base; save('near', near, 60, 60, 0.5, x[0], y[0])
x, y, (X, Y) = grid(210000, 4000, 1024, 336, 560.0); far = sl_at(X, Y, 3.2) - off - base; save('plain', far, 560, 560, 3, x[0], y[0])
D = np.fromfile(f'{src}/ldem64.bin', '<i2').reshape(1280, 23040).astype(np.float32) * .5
def strip(name, west, east, w, h):
    # in degrees: straight above the ground track, which stays within two degrees of the equator
    step = (east - west) / w; lon = west + (np.arange(w) + .5) * step; lat = (h / 2 - .5 - np.arange(h)) * step
    LO, LA = np.meshgrid(lon, lat); s = step * 64; a = gaussian_filter(D, max(0, s * .45 - .2)); v = map_coordinates(a, [(10 - LA) * 64 - .5, LO * 64 - .5], order=1, mode='nearest')
    save(name, v, step, step, 4, lon[0], lat[0])
strip('rise', 78, 108, 960, 480); strip('back', 162, 192, 960, 600)
