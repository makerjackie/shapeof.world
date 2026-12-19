#!/usr/bin/env python3
"""
Face-on structure map of the Milky Way's disc for the galaxy volume (scene/cosmic/galaxy.ts).

Run on the M4 (numpy + scipy + pillow in a venv), then encode with cwebp:
  python3 -I make_galaxy_map.py OUT.png [size=2048]
  cwebp -q 90 -alpha_q 90 OUT.png -o ../../assets/cosmic/milkyway-faceon.webp

Frame: the scale graph's 'milky-way' frame (galactic: x from the Sun toward the Galactic
Centre, y toward l = 90°, the direction of rotation; z toward the north galactic pole; the
Sun at (−8.178, 0) kpc). The map covers x, y in [−EXTENT, EXTENT] kpc; row 0 is y = +EXTENT.
Seen from +z the Galaxy turns clockwise and its arms trail.

What is measured and what is schematic
- Arm radii where the arms cross the Sun–centre line (β = 0) come from the maser-parallax fits
  of Reid et al. 2019 (ApJ 885, 131, Table 2; arXiv 1910.03357), extrapolated to β = 0 with
  each arm's own pitch: Scutum–Centaurus 5.43, Sagittarius–Carina 6.87, Local 8.53,
  Perseus 10.07, Outer 12.45 kpc (Norma 4.44).
- Beyond the parallax-measured quadrants the arms are continued as two symmetric pairs, the
  standard picture of the Spitzer/GLIMPSE results (Benjamin 2008, Churchwell et al. 2009):
  Scutum–Centaurus and Perseus are the major (old-star) pair, pitch 11.1° (the pitch that
  makes them a 180° pair through their measured radii); Sagittarius–Carina and Norma–Outer
  the minor (gas and young-star) pair, pitch 10.5°. The Local arm is a short spur. The far
  side of the Galaxy is therefore schematic.
- The bar: half-length 5 kpc, 27° from the Sun–centre line, near end at positive longitude
  (Wegg, Gerhard & Portail 2015). Straight dust lanes on the bar's leading sides.
- Dust lanes lie on the inner (concave) edge of each arm, as in every trailing spiral.
- Feathers, spurs and HII knots are statistical texture (seeded): schematic.

Channels (8-bit, stored as sqrt so faint values keep precision)
  R: young stars (blue-white light)      G: dust (extinction)
  B: HII regions (pink, H-alpha)         A: old-star density-wave contrast
"""
import sys

import numpy as np
from PIL import Image
from scipy.ndimage import map_coordinates, gaussian_filter

EXTENT = 18.0  # kpc
DEG = np.pi / 180
BAR_ANGLE = 27 * DEG
BAR_HALF = 5.0

# Two-armed families. Phase φ = β + ln(R/R0)/tan ψ is constant along an arm; the pair sits
# at φ = 0 and φ = π.  name, pitch (deg), R at β = 0 of the first arm, major, start, fade end
FAMILIES = [
    ('major', 11.1, 5.43, True, 4.6, 16.0),
    ('minor', 10.5, 6.87, False, 3.6, 16.5),
]
LOCAL = (11.4, 8.53, (-35, 40))  # pitch, R at β = 0, β range (deg)


def periodic_noise(shape, rng, sigma):
    g = gaussian_filter(rng.standard_normal(shape), sigma, mode='wrap')
    return np.clip(g / (2.5 * g.std() + 1e-12), -1, 1)


def sample(grid, u, v):
    h, w = grid.shape
    return map_coordinates(grid, [np.mod(v, h), np.mod(u, w)], order=1, mode='grid-wrap')


