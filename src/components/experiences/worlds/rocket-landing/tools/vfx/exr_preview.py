# Tone-map EXR passes to PNG for looking at: E as a fire ramp, A/B channels side by side.
import bpy, sys, os, numpy as np
argv = sys.argv[sys.argv.index('--') + 1:]
out = argv[0]
for path in argv[1:]:
    img = bpy.data.images.load(path)
    w, h = img.size
    a = np.empty(w * h * 4, dtype=np.float32); img.pixels.foreach_get(a); a = a.reshape(h, w, 4)
    kind = os.path.basename(path).split('_')[-2][0]
    if kind == 'E':
        e = a[..., 0] / max(1e-6, np.percentile(a[..., 0][a[..., 0] > 1e-5], 99.5))
        e = np.clip(e, 0, 1)
        col = np.stack([np.clip(e * 2.2, 0, 1), np.clip(e * 1.6 - 0.15, 0, 1), np.clip(e * 1.8 - 0.8, 0, 1)], -1)
        bg = np.array([0.05, 0.07, 0.12])
        rgb = bg * (1 - a[..., 3:4]) + col
        rgb = np.clip(rgb, 0, 1) ** (1 / 2.2)
    else:
        s = max(1e-6, np.percentile(a[..., :3][a[..., :3] > 1e-5], 99.5))
        chans = [np.clip(a[..., c] / s, 0, 1) ** (1 / 2.2) for c in range(3)] + [a[..., 3]]
        rgb = np.concatenate([np.stack([c, c, c], -1) for c in chans], axis=1)
    hh, ww = rgb.shape[:2]
    o = bpy.data.images.new('p', ww, hh, alpha=True)
    o.colorspace_settings.name = 'Non-Color'
    px = np.ones((hh, ww, 4), dtype=np.float32); px[..., :3] = rgb
    o.pixels.foreach_set(px.reshape(-1))
    o.filepath_raw = os.path.join(out, os.path.basename(path).replace('.exr', '.png')); o.file_format = 'PNG'
    o.save()
    print('[prev]', o.filepath_raw)
