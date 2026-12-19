#!/usr/bin/env python3
"""
Face-on structure map of the Milky Way's disc for the galaxy volume (scene/cosmic/galaxy.ts).

Run on the M4 (numpy + pillow in a venv), then encode with cwebp:
  python3 make_galaxy_map.py OUT.png [size=2048]
  cwebp -q 90 -alpha_q 90 OUT.png -o ../../assets/cosmic/milkyway-faceon.webp

Frame: the scale graph's 'milky-way' frame (galactic, x from the Sun toward the Galactic
Centre, y toward l = 90°, the direction of rotation; the Sun at (−8.178, 0) kpc). The map
covers x, y in [−EXTENT, EXTENT] kpc; row 0 is y = +EXTENT.

What is measured and what is schematic
- Spiral arms: the log-spiral fits of Reid et al. 2019 (ApJ 885, 131, Table 2; arXiv
  1910.03357): ln(R/R_kink) = −(β − β_kink)·tan ψ with ψ = ψ< for β < β_kink and ψ> after,
  β the Galactocentric azimuth (0 toward the Sun, increasing in the direction of rotation),
  widths w(R) = w(R_kink) + 0.042·(R − R_kink). Inside each arm's measured β range the arm is
  drawn at full strength; beyond it (the far side of the Galaxy, which no parallax has
  reached) it is continued with the same pitch and fades: that part is schematic.
- Scutum–Centaurus and Perseus are drawn as the two major (old-star) arms, the others as
  gas/young-star arms, following the Spitzer/GLIMPSE picture (Churchwell et al. 2009).
- Dust lanes sit on the inner (concave) edge of each arm, as in every trailing spiral; the
  bar's straight dust lanes on its leading sides (bar half-length 5 kpc, 27° from the
  Sun–centre line, near end at positive longitude: Wegg, Gerhard & Portail 2015).
- Feathers, HII knots and flocculent dust are statistical texture (seeded noise and Poisson
  clumps along the arms): schematic.

Channels (8-bit, stored as sqrt so faint values keep precision)
  R: young stars (blue-white light)      G: dust (extinction)
  B: HII regions (pink, Hα)              A: old-star density-wave contrast (major arms)
"""
import sys

import numpy as np
from PIL import Image

EXTENT = 18.0  # kpc
R0 = 8.178     # kpc, the Sun's distance (GRAVITY 2019; Reid's own fit uses 8.15)
DEG = np.pi / 180

# name, β range, β_kink, R_kink, ψ<, ψ>, w(R_kink), major
ARMS = [
    ('3kpc-near', (15, 18), 15, 3.52, -4.2, -4.2, 0.18, False),
    ('norma',     (5, 54),  18, 4.46, -1.0, 19.5, 0.14, False),
    ('sct-cen',   (0, 104), 23, 4.91, 14.1, 12.1, 0.23, True),
    ('sgr-car',   (2, 97),  24, 6.04, 17.1, 1.0, 0.27, False),
    ('local',     (-8, 34),  9, 8.26, 11.4, 11.4, 0.31, False),
    ('perseus',   (-23, 115), 40, 8.87, 10.3, 8.7, 0.35, True),
    ('outer',     (-16, 71), 18, 12.24, 3.0, 9.4, 0.65, False),
]


def noise2(shape, scale_px, rng, octaves=4):
    """Smooth value noise in [−1, 1] (sum of bilinearly upsampled random grids)."""
    h, w = shape
    out = np.zeros(shape, np.float32)
    amp, tot = 1.0, 0.0
    s = scale_px
    for _ in range(octaves):
        gh, gw = max(2, int(h / s) + 2), max(2, int(w / s) + 2)
        g = rng.standard_normal((gh, gw)).astype(np.float32)
        yy = np.linspace(0, gh - 1.001, h)
        xx = np.linspace(0, gw - 1.001, w)
        y0 = yy.astype(int)
        x0 = xx.astype(int)
        fy = (yy - y0)[:, None]
        fx = (xx - x0)[None, :]
        fy = fy * fy * (3 - 2 * fy)
        fx = fx * fx * (3 - 2 * fx)
        a = g[y0][:, x0]
        b = g[y0][:, x0 + 1]
        c = g[y0 + 1][:, x0]
        d = g[y0 + 1][:, x0 + 1]
        out += amp * ((a * (1 - fx) + b * fx) * (1 - fy) + (c * (1 - fx) + d * fx) * fy)
        tot += amp
        amp *= 0.55
        s /= 2.1
    return out / tot


