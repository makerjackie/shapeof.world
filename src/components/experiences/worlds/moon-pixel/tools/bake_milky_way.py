import sys, numpy as np, OpenEXR
from PIL import Image
f = OpenEXR.File(sys.argv[1]); ch = f.channels(); print(list(ch))
rgb = ch['RGB'].pixels if 'RGB' in ch else np.stack([ch[c].pixels for c in 'RGB'], -1)
rgb = np.nan_to_num(rgb.astype(np.float32)); print(rgb.shape, rgb.mean((0,1)), np.percentile(rgb, [50, 90, 99, 99.9]))
h, w = rgb.shape[:2]; rgb = rgb.reshape(h // 2, 2, w // 2, 2, 3).mean((1, 3))
def blur(a, r):
    k = int(r * 3); g = np.exp(-.5 * (np.arange(-k, k + 1) / r) ** 2).astype(np.float32); g /= g.sum()
    for axis in (0, 1):
        p = np.pad(a, [(k, k) if i == axis else (0, 0) for i in (0, 1, 2)], 'wrap' if axis else 'edge'); s = np.zeros_like(a)
        for i, w in enumerate(g): s += w * (p[i:i + a.shape[0]] if axis == 0 else p[:, i:i + a.shape[1]])
        a = s
    return a
soft = blur(rgb, 2.5); keep = np.clip((soft.max(-1, keepdims=True) - .006) / .03, 0, 1); rgb = np.minimum(rgb, soft * 1.8 + .004) * keep + soft * (1 - keep)
rgb = np.maximum(rgb - .0016, 0)
v = rgb / .115; v = np.clip(v, 0, 1) ** (1 / 2.2)
im = Image.fromarray((v * 255 + .5).astype(np.uint8)); im.save(sys.argv[2])
im.resize((1600, 800), Image.LANCZOS).save(sys.argv[2].replace('.png', '-look.jpg'))
