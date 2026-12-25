"""Pictures for the page: every plate as 2048 and 1024 webp, its heights, and one small sheet with all of them. Run: pack.py OUT [only]"""
import json, os, sys
import numpy as np, tifffile
from PIL import Image
from scipy.ndimage import gaussian_filter as G, map_coordinates
Image.MAX_IMAGE_PIXELS = None
OUT = sys.argv[1]; ONLY = sys.argv[2].split(',') if len(sys.argv) > 2 else None; N = 2048; os.makedirs(OUT, exist_ok=True)
def series(name, sizes, unit, kind, heights=None, ext='png'): return [dict(id=f'{name}-{s}', file=f'p/{name}-{s}.{ext}', size=float(s) * unit, kind=kind, z=heights(float(s)) if heights else None) for s in sizes.split(',')]
far = lambda lo, hi, u=1.: (lambda s: (lo * u, hi * u))
ALL = (series('web', '1.15e+27,4.2e+26,1.5e+26,4.6e+25,1.4e+25,4e+24,1.3e+24,4.5e+23', 1, 'web', ext='tif') + series('group', '1.5e+23,5e+22,1.7e+22,6e+21', 1, 'web', ext='tif') + series('galaxy', '2.2e+21,8.5e+20,3.4e+20,1.35e+20,5.4e+19,2.1e+19', 1, 'galaxy', ext='tif')
  + series('ground', '4600000,1700000,650000,250000,100000,40000,16000,6500', 1, 'ground', ext='tif') + series('lake', '2600,1100,460,190,80,33,14,6,2.5,1.1,0.45,0.18,0.075,0.03,0.012', 1, 'lake', lambda s: (-.5, 9.5) if s > 60 else (-.1, 1.9) if s > .3 else None)
  + series('skin', '8000,3300,1300,550,220,90', 1e-6, 'skin', far(-2, 16, 1e-6)) + series('cells', '160,68,28,12', 1e-6, 'cells', far(-14, 3, 1e-6))
  + series('chroma', '5000,2000,800,330', 1e-9, 'chroma', far(-220, 10, 1e-9)) + series('chroma', '130,52', 1e-9, 'chroma', far(-60, 6, 1e-9)) + series('chroma', '21,8.5,3.5,1.5,0.65', 1e-9, 'chroma', far(-12, 1.2, 1e-9)))
SOFT = {('ground', 'lake'), ('lake', 'skin'), ('cells', 'chroma')}
def linear(a): return np.where(a < .04045, a / 12.92, ((a + .055) / 1.055) ** 2.4)
def shown(a): a = np.clip(a, 0, 1); return np.where(a < .0031308, a * 12.92, 1.055 * np.maximum(a, 1e-6) ** (1 / 2.4) - .055)
def load(p):
    a = tifffile.imread(p).astype(np.float32) / 65535 if p.endswith('tif') else np.asarray(Image.open(p).convert('RGB'), np.float32) / 255
    if a.shape[0] != N: a = np.asarray(Image.fromarray((a * 255).astype(np.uint8)).resize((N, N), Image.LANCZOS), np.float32) / 255
    return linear(a[..., :3]).astype(np.float32)
