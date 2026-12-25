"""The leaf between 8 mm and 0.1 mm: broad light and dark come from the wider picture, the fine bumps stay. No patch in the middle any more."""
import json, os, shutil, sys
import numpy as np
from PIL import Image
A, B, O = sys.argv[1:4]  # the pictures of pack.py, those of pack_ends.py, where the finished set goes
W = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
lin = lambda a: np.where(a < .04045, a / 12.92, ((a + .055) / 1.055) ** 2.4).astype(np.float32)
def srgb(a): a = np.clip(a, 0, 1); return np.where(a < .0031308, a * 12.92, 1.055 * np.maximum(a, 1e-6) ** (1 / 2.4) - .055).astype(np.float32)
def load(p): return lin(np.asarray(Image.open(p).convert('RGB'), np.float32) / 255)
def blur(a, s):
    """gaussian by numbers alone, on a smaller copy when it is wide; the border repeats"""
    n = a.shape[0]; k = max(1, int(s / 6)); m = n // k; b = a[:m * k, :m * k].reshape(m, k, m, k, 3).mean((1, 3)) if k > 1 else a; s /= k
    r = int(3 * s) + 1; w = np.exp(-.5 * (np.arange(-r, r + 1) / s) ** 2); w = (w / w.sum()).astype(np.float32)
    for ax in (0, 1):
        p = np.pad(b, [(r, r) if i == ax else (0, 0) for i in range(3)], mode='edge'); b = np.apply_along_axis(lambda v: np.convolve(v, w, 'valid'), ax, p).astype(np.float32)
    return sized(b, n) if k > 1 else b
def sized(a, n): return np.stack([np.asarray(Image.fromarray(a[..., c]).resize((n, n), Image.BICUBIC)) for c in range(3)], -1).astype(np.float32)
def crop(a, share, n):
    s = a.shape[0]; h = s * share / 2; return np.stack([np.asarray(Image.fromarray(a[..., c]).resize((n, n), Image.BICUBIC, box=(s / 2 - h, s / 2 - h, s / 2 + h, s / 2 + h))) for c in range(3)], -1).astype(np.float32)
os.makedirs(O, exist_ok=True)
plates = json.load(open(f'{W}/art/plates.json')); keep = {p['name'] for p in plates}
for d in (A, B):
    for f in os.listdir(d):
        stem = f.rsplit('.', 1)[0]; base = stem[:-2] if stem.endswith(('-s', '-z')) else stem
        if f == 'LIST.txt' or f.startswith('.'): continue
        if base in keep or not any(base.startswith(k) for k in ('web-', 'galaxy-', 'chroma-', 'skin-', 'lake-', 'cells-', 'ground-', 'far-', 'near-')): shutil.copy2(f'{d}/{f}', f'{O}/{f}')
size = {p['name']: p['size'] for p in plates}; tile = {p['name']: p['tile'] for p in plates}
sheet = np.asarray(Image.open(f'{B}/all.webp').convert('RGB'), np.float32) / 255; sheet = sheet.copy(); T = sheet.shape[0] // 8
outer, wide = load(f'{A}/lake-40.webp'), size['lake-40']; REACH = 38e-6
def save(a, path, q, most=0):
    im = Image.fromarray((srgb(a) * 255 + .5).astype(np.uint8))
    while True:
        im.save(path, quality=q, method=6)
        if not most or os.path.getsize(path) <= most or q < 50: return q
        q -= 4
for name in ('skin-41', 'skin-42', 'skin-43', 'skin-44', 'skin-45', 'skin-46'):
    a = load(f'{A}/{name}.webp'); n = a.shape[0]; s = min(REACH / size[name], .1) * n
    want = blur(crop(outer, size[name] / wide, n), s); have = blur(a, s); g = np.clip(want / np.maximum(have, 1e-4), .45, 2.2); new = a * g
    q = save(new, f'{O}/{name}.webp', 88, int(os.path.getsize(f'{A}/{name}.webp') * 1.1)); half = new.reshape(n // 2, 2, n // 2, 2, 3).mean((1, 3)); save(half, f'{O}/{name}-s.webp', 86, int(os.path.getsize(f'{A}/{name}-s.webp') * 1.1))
    r, c = divmod(tile[name], 8); k = n // T; sheet[r * T:(r + 1) * T, c * T:(c + 1) * T] = srgb(new.reshape(T, k, T, k, 3).mean((1, 3)))
    print(name, 'gain', g.min().round(2), g.mean().round(2), g.max().round(2), 'q', q, os.path.getsize(f'{O}/{name}.webp')); outer, wide = new, size[name]
Image.fromarray((sheet.clip(0, 1) * 255 + .5).astype(np.uint8)).save(f'{O}/all.webp', quality=78, method=6)
missing = [p['name'] for p in plates if not os.path.exists(f"{O}/{p['name']}.webp") or not os.path.exists(f"{O}/{p['name']}-s.webp") or p.get('z') and not os.path.exists(f"{O}/{p['name']}-z.webp")]
print('tile', T, 'files', len(os.listdir(O)), 'MB', round(sum(os.path.getsize(f'{O}/{f}') for f in os.listdir(O)) / 1e6, 1), 'missing', missing)
