"""python tex.py out/ dest/ : the baked maps as pictures for the page"""
import sys, os, numpy as np; from PIL import Image
out, dest = sys.argv[1:3]; os.makedirs(dest, exist_ok=True); TOP = 1.6
def srgb(c): return np.where(c <= .0031308, c * 12.92, 1.055 * np.power(np.maximum(c, 1e-6), 1 / 2.4) - .055)
L = np.load(f'{out}/lit.npy').astype(np.float32); print('lit', np.quantile(L, [.5, .9, .99, .999, 1])); full = Image.fromarray((np.clip(srgb(np.clip(L / TOP, 0, 1)), 0, 1) * 255 + .5).astype(np.uint8))
N = np.load(f'{out}/slope.npy').astype(np.float32); R = np.load(f'{out}/rough.npy').astype(np.float32); bump = Image.fromarray((np.clip(np.stack([N[..., 0] * .5 + .5, N[..., 1] * .5 + .5, R[..., 0]], 2), 0, 1) * 255 + .5).astype(np.uint8))
for name, im, sizes in (('outer-lit', full, tuple(x for x in ((4096, 80), (2048, 82), (1024, 78)) if x[0] <= L.shape[0])), ('outer-bump', bump, ((4096, 78), (2048, 84), (1024, 80)))):
    for s, q in sizes: f = f'{dest}/{name}-{s}.webp'; (im if s == im.width else im.resize((s, s), Image.LANCZOS)).save(f, quality=q, method=5); print(name, s, os.path.getsize(f) // 1024, 'KB', flush=True)
