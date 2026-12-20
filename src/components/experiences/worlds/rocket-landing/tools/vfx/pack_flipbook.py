"""
Pack rendered flipbook frames (render_flipbook.py passes A, B and E) into two RGBA atlases and a
small JSON of numbers the page needs.

  <name>-a.png   R, G, B = smoke lit from +X (right), +Y (up), +Z (toward the viewer); A = coverage
  <name>-b.png   R, G, B = smoke lit from -X, -Y, -Z (no alpha). With flame light (E frames), G is
                 the flame's own light instead of -Y (light from below matters least for a sheet
                 of fire lying on a deck; the page lights its smoke from below with the flame).

Light maps are premultiplied by coverage, divided by one scale for the whole book (`lightScale`,
radiance per unit of sun irradiance at 1.0); flame light is divided by `emitScale`. Every colour
channel is stored with the sRGB curve so the page can tag the texture sRGB and let the GPU decode
it; alpha (coverage) is linear. The B atlas has no alpha so no browser or encoder touches its
colour under transparent pixels.

With --loop K the book loops: the first K frames are cross-faded with the K frames that follow the
last one, so the last frame runs on into the first.

Usage (Blender, for its EXR reader and numpy):
  Blender --background --factory-startup --python pack_flipbook.py -- --src <dir> --frames 61:125:1 \
    --loop 8 --cols 4 --rows 16 --name fire-side --out <dir> [--light 3.0]
"""

import argparse
import json
import os
import sys

import bpy
import numpy as np


def parse():
    argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    p = argparse.ArgumentParser()
    p.add_argument('--src', required=True)
    p.add_argument('--frames', required=True, help='start:end(exclusive):step of the loop frames')
    p.add_argument('--loop', type=int, default=0, help='cross-fade frames (0: one-shot book)')
    p.add_argument('--cols', type=int, required=True)
    p.add_argument('--rows', type=int, required=True)
    p.add_argument('--name', required=True)
    p.add_argument('--out', required=True)
    p.add_argument('--light', type=float, default=3.0, help='lamp strength used in the render')
    p.add_argument('--lightpct', type=float, default=99.8)
    p.add_argument('--emitpct', type=float, default=99.9)
    p.add_argument('--noemit', action='store_true', help='no flame light (B keeps -Y)')
    p.add_argument('--prefix', default='')
    p.add_argument('--blur', type=float, default=0.0, help='Gaussian sigma (px) on the light maps (path-tracing noise)')
    p.add_argument('--eblur', type=float, default=0.0, help='Gaussian sigma (px) on flame light and coverage (render noise finer than the simulation cells)')
    return p.parse_args(argv)


def blur(img, sigma):
    """Separable Gaussian over the first two axes (edges clamped)."""
    if sigma <= 0:
        return img
    r = max(1, int(round(3 * sigma)))
    k = np.exp(-0.5 * (np.arange(-r, r + 1) / sigma) ** 2)
    k /= k.sum()
    out = img
    for axis in (0, 1):
        pad = [(0, 0)] * img.ndim
        pad[axis] = (r, r)
        p = np.pad(out, pad, mode='edge')
        acc = np.zeros_like(out)
        for i, w in enumerate(k):
            sl = [slice(None)] * img.ndim
            sl[axis] = slice(i, i + out.shape[axis])
            acc += w * p[tuple(sl)]
        out = acc
    return out


def load(path):
    img = bpy.data.images.load(path, check_existing=False)
    w, h = img.size
    a = np.empty(w * h * 4, dtype=np.float32)
    img.pixels.foreach_get(a)
    bpy.data.images.remove(img)
    # Blender rows run bottom-up; flip to top-down.
    return a.reshape(h, w, 4)[::-1].copy()


def upsample(img, h, w):
    """Bilinear resize of an (H, W, C) array to (h, w, C), pixel centres aligned."""
    H, W = img.shape[:2]
    if (H, W) == (h, w):
        return img
    ys = np.clip((np.arange(h) + 0.5) * H / h - 0.5, 0, H - 1)
    xs = np.clip((np.arange(w) + 0.5) * W / w - 0.5, 0, W - 1)
    y0 = np.floor(ys).astype(int)
    x0 = np.floor(xs).astype(int)
    y1 = np.minimum(y0 + 1, H - 1)
    x1 = np.minimum(x0 + 1, W - 1)
    fy = (ys - y0)[:, None, None]
    fx = (xs - x0)[None, :, None]
    top = img[y0][:, x0] * (1 - fx) + img[y0][:, x1] * fx
    bottom = img[y1][:, x0] * (1 - fx) + img[y1][:, x1] * fx
    return top * (1 - fy) + bottom * fy


def srgb_encode(x):
    x = np.clip(x, 0.0, 1.0)
    return np.where(x <= 0.0031308, 12.92 * x, 1.055 * np.power(x, 1 / 2.4) - 0.055)


