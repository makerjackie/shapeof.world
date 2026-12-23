"""Draws moon-ground.webp: hills on the Moon seen through a long lens, lit from behind.

Made-up ground, not a real place: broken noise plus a few thousand craters whose sizes
follow the usual rule (ten times smaller, about a hundred times as many). The light
stands ahead and a little to the right, higher than the Earth hangs, so the ground can be read. Brightness is the picture,
alpha is the outline against the sky. 16 by 7.6 degrees, horizon 5.6 degrees from the bottom.
Run: python lunar_ground.py; cwebp -q 62 -alpha_q 90 moon-ground.png -o ../moon-ground.webp
"""
import numpy as np
from scipy.ndimage import map_coordinates, gaussian_filter
from PIL import Image
rng = np.random.default_rng(41)

def craters(h, cell, count, dmin, dmax, power=2.0, fresh=.6):
    n0, n1 = h.shape
    d = dmin * (1 - rng.random(count) * (1 - (dmin / dmax) ** power)) ** (-1 / power)
    for D in np.sort(d)[::-1]:
        r = D / 2 / cell; R = int(r * 2.4) + 2
        cy, cx = rng.integers(0, n0), rng.integers(0, n1)
        yy, xx = np.mgrid[-R:R + 1, -R:R + 1]; q = np.hypot(yy, xx) / max(r, .7)
        age = rng.uniform(fresh * .4, 1)
        bowl = np.where(q < 1, (q ** 2 - 1) * .19 + .04, .04 * np.maximum(q, 1) ** -3.2) * np.clip((2.4 - q) / .8, 0, 1)
        np.add.at(h, ((cy + yy) % n0, (cx + xx) % n1), bowl * D * age)
    return h

def rough(n0, n1, cell, beta, scale):
    f = np.sqrt(np.fft.fftfreq(n0, cell)[:, None] ** 2 + np.fft.rfftfreq(n1, cell)[None] ** 2); f[0, 0] = 1
    a = f ** (-beta / 2); a[0, 0] = 0
    g = np.fft.irfft2(a * np.exp(2j * np.pi * rng.random(a.shape)), (n0, n1)); return g / g.std() * scale

# Far ground: 6 m cells, 7.4 km wide, 18 km deep.
C1 = 6.; N1 = (3000, 1240)
big = rough(*N1, C1, 3.7, 62.) + rough(*N1, C1, 2.6, 5.)
big = craters(big, C1, 2600, 30, 1100)
z = np.arange(N1[0]) * C1
# A gentle fall in front, then hills that rise towards the skyline.
big += -38 * np.exp(-((z - 1500) / 1300.) ** 2)[:, None] + (np.clip((z - 5200) / 5200, 0, 1) ** 1.4 * 330)[:, None]
x = (np.arange(N1[1]) - N1[1] / 2) * C1
big += (np.clip((z - 6000) / 5000, 0, 1)[:, None] * (150 * np.exp(-((x + 1450) / 820.) ** 2) + 215 * np.exp(-((x - 1900) / 900.) ** 2) - 70 * np.exp(-(x / 700.) ** 2))[None])
# Close ground: 0.5 m cells, tiled.
C2 = .5; near = rough(1536, 1536, C2, 3.2, .26); near = craters(near, C2, 1500, 4, 90, 1.7)

def height(X, Z):
    a = map_coordinates(big, [Z / C1, X / C1 + N1[1] / 2], order=1, mode='nearest')
    b = map_coordinates(near, [(Z / C2) % 1536, (X / C2) % 1536], order=1, mode='wrap')
    return a + b

W, H = 2240, 1064; AZ, LOW, HIGH = 8., -5.6, 2.0
eye = height(np.array([0.]), np.array([60.]))[0] + 95
az = np.radians(np.linspace(-AZ, AZ, W)); el = np.radians(np.linspace(HIGH, LOW, H))
A, E = np.meshgrid(az, el); sa, ca, te = np.sin(A).ravel(), np.cos(A).ravel(), np.tan(E).ravel()
t = np.full(W * H, 260.); hit = np.zeros(W * H, bool); last = t.copy()
curve = 1 / (2 * 1737400.)
while True:
    live = ~hit & (t < 17600)
    if not live.any(): break
    k = np.flatnonzero(live); tk = t[k]
    y = eye + te[k] * tk + tk * tk * curve
    gap = y - height(sa[k] * tk, 60 + ca[k] * tk)
    down = gap <= 0
    hit[k[down]] = True
    g = k[~down]; last[g] = t[g]
    t[g] += np.clip(gap[~down] * 1.1, tk[~down] * .0009, 160)
# Refine by halving.
k = np.flatnonzero(hit); lo, hi = last[k], t[k]
for _ in range(12):
    m = (lo + hi) / 2; y = eye + te[k] * m + m * m * curve; under = y - height(sa[k] * m, 60 + ca[k] * m) <= 0
    hi = np.where(under, m, hi); lo = np.where(under, lo, m)
T = hi; X, Z = sa[k] * T, 60 + ca[k] * T
e = np.clip(T * 1.6e-4, .5, 6.)
hx = (height(X + e, Z) - height(X - e, Z)) / (2 * e); hz = (height(X, Z + e) - height(X, Z - e)) / (2 * e)
n = np.stack([-hx, np.ones_like(hx), -hz]); n /= np.sqrt((n ** 2).sum(0))
up, side = np.radians(21), np.radians(38); L = np.array([np.sin(side) * np.cos(up), np.sin(up), np.cos(side) * np.cos(up)])
mu0 = np.clip(n[0] * L[0] + n[1] * L[1] + n[2] * L[2], 0, 1)
v = np.stack([-sa[k], -te[k], -ca[k]]); v /= np.sqrt((v ** 2).sum(0)); mu = np.clip((n * v).sum(0), .02, 1)
# Shadows: walk towards the light, soft by how narrowly it is missed.
Y = height(X, Z); clear = np.ones(len(T)); s = 3.
while s < 1500:
    clear = np.minimum(clear, np.clip(.5 + (Y + s * L[1] + .15 - height(X + s * L[0], Z + s * L[2])) / (s * .03 + .25), 0, 1)); s *= 1.16
grain = 1 + .16 * (map_coordinates(rng.normal(size=(512, 512)), [(Z * 1.3) % 512, (X * 1.3) % 512], order=1, mode='wrap'))
shade = (mu0 / (mu0 + mu * .55 + .08) * (.12 + .88 * clear) + .03) * np.clip(grain, .5, 1.5)
img = np.zeros(W * H); img[k] = shade; img = img.reshape(H, W); mask = hit.reshape(H, W).astype(float)
print('light', np.percentile(shade, [5, 50, 95, 99.5]))
img = np.clip(img / np.percentile(shade, 99.3), 0, 1) ** (1 / 2.2)
rgb = (np.repeat(img[..., None], 3, 2) * 255).astype(np.uint8)
a = (gaussian_filter(mask, .7) * 255).astype(np.uint8)
Image.fromarray(np.dstack([rgb, a]), 'RGBA').save('moon-ground.png')
Image.fromarray((rgb * (mask[..., None])).astype(np.uint8)).save('moon-ground-look.jpg', quality=88)
