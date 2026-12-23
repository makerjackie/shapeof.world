"""Magnetic field lines of the Earth from the T89 model (Tsyganenko 1989, through geopack), on a quiet, a restless and a stormy day.
Only the northern half is kept: from the ground to the middle plane, or until the line is lost down the tail. The southern half is its mirror image.
Dipole tilt is left out. Output: 36 lines x 48 points x 3 days, x (to the Sun), y (to dusk), z (north), in 1/400 of an Earth radius."""
import sys
import numpy as np
from geopack import geopack, t89
geopack.recalc(0); N = 48
def b(p, k):
    x, y, z = p; r2 = x * x + y * y + z * z; r5 = r2 ** 2.5; m = -29950.
    e = t89.t89(k, 0., x, y, z)
    return np.array([3 * m * z * x / r5 + e[0], 3 * m * z * y / r5 + e[1], m * (3 * z * z - r2) / r5 + e[2]])
def trace(lat, hour, k):
    a, c = np.radians(hour * 15), np.radians(lat); p = np.array([-np.cos(c) * np.cos(a), -np.cos(c) * np.sin(a), np.sin(c)]); out = [p]
    for _ in range(9000):
        r = np.linalg.norm(p); h = np.clip(.04 * r, .02, .25); f = lambda q: -(v := b(q, k)) / np.linalg.norm(v)
        q = p + h * f(p + h / 2 * f(p))
        if q[2] < 0: t = p[2] / (p[2] - q[2]); out.append(p + (q - p) * t); break
        p = q; out.append(p)
        if p[0] < -58 or np.linalg.norm(p) > 60: break
    return np.array(out)
def even(l):
    r = np.linalg.norm(l, axis=1); d = np.linalg.norm(np.diff(l, axis=0), axis=1); w = np.r_[0, np.cumsum(d / (.5 + .25 * (r[1:] + r[:-1])) ** .75)]; w /= w[-1]
    return np.stack([np.interp(np.linspace(0, 1, N), w, l[:, i]) for i in range(3)], 1)
feet = [(la, 0) for la in (60, 63.5, 66, 68, 70, 73, 77, 82)] + [(la, 12) for la in (60, 65, 69, 72, 75, 78, 81, 85)] + [(la, h) for h in (3, 6, 9, 15, 18, 21) for la in (62, 68, 75)] + [(79, 3), (79, 21)]
lines = np.array([[even(trace(la, h, k)) for la, h in feet] for k in (1, 4, 7)])
print(lines.shape, lines.min(axis=(1, 2)), lines.max(axis=(1, 2)))
for i, f in enumerate(feet[:16]): print(f, [np.round(lines[k, i, -1], 1).tolist() for k in range(3)])
np.round(lines * 400).clip(-32767, 32767).astype('<i2').tofile(sys.argv[1] + '/field.bin')
