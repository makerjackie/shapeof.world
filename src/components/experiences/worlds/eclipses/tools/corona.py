"""Draws corona.webp: the Sun's corona seen edge-on, unrolled around the Sun.

Nothing here is a photograph. A made-up magnetic Sun (weak poles, two belts of
active regions) is extended into space the way solar physicists do it (a potential
field with a source surface at 2.5 solar radii). Hot gas follows the field lines, so
several hundred thousand of them are traced and added up along the line of sight.
Across: 360 degrees counterclockwise from solar north. Down: 1 to 6 solar radii,
evenly in log radius, with the average fall-off taken out (the shader puts it back).
The bottom strip holds the pink prominences, 1 to 1.12 solar radii.
Run: python corona.py [seed] [batches]; python corona2.py; cwebp corona.png
"""
import sys
import numpy as np
from scipy.special import sph_harm_y
from scipy.ndimage import gaussian_filter, gaussian_filter1d, map_coordinates
from PIL import Image

SEED, BATCHES = (int(a) for a in (sys.argv[1:3] + ['81', '14'][len(sys.argv) - 1:]))
rng = np.random.default_rng(SEED)
RS, L = 2.5, 28
# The Sun's surface field on a grid: polar caps plus tilted pairs of active regions.
nt, np_ = 180, 360
th = (np.arange(nt) + .5) / nt * np.pi
ph = (np.arange(np_)) / np_ * 2 * np.pi
T, P = np.meshgrid(th, ph, indexing='ij')
unit = lambda t, p: np.stack([np.sin(t) * np.cos(p), np.sin(t) * np.sin(p), np.cos(t)], -1)
S = unit(T, P)
Br = .62 * np.sign(np.cos(T)) * np.abs(np.cos(T)) ** 7 + .05 * np.cos(T)
# A lean and a wobble, so that streamers stand at several latitudes instead of one flat sheet.
a, b, c = rng.random(3) * 6.283
Br += .22 * np.sin(T) * np.cos(P + a) + .24 * np.sin(T) * np.cos(T) * np.cos(P + b) * 2 + .22 * np.sin(T) ** 2 * np.cos(2 * P + c)
for l in range(2, 7):
    for m in range(0, l + 1): Br += .26 * rng.normal() * np.real(sph_harm_y(l, m, T, P) * np.exp(1j * rng.random() * 6.283)) * (1 if m == 0 else 1.4)
for _ in range(34):
    south = rng.random() < .5
    lat = np.radians(rng.normal(17, 6)) * (-1 if south else 1)
    lon = rng.random() * 2 * np.pi
    sep = np.radians(rng.uniform(6, 15)); tilt = np.radians(rng.normal(8, 6)) * (-1 if south else 1)
    size = np.radians(rng.uniform(3.5, 7.5)); power = rng.uniform(1.2, 5) * (-1 if south else 1)
    for sgn in (1, -1):
        c = unit(np.pi / 2 - lat + sgn * sep / 2 * np.sin(tilt), lon + sgn * sep / 2 * np.cos(tilt))
        Br += sgn * power * np.exp(-(1 - S @ c) / size ** 2 * 1.0)
Br -= (Br * np.sin(T)).sum() / np.sin(T).sum()

# Spherical-harmonic fit, then the field between the surface and the source surface.
dA = np.sin(T) * (np.pi / nt) * (2 * np.pi / np_)
nr = 48
rr = np.linspace(1, RS, nr)
BR = np.zeros((nr, nt, np_)); PHI = np.zeros((nr, nt, np_))
for l in range(1, L + 1):
    for m in range(0, l + 1):
        Y = sph_harm_y(l, m, T, P)
        g = (Br * np.conj(Y) * dA).sum() * np.exp(-.0016 * l * l)
        w = (1 if m == 0 else 2)
        ang = w * np.real(g * Y)
        q = RS ** -(2 * l + 1)
        f = (rr ** -(l + 1.) - q * rr ** float(l)) / (l + 1 + l * q)
        df = (-(l + 1) * rr ** -(l + 2.) - q * l * rr ** (l - 1.)) / (l + 1 + l * q)
        PHI += f[:, None, None] * ang; BR += -df[:, None, None] * ang
BT = -np.gradient(PHI, th, axis=1) / rr[:, None, None]
wrap = np.concatenate([PHI[:, :, -1:], PHI, PHI[:, :, :1]], 2)
BP = -((wrap[:, :, 2:] - wrap[:, :, :-2]) / (2 * 2 * np.pi / np_)) / (rr[:, None, None] * np.sin(th)[None, :, None])
F = np.stack([BR, BT, BP]).astype(np.float32)
F = np.concatenate([F, F[..., :1]], -1)
ss = BR[-1]; ssn = ss / np.sqrt((ss ** 2).mean())

def field(r, t, p):
    c = np.stack([(r - 1) / (RS - 1) * (nr - 1), t / np.pi * nt - .5, (p % (2 * np.pi)) / (2 * np.pi) * np_])
    return np.stack([map_coordinates(F[i], c, order=1, mode='nearest') for i in range(3)])

NA, NRAD, RMAX, STRIP = 2048, 448, 6., 64
sheet = np.zeros(NA * NRAD); lr = np.log(RMAX)

