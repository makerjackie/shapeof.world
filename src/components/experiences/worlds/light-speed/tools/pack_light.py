"""Turns the light worked out by cabin.py into small pictures.
Blender -b --factory-startup -P pack_light.py -- <folder with .exr> <art> <size of the front picture> [quality]"""
import bpy, numpy as np, sys, os, json, subprocess
args = sys.argv[sys.argv.index('--') + 1:]; OUT, ART, SIZE = args[0], args[1], int(args[2]); Q = args[3] if len(args) > 3 else '76'; os.makedirs(ART, exist_ok=True)
def load(name):
    im = bpy.data.images.load(f'{OUT}/{name}.exr'); im.colorspace_settings.name = 'Non-Color'; w, h = im.size; a = np.zeros(w * h * 4, 'f'); im.pixels.foreach_get(a); bpy.data.images.remove(im); return a.reshape(h, w, 4)[::-1].copy()
def fill(a):
    """Colour spreads into the open windows, so an edge never picks up black, and the empty parts stay smooth."""
    rgb, m = a[..., :3], a[..., 3:4]; levels = [(rgb * 1.0, m)]                 # colours come multiplied by coverage
    while levels[-1][0].shape[0] > 4:
        c, w = levels[-1]; n = c.shape[0] // 2 * 2; k = lambda x: x[:n, :n].reshape(n // 2, 2, n // 2, 2, -1).mean((1, 3)); levels.append((k(c), k(w)))
    c, w = levels[-1]; out = c / np.maximum(w, 1e-4)
    for c, w in reversed(levels[:-1]):
        up = np.repeat(np.repeat(out, 2, 0), 2, 1)[:c.shape[0], :c.shape[1]]
        if up.shape != c.shape: up = np.pad(up, ((0, c.shape[0] - up.shape[0]), (0, c.shape[1] - up.shape[1]), (0, 0)), 'edge')
        out = c + up * (1 - np.clip(w, 0, 1))
    return out
def shrink(a, size):
    h = a.shape[0]
    if h == size: return a
    if h % size == 0: k = h // size; return a.reshape(size, k, size, k, -1).mean((1, 3))
    x = (np.arange(size) + .5) * h / size - .5; i = np.clip(np.floor(x).astype(int), 0, h - 2); f = (x - i)[:, None, None]; a = a[i] * (1 - f) + a[i + 1] * f; f = (x - i)[None, :, None]; return a[:, i] * (1 - f) + a[:, i + 1] * f
def write(name, a, q):
    b = (np.clip(a, 0, 1) * 255 + np.random.rand(*a.shape[:2], 1) * .9).astype('u1'); p = f'{OUT}/{name}.ppm'; open(p, 'wb').write(f'P6\n{b.shape[1]} {b.shape[0]}\n255\n'.encode() + b.tobytes()); subprocess.run(['cwebp', '-quiet', '-m', '6', '-sharp_yuv', '-q', str(q), p, '-o', f'{ART}/{name}.webp'], check=True); os.remove(p); print(name, b.shape[0], os.path.getsize(f'{ART}/{name}.webp') // 1024, 'KB', flush=True)
info = {}
for kind in ('knot', 'sky', 'lamps'):
    pics = {}
    for part in ('front', 'rest'):
        if os.path.exists(f'{OUT}/{kind}-{part}.exr'): pics[part] = (load(f'{kind}-{part}'))
    solid = np.concatenate([p[..., :3][p[..., 3] > .9].max(-1) for p in pics.values()]); top = float(np.percentile(solid, 99.6)) * 1.25; info[kind] = round(top, 4); print(kind, 'median', np.median(solid), 'top', top)
    for part, p in pics.items(): write(f'{kind}-{part}', np.sqrt(np.clip(shrink(fill(p), SIZE if part == 'front' else SIZE * 2 // 5) / top, 0, 1)), Q)
g = {p: load(f'glass-{p}') for p in ('front', 'rest')}; top = float(np.percentile(g['front'][..., :3].max(-1), 99.9)) * 1.1; info['glass'] = round(top, 4)
for p, a in g.items(): write(f'glass-{p}', np.sqrt(np.clip(a[..., :3] / top, 0, 1)), 60)
json.dump(info, open(f'{ART}/ranges.json', 'w')); print(info)