def fit(I, outer, share, whole=0):
    """Edges take the light of the picture around them, so one melts into the next."""
    m = 256; small = lambda a: a.reshape(m, N // m, m, N // m, 3).mean((1, 3)); a = (np.arange(m) + .5 - m / 2) * share + m / 2 - .5; o = small(outer); o = np.stack([map_coordinates(o[..., c], np.meshgrid(a, a, indexing='ij'), order=1, mode='nearest') for c in range(3)], -1); i = small(I)
    b = lambda q: np.stack([G(q[..., c], whole or 20, mode='nearest') for c in range(3)], -1) + 1e-3
    g = np.clip(b(o) / b(i), .45, 2.2); x = np.abs((np.arange(m) + .5) / m * 2 - 1); d = (x[None] ** 4 + x[:, None] ** 4) ** .25; w = np.clip((d - .3) / .65, 0, 1); w = (w * w * (3 - 2 * w))[..., None]; w = w * 0 + 1 if whole else w; k = 1 + w * (g - 1)
    big = np.stack([np.asarray(Image.fromarray(k[..., c].astype(np.float32)).resize((N, N), Image.BICUBIC)) for c in range(3)], -1); return I * big, float(np.abs(g - 1).mean())
def webp(a, path, q, most):
    """As good as it can be without getting too heavy."""
    im = Image.fromarray((np.clip(a, 0, 1) * 255 + .5).astype(np.uint8))
    while True:
        im.save(path, quality=q, method=6)
        if os.path.getsize(path) <= most * 1024 or q <= 46: return
        q -= 6
# Everything leans about one point: the leaf in the middle, which stands well above the water that the lake's heights are counted from.
LEAF = np.asarray(Image.open('p/lake-0.012-z.png')); LEAF = LEAF[..., 0] if LEAF.ndim > 2 else LEAF; m = LEAF.shape[0] // 2; LEAF = -.1 + 2. * float(np.median(LEAF[m - 40:m + 40, m - 40:m + 40])) / (65535 if LEAF.max() > 255 else 255); print('leaf stands at', LEAF)
sheet = np.zeros((8 * 256, 8 * 256, 3), np.float32); listing = []; outer = None; was = None; total = 0
for n, p in enumerate(ALL):
    if not os.path.exists(p['file']): print('missing', p['id']); outer = None; continue
    I = load(p['file']); drift = 0.
    if outer is not None and (p['kind'] == was['kind'] or (was['kind'], p['kind']) in SOFT): I, drift = fit(I, outer, p['size'] / was['size'], {'lake-0.012': 6, 'skin-8000': 5, 'skin-3300': 5, 'skin-1300': 12, 'skin-550': 14, 'skin-220': 24}.get(p['id'], 0))
    if p['kind'] == 'galaxy' and p['size'] > 3e20: I = I + np.array([.0036, .0033, .0090], np.float32) * np.exp(-I.sum(-1, keepdims=True) * 30)   # the night between galaxies
    outer, was = I, p; s = shown(I); t = s.reshape(256, 8, 256, 8, 3).mean((1, 3)); sheet[(n // 8) * 256:(n // 8 + 1) * 256, (n % 8) * 256:(n % 8 + 1) * 256] = t; name = f"{p['kind']}-{n:02d}"
    if not ONLY or p['kind'] in ONLY:
        webp(s, f'{OUT}/{name}.webp', 84, 600); webp(s.reshape(1024, 2, 1024, 2, 3).mean((1, 3)), f'{OUT}/{name}-s.webp', 80, 190)
        if p['z']:
            # Heights use the whole range that is really there; far below the surface they are cut off.
            a = np.asarray(Image.open(p['file'][:-4] + '-z.png')); a = a[..., 0] if a.ndim > 2 else a; a = a.astype(np.float32) / (65535 if a.max() > 255 else 255); lo, hi = p['z']; h = lo + a * (hi - lo) - (LEAF if p['kind'] == 'lake' else 0.); top = float(np.percentile(h, 99.97)) + 1e-4 * p['size']; low = max(float(np.percentile(h, .3)), top - .6 * p['size']); p['z'] = (low, top); a = np.clip((h - low) / (top - low), 0, 1)
            Image.fromarray((np.asarray(Image.fromarray(a).resize((512, 512), Image.BOX)) * 255 + .5).clip(0, 255).astype(np.uint8)).save(f'{OUT}/{name}-z.webp', quality=95, method=6)
    size = sum(os.path.getsize(f'{OUT}/{name}{e}') for e in ('.webp',) if os.path.exists(f'{OUT}/{name}{e}')); total += size; print(name, p['id'], size // 1024, 'KB', 'drift %.2f' % drift, flush=True)
    listing.append(dict(name=name, size=p['size'], kind=p['kind'], tile=n, **(dict(z=[p['z'][0], p['z'][1]]) if p['z'] else {})))
Image.fromarray((sheet.clip(0, 1) * 255).astype(np.uint8)).save(f'{OUT}/all.webp', quality=72, method=6); json.dump(listing, open('plates.json', 'w')); print('plates', len(listing), 'large', total // 1024, 'KB', 'sheet', os.path.getsize(f'{OUT}/all.webp') // 1024)
