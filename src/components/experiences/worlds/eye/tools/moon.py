"""The near side of the Moon as a small round picture, from the global colour map of NASA's CGI Moon Kit (public domain).
   python3 moon.py <map.webp> <out.png> [size]"""
import sys, numpy as np
from PIL import Image
m = np.asarray(Image.open(sys.argv[1]).convert('RGB')).astype(np.float32) / 255; H, W = m.shape[:2]; n = int(sys.argv[3]) if len(sys.argv) > 3 else 320; k = 3
y, x = np.mgrid[0:n * k, 0:n * k]; x = (x + .5) / (n * k) * 2.04 - 1.02; y = 1.02 - (y + .5) / (n * k) * 2.04; r2 = x * x + y * y; z = np.sqrt(np.clip(1 - r2, 0, 1))
lat = np.arcsin(np.clip(y, -1, 1)); lon = np.arctan2(x, z); c = m[np.clip(((.5 - lat / np.pi) * H).astype(int), 0, H - 1), ((lon / (2 * np.pi) + .5) * W).astype(int) % W]
g = c.mean(-1, keepdims=True); c = np.clip((c - g.min()) / (np.percentile(g[r2 < 1], 99.5) - g.min()), 0, 1) ** .9 * np.array([1, .965, .9]); a = (r2 < 1).astype(np.float32)[..., None]
out = np.concatenate([c * a, a], -1).reshape(n, k, n, k, 4).mean((1, 3)); out[..., :3] /= np.maximum(out[..., 3:], 1e-3); Image.fromarray((np.clip(out, 0, 1) * 255).astype(np.uint8)).save(sys.argv[2])
