"""Writes limb.ts: the true outline of the Moon as seen from Tarifa on 2 August 2027.

Heights: LOLA LDEM_16 (NASA/GSFC/MIT, Lunar Reconnaissance Orbiter),
https://imbrium.mit.edu/DATA/LOLA_GDR/CYLINDRICAL/IMG/LDEM_16.IMG
For every direction around the disc, the highest silhouette within 6 degrees of the limb.
python limb.py LDEM_16.IMG <sub-Earth longitude> <latitude> <position angle of the lunar north pole>
"""
import sys, base64
import numpy as np
path, lon0, lat0, C = sys.argv[1], *map(float, sys.argv[2:5])
H, W = 2880, 5760
dem = np.fromfile(path, '<i2').reshape(H, W) * .5 / 1000
R, N = 1737.4, 2048
r = np.radians
lo, la = r(lon0), r(lat0)
to = np.array([np.cos(la) * np.cos(lo), np.cos(la) * np.sin(lo), np.sin(la)])
pole = np.array([0, 0, 1.]); up = pole - to * (pole @ to); up /= np.linalg.norm(up)
# With lunar north up, celestial east (position angle 90) is on the left: towards smaller lunar longitudes.
left = np.cross(to, up)
left = -left if np.cross(np.array([0, 0, 1.]), to) @ left > 0 else left
pa = np.arange(N) / N * 2 * np.pi - r(C)
best = np.full(N, -99.)
for d in np.radians(np.arange(-6, 6.01, .03)):
    p = np.cos(d) * (np.cos(pa)[:, None] * up + np.sin(pa)[:, None] * left) + np.sin(d) * to
    la1 = np.degrees(np.arcsin(p[:, 2])); lo1 = np.degrees(np.arctan2(p[:, 1], p[:, 0])) % 360
    h = dem[np.clip(((90 - la1) * 16).astype(int), 0, H - 1), (lo1 * 16).astype(int) % W]
    best = np.maximum(best, (R + h) * np.cos(d) - R)
print('limb km', best.min(), best.max(), best.mean(), best.std())
q = np.clip(np.round((best + 6) / .06), 0, 255).astype(np.uint8)
open('limb.ts', 'w').write(f'''/**
 * Mountains and valleys on the Moon's edge as seen on 2 August 2027, from NASA's laser
 * height map (tools/limb.py): 2048 heights counterclockwise from celestial north,
 * one step is 60 m, 100 is sea level on a 1737.4 km Moon.
 */
export const LIMB = '{base64.b64encode(q.tobytes()).decode()}'
''')
