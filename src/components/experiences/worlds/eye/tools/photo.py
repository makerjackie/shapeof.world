"""Cuts two photographs into the layers the picture needs: the lids, the white behind them, and the iris.

    python3 photo.py <folder with the originals> <folder for the results>
    pnpm assets:shrink <folder for the results>

Originals (see ../SOURCE.md for the people who took them and the licences), saved under these names:
    lids.jpg   Blue eye (DSCF4057).jpg
    iris.jpg   Green iris.jpg
Needs numpy, scipy and Pillow.
"""
import json, pathlib, sys
import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage as nd

src, out = map(pathlib.Path, sys.argv[1:3]); out.mkdir(parents=True, exist_ok=True); Image.MAX_IMAGE_PIXELS = None
trace = json.loads((pathlib.Path(__file__).parent / '../art/lids.json').read_text())
linear = lambda s: np.where(s <= .04045, s / 12.92, ((s + .055) / 1.055) ** 2.4).astype(np.float32)
screen = lambda l: np.where(l <= .0031308, l * 12.92, 1.055 * np.clip(l, 1e-6, None) ** (1 / 2.4) - .055)
grey = np.array([.2126, .7152, .0722], np.float32)
def smooth(a, b, x): k = np.clip((x - a) / (b - a), 0, 1); return k * k * (3 - 2 * k)
def save(c, name, wide):
    im = Image.fromarray((np.clip(screen(c), 0, 1) * 255 + .5).astype('uint8')); im = im.resize((wide, round(im.height * wide / im.width)), Image.LANCZOS)
    im.save(out / name, quality=97, method=6); print(name, im.size, (out / name).stat().st_size // 1024, 'KB')
def fill(c, known):
    """Grows the known part of a picture smoothly over the rest: halve until everything is known, then come back up."""
    k = known.astype(np.float32); levels = [(c * k[..., None], k)]
    while min(levels[-1][1].shape) > 3:
        a, b = levels[-1]; h, w = (b.shape[0] + 1) // 2, (b.shape[1] + 1) // 2; a, b = np.pad(a, ((0, h * 2 - a.shape[0]), (0, w * 2 - a.shape[1]), (0, 0))), np.pad(b, ((0, h * 2 - b.shape[0]), (0, w * 2 - b.shape[1])))
        levels.append((a.reshape(h, 2, w, 2, 3).mean((1, 3)), b.reshape(h, 2, w, 2).mean((1, 3))))
    up = None
    for a, b in reversed(levels):
        own = a / np.maximum(b, 1e-4)[..., None]
        if up is None: up = own; continue
        big = np.stack([nd.zoom(up[..., i], 2, order=1, mode='nearest', grid_mode=True) for i in range(3)], -1)[:b.shape[0], :b.shape[1]]
        up = big + (own - big) * np.clip(b * 1.5, 0, 1)[..., None]
    return np.where(known[..., None], c, up)

# ---------- the lids and the white
photo = Image.open(src / 'lids.jpg').convert('RGB'); W, H = photo.size; one = W / trace['wide']; c = linear(np.asarray(photo) / np.float32(255)); Y, X = np.mgrid[0:H, 0:W].astype(np.float32); X /= one; Y /= one
cx, cy, R = trace['iris']; r = np.hypot(X - cx, Y - cy)
hole = Image.new('L', (W, H)); ImageDraw.Draw(hole).polygon([(x * one, y * one) for x, y in trace['upper'] + trace['lower'][::-1]], fill=1); hole = np.asarray(hole).astype(bool)
far_in, far_out = nd.distance_transform_edt(hole) / one, nd.distance_transform_edt(~hole) / one
# A little lighter and warmer than it was taken, and the wet red edge a little calmer.
c *= np.array([1.62, 1.55, 1.36], np.float32); c /= 1 + np.maximum(c - .6, 0); l = (c @ grey)[..., None]; red = smooth(.45, .75, (c[..., 0] - c[..., 1:].mean(-1)) / np.maximum(c[..., 0], 1e-3))[..., None]; c = l + (c - l) * (1 - .22 * red)
lids = fill(c, far_out > 5)
for name, wide in (('lids.webp', 2800), ('lids-small.webp', 1600)): save(lids, name, wide)
x0, y0, x1, y1 = trace['white']; cut = np.s_[int(y0 * one):int(y1 * one), int(x0 * one):int(x1 * one)]
white = fill(c[cut], ((far_in > np.where(X > 1150, 24, 13)) & (r > R * .82))[cut])
for name, wide in (('white.webp', 1800), ('white-small.webp', 1000)): save(white, name, wide)
# How the light falls on the iris of that photograph, as a curved surface: the other iris is lit the same way.
px, py = trace['pupil']; seen = (r < R * .86) & (np.hypot(X - px, Y - py) > 116) & ~((X > 945) & (X < 1115) & (Y > 515) & (Y < 730)) & (far_in > 25)
small = np.s_[::9, ::9]; bright = nd.gaussian_filter(c @ grey, 9)[small][seen[small]]; u, v = ((X - cx) / R)[small][seen[small]], ((cy - Y) / R)[small][seen[small]]
terms = np.linalg.lstsq(np.c_[np.ones_like(u), u, v, u * u, u * v, v * v], np.log(np.maximum(bright, 1e-4)), rcond=None)[0]; print('light on the iris, exp of 1, u, v, uu, uv, vv:', np.round(terms, 3).tolist(), 'mean', bright.mean())
del c, lids, white

# ---------- the iris: a square, with the edge of the iris just inside it
eye = Image.open(src / 'iris.jpg').convert('RGB'); ix, iy, inner, rim = 2659, 1918, 534, 1706; half = round(rim * 1.02)
eye = eye.crop((ix - half, iy - half, ix + half, iy + half)); e = linear(np.asarray(eye) / np.float32(255)); calm = nd.gaussian_filter(e, (1.6, 1.6, 0)); e = calm + (e - calm) * np.clip(np.abs((e - calm) @ grey)[..., None] / .02, 0, 1)  # the camera's grain goes, the fibres stay
Y, X = np.mgrid[-half:half, -half:half].astype(np.float32); r = np.hypot(X, Y); e *= smooth(inner * .90, inner * .985, r)[..., None]
e = fill(e, r < rim * .985); print('iris: pupil at', round(inner / half / 2, 4), 'edge at', round(rim * .985 / half / 2, 4), 'of the width; mean', float((e @ grey)[(r > inner * 1.1) & (r < rim * .95)].mean()))
for name, wide in (('iris.webp', 1920), ('iris-small.webp', 1024)): save(e, name, wide)
