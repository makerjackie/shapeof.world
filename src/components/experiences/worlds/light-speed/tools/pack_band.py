"""Shrinks NASA's Milky Way map. Blender -b --factory-startup -P pack_band.py -- <milkyway_2020_4k.exr> <out.webp> [quality] [width]"""
import bpy, numpy as np, sys, os, subprocess
a = sys.argv[sys.argv.index('--') + 1:]; im = bpy.data.images.load(a[0]); im.colorspace_settings.name = 'Non-Color'; w, h = im.size; p = np.zeros(w * h * 4, 'f'); im.pixels.foreach_get(p); p = p.reshape(h, w, 4)[::-1, :, :3]
# Single faint stars are drawn from the catalogue, so the map only has to carry the glow between them.
def soft(p, r):
    k = np.exp(-np.arange(-int(3 * r), int(3 * r) + 1) ** 2 / 2 / r / r); k /= k.sum(); out = np.zeros_like(p)
    for i, v in zip(range(-int(3 * r), int(3 * r) + 1), k): out += np.roll(p, i, 1) * v
    q = np.pad(out, ((int(3 * r),) * 2, (0, 0), (0, 0)), 'edge'); return sum(q[i:i + p.shape[0]] * v for i, v in enumerate(k))
p = soft(np.minimum(p, soft(p, 6) * float(a[4] if len(a) > 4 else 3)), float(a[5] if len(a) > 5 else .7)); l = p @ np.array([.3, .5, .2], 'f'); top = float(np.percentile(l, 99.93)); W = int(a[3]) if len(a) > 3 else 3072; H = W // 2
y = (np.arange(H) + .5) * h / H - .5; x = (np.arange(W) + .5) * w / W - .5; y0 = np.clip(np.floor(y).astype(int), 0, h - 2); x0 = np.floor(x).astype(int); fy = (y - y0)[:, None, None]; fx = (x - x0)[None, :, None]
p = (p[y0][:, x0 % w] * (1 - fx) + p[y0][:, (x0 + 1) % w] * fx) * (1 - fy) + (p[y0 + 1][:, x0 % w] * (1 - fx) + p[y0 + 1][:, (x0 + 1) % w] * fx) * fy
c = np.clip(p / top, 0, 1) ** .5; b = (c * 255 + .5).clip(0, 255).astype('u1'); q = a[1] + '.ppm'
open(q, 'wb').write(f'P6\n{W} {H}\n255\n'.encode() + b.tobytes()); subprocess.run(['cwebp', '-quiet', '-m', '6', '-sharp_yuv', '-q', a[2] if len(a) > 2 else '55', q, '-o', a[1]], check=True); os.remove(q); print('top', top, os.path.getsize(a[1]) // 1024, 'KB')
