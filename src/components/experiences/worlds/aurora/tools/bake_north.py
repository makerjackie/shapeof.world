"""One grey picture of northern Europe in winter: ground on top, town lights below. 25W to 55E, 45N to 82N.
Input: two pictures from NASA GIBS (addresses in SOURCE.md). The summer map is turned to snow by latitude and by how dark the forest is."""
import os, sys
import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter
here, out = sys.argv[1], sys.argv[2]; W, H = 2048, 947
land = np.asarray(Image.open(f'{here}/jan.jpg').convert('RGB').resize((W, H), Image.LANCZOS)).astype('f4') / 255
r, g, b = land[..., 0], land[..., 1], land[..., 2]
lum = .3 * r + .6 * g + .1 * b; dry = np.clip((np.maximum(r, g) - b * 1.02) * 14 + np.clip(lum - .35, 0, 1) * 6, 0, 1); dry = gaussian_filter(dry, .6)
lat = np.linspace(82, 45, H)[:, None]; white = np.clip((lat - 55) / 8, 0, 1)
bare = np.clip(lum / .28, 0, 1); snow = .34 + .5 * bare; ground = dry * (snow * white + (.10 + .22 * bare) * (1 - white))
night = np.asarray(Image.open(f'{here}/night.jpg').convert('RGB').resize((W, H), Image.LANCZOS)).astype('f4')
town = np.clip((night[..., 0] * .6 + night[..., 1] * .4 - night[..., 2] * .25 - 14) * 1.35, 0, 255) / 255
im = Image.fromarray((np.concatenate([ground, np.sqrt(town)]) * 255).clip(0, 255).astype('u1')); im.save(f'{out}/north.webp', quality=55, method=6); print(os.path.getsize(f'{out}/north.webp'))
