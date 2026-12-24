"""Packs the two ground materials (Poly Haven, CC0) into small grey pictures: slope east, slope north, height, brightness."""
import os, sys
import numpy as np
from PIL import Image
here, out = sys.argv[1], sys.argv[2]
for name, short, size in (('gravelly_sand', 'sand', 768), ('mud_cracked_dry_riverbed_002', 'crust', 640)):
    get = lambda k, m='L': np.asarray(Image.open(f'{here}/{name}_{k}.jpg').convert(m).resize((size, size), Image.LANCZOS)).astype('f4')
    n, c, h = get('nor_gl', 'RGB'), get('Diffuse', 'RGB'), get('Displacement')
    grey = c @ np.array([.3, .59, .11]); print(name, 'mean colour', c.reshape(-1, 3).mean(0), 'height', h.min(), h.max())
    grey = (grey / grey.mean() * 128).clip(0, 255); h = ((h - h.min()) / (h.max() - h.min()) * 255)
    im = Image.fromarray(np.concatenate([np.concatenate([n[..., 0], n[..., 1]], 1), np.concatenate([h, grey], 1)]).clip(0, 255).astype('u1'))
    im.save(f'{out}/{short}-data.webp', quality=40 if short == "sand" else 52, method=6); print(short, os.path.getsize(f'{out}/{short}-data.webp'))
