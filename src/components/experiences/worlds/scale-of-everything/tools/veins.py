"""Vein pattern of a lotus leaf: about 22 main veins from the middle, each forking on its way out. Drawn here, no photograph."""
import numpy as np, sys
from PIL import Image, ImageDraw
from scipy.ndimage import gaussian_filter
n = 4096; rng = np.random.default_rng(3); im = Image.new('F', (n, n), 0); d = ImageDraw.Draw(im); K = 22
def line(a, r0, r1, w0, w1, bend, v, steps=60):
    last = None
    for k in range(steps + 1):
        t = k / steps; r = r0 + (r1 - r0) * t; q = a + bend * t * t; p = (n / 2 + r * np.cos(q) * n / 2, n / 2 - r * np.sin(q) * n / 2)
        if last: w = w0 + (w1 - w0) * t; d.line([last, p], fill=v, width=max(1, int(round(w))))
        last = p
    return a + bend
def grow(a, r, w, spread, depth):
    if r > .985: return
    end = min(1.0, r + rng.uniform(.20, .30) * (1.35 if depth == 0 else 1)); b = line(a, r, end, w, w * .72, rng.normal(0, .012), 1.0 - .13 * depth)
    if depth > 4: return
    for s in (-1, 1): grow(b + 0, end, w * .62, spread * .5, depth + 1) if False else side(b, end, w * .62, s * spread * rng.uniform(.8, 1.2), depth + 1)
def side(a, r, w, off, depth):
    """A fork leaves at an angle, then runs outwards again."""
    end = min(1.0, r + rng.uniform(.13, .2)); line(a, r, end, w, w * .8, off, 1.0 - .13 * depth); b = a + off
    if end < .985 and depth < 5:
        for s in (-1, 1): side(b, end, w * .7, s * abs(off) * .48 * rng.uniform(.85, 1.15), depth + 1)
for k in range(K):
    a = 2 * np.pi * (k + rng.uniform(-.12, .12)) / K; r = rng.uniform(.34, .5); line(a, .035, r, 15, 9, 0, 1.)
    for s in (-1, 1): side(a, r, 7.5, s * np.pi / K * .5, 1)
a = np.asarray(im); v = gaussian_filter(a, 1.6); broad = gaussian_filter(a, 16); out = np.clip(v * .95 + broad * .5, 0, 1); yy, xx = np.mgrid[0:n, 0:n]; r = np.hypot(xx - n / 2, yy - n / 2) / (n / 2); out = np.maximum(out, np.clip((.045 - r) / .012, 0, 1))
Image.fromarray((out * 255).astype(np.uint8)).save('veins.png')
