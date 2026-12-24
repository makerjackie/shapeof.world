"""Makes the sun-limb and sun-disc pictures from SDO/AIA JP2 files fetched through the Helioviewer API. Usage: bake_sun.py <src folder> <out folder>"""
import sys, numpy as np
from PIL import Image, ImageFilter
src, out = sys.argv[1], sys.argv[2]
def channel(name): return np.asarray(Image.open(f'{src}/{name}')).astype(np.float32) / 255
def blur(a, r):
    k = int(r * 3); g = np.exp(-.5 * (np.arange(-k, k + 1) / r) ** 2).astype(np.float32); g /= g.sum()
    for axis in (0, 1):
        p = np.pad(a, [(k, k) if i == axis else (0, 0) for i in (0, 1)], 'edge'); s = np.zeros_like(a)
        for i, w in enumerate(g): s += w * (p[i:i + a.shape[0]] if axis == 0 else p[:, i:i + a.shape[1]])
        a = s
    return a
def curve(x, pts): return np.interp(x, *zip(*pts)).astype(np.float32)
# --- the Sun: 304 angstrom (red-orange) under 171 angstrom (gold), 31 August 2012, 19:48 UTC
a, b = channel('s304_1948.jp2'), channel('s171_1948.jp2')
n = 4096; y, x = np.mgrid[0:n, 0:n].astype(np.float32); r = np.hypot(x - 2047.5, y - 2047.5) / 1589
off = np.clip((r - .985) / .03, 0, 1)
# Off the disc the counts are low: smooth where it is dark, keep the bright threads.
for k in (0, 1):
    c = (a, b)[k]; soft = blur(c, 5); keep = np.clip((c * 0 + soft - .10) / .20, 0, 1); d = c * keep + soft * (1 - keep)
    c = c * (1 - off) + d * off
    c = np.maximum(c + .55 * (c - blur(c, 6)) * (1 - off * .6), 0)  # a little crisper
    if k: b = c
    else: a = c
a = np.maximum(a - .055 * off, 0); b = np.maximum(b - .05 * off, 0)
A = curve(a, [(0, 0), (.14, .02), (.3, .13), (.42, .27), (.55, .46), (.7, .72), (1, 1.05)])
B = curve(b, [(0, 0), (.1, .01), (.25, .08), (.45, .30), (.7, .66), (1, 1.15)])
# Red to orange to pale gold, as in SDO's own pictures; the hotter gas in 171 pulls towards gold.
stops = [(0, (0, 0, 0)), (.08, (.055, .010, .001)), (.22, (.26, .055, .004)), (.42, (.66, .19, .014)), (.62, (1.05, .43, .045)), (.85, (1.35, .82, .20)), (1.2, (1.6, 1.3, .75)), (2.2, (2.2, 2.1, 1.8))]
L = A + .8 * B; light = np.stack([curve(L, [(q, c[k]) for q, c in stops]) for k in range(3)], -1)
light += B[..., None] * np.array([.10, .16, .07], np.float32)
edge = np.minimum.reduce([x, y, n - 1 - x, n - 1 - y]); light *= np.clip(edge / 170, 0, 1)[..., None] ** 1.3
shown = 1 - np.exp(-1.25 * light); shown = np.clip(shown, 0, 1) ** (1 / 2.2)
full = Image.fromarray((shown * 255 + .5).astype(np.uint8))
full.resize((1024, 1024), Image.LANCZOS).save(f'{out}/sun-disc.png')
full.crop((0, 600, 2560, 3560)).resize((1920, 2220), Image.LANCZOS).save(f'{out}/sun-limb.png')
full.crop((0, 1000, 2560, 3000)).resize((1280, 1000), Image.LANCZOS).save(f'{out}/look.jpg', quality=90)