def deposit(xyz, w):
    # Seen from +x: north up, position angle runs from north through the left (east) limb.
    y, z = xyz[1], xyz[2]
    p = np.hypot(y, z); r = np.sqrt(p * p + xyz[0] ** 2)
    ok = (p > .985) & (p < RMAX) & ~((xyz[0] < 0) & (p < 1))
    p, r, y, z, w = p[ok], r[ok], y[ok], z[ok], np.broadcast_to(w, ok.shape)[ok]
    a = (np.arctan2(-y, z) / (2 * np.pi)) % 1 * NA
    b = np.log(np.maximum(p, 1)) / lr * NRAD
    w = w * (p / r) ** 5.5
    a0 = np.floor(a).astype(int); b0 = np.floor(b).astype(int); fa = a - a0; fb = b - b0
    for da, wa in ((0, 1 - fa), (1, fa)):
        for db, wb in ((0, 1 - fb), (1, fb)):
            bb = b0 + db; k = bb < NRAD
            np.add.at(sheet, bb[k] * NA + (a0[k] + da) % NA, (w * wa * wb)[k])

batches, N = BATCHES, 26000
for batch in range(batches):
    t = np.arccos(rng.uniform(-1, 1, N)); p = rng.random(N) * 2 * np.pi; r = np.full(N, 1.004)
    B = field(r, t, p); sgn = np.where(B[0] >= 0, 1., -1.)
    strength = np.sqrt((B ** 2).sum(0))
    # Bundles of neighbouring lines share their brightness, which makes threads.
    bundle = np.exp(rng.normal(0, 1.25, N))
    alive = np.ones(N, bool); closed = np.zeros(N, bool); path = []; ds = .022
    for step in range(420):
        B = field(r, t, p); n = np.sqrt((B ** 2).sum(0)) + 1e-9; b = B / n * sgn
        rm = r + b[0] * ds / 2; tm = t + b[1] / r * ds / 2; pm = p + b[2] / (r * np.sin(np.clip(t, .02, np.pi - .02))) * ds / 2
        B = field(np.clip(rm, 1, RS), tm, pm); n = np.sqrt((B ** 2).sum(0)) + 1e-9; b = B / n * sgn
        r2 = r + b[0] * ds; t2 = t + b[1] / r * ds; p2 = p + b[2] / (r * np.sin(np.clip(t, .02, np.pi - .02))) * ds
        r = np.where(alive, r2, r); t = np.clip(np.where(alive, t2, t), .001, np.pi - .001); p = np.where(alive, p2, p)
        down = alive & (r <= 1.0) & (step > 0); closed |= down
        alive &= (r > 1.0) & (r < RS)
        path.append((r.astype(np.float32).copy(), t.astype(np.float32).copy(), p.astype(np.float32).copy(), alive.copy()))
        if not alive.any(): break
    opened = ~closed & (r >= RS * .98)
    top = np.max([q[0] for q in path], 0)
    sheetness = np.exp(-(np.abs(map_coordinates(ssn, [t / np.pi * nt - .5, (p % (2 * np.pi)) / (2 * np.pi) * np_], order=1, mode='nearest')) / .42) ** 1.4)
    w = np.where(closed, 1.05 * np.clip((top - 1) / .25, .22, 1.5), np.where(opened, .16 + .5 * sheetness, 0)) * bundle
    for rp, tp, pp, al in path:
        if not al.any(): continue
        x = unit(tp[al], pp[al]).T * rp[al]
        deposit(x, w[al] * ds)
    # Beyond the source surface the wind drags every open line straight out.
    k = opened; d = unit(t[k], p[k]).T; q = RS
    while q < 9: deposit(d * q, w[k] * q * .012); q *= 1.012
    # Streamers: gas piles up where the field changes sign far out. Start on the source surface there, go both ways.
    t = np.arccos(rng.uniform(-1, 1, N)); p = rng.random(N) * 2 * np.pi
    near = np.abs(map_coordinates(ssn, [t / np.pi * nt - .5, p / (2 * np.pi) * np_], order=1, mode='nearest'))
    k = near < 1.1; t, p, near = t[k], p[k], near[k]; M = len(t); r = np.full(M, RS - .004)
    w = 3.3 * np.exp(-(near / .42) ** 1.5) * np.exp(rng.normal(0, 1.0, M))
    d = unit(t, p).T; q = RS
    while q < 9: deposit(d * q, w * q * .012); q *= 1.012
    B = field(r, t, p); sgn = np.where(B[0] >= 0, -1., 1.); alive = np.ones(M, bool)
    for step in range(260):
        B = field(np.clip(r, 1, RS), t, p); b = B / (np.sqrt((B ** 2).sum(0)) + 1e-9) * sgn
        r = np.where(alive, r + b[0] * ds, r); t = np.clip(np.where(alive, t + b[1] / np.maximum(r, 1) * ds, t), .001, np.pi - .001); p = np.where(alive, p + b[2] / (np.maximum(r, 1) * np.sin(np.clip(t, .02, np.pi - .02))) * ds, p)
        alive &= (r > 1) & (r < RS)
        if not alive.any(): break
        deposit(unit(t[alive], p[alive]).T * r[alive], w[alive] * ds * .42 * np.clip((r[alive] - 1.3) / 1.2, 0, 1) ** 1.5)
    print('batch', batch, 'closed', closed.mean().round(2), 'open', opened.mean().round(2), flush=True)

img = sheet.reshape(NRAD, NA)
np.save('sheet.npy', img)
