#!/usr/bin/env python3
"""
The cosmic microwave background as an equirectangular map in galactic coordinates (run on the M4,
in a venv with healpy + astropy; offline tool only).

  python3 -I make_cmb.py wmap_ilc_9yr_v5.fits OUT.png

Source: WMAP 9-year Internal Linear Combination map (Bennett et al. 2013), NASA LAMBDA,
https://lambda.gsfc.nasa.gov/product/wmap/dr5/ilc_map_get.html — NASA data, public domain
(credit: "NASA / WMAP Science Team").

Output: 2048 × 1024 greyscale PNG, column u = (l + 180°) / 360° (l increasing to the right),
row 0 = b +90°. The temperature anomaly ΔT is mapped to
0.5 + ΔT / (2 · 300 µK), clipped; the shader applies the colours. The map is smoothed to 1°
(the ILC map's own resolution) before resampling.
"""
import sys

import healpy as hp
import numpy as np
from PIL import Image


def main():
    src, out = sys.argv[1], sys.argv[2]
    m = hp.read_map(src, field=0)  # mK, galactic, ordering from the header
    m = hp.smoothing(m, fwhm=np.radians(1.0))
    nside = hp.get_nside(m)
    W, H = 2048, 1024
    l = (np.arange(W) + 0.5) / W * 360.0 - 180.0
    b = 90.0 - (np.arange(H) + 0.5) / H * 180.0
    L, B = np.meshgrid(l, b)
    vals = hp.get_interp_val(m, np.radians(90.0 - B), np.radians(L % 360.0))
    t_uK = vals * 1000.0
    t_uK -= np.mean(t_uK)
    print('ΔT µK: std', round(float(t_uK.std()), 1), 'range', round(float(t_uK.min()), 1), round(float(t_uK.max()), 1))
    g = np.clip(0.5 + t_uK / 600.0, 0, 1)
    Image.fromarray((g * 255 + 0.5).astype(np.uint8), 'L').save(out)
    print('nside', nside, 'written', out)


if __name__ == '__main__':
    main()
