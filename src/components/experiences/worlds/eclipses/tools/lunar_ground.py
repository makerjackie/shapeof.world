"""Draws moon-ground.webp: hills and craters near the Moon's north pole, looking towards the Earth.

The land is real: heights measured by NASA's laser on LRO (LOLA, LDEM_80N_20M, 20 m a step,
https://imbrium.mit.edu/DATA/LOLA_GDR/POLAR/IMG/LDEM_80N_20M.IMG, rows 14700 to 21699 are enough,
kept as n0.bin to n3.bin with 1750 rows each). The laser does not see anything smaller than some
60 m, so little craters are added on top, with the usual rule for their number (ten times smaller,
about a hundred times as many). Near the pole the Earth always hangs low, right above the horizon
in the middle of this picture. The light comes from that side too, but stands higher and more to
the right than it would, so the ground can be read. Brightness is the picture, alpha is the outline
against the sky. 24 by 7.6 degrees, horizon 5.6 degrees from the bottom.

Run: python lunar_ground.py FOLDER_WITH_HEIGHTS [look | map | draw X_KM Y_KM EYE_M [WIDTH]]
     (the picture in use: draw 21.02 9.06 60)
     cwebp -m 6 -q 45 -resize 2688 0 -alpha_q 90 moon-ground.png -o ../moon-ground.webp
"""
import sys
import numpy as np
from scipy.ndimage import map_coordinates, gaussian_filter, spline_filter, zoom
from PIL import Image, ImageDraw, ImageFilter

FOLDER, WHAT = sys.argv[1], sys.argv[2] if len(sys.argv) > 2 else 'look'
CELL, FIRST, POLE, HALF, MOON = 20., 14700, 15199.5, 2600, 1737400.
land = np.concatenate([np.fromfile(f'{FOLDER}/n{i}.bin', '<i2').reshape(-1, 30400)[:, 15200 - HALF:15200 + HALF] for i in range(4)]).astype(np.float32) * .5
rng = np.random.default_rng(41)

# x runs to the right of someone at the pole who faces the Earth, y runs towards the Earth. Metres.
def cell(x, y): return y / CELL + POLE - FIRST, HALF - .5 - x / CELL

def pits(size, step, dmin, dmax, share):
    """A tile of small craters, as many as fit before they wear each other away, times `share`."""
    h = np.zeros((size, size), np.float32); count = int(.08 / dmin ** 2 * (size * step) ** 2 * share)
    d = dmin * (1 - rng.random(count) * (1 - (dmin / dmax) ** 2)) ** -.5
    for D in np.sort(d)[::-1]:
        r = D / 2 / step; R = int(r * 2.4) + 2; cy, cx = rng.integers(0, size, 2)
        yy, xx = np.mgrid[-R:R + 1, -R:R + 1]; q = np.hypot(yy + rng.uniform(-.5, .5), xx + rng.uniform(-.5, .5)) / max(r, .7)
        deep = .02 + .16 * rng.random() ** 2.2
        bowl = np.where(q < 1, (q ** 2 - 1) * deep + deep * .22, deep * .22 * np.maximum(q, 1) ** -3.2) * np.clip((2.4 - q) / .8, 0, 1)
        np.add.at(h, ((cy + yy) % size, (cx + xx) % size), bowl * D)
    return h

def rough(size, step, beta, scale):
    f = np.sqrt(np.fft.fftfreq(size, step)[:, None] ** 2 + np.fft.rfftfreq(size, step)[None] ** 2); f[0, 0] = 1
    a = f ** (-beta / 2); a[0, 0] = 0; g = np.fft.irfft2(a * np.exp(2j * np.pi * rng.random(a.shape)), (size, size)); return (g / g.std() * scale).astype(np.float32)

fine = WHAT == 'draw'
tiles = [(4., pits(1792, 4., 26, 190, .55))] + ([(.5, pits(1536, .5, 3.4, 26, .6) + rough(1536, .5, 3.0, .10))] if fine else [])
smooth = spline_filter(land, order=3) if fine else land

def height(x, y):
    r, c = cell(x, y); out = map_coordinates(smooth, [r, c], order=3 if fine else 1, prefilter=False, mode='nearest')
    for step, tile in tiles: n = len(tile); out = out + map_coordinates(tile, [(y / step) % n, (x / step) % n], order=1, mode='grid-wrap')
    return out

