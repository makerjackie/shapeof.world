"""Turn the hand renders (bake_hand.py) into what the hand node ships. Runs in Blender's Python (numpy).

  Blender --background --python author_hand.py -- in=<bake_hand out dir> out=<public asset dir> [tex=4096]

Writes:
  hand_field.bin       two Int16 tables on a 1 mm grid over the hand rectangle (row-major, y outer):
                       top-surface height and signed distance to the outline (outside > 0), both in
                       units of 1e-5 m, hand frame.
  hand_albedo.webp     skin colour seen from above (sRGB), its mean normalised to the shared SKIN;
                       alpha = coverage (the silhouette)
                       albedo; tendons, veins, knuckle creases and nails authored here.
  hand_normal.webp     object-space normal in the hand frame (0..1), detail included.
  hand_layout.json     rectangle, table size, h0 and the frame (read by gen_layout.py).
Image rows run from y1 (first row) down to y0, columns from x0 to x1.
"""
import json
import math
import os
import subprocess
import sys

import bpy
import numpy as np

sys.path.insert(0, os.path.dirname(__file__))
from mpfb_env import args  # noqa: E402

A = args()
IN = os.path.expanduser(A.get("in", "~/sow/tmp/soe-human/hand"))
OUT = os.path.expanduser(A["out"])
os.makedirs(OUT, exist_ok=True)
TEX = int(A.get("tex", 4096))
SKIN = np.array([0.4, 0.235, 0.17])
fr = json.load(open(os.path.join(IN, "hand_frame.json")))
x0, x1, y0, y1 = fr["rect"]
W, H = fr["px"]
h0 = fr["h0"]
J = {k: np.array(v) for k, v in fr["joints"].items()}
corneo = np.array(fr["corneo"])
SKIN_IN_HAND = np.array([0.00123, -0.00456])
SKIN_HALF = 0.005


def load(name):
    img = bpy.data.images.load(os.path.join(IN, f"hand_render_{name}.exr"))
    a = np.array(img.pixels[:], dtype=np.float32).reshape(img.size[1], img.size[0], 4)
    return a  # row 0 = y0 (Blender pixel order: bottom-up)


alb = load("albedo")
nrm = load("normal")
hgt = load("height")
nail = load("nail")[..., 0]
cov = alb[..., 3]
inside = cov > 0.5
solid = cov > 0.98
# emission renders on a transparent film are premultiplied: undo it at the anti-aliased edge
for a_ in (alb, nrm, hgt):
    a_[..., :3] /= np.maximum(cov, 1e-3)[..., None]
ys = y0 + (np.arange(H) + 0.5) * (y1 - y0) / H
xs = x0 + (np.arange(W) + 0.5) * (x1 - x0) / W
X, Y = np.meshgrid(xs, ys)
px = (x1 - x0) / W
print("loaded", W, H, "px mm", round(px * 1000, 4), "inside", inside.mean().round(3))

# ---------------------------------------------------------------- 1 mm tables: height and outline SDF
STEP = 0.001
nx = int(round((x1 - x0) / STEP)) + 1
ny = int(round((y1 - y0) / STEP)) + 1
gx = x0 + np.arange(nx) * STEP
gy = y0 + np.arange(ny) * STEP
# boundary pixels (inside pixels with an outside 4-neighbour), thinned to every other one
b = inside & ~(np.roll(inside, 1, 0) & np.roll(inside, -1, 0) & np.roll(inside, 1, 1) & np.roll(inside, -1, 1))
by, bx = np.nonzero(b)
bpts = np.stack([xs[bx], ys[by]], 1)[::2]
G = np.stack(np.meshgrid(gx, gy), -1).reshape(-1, 2)
dist = np.empty(len(G))
for i in range(0, len(G), 256):
    d = G[i:i + 256, None, :] - bpts[None, :, :]
    dist[i:i + 256] = np.sqrt((d * d).sum(-1)).min(1)
