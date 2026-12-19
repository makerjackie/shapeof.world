#!/usr/bin/env python3
"""
Earth textures for scene/cosmic/earth.ts, from NASA public-domain sources (run on the M4).

  python3 -I make_earth_textures.py SRC_DIR OUT_DIR
  (then cwebp each PNG; see the commands printed at the end)

Inputs in SRC_DIR (downloaded from the NASA Earth Observatory asset server):
- world.200410.3x21600x10800.jpg     Blue Marble Next Generation, October 2004, no bathymetry
  https://assets.science.nasa.gov/content/dam/science/esd/eo/images/bmng/bmng-base/october/
- world.200410.3x21600x21600.D1.jpg  the same month, 500 m tile D1 (0–90° N, 90°–180° E;
                                     tiles A–D run 180° W → 180° E, row 1 is the north)
- BlackMarble_2016_3km.jpg           Black Marble 2016 night lights (3 km)
  https://assets.science.nasa.gov/content/dam/science/esd/eo/images/imagerecords/144000/144898/

Outputs (equirectangular, row 0 = north edge, column 0 = west edge):
- earth-day-w.png, earth-day-e.png   the globe at 8192 × 4096 split into two 4096² halves
                                     (180° W–0° and 0°–180° E), so no texture exceeds 4096
- earth-inset.png                    20°–40° N, 110°–130° E (East China and the coast) at
                                     4096², ~540 m per pixel, for s ≈ 5.5–7
- earth-night.png                    night lights, 4096 × 2048, grey

The October mosaic is the right month for the hub's date (2026-10-15). The images are
left as NASA made them except for resampling (Lanczos); the shader decodes sRGB.
"""
import sys
from pathlib import Path

from PIL import Image

Image.MAX_IMAGE_PIXELS = None


def main():
    src = Path(sys.argv[1])
    out = Path(sys.argv[2])
    out.mkdir(parents=True, exist_ok=True)

    day = Image.open(src / 'world.200410.3x21600x10800.jpg').convert('RGB')
    day = day.resize((8192, 4096), Image.LANCZOS)
    day.crop((0, 0, 4096, 4096)).save(out / 'earth-day-w.png')
    day.crop((4096, 0, 8192, 4096)).save(out / 'earth-day-e.png')
    print('day halves', day.size)

    d1 = Image.open(src / 'world.200410.3x21600x21600.D1.jpg').convert('RGB')
    # D1: 90° x 90° at 240 px per degree, top-left = 90° N, 90° E.
    ppd = d1.size[0] / 90.0
    x0 = int(round((110 - 90) * ppd))
    x1 = int(round((130 - 90) * ppd))
    y0 = int(round((90 - 40) * ppd))
    y1 = int(round((90 - 20) * ppd))
    inset = d1.crop((x0, y0, x1, y1)).resize((4096, 4096), Image.LANCZOS)
    inset.save(out / 'earth-inset.png')
    print('inset', (x0, y0, x1, y1))

    night = Image.open(src / 'BlackMarble_2016_3km.jpg').convert('L')
    night = night.resize((4096, 2048), Image.LANCZOS)
    night.save(out / 'earth-night.png')
    print('night', night.size)
    for name in ('earth-day-w', 'earth-day-e', 'earth-inset'):
        print(f'cwebp -q 84 -m 6 {out / name}.png -o ASSETS/{name}.webp')
    print(f'cwebp -q 70 -m 6 {out / "earth-night"}.png -o ASSETS/earth-night.webp')


if __name__ == '__main__':
    main()
