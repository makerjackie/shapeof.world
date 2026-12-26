"""python solid.py out/ : the wall as a block, a little thinner than it is. It keeps lamplight from slipping between the two skins while the light is baked."""
import sys, numpy as np
from skimage.measure import marching_cubes
import fast_simplification as fs
out = sys.argv[1]; H = .5; LO = np.array([-78., -72., -76.]); f = lambda z, k: np.load(z)[k][::2, ::2, ::2].astype(np.float32) / 100; wall = np.maximum(f(f'{out}/fields.npz', 'skin'), -f(f'{out}/in/fields.npz', 'space')) + .55
v, t, _, _ = marching_cubes(np.pad(wall, 1, constant_values=3), 0); v, t = fs.simplify(((v - 1) * 2 * H + LO + .5 * H).astype(np.float32), t[:, ::-1].astype(np.int32), target_reduction=.7, agg=4); np.savez(f'{out}/in/solid.npz', V=v, T=t); print('block', len(t))
