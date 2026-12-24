"""Prepares the pictures of the Earth.

python3 bake_earth.py <downloads> <output>    (numpy, scipy, pillow, tifffile)
  clouds8k.tif  Blue Marble: Clouds, Reto Stoeckli, NASA Goddard (image record 57747)
  fl19.png, ca19.png   Terra MODIS Corrected Reflectance, 16 July 2019, from NASA GIBS: Florida, and the Canary Islands
"""
import sys, numpy as np, tifffile
from PIL import Image
from scipy.ndimage import binary_dilation, gaussian_filter
Image.MAX_IMAGE_PIXELS = None; src, out = sys.argv[1:]
c = tifffile.imread(f'{src}/clouds8k.tif'); c = c if c.ndim == 2 else c[..., :3].mean(-1); print(c.shape, c.min(), c.max())
Image.fromarray(c.astype(np.uint8)).resize((4096, 2048), Image.LANCZOS).save(f'{out}/clouds.webp', quality=58, method=6)
for name in ('fl19', 'ca19'):
    a = np.asarray(Image.open(f'{src}/{name}.png').convert('RGB')).astype(np.float32); gap = binary_dilation(a.sum(-1) < 6, iterations=6)
    if gap.sum() > 400:
        # No satellite pass there: carry the colours in from both sides.
        w = (~gap).astype(np.float32); s = 60; fill = np.stack([gaussian_filter(a[..., i] * w, s) for i in range(3)], -1) / np.maximum(gaussian_filter(w, s), 1e-4)[..., None]
        soft = gaussian_filter(gap.astype(np.float32), 5)[..., None]; soft = np.where(gap[..., None], np.maximum(soft, 1), soft); grain = (a[::-1, ::-1] - gaussian_filter(a[::-1, ::-1], (12, 12, 0))) * .8; a = a * (1 - soft) + (fill + grain) * soft
    print(name, 'gap', gap.mean()); Image.fromarray(np.clip(a, 0, 255).astype(np.uint8)).save(f'{out}/{"florida" if name == "fl19" else "canary"}.webp', quality=66, method=6)
