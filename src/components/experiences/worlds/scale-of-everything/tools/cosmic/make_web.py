#!/usr/bin/env python3
"""
A periodic box of cosmic web (procedural, Zel'dovich approximation; run on the M4).

  python3 -I make_web.py OUT.png SEED [GALAXIES.bin [N]]

A Gaussian random field with a ΛCDM-like power spectrum (BBKS transfer function, Γ = 0.21,
n_s = 0.97, σ8 = 0.81) displaces a 256³ particle grid in a 256 Mpc box to z = 0 (Zel'dovich
approximation: x = q − ∇φ). The particles are deposited (cloud-in-cell) on a 128³ grid (2 Mpc
cells); log(1 + δ) is stored. The statistics are realistic, the structures are not the real
sky's (示意 — schematic). Made here, no external data: CC0.

Output: an atlas of the 128 z-slices, 16 columns × 8 rows of 128² (2048 × 1024 greyscale):
slice k at column k % 16, row k // 16; value = clip((log10(1 + δ) + 1) / 3, 0, 1) · 255.

GALAXIES.bin (little-endian): 'GAL1', uint32 n, n × uint16[3] position in the box (× 256 Mpc /
65535), n × uint8 luminosity (log-scaled 0.05 → 8 L*).
"""
import sys

import numpy as np
from PIL import Image

L = 256.0  # Mpc
NP = 256
NG = 128
H = 0.68


def power(k):
    # BBKS transfer function; k in 1/Mpc, Γ in h/Mpc units.
    q = k / (0.21 * H)
    t = np.log(1 + 2.34 * q) / (2.34 * q + 1e-30) * (1 + 3.89 * q + (16.1 * q) ** 2 + (5.46 * q) ** 3 + (6.71 * q) ** 4) ** -0.25
    return k ** 0.97 * t ** 2


def sigma_r(pk_fn, r):
    k = np.logspace(-4, 2, 4000)
    x = k * r
    w = 3 * (np.sin(x) - x * np.cos(x)) / x ** 3
    return np.sqrt(np.trapezoid(pk_fn(k) * w ** 2 * k ** 2, k) / (2 * np.pi ** 2))


def main():
    out = sys.argv[1]
    seed = int(sys.argv[2]) if len(sys.argv) > 2 else 20261015
    rng = np.random.default_rng(seed)
    amp = 0.81 / sigma_r(power, 8.0 / H)
    kf = 2 * np.pi / L
    k1 = np.fft.fftfreq(NP, d=1.0 / NP) * kf
    kz = np.fft.rfftfreq(NP, d=1.0 / NP) * kf
    KX, KY, KZ = np.meshgrid(k1, k1, kz, indexing='ij')
    K2 = KX ** 2 + KY ** 2 + KZ ** 2
    K = np.sqrt(K2)
    K[0, 0, 0] = 1.0
    # δ(k) with <|δ|²> = P(k) V / (cell volume)² in the discrete convention.
    pk = amp ** 2 * power(K) * np.exp(-(K * 0.8) ** 2)  # smooth below ~1 Mpc
    noise = rng.standard_normal((NP, NP, NP))
    dk = np.fft.rfftn(noise) * np.sqrt(pk * NP ** 3 / L ** 3)
    dk[0, 0, 0] = 0
    # Displacement ψ = −∇φ with ∇²φ = δ  →  ψ(k) = i k δ(k) / k².
    psi = [np.fft.irfftn(1j * Kc * dk / K2.clip(1e-30), s=(NP, NP, NP)) for Kc in (KX, KY, KZ)]
    q = (np.arange(NP) + 0.5) * (L / NP)
    QX, QY, QZ = np.meshgrid(q, q, q, indexing='ij')
    pos = [(Q + p) % L for Q, p in zip((QX, QY, QZ), psi)]
    print('rms displacement Mpc', round(float(np.sqrt(np.mean(psi[0] ** 2 + psi[1] ** 2 + psi[2] ** 2))), 2))
    # Cloud-in-cell onto NG³.
    g = [p.ravel() / (L / NG) - 0.5 for p in pos]
    i0 = [np.floor(c).astype(np.int64) for c in g]
    f = [c - i for c, i in zip(g, i0)]
    rho = np.zeros(NG ** 3)
    for dx in (0, 1):
        for dy in (0, 1):
            for dz in (0, 1):
                w = (f[0] if dx else 1 - f[0]) * (f[1] if dy else 1 - f[1]) * (f[2] if dz else 1 - f[2])
                idx = (((i0[0] + dx) % NG) * NG + (i0[1] + dy) % NG) * NG + (i0[2] + dz) % NG
                rho += np.bincount(idx, weights=w, minlength=NG ** 3)
    rho = rho.reshape(NG, NG, NG)
    delta = rho / rho.mean() - 1
    v = np.clip((np.log10(1 + delta.clip(-0.999)) + 1) / 3, 0, 1)
    print('δ max', round(float(delta.max()), 1), 'fraction above mean', round(float((delta > 0).mean()), 3))
    atlas = np.zeros((8 * NG, 16 * NG), np.uint8)
    for k in range(NG):
        r, c = divmod(k, 16)
        # slice k: x along columns, y along rows (row 0 = y 0).
        atlas[r * NG:(r + 1) * NG, c * NG:(c + 1) * NG] = (v[:, :, k].T * 255 + 0.5).astype(np.uint8)
    Image.fromarray(atlas, 'L').save(out)
    print('written', out)
    if len(sys.argv) > 3:
        # Galaxies: particles drawn with probability rising with the local density (galaxies are
        # biased tracers: b ≈ 1.5), a Schechter luminosity each (α = −1.1, 0.05–8 L*).
        n_gal = int(sys.argv[4]) if len(sys.argv) > 4 else 80000
        flat = [p.ravel() for p in pos]
        cell = np.clip((np.stack(flat, axis=-1) / (L / NG)).astype(np.int64), 0, NG - 1)
        dloc = delta[cell[:, 0], cell[:, 1], cell[:, 2]]
        w = np.clip(1 + dloc, 0, None) ** 0.5
        pick = rng.choice(flat[0].size, size=n_gal, replace=False, p=w / w.sum())
        gx = np.stack([f[pick] for f in flat], axis=-1) + rng.normal(0, 0.25, (n_gal, 3))
        gx %= L
        lum = []
        while len(lum) < n_gal:
            x = 0.05 * (8 / 0.05) ** rng.random(n_gal)  # log-uniform proposal
            keep = rng.random(n_gal) < (x / 0.05) ** (-0.1) * np.exp(-x) / np.exp(-0.05)
            lum.extend(x[keep].tolist())
        lum = np.array(lum[:n_gal])
        q = np.round(gx / L * 65535).astype(np.uint16)
        lb = np.clip(np.round(np.log10(lum / 0.05) / np.log10(8 / 0.05) * 255), 0, 255).astype(np.uint8)
        with open(sys.argv[3], 'wb') as f:
            f.write(b'GAL1')
            f.write(np.array([n_gal], '<u4').tobytes())
            f.write(q.astype('<u2').tobytes())
            f.write(lb.tobytes())
        print('galaxies', n_gal, 'written', sys.argv[3])


if __name__ == '__main__':
    main()
