"""How light or dark the real lake is, from the satellite, as a gentle multiplier (Blender's Python has no scipy)."""
import numpy as np
def soft(D):
    a = D['s2'].astype(np.float32).mean(-1); w = D['water'] / 255. > .5; k = 8; h = a.shape[0] // k; q = lambda v: v[:h * k, :h * k].reshape(h, k, h, k).sum((1, 3)); s = q(a * w); n = q(w.astype(np.float32))
    for _ in range(10):
        pad = np.pad(s, 1, mode='edge'); s = (pad[1:-1, 1:-1] * 2 + pad[:-2, 1:-1] + pad[2:, 1:-1] + pad[1:-1, :-2] + pad[1:-1, 2:]) / 6; pad = np.pad(n, 1, mode='edge'); n = (pad[1:-1, 1:-1] * 2 + pad[:-2, 1:-1] + pad[2:, 1:-1] + pad[1:-1, :-2] + pad[1:-1, 2:]) / 6
    v = s / np.maximum(n, 1e-3); mid = np.median(v[n > 4]); return np.clip(np.where(n > .5, v / mid, 1), .7, 1.45) ** 1.3
