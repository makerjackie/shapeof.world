import numpy as np, sys
from PIL import Image
from scipy.ndimage import gaussian_filter as G
def load(s, n=2048): a = np.fromfile(f'../out/gal-{s}.f32', np.float32).reshape(n, n, 4)[::-1, :, :3]; return a
def show(I): I = np.maximum(I, 0); L = I.max(-1, keepdims=True); s = 1 - np.exp(-L * 1.25); I = I / np.maximum(L, 1e-6) * s; I = I + s ** 3 * .25 * (1 - I); return np.where(I < .0031308, I * 12.92, 1.055 * np.maximum(I, 1e-6) ** (1 / 2.4) - .055)
def grade(I, gain=3.1, power=1.32, soft=True):
    """Brighter than the film, and the young arms bluer against the old gold of the bar. `soft` keeps the bar a glow that fades outwards; without it the curve burns it into one flat slab."""
    L = np.maximum(I @ np.array([.3, .5, .2], np.float32), 1e-6); blue = np.clip((I[..., 2] - I[..., 0]) / L * 3 + .25, 0, 1)[..., None]; C = np.maximum(1 + (I / L[..., None] - 1) * (1.25 + 1.75 * blue), .02)
    x = (L * gain); y = x ** (power + .30 * (1 - blue[..., 0])); y = y / (1 + .16 * y)
    if soft: old = np.clip((G(1 - blue[..., 0], len(I) / 80) - .62) / .3, .02, 1); z = .95 * L ** 1.15 / old; y = (np.maximum(y, 1e-6) ** -3 + np.maximum(z, 1e-6) ** -3) ** (-1 / 3)
    return C * y[..., None]
if __name__ == '__main__':
    out = []
    for s in sys.argv[2:]: a = show(grade(load(s))); out.append(a.reshape(512, 4, 512, 4, 3).mean((1, 3))); print(s, load(s).mean((0, 1)), np.percentile(load(s).max(-1), [50, 90, 99, 99.9]))
    n = 3; rows = [np.concatenate((out[i:i + n] + [np.zeros((512, 512, 3))] * n)[:n], 1) for i in range(0, len(out), n)]; Image.fromarray((np.clip(np.concatenate(rows), 0, 1) * 255).astype(np.uint8)).save(sys.argv[1], quality=90)
