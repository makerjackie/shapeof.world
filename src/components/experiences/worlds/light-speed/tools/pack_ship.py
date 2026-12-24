"""Blender -b --factory-startup -P pack_ship.py -- <folder with .exr> <art> [quality]: the ship and the road mark, seen from the side."""
import bpy, numpy as np, sys, os, json, subprocess
sys.argv = sys.argv[:sys.argv.index('--') + 1] + sys.argv[sys.argv.index('--') + 1:]
args = sys.argv[sys.argv.index('--') + 1:]; OUT, ART = args[0], args[1]; Q = args[2] if len(args) > 2 else '78'; MAGICK = 'magick'
def load(name):
    im = bpy.data.images.load(f'{OUT}/{name}.exr'); im.colorspace_settings.name = 'Non-Color'; w, h = im.size; a = np.zeros(w * h * 4, 'f'); im.pixels.foreach_get(a); bpy.data.images.remove(im); return a.reshape(h, w, 4)[::-1].copy()
def fill(a):
    rgb, m = a[..., :3], a[..., 3:4]; levels = [(rgb * 1., m)]
    while min(levels[-1][0].shape[:2]) > 3:
        c, w = levels[-1]; H, W = c.shape[0] // 2 * 2, c.shape[1] // 2 * 2; k = lambda x: x[:H, :W].reshape(H // 2, 2, W // 2, 2, -1).mean((1, 3)); levels.append((k(c), k(w)))
    c, w = levels[-1]; out = c / np.maximum(w, 1e-4)
    for c, w in reversed(levels[:-1]):
        up = np.repeat(np.repeat(out, 2, 0), 2, 1)[:c.shape[0], :c.shape[1]]; up = np.pad(up, ((0, c.shape[0] - up.shape[0]), (0, c.shape[1] - up.shape[1]), (0, 0)), 'edge'); out = c + up * (1 - np.clip(w, 0, 1))
    return out
info = json.load(open(f'{ART}/sides.json')) if os.path.exists(f'{ART}/sides.json') else {}
for what in ('ship', 'mark'):
    for kind in ('front', 'sky', 'own'):
        a = load(f'{what}-{kind}'); solid = a[..., :3][a[..., 3] > .9].max(-1); top = float(np.percentile(solid, 99.7)) * (1.1 if kind == 'own' else 1.2); info[f'{what}-{kind}'] = round(top, 4); h, w = a.shape[:2]
        b = (np.clip(np.sqrt(np.clip(fill(a) / top, 0, 1)), 0, 1) * 255 + .5).astype('u1'); p = f'{OUT}/t.ppm'; open(p, 'wb').write(f'P6\n{w} {h}\n255\n'.encode() + b.tobytes()); src = p
        if kind == 'sky': open(f'{OUT}/t.pgm', 'wb').write(f'P5\n{w} {h}\n255\n'.encode() + (np.clip(a[..., 3], 0, 1) * 255 + .5).astype('u1').tobytes()); src = f'{OUT}/t.png'; subprocess.run([MAGICK, p, f'{OUT}/t.pgm', '-alpha', 'off', '-compose', 'CopyOpacity', '-composite', src], check=True)
        out = f'{ART}/{what}-{kind}.webp'; subprocess.run(['cwebp', '-quiet', '-m', '6', '-exact', '-alpha_q', '80', '-q', Q if kind == 'sky' else str(int(Q) - 14), src, '-o', out], check=True); print(what, kind, w, h, 'top', round(top, 3), os.path.getsize(out) // 1024, 'KB', flush=True)
json.dump(info, open(f'{ART}/sides.json', 'w'))