def splat(img, X, Y, x1, y1, size, amp, n):
    ix = int((x1 + EXTENT) / (2 * EXTENT) * n)
    iy = int((EXTENT - y1) / (2 * EXTENT) * n)
    rad = int(size * 3.5 / (2 * EXTENT) * n) + 2
    ya, yb, xa, xb = max(0, iy - rad), min(n, iy + rad), max(0, ix - rad), min(n, ix + rad)
    if ya >= yb or xa >= xb:
        return
    q = ((X[ya:yb, xa:xb] - x1) ** 2 + (Y[ya:yb, xa:xb] - y1) ** 2) / (2 * size * size)
    img[ya:yb, xa:xb] = np.maximum(img[ya:yb, xa:xb], amp * np.exp(-q))


def main():
    out = sys.argv[1]
    n = int(sys.argv[2]) if len(sys.argv) > 2 else 2048
    rng = np.random.default_rng(191003357)
    ax = (np.arange(n) + 0.5) / n * 2 * EXTENT - EXTENT
    X, Y = np.meshgrid(ax, -ax)
    R = np.hypot(X, Y)
    Rs = np.maximum(R, 0.05)
    beta = np.arctan2(Y, -X)
    lnR = np.log(Rs)

    young = np.zeros((n, n))
    dust = np.zeros((n, n))
    old = np.zeros((n, n))
    hii = np.zeros((n, n))
    grain = np.zeros((n, n))

    feat_grid = periodic_noise((256, 1024), rng, 3.0)
    fine_grid = periodic_noise((512, 2048), rng, 1.6)
    ridge_grid = periodic_noise((512, 2048), rng, 5.0)
    ridge2_grid = periodic_noise((1024, 256), rng, 2.0)

    def ridges(grid, u, v, sharp):
        """Ridged noise: thin connected filaments along the zero set of smooth noise."""
        return (1 - np.abs(sample(grid, u, v))) ** sharp

    for _name, pitch, R0, major, r_start, r_end in FAMILIES:
        t = np.tan(pitch * DEG)
        phi = beta + np.log(Rs / R0) / t
        dphi = np.mod(phi + np.pi / 2, np.pi) - np.pi / 2
        arm_id = np.mod(np.round((phi - dphi) / np.pi), 2)
        # Perpendicular distance from the arm; d > 0 on the arm's outer side.
        d = Rs * dphi * np.sin(pitch * DEG)
        w = np.clip(0.25 + 0.036 * (R - 6.0), 0.18, 0.75) * (1.0 if major else 0.85)
        sig = w / 2
        env = np.clip((R - r_start) / 0.8, 0, 1) * np.clip((r_end - R) / 4.0, 0, 1)
        if not major:
            env = env * 0.8
        # Noise in arm coordinates: streaks run along the arms; the β shear makes feathers.
        u = (beta / (2 * np.pi)) * 1024 + arm_id * 512
        v = lnR / np.log(20.0) * 1024
        feat = sample(feat_grid, u + 0.6 * v, 0.25 * v)
        fine = sample(fine_grid, 2.0 * u + 1.4 * v, 0.6 * v)
        mod = np.clip(1.0 + 0.55 * feat + 0.25 * fine, 0.25, 1.8)
        # The arm's width breathes along its length, and a fainter second strand branches
        # off its outer side (real arms are not single clean ribbons).
        # (u is periodic over one turn of β: any multiple of u keeps the map seamless.)
        wmod = np.clip(1.0 + 0.45 * sample(feat_grid, u + 300, 0.1 * v + 70), 0.55, 1.6)
        sig_y = sig * wmod
        strand_off = (0.9 + 0.5 * sample(feat_grid, u + 900, 0.1 * v)) * sig * 2.2
        strand = 0.45 * np.exp(-0.5 * ((d - strand_off) / (0.6 * sig)) ** 2)
        strand *= np.clip(0.2 + sample(feat_grid, u + 500, 0.2 * v + 33) * 1.6, 0, 1)
        # Young-star light: a core ribbon, a broad glow (OB associations spread ~1 kpc around
        # the gas arm) and the branch.
        core = np.exp(-0.5 * (d / (1.4 * sig_y)) ** 2)
        broad = 0.4 * np.exp(-0.5 * ((d - 0.6 * sig) / (4.0 * sig)) ** 2)
        young = np.maximum(young, (core + broad + strand) * env * mod)
        # Arm "dirt": clusters and associations, unresolved at the map scale but grainy.
        cnt = 9000 if major else 6000
        for arm in (0, 1):
            bs = rng.uniform(-4 * np.pi, 2 * np.pi, cnt)
            Rk = R0 * np.exp(-(bs + arm * np.pi) * t)
            ok = (Rk > r_start) & (Rk < r_end)
            bs, Rk = bs[ok], Rk[ok]
            Rk = Rk + rng.normal(0.05, 0.35, len(Rk)) * np.clip(Rk / 8, 0.5, 1.5)
            xs, ys = -Rk * np.cos(bs), Rk * np.sin(bs)
            ix = ((xs + EXTENT) / (2 * EXTENT) * n).astype(int)
            iy = ((EXTENT - ys) / (2 * EXTENT) * n).astype(int)
            ok = (ix >= 0) & (ix < n) & (iy >= 0) & (iy < n)
            amp = 0.25 + 0.75 * rng.uniform(0, 1, len(ix)) ** 3
            np.add.at(grain, (iy[ok], ix[ok]), amp[ok])
        dmod = np.clip(1.0 + 0.5 * feat + 0.45 * fine, 0.2, 1.7)
        lane = np.exp(-0.5 * ((d + 0.55 * sig) / (0.38 * sig)) ** 2)
        # Feathers: dust spurs leave the inner lane and cross the arm at a steep angle.
        side = np.clip((d + 0.6 * sig) / (2.5 * sig), 0, 1) * np.exp(-0.5 * (np.maximum(d, 0) / (3.2 * sig)) ** 2)
        # Feather lines are φ − 4·ln R = const (pitch ~45°, steeper than the arm); the
        # coordinate runs one grid width per turn so the map stays seamless.
        fu = (phi - 4.0 * lnR) * (2048 / (2 * np.pi))
        feathers = ridges(ridge_grid, fu, 40 * lnR + 64 * arm_id, 6.0) * side
        dust = np.maximum(dust, (lane * dmod + 0.4 * feathers) * env)
        if major:
            old = np.maximum(old, np.exp(-0.5 * (d / (2.6 * sig)) ** 2) * env)
        else:
            old = np.maximum(old, 0.35 * np.exp(-0.5 * (d / (2.0 * sig)) ** 2) * env)

        # HII knots strung along each arm, just outside the dust lane.
        # Star-forming complexes are clustered: complexes along the arm, each a handful of
        # knots of a few tens of parsecs.
        k = 260 if major else 200
        for arm in (0, 1):
            bs = rng.uniform(-4 * np.pi, 2 * np.pi, k)
            Rk = R0 * np.exp(-(bs + arm * np.pi) * t)
            keep = (Rk > r_start + 0.3) & (Rk < r_end - 0.5)
            bs, Rk = bs[keep], Rk[keep]
            sel = rng.uniform(0, 1, len(bs)) < np.clip((r_end - Rk) / 4.0, 0, 1)
            bs, Rk = bs[sel], Rk[sel]
            Rk = Rk + rng.normal(0.06, 0.12, len(Rk)) * (Rk / 8)
            for b1, r1 in zip(bs, Rk):
                cx, cy = -r1 * np.cos(b1), r1 * np.sin(b1)
                m = 1 + int(rng.pareto(1.3))
                spread = 0.06 + 0.05 * min(m, 8) ** 0.5
                for _ in range(min(m, 14)):
                    size = min(0.018 + 0.02 * rng.pareto(3.0), 0.09)
                    amp = 0.25 + 0.75 * rng.uniform() ** 2
                    splat(hii, X, Y, cx + rng.normal(0, spread), cy + rng.normal(0, spread), size, amp, n)

    # Local arm (Orion spur): a short segment through the Sun's neighbourhood.
    pitch, R0, (b_lo, b_hi) = LOCAL
    Rarm = R0 * np.exp(-beta * np.tan(pitch * DEG))
    d = (R - Rarm) * np.cos(pitch * DEG)
    bd = beta / DEG
    seg = np.clip(1 - np.maximum(np.maximum(b_lo - bd, bd - b_hi), 0) / 25, 0, 1) ** 1.5
    sig = 0.31 / 2
    young = np.maximum(young, 0.7 * np.exp(-0.5 * (d / sig) ** 2) * seg)
    dust = np.maximum(dust, 0.7 * np.exp(-0.5 * ((d + 0.55 * sig) / (0.38 * sig)) ** 2) * seg)

    # Inter-arm: a low smooth level plus thin dust filaments that follow the spiral
    # (ridged noise in the major arms' phase coordinates).
    inter = gaussian_filter(rng.standard_normal((n, n)), n / 220)
    inter = inter / np.abs(inter).max()
    phi_m = beta + np.log(Rs / FAMILIES[0][2]) / np.tan(FAMILIES[0][1] * DEG)
    # Grid units: 256 per turn of phase across the arms, 280 per unit of ln R along them,
    # which makes the filaments ~4x longer than they are apart (~0.2 kpc at the Sun).
    fil = ridges(ridge2_grid, phi_m * (256 / (2 * np.pi)), 280 * lnR, 9.0)
    fil *= np.clip(0.4 + 0.8 * sample(feat_grid, beta * (1024 / (2 * np.pi)), 30 * lnR + 11), 0, 1)
    dust = np.maximum(dust, 0.07 * (1 + 0.5 * inter) + 0.2 * fil * np.clip((R - 3.0) / 1.5, 0, 1))
    young = young + 0.05 * (1 + 0.5 * inter)

    # Bar dust lanes on the leading sides (clockwise rotation), slightly curved, thin.
    ub = np.array([-np.cos(BAR_ANGLE), np.sin(BAR_ANGLE)])
    nb = np.array([-ub[1], ub[0]])
    along = X * ub[0] + Y * ub[1]
    across = X * nb[0] + Y * nb[1]
    sgn = np.sign(along + 1e-9)
    offset = -sgn * (0.35 + 0.2 * np.abs(along) ** 1.2)
    lane = np.exp(-0.5 * ((across - offset) / 0.09) ** 2)
    lane *= np.clip((np.abs(along) - 0.3) / 0.4, 0, 1) * np.clip((BAR_HALF - 0.6 - np.abs(along)) / 0.8, 0, 1)
    lane *= np.clip(0.8 + 0.5 * sample(fine_grid, along * 120, across * 40), 0.3, 1.3)
    dust = np.maximum(dust, 0.95 * lane)
    # Central molecular zone: a small dusty, star-forming blob (~200 pc).
    cmz = np.exp(-0.5 * (R / 0.16) ** 2)
    dust = np.maximum(dust, 0.75 * cmz)
    hii = np.maximum(hii, 0.5 * cmz)

    # Clusters: one-texel deposits softened to ~1.5 texels, added to the young light.
    young = young + 0.9 * np.clip(gaussian_filter(grain, 0.7) * 3.0, 0, 1.5)

    edge = np.clip((18.0 - R) / 2.5, 0, 1)
    young, dust, old, hii = young * edge, dust * edge, old * edge, hii * edge

    def enc(a):
        return (np.sqrt(np.clip(a, 0, 1)) * 255 + 0.5).astype(np.uint8)

    rgba = np.stack([enc(young / 1.3), enc(dust / 1.2), enc(hii), enc(old)], -1)
    Image.fromarray(rgba, 'RGBA').save(out)
    print('wrote', out, rgba.shape)


if __name__ == '__main__':
    main()