def save_png(path, data, alpha=True):
    h, w, _ = data.shape
    img = bpy.data.images.new(os.path.basename(path), w, h, alpha=alpha, float_buffer=False)
    img.colorspace_settings.name = 'Non-Color'
    img.alpha_mode = 'CHANNEL_PACKED'
    px = np.ascontiguousarray(data[::-1]).astype(np.float32)
    if not alpha:
        px[..., 3] = 1.0
    img.pixels.foreach_set(px.reshape(-1))
    img.filepath_raw = path
    img.file_format = 'PNG'
    img.save()
    bpy.data.images.remove(img)


def main():
    a = parse()
    start, end, step = (int(v) for v in a.frames.split(':'))
    n = len(range(start, end, step))
    assert n == a.cols * a.rows, f'{n} frames do not fill {a.cols} x {a.rows}'
    extra = [end + i * step for i in range(a.loop)]
    ids = list(range(start, end, step)) + extra

    def frames(kind):
        return [load(os.path.join(a.src, f'{a.prefix}{kind}_{f:04d}.exr')) for f in ids]

    A, B = frames('A'), frames('B')
    E = None if a.noemit else frames('E')
    if a.loop:
        k = a.loop
        for seq in (A, B, E):
            if seq is None:
                continue
            for i in range(k):
                w = (i + 1) / (k + 1)  # share of the frame's own content
                seq[i] = seq[i] * w + seq[n + i] * (1 - w)
            del seq[n:]
    if E is not None and a.eblur > 0:
        E = [blur(f, a.eblur) for f in E]
    # Light maps may be rendered smaller than the flame pass (light is smooth; more samples for the
    # time): bring them to the flame pass's size and re-premultiply with its sharper coverage.
    if E is not None and E[0].shape[:2] != A[0].shape[:2]:
        h, w = E[0].shape[:2]
        for seq in (A, B):
            for i, f in enumerate(seq):
                big = upsample(f, h, w)
                straight = big[..., :3] / np.maximum(big[..., 3:4], 0.02)
                cov = np.clip(E[i][..., 3:4], 0.0, 1.0)
                seq[i] = np.concatenate([straight * cov, cov], axis=-1)
    h, w, _ = A[0].shape
    lights = np.concatenate([np.stack([f[..., :3] for f in A]).reshape(-1), np.stack([f[..., :3] for f in B]).reshape(-1)])
    lit = lights[lights > 1e-5]
    light_scale = float(np.percentile(lit, a.lightpct)) if lit.size else 1.0
    meta = {
        'frames': n,
        'cols': a.cols,
        'rows': a.rows,
        'frameWidth': w,
        'frameHeight': h,
        # Decoded light map x lightScale = radiance per unit of irradiance from that side.
        'lightScale': light_scale / a.light,
    }
    atlas_a = np.zeros((h * a.rows, w * a.cols, 4), dtype=np.float32)
    atlas_b = np.zeros_like(atlas_a)
    if E is not None:
        emit = np.stack([f[..., 0] for f in E])
        hot = emit[emit > 1e-5]
        emit_scale = float(np.percentile(hot, a.emitpct)) if hot.size else 1.0
        meta['emitScale'] = emit_scale
        # Mean flame light per frame, relative to the brightest frame (drives the fire's lamps).
        means = emit.reshape(n, -1).mean(axis=1)
        meta['emitMean'] = [round(float(v / means.max()), 4) for v in means]
    for i in range(n):
        r, c = divmod(i, a.cols)
        ys, xs = slice(r * h, (r + 1) * h), slice(c * w, (c + 1) * w)
        fa, fb = A[i].copy(), B[i].copy()
        fa[..., :3] = blur(fa[..., :3], a.blur)
        fb[..., :3] = blur(fb[..., :3], a.blur)
        cov = np.clip(fa[..., 3], 0.0, 1.0)
        atlas_a[ys, xs, :3] = srgb_encode(fa[..., :3] / light_scale)
        atlas_a[ys, xs, 3] = cov
        atlas_b[ys, xs, :3] = srgb_encode(fb[..., :3] / light_scale)
        if E is not None:
            atlas_b[ys, xs, 1] = srgb_encode(E[i][..., 0] / meta['emitScale'])
        atlas_b[ys, xs, 3] = 1.0
    os.makedirs(a.out, exist_ok=True)
    save_png(os.path.join(a.out, f'{a.name}-a.png'), atlas_a)
    save_png(os.path.join(a.out, f'{a.name}-b.png'), atlas_b, alpha=False)
    with open(os.path.join(a.out, f'{a.name}.json'), 'w') as fp:
        json.dump(meta, fp, indent=1)
    print('[pack]', a.name, json.dumps({k: v for k, v in meta.items() if k != 'emitMean'}), flush=True)


main()