gi = np.clip(((G[:, 1] - y0) / (y1 - y0) * H).astype(int), 0, H - 1)
gj = np.clip(((G[:, 0] - x0) / (x1 - x0) * W).astype(int), 0, W - 1)
sdf = np.where(inside[gi, gj], -dist, dist).reshape(ny, nx)
# height: mean over the 1 mm cell of inside pixels (top surface); outside: the grass contact level
k = int(round(STEP / px))
hz = hgt[..., 0]
pad = np.where(inside, hz, np.nan)
table_h = np.full((ny, nx), -h0 + 0.002)
r = max(1, k // 2)
for jy in range(ny):
    iy = int((gy[jy] - y0) / px)
    a0, a1 = max(0, iy - r), min(H, iy + r + 1)
    for jx in range(nx):
        ix = int((gx[jx] - x0) / px)
        c = pad[a0:a1, max(0, ix - r):min(W, ix + r + 1)]
        if np.isfinite(c).any():
            table_h[jy, jx] = np.nanmean(c)
field = np.stack([np.clip(np.round(table_h / 1e-5), -32767, 32767), np.clip(np.round(sdf / 1e-5), -32767, 32767)]).astype("<i2")
field.tofile(os.path.join(OUT, "hand_field.bin"))
print("FIELD", nx, ny, "bytes", field.nbytes)

# ---------------------------------------------------------------- authored detail (metres, hand frame)
def seg_dist(P, a, b_):
    ab = b_ - a
    t = np.clip(((P[..., 0] - a[0]) * ab[0] + (P[..., 1] - a[1]) * ab[1]) / (ab @ ab), 0, 1)
    dx = P[..., 0] - (a[0] + t * ab[0])
    dy = P[..., 1] - (a[1] + t * ab[1])
    return np.sqrt(dx * dx + dy * dy), t


def smooth(e0, e1, v):
    t = np.clip((v - e0) / (e1 - e0), 0, 1)
    return t * t * (3 - 2 * t)


P = np.stack([X, Y], -1)
# Identity within 6 mm of the skin patch (as surface.ts relief), ramping in over a wide, round
# distance so no square shows at hand scale.
qx = np.maximum(np.abs(X - SKIN_IN_HAND[0]) - SKIN_HALF, 0)
qy = np.maximum(np.abs(Y - SKIN_IN_HAND[1]) - SKIN_HALF, 0)
patch = smooth(0.006, 0.03, np.hypot(qx, qy))
dh = np.zeros_like(X)  # detail height (m)
tint = np.ones(X.shape + (3,))
wrist = J["wrist.L"][:2]
K = {f: J[f"finger{f}-1.L"][:2] for f in range(1, 6)}
PIP = {f: J[f"finger{f}-2.L"][:2] for f in range(1, 6)}
DIP = {f: J[f"finger{f}-3.L"][:2] for f in range(1, 6)}
TIP = {f: J[f"finger{f}-3.L:tail"][:2] for f in range(1, 6)}
# extensor tendons: from a narrow bundle at the wrist fanning out to the four knuckles
for f in (2, 3, 4, 5):
    a = wrist + 0.18 * (K[f] - wrist)
    d, t = seg_dist(P, a, K[f])
    dh += 0.0005 * np.exp(-(d / 0.0019) ** 2) * smooth(0.0, 0.3, t) * (1 - 0.6 * smooth(0.85, 1.0, t))
# knuckle domes
for f in (2, 3, 4, 5):
    d = np.hypot(X - K[f][0], Y - K[f][1])
    dh += 0.0006 * np.exp(-(d / 0.0045) ** 2)
# dorsal veins: from the finger webs toward an arch, then to the wrist on both sides
rng = np.random.default_rng(11)


def vein(points, width=0.0016, height=0.00018):
    global dh
    pts = np.array(points)
    # Catmull-Rom through the points with a little wobble
    fine = []
    for i in range(len(pts) - 1):
        p0 = pts[max(0, i - 1)]
        p1, p2 = pts[i], pts[i + 1]
        p3 = pts[min(len(pts) - 1, i + 2)]
        for u in np.linspace(0, 1, 12, endpoint=False):
            fine.append(0.5 * ((2 * p1) + (-p0 + p2) * u + (2 * p0 - 5 * p1 + 4 * p2 - p3) * u * u + (-p0 + 3 * p1 - 3 * p2 + p3) * u ** 3))
    fine.append(pts[-1])
    fine = np.array(fine)
    # meander: a smooth sideways wobble along the vein
    tang = np.gradient(fine, axis=0)
    tang /= np.linalg.norm(tang, axis=1, keepdims=True) + 1e-12
    side = np.stack([-tang[:, 1], tang[:, 0]], 1)
    s_ = np.cumsum(np.r_[0, np.linalg.norm(np.diff(fine, axis=0), axis=1)])
    fine = fine + side * (0.0011 * np.sin(s_ / 0.007 + rng.uniform(0, 6)) + 0.0006 * np.sin(s_ / 0.0031 + rng.uniform(0, 6)))[:, None]
    best = np.full(X.shape, 1.0)
    for i in range(len(fine) - 1):
        d, _ = seg_dist(P, fine[i], fine[i + 1])
        best = np.minimum(best, d)
    w = np.exp(-(best / width) ** 2)
    dh += height * w
    tint[...] *= (1 - 0.10 * w)[..., None] * np.array([1.0, 1.0, 1.0]) + (0.10 * w)[..., None] * np.array([0.78, 0.86, 1.12])


webs = {f: 0.5 * (K[f] + K[f + 1]) + 0.22 * (wrist - 0.5 * (K[f] + K[f + 1])) for f in (2, 3, 4)}
mid = 0.55 * wrist + 0.45 * K[3]
thumb_side = wrist + np.array([0.012, 0.0]) + 0.3 * (K[2] - wrist)
little_side = wrist + 0.3 * (K[5] - wrist) + np.array([0.0, 0.006])
vein([webs[2], 0.5 * (webs[2] + mid) + np.array([0.0, -0.002]), mid, thumb_side, wrist + np.array([-0.02, -0.012])])
vein([webs[3], mid + np.array([0.004, 0.003])])
vein([webs[4], 0.5 * (webs[4] + mid) + np.array([0.0, 0.004]), little_side, wrist + np.array([-0.02, 0.014])], width=0.001)
# knuckle creases: short grooves across each finger joint
for f in (1, 2, 3, 4, 5):
    for J0, n_lines, spread in ((PIP[f], 4, 0.0007), (DIP[f], 2, 0.0006), (K[f], 3, 0.0012)):
        nxt = TIP[f] if J0 is DIP[f] else (DIP[f] if J0 is PIP[f] else PIP[f])
        ax = (nxt - J0) / (np.linalg.norm(nxt - J0) + 1e-9)
        u = (X - J0[0]) * ax[0] + (Y - J0[1]) * ax[1]
        v = -(X - J0[0]) * ax[1] + (Y - J0[1]) * ax[0]
        half = 0.0045 if f > 1 else 0.005
        for i in range(n_lines):
            c = (i - (n_lines - 1) / 2) * spread + 0.0004 * math.sin(3.1 * i + f)
            bend = 0.00012 * (v / half) ** 2 * (1 if i % 2 else -1)
            g = np.exp(-((u - c - bend) / 0.00012) ** 2) * np.exp(-(v / half) ** 6)
            dh -= 0.00004 * g
            tint *= (1 - 0.08 * g)[..., None]
# nails: plate colour, a paler free edge and lunula, a cuticle groove
nm = np.clip(nail, 0, 1)
nail_col = np.array([0.52, 0.36, 0.33])
for f in (1, 2, 3, 4, 5):
    ax = (TIP[f] - DIP[f]) / (np.linalg.norm(TIP[f] - DIP[f]) + 1e-9)
    u = (X - TIP[f][0]) * ax[0] + (Y - TIP[f][1]) * ax[1]  # 0 at the tip, negative toward the knuckle
    near = (np.hypot(X - TIP[f][0], Y - TIP[f][1]) < 0.014) & (nm > 0.01)
    free = smooth(-0.0022, -0.0008, u) * near
    lun = (1 - smooth(-0.0115, -0.0095, u)) * smooth(-0.0135, -0.012, u) * near
    tint[near] *= 1.0
    alb[..., :3] = np.where(near[..., None], alb[..., :3], alb[..., :3])
    nail_tone = nail_col * (1 + 0.45 * free[..., None] + 0.25 * lun[..., None])
    wgt = (nm * near)[..., None] * 0.85
    alb[..., :3] = alb[..., :3] * (1 - wgt) + nail_tone * wgt
gy_n, gx_n = np.gradient(nm)
edge = np.clip(np.hypot(gx_n, gy_n) * 3, 0, 1)
dh += 0.00012 * nm - 0.00008 * edge
dh *= patch
tint = 1 + (tint - 1) * patch[..., None]

# ---------------------------------------------------------------- albedo: normalise to SKIN, add the detail
col = alb[..., :3]
skin_px = inside & (nm < 0.05) & (patch > 0.5)
mean = col[skin_px].mean(0)
print("RAW SKIN MEAN", mean.round(4), "-> SKIN", SKIN)
col = col * (SKIN / mean)
# MakeHuman's blotches are strong for a 17-year-old: keep 60 % of the variation
col = SKIN + (col - SKIN) * 0.6
col = col * tint
# Near the patch the texture equals SKIN exactly (the shader also blends to SKIN there).
col = SKIN + (col - SKIN) * patch[..., None]

# ---------------------------------------------------------------- normal: geometry + detail
n = nrm[..., :3] * 2 - 1
gyd, gxd = np.gradient(dh, px)
n = n + np.stack([-gxd, -gyd, np.zeros_like(gxd)], -1) * np.clip(n[..., 2:3], 0, 1)
n /= np.linalg.norm(n, axis=-1, keepdims=True) + 1e-9


# ---------------------------------------------------------------- fill outside (no dark fringes in mips)
def dilate(a, mask, iters=24):
    a = a.copy()
    m = mask.copy()
    for _ in range(iters):
        acc = np.zeros_like(a)
        cnt = np.zeros(m.shape)
        for dy, dx in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            mm = np.roll(m, (dy, dx), (0, 1))
            acc += np.roll(a, (dy, dx), (0, 1)) * mm[..., None]
            cnt += mm
        grow = ~m & (cnt > 0)
        a[grow] = acc[grow] / cnt[grow][:, None]
        m = m | grow
    a[~m] = a[m].mean(0)
    return a


col = dilate(col, solid)
n = dilate(n, solid)


def write(name, rgb, srgb, q, alpha=None):
    # resample to TEX wide (box), flip so the first row is y1, write PNG then WebP
    h2 = int(round(TEX * H / W))
    yi = (np.arange(h2) + 0.5) * H / h2
    xi = (np.arange(TEX) + 0.5) * W / TEX
    img = rgb[yi.astype(int)][:, xi.astype(int)]
    if srgb:
        img = np.where(img <= 0.0031308, 12.92 * img, 1.055 * np.power(np.clip(img, 0, None), 1 / 2.4) - 0.055)
    img = np.clip(img, 0, 1)
    a_ = np.ones(img.shape[:2] + (1,)) if alpha is None else alpha[yi.astype(int)][:, xi.astype(int)][..., None]
    b_ = bpy.data.images.new(name, TEX, h2, alpha=alpha is not None, float_buffer=False)
    b_.colorspace_settings.name = "Non-Color"
    b_.pixels.foreach_set(np.concatenate([img, a_], -1).astype(np.float32).ravel())
    png = os.path.join(IN, name + ".png")
    b_.filepath_raw = png
    b_.file_format = "PNG"
    b_.save()
    out = os.path.join(OUT, name + ".webp")
    extra = ["-exact", "-alpha_q", "100"] if alpha is not None else ["-noalpha"]
    subprocess.run(["cwebp", "-quiet", "-q", str(q), "-m", "6", "-sharp_yuv"] + extra + [png, "-o", out], check=True)
    print("WROTE", out, os.path.getsize(out))


# alpha = the hand's coverage seen from above: the shader cuts the silhouette at 0.5 (texel-sharp,
# not the 1 mm mesh)
write("hand_albedo", col, True, 88, alpha=np.clip(cov, 0, 1))
write("hand_normal", n * 0.5 + 0.5, False, 92)
json.dump({"rect": [x0, x1, y0, y1], "table": [nx, ny], "step": STEP, "h0": h0, "yaw": fr["yaw"], "corneo": fr["corneo"],
           "joints": {k: v for k, v in fr["joints"].items()}}, open(os.path.join(IN, "hand_layout.json"), "w"), indent=1)
print("DONE")