def main():
    out = sys.argv[1]
    n = int(sys.argv[2]) if len(sys.argv) > 2 else 2048
    rng = np.random.default_rng(1910_03357)
    ax = (np.arange(n) + 0.5) / n * 2 * EXTENT - EXTENT
    X, Y = np.meshgrid(ax, -ax)  # row 0 = +y
    R = np.hypot(X, Y)
    # β: 0 toward the Sun (−x), increasing toward +y (the direction of rotation).
    beta = np.arctan2(Y, -X)  # rad, (−π, π]
    lnR = np.log(np.maximum(R, 0.05))

    young = np.zeros((n, n), np.float32)
    dust = np.zeros((n, n), np.float32)
    old = np.zeros((n, n), np.float32)
    hii = np.zeros((n, n), np.float32)

    # Feathers: noise in (β, ln R) shear coordinates, stretched along the arms.
    shear = noise2((n, n), n / 28, rng, 5)
    flocc = noise2((n, n), n / 60, rng, 5)

    for name, (b_lo, b_hi), bk, Rk, p_lt, p_gt, wk, major in ARMS:
        bk_r = bk * DEG
        best_d = np.full((n, n), 1e9, np.float32)
        best_w = np.ones((n, n), np.float32)
        best_s = np.zeros((n, n), np.float32)
        for wrap in (-2, -1, 0, 1):
            b = beta + wrap * 2 * np.pi
            psi = np.where(b < bk_r, p_lt, p_gt) * DEG
            Rarm = Rk * np.exp(-(b - bk_r) * np.tan(psi))
            # Strength along the arm: full inside the measured range, fading beyond it.
            bd = b / DEG
            outside = np.maximum(b_lo - bd, bd - b_hi)
            fade = 120.0 if major else 70.0
            if name in ('local', '3kpc-near'):
                fade = 25.0
            strength = np.clip(1 - np.maximum(outside, 0) / fade, 0, 1) ** 1.5
            if not major:
                strength = strength * 0.75
            valid = (Rarm > 2.4) & (Rarm < 17.5)
            d = np.where(valid, (R - Rarm) * np.cos(psi), 1e9).astype(np.float32)
            w = (wk + 0.042 * (Rarm - Rk)).clip(0.12, 0.9)
            take = np.abs(d) < np.abs(best_d)
            best_d = np.where(take, d, best_d)
            best_w = np.where(take, w, best_w)
            best_s = np.where(take, strength, best_s)
        sig = best_w / 2
        g_young = np.exp(-0.5 * (best_d / sig) ** 2) * best_s
        g_dust = np.exp(-0.5 * ((best_d + 0.55 * sig) / (0.45 * sig)) ** 2) * best_s
        young = np.maximum(young, g_young.astype(np.float32))
        dust = np.maximum(dust, g_dust.astype(np.float32))
        if major:
            old = np.maximum(old, (np.exp(-0.5 * (best_d / (2.2 * sig)) ** 2) * best_s).astype(np.float32))
        # HII knots: Poisson clumps near the arm centre line.
        k = int(260 * (1.6 if major else 1.0) * (1.0 if name != 'outer' else 0.5))
        bs = rng.uniform(b_lo - 80, b_hi + 80, k) * DEG
        psi_s = np.where(bs < bk_r, p_lt, p_gt) * DEG
        Rs = Rk * np.exp(-(bs - bk_r) * np.tan(psi_s)) + rng.normal(0, 0.12, k)
        outside = np.maximum(b_lo - bs / DEG, bs / DEG - b_hi)
        keep = (Rs > 2.6) & (Rs < 16.5) & (rng.uniform(0, 1, k) < np.clip(1 - np.maximum(outside, 0) / 90, 0, 1))
        for b1, r1 in zip(bs[keep], Rs[keep]):
            x1, y1 = -r1 * np.cos(b1), r1 * np.sin(b1)
            size = 0.035 + 0.09 * rng.pareto(2.5)
            amp = 0.35 + 0.65 * rng.uniform() ** 2
            ix = int((x1 + EXTENT) / (2 * EXTENT) * n)
            iy = int((EXTENT - y1) / (2 * EXTENT) * n)
            rad = int(size * 4 / (2 * EXTENT) * n) + 2
            y0, y1i, x0, x1i = max(0, iy - rad), min(n, iy + rad), max(0, ix - rad), min(n, ix + rad)
            if y0 >= y1i or x0 >= x1i:
                continue
            sub = ((X[y0:y1i, x0:x1i] - x1) ** 2 + (Y[y0:y1i, x0:x1i] - y1) ** 2) / (2 * size * size)
            hii[y0:y1i, x0:x1i] = np.maximum(hii[y0:y1i, x0:x1i], amp * np.exp(-sub))

    # Feathering: dust lanes and young light break up along the arms.
    feather = np.clip(0.75 + 0.6 * shear, 0.15, 1.4)
    dust = dust * feather * np.clip(0.8 + 0.5 * flocc, 0.3, 1.3)
    young = young * np.clip(0.7 + 0.55 * shear + 0.25 * flocc, 0.2, 1.5)
    # Flocculent inter-arm dust and young stars.
    inter = np.clip(0.5 + 0.9 * flocc, 0, 1) ** 2
    dust = np.maximum(dust, 0.22 * inter)
    young = young + 0.08 * inter

    # The bar's straight dust lanes on its leading sides, and the central molecular zone.
    phi = 27 * DEG
    u = np.array([-np.cos(phi), np.sin(phi)])  # toward the near end
    nrm = np.array([-u[1], u[0]])
    along = X * u[0] + Y * u[1]
    across = X * nrm[0] + Y * nrm[1]
    # Clockwise rotation (seen from +z): velocity at p is (y, −x). Leading side of each half:
    lead_sign = np.sign((Y * nrm[0] - X * nrm[1]))
    lane = np.exp(-0.5 * ((across - 0.45 * lead_sign * np.sign(along + 1e-9)) / 0.11) ** 2)
    lane *= np.exp(-0.5 * (np.maximum(np.abs(along) - 4.0, 0) / 0.6) ** 2) * (np.abs(along) > 0.35)
    lane *= np.clip(0.7 + 0.5 * shear, 0.2, 1.2)
    dust = np.maximum(dust, 0.9 * lane)
    cmz = np.exp(-0.5 * ((R - 0.18) / 0.07) ** 2)
    dust = np.maximum(dust, 0.8 * cmz)
    hii = np.maximum(hii, 0.6 * cmz * np.clip(0.5 + flocc, 0, 1))
    young = np.maximum(young, 0.5 * cmz)

    # Outside ~16 kpc the disc thins out (no edge: the shader's exponential does the rest).
    edge = np.clip((17.5 - R) / 3.0, 0, 1)
    young *= edge
    dust *= edge
    old *= edge
    hii *= edge

    def enc(a):
        return (np.sqrt(np.clip(a, 0, 1)) * 255 + 0.5).astype(np.uint8)

    rgba = np.stack([enc(young / 1.2), enc(dust / 1.1), enc(hii), enc(old)], -1)
    Image.fromarray(rgba, 'RGBA').save(out)
    print('wrote', out, rgba.shape)


if __name__ == '__main__':
    main()