def draw(px, py, rise, wide, W, H, low=-5.6, high=2.0, reach=130e3):
    eye = height(np.array([px]), np.array([py]))[0] + rise; angle = np.radians(wide) / W
    az = np.radians(np.linspace(-wide / 2, wide / 2, W)); el = np.radians(np.linspace(high, low, H))
    A, E = np.meshgrid(az, el); sa, ca, te = np.sin(A).ravel(), np.cos(A).ravel(), np.tan(E).ravel()
    t = np.full(W * H, 120.); hit = np.zeros(W * H, bool); last = t.copy(); curve = 1 / (2 * MOON); live = np.arange(W * H)
    while len(live):
        tk = t[live]; gap = eye + te[live] * tk + tk * tk * curve - height(px + sa[live] * tk, py + ca[live] * tk); down = gap <= 0
        hit[live[down]] = True; go = live[~down]; last[go] = t[go]
        t[go] += np.clip(gap[~down] * .9, np.maximum(tk[~down] * angle * 6, 1.), 400); live = go[t[go] < reach]
    k = np.flatnonzero(hit); lo, hi = last[k], t[k]
    # Refine by halving.
    for _ in range(12):
        m = (lo + hi) / 2; under = eye + te[k] * m + m * m * curve - height(px + sa[k] * m, py + ca[k] * m) <= 0; hi = np.where(under, m, hi); lo = np.where(under, lo, m)
    T = hi; X, Y = px + sa[k] * T, py + ca[k] * T; e = np.clip(T * angle * 1.2, .5 if fine else 4., 40.)
    hx = (height(X + e, Y) - height(X - e, Y)) / (2 * e); hy = (height(X, Y + e) - height(X, Y - e)) / (2 * e)
    n = np.stack([-hx, np.ones_like(hx), -hy]); n /= np.sqrt((n ** 2).sum(0))
    up, side = np.radians(13), np.radians(40); L = np.array([np.sin(side) * np.cos(up), np.sin(up), np.cos(side) * np.cos(up)])
    mu0 = np.clip((n * L[:, None]).sum(0), 0, 1); v = np.stack([-sa[k], -te[k], -ca[k]]); v /= np.sqrt((v ** 2).sum(0)); mu = np.clip((n * v).sum(0), .02, 1)
    # Shadows: walk towards the light, soft by how narrowly it is missed.
    Z = height(X, Y); clear = np.ones(len(T)); s = 2. if fine else 12.
    while s < 16000: clear = np.minimum(clear, np.clip(.5 + (Z + s * L[1] + .1 - height(X + s * L[0], Y + s * L[2])) / (s * .035 + .2), 0, 1)); s *= 1.17
    img = np.zeros(W * H); img[k] = mu0 / (mu0 + mu * .6 + .06) * clear + .035 * (.4 + .6 * n[1]); far = np.zeros(W * H); far[k] = T
    return img.reshape(H, W), hit.reshape(H, W).astype(float), far.reshape(H, W), eye

def save(img, mask, name, top):
    lit = np.clip(img / top, 0, 1) ** (1 / 2.2); rgb = (np.repeat(lit[..., None], 3, 2) * 255).astype(np.uint8)
    if name.endswith('.png'): Image.fromarray(np.dstack([rgb, (gaussian_filter(mask, .6) * 255).astype(np.uint8)]), 'RGBA').save(name)
    else: Image.fromarray((rgb * mask[..., None]).astype(np.uint8)).save(name, quality=88)

if WHAT == 'map':
    # The land from above: the pole near the top, the Earth's side at the bottom.
    small = zoom(land[::4, ::4], .5, order=1); gy, gx = np.gradient(small, CELL * 8); im = Image.fromarray((np.clip(.55 + (gx - gy) * 1.6, 0, 1) * 255).astype(np.uint8)); im.save('map.jpg', quality=85); print(im.size)
elif WHAT == 'look':
    # Views from twenty hilltops, to choose from.
    W, H = 620, 196; sheet = Image.new('RGB', (W * 2 + 10, (H + 8) * 10))
    for i, (x, y) in enumerate([(x, y) for y in (0, 12, 24, 38, 54) for x in (-24, -8, 8, 24)]):
        r, c = (int(v) for v in cell(x * 1000., y * 1000.)); b = land[r - 150:r + 150, c - 150:c + 150]; q = np.unravel_index(b.argmax(), b.shape); px, py = x * 1000. - (q[1] - 150) * CELL, y * 1000. + (q[0] - 150) * CELL
        img, mask, far, eye = draw(px, py, 60, 24, W, H); save(img, mask, 'one.jpg', max(1e-3, np.percentile(img[mask > 0], 99)))
        one = Image.open('one.jpg'); ImageDraw.Draw(one).text((6, 4), f'{i}: {px / 1000:.1f} {py / 1000:.1f} eye {eye:.0f} far {far.max() / 1000:.0f}', fill=(255, 220, 90)); sheet.paste(one, ((i % 2) * (W + 10), (i // 2) * (H + 8)))
    sheet.save('look.jpg', quality=88)
else:
    px, py, rise = [float(v) for v in sys.argv[3:6]]; W = int(sys.argv[6]) if len(sys.argv) > 6 else 3360; img, mask, far, eye = draw(px * 1000, py * 1000, rise, 24, W, W * 19 // 60); top = np.percentile(img[mask > 0], 99.4)
    print('eye', eye, 'light', np.percentile(img[mask > 0], [5, 50, 95, 99.4])); save(img, mask, 'moon-ground.png', top); save(img, mask, 'moon-ground-look.jpg', top)
    if (px, py, W) == (21.02, 9.06, 3360):
        # One wrong height stands there like a needle; the ground beside it goes over it.
        im = Image.open('moon-ground.png'); side = im.crop((2005, 694, 2095, 774)); soft = Image.new('L', side.size, 0); soft.paste(255, (10, 10, 80, 70)); im.paste(side, (1895, 670), soft.filter(ImageFilter.GaussianBlur(5))); im.save('moon-ground.png')
