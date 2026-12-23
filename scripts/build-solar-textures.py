"""Builds public/assets/solar-system/v2 from the original NASA, USGS and Hubble files.

    python3 -m venv venv && venv/bin/pip install numpy pillow tifffile imagecodecs opencv-python-headless
    venv/bin/python scripts/build-solar-textures.py <folder with the originals> <out folder>

The originals, their addresses and terms are listed in worlds/solar-system/SOURCES.md.
Pictures are written without loss; run `pnpm assets:shrink <out folder>` afterwards.
"""
import gzip, sys
from pathlib import Path
import cv2, numpy as np
from PIL import Image

Image.MAX_IMAGE_PIXELS = None
src, out = Path(sys.argv[1]), Path(sys.argv[2])
only = set(sys.argv[3:])
out.mkdir(parents=True, exist_ok=True)
want = lambda name: not only or name in only


def read(name):
    a = cv2.imread(str(src / name), cv2.IMREAD_UNCHANGED | cv2.IMREAD_IGNORE_ORIENTATION)
    if a is None:
        a = np.asarray(Image.open(src / name))
        a = a if a.ndim == 2 else a[..., :3][..., ::-1]
    if a.ndim == 2:
        a = np.repeat(a[..., None], 3, 2)
    a = a[..., 2::-1]
    return a.astype(np.float32) / (65535 if a.dtype == np.uint16 else 255)


fit = lambda a, w, h=None: cv2.resize(a, (w, h or w // 2), interpolation=cv2.INTER_AREA)
luma = lambda a: (a @ np.array([.2126, .7152, .0722], np.float32))[..., None]
fade = lambda a, b, t: a + (b - a) * t
step = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))


def save(name, a, sizes):
    for w in sizes:
        b = (np.clip(fit(a, w), 0, 1) * 255 + .5).astype(np.uint8)
        Image.fromarray(b.squeeze()).save(out / f'{name}-{w // 1024}k.webp', lossless=True, method=6)
        print(name, w, flush=True)


def palette(l, stops):
    """Brightness to colour, for maps that were published in grey."""
    x = [s[0] for s in stops]
    return np.concatenate([np.interp(l, x, [int(s[1][i:i + 2], 16) / 255 for s in stops]) for i in (1, 3, 5)], -1).astype(np.float32)


def fill(a, hole, tone):
    """Ground no camera has seen stays plain, with a soft edge."""
    soft = cv2.GaussianBlur(cv2.dilate(hole.astype(np.uint8), np.ones((9, 9))).astype(np.float32), (0, 0), 5)[..., None]
    return fade(a, np.array(tone, np.float32), soft)


if want('mercury'):
    l = luma(fit(read('mercury.png'), 4096))
    save('mercury', palette(np.clip(l * 1.02, 0, 1), [(0, '#0d0b0a'), (.25, '#453e39'), (.5, '#857a70'), (.75, '#bfb3a5'), (1, '#f7efe4')]), [3072, 2048, 1024])

if want('venus-radar'):
    save('venus-radar', fit(read('venus-radar.tif'), 4096), [2048])

if want('mars'):
    a = fit(read('mars.jpg'), 4096)
    l = luma(a)
    tone = palette(l, [(0, '#120a07'), (.18, '#4a2c1e'), (.36, '#9a5c39'), (.52, '#cf9163'), (.75, '#ecd0ac'), (1, '#fffaf2')])
    ice = step(.62, .8, l)
    save('mars', fade(fade(a * [1.22, 1.12, .98], tone, .62), a * 1.12, ice), [3072, 2048, 1024])

if want('jupiter'):
    a = read('PIA07782.tif')
    l = luma(a)
    a = l + (a - l) * 1.12
    a = np.clip(a, 0, 1) ** 1.12
    save('jupiter', a * [1.04, 1.0, .95], [3584, 2048, 1024])

if want('saturn'):
    # Hubble, 2024: both hemispheres, with the ring shadow missing near the equator. 2019 adds the far north.
    a = fit(read('opal-saturn-31.tif'), 1800)
    old = fit(read('opal-saturn-26.tif'), 1800)
    good = luma(a)[..., 0] > .25
    rows = np.arange(900)
    zone = np.array([np.median(a[y][good[y]], 0) if good[y].sum() > 500 else [np.nan] * 3 for y in rows])
    zold = np.array([np.median(old[y], 0) for y in rows])
    near = [y for y in rows if 60 < y < 200 and not np.isnan(zone[y, 0])]
    gain = np.nanmean(zone[near], 0) / zold[near].mean(0)
    bad = np.isnan(zone[:, 0]) | (rows < 40) | (rows > 846) | ((rows > 418) & (rows < 502))
    zone[rows < 40] = (zold * gain)[rows < 40]
    bad &= rows >= 40
    for c in range(3):
        zone[bad, c] = np.interp(rows[bad], rows[~bad], zone[~bad, c])
    zone = cv2.GaussianBlur(zone.astype(np.float32), (1, 5), 1.0)
    lz = zone @ [.3, .5, .2]
    lz = (lz - lz.min()) / (np.ptp(lz))
    lat = 90 - rows / 5
    # Hubble's colours are stretched; the hue here follows Cassini's natural-colour views.
    soft = cv2.GaussianBlur(lz.astype(np.float32)[None], (0, 0), 40, borderType=cv2.BORDER_REPLICATE)[0]
    lz = np.clip(lz + (lz - soft) * .9, 0, 1)
    base = palette(lz[:, None], [(0, '#80653f'), (.45, '#bd9862'), (.75, '#dfc18a'), (1, '#f5e4ba')])
    tint = zone / (zone.mean(1, keepdims=True) + 1e-6)
    base = base * fade(1, tint, .22)
    base = fade(base, np.array([.55, .56, .47], np.float32), step(66, 88, np.abs(lat))[:, None] * .5)
    detail = np.where(good[..., None], a / (zone[:, None] + 1e-3), 1)
    detail = luma(detail.astype(np.float32))[..., 0]
    detail /= cv2.GaussianBlur(detail, (0, 0), 28)
    detail[(rows > 420) & (rows < 520)] = 1
    detail[(rows < 45) | (rows > 800)] = 1
    detail = 1 + np.clip(detail - 1, -.05, .05) * 1.4
    full = base[:, None].repeat(1800, 1) * detail[..., None]
    save('saturn', cv2.resize(full.astype(np.float32), (2048, 1024), interpolation=cv2.INTER_CUBIC), [2048, 1024])

if want('rings'):
    lit = read('PIA11142.jpg')[700:720].mean(0)
    dark = read('PIA08389.tif')[250:700].mean(0)
    # Known edges, in km from Saturn's centre: C ring, Maxwell gap, B ring, Huygens gap, Encke gap, A ring, F ring.
    def column(row, lo, hi, find):
        x = np.arange(len(row)); s = row.mean(1); m = (x >= lo) & (x < hi)
        return x[m][find(s[m])]
    first = lambda s: int(np.argmax(s > .04))
    low = lambda s: int(np.argmin(cv2.GaussianBlur(s.astype(np.float32)[None], (0, 0), 4)[0]))
    last = lambda s: len(s) - 1 - int(np.argmax(s[::-1] > .3))
    n = len(lit)
    marks = [column(lit, 900, 1500, first), column(lit, int(n * .247), int(n * .262), low), column(lit, int(n * .655), int(n * .685), low),
             column(lit, int(n * .845), int(n * .88), low), column(lit, int(n * .86), int(n * .93), last)]
    km = [74490, 87500, 117680, 133570, 136770]
    d = len(dark)
    s = dark.mean(1)
    marks2 = [column(dark, int(d * .20), int(d * .24), low), column(dark, int(d * .63), int(d * .66), low),
              column(dark, int(d * .845), int(d * .88), low), column(dark, int(d * .88), int(d * .92), last)]
    print('lit', marks, 'dark', marks2)
    r = np.linspace(74000, 141000, 2048)
    def lay(row, m, k):
        slope = np.polyfit(k, m, 1)
        at = np.interp(r, k, m, left=np.nan, right=np.nan)
        at = np.where(r < k[0], m[0] - (k[0] - r) * slope[0], np.where(r > k[-1], m[-1] + (r - k[-1]) * slope[0], at))
        wide = slope[0] * (r[1] - r[0])
        smooth = cv2.GaussianBlur(row[None], (0, 0), max(.5, wide / 2.4))[0]
        return np.stack([np.interp(at, np.arange(len(row)), smooth[:, c]) for c in range(3)], -1)
    A, B = lay(lit, marks, km), lay(dark, marks2, km[1:])
    light = A.mean(1)
    depth = 2.4 * np.clip(light / .74, 0, 1.15) ** 2.1
    alpha = 1 - np.exp(-depth * 1.5)
    alpha[r < 74490] = 0
    alpha[(r > 136790) & (r < 139600)] = 0
    colour = A / np.maximum(alpha[:, None] ** .45, .18)
    colour = np.clip(colour / np.quantile(colour, .995) * .98, 0, 1)
    rgba = np.concatenate([colour, alpha[:, None]], 1)
    px = lambda v: (np.clip(v, 0, 1) * 255 + .5).astype(np.uint8)[None]
    Image.fromarray(px(rgba), 'RGBA').save(out / 'ring-lit.webp', lossless=True, method=6, exact=True)
    Image.fromarray(px(B * 1.15)).save(out / 'ring-unlit.webp', lossless=True, method=6)

if want('moon'):
    a = read('moon.tif')
    l = luma(a)
    a = np.clip(l + (a - l) * 1.05, 0, 1)
    save('moon', (a ** 1.55) * [1.1, 1.08, 1.04], [3072, 2048, 1024])

if want('io'):
    a = fit(read('io.tif'), 2048)
    l = luma(a)
    save('io', np.clip(l + (a - l) * .95, 0, 1) ** .8 * [1.14, 1.08, .88], [2048])
if want('europa'):
    a = fit(read('europa.tif'), 2048)
    l = luma(a)
    hole = l[..., 0] < .06
    c = palette(np.clip(l * 1.05, 0, 1), [(0, '#3a2a1e'), (.35, '#866a50'), (.55, '#c1ad93'), (.75, '#e6ddcd'), (1, '#fffdf6')])
    save('europa', fill(c, hole, [.72, .66, .57]), [2048])
if want('ganymede') and (src / 'ganymede.tif').exists():
    a = fit(read('ganymede.tif'), 2048)
    l = luma(a)
    save('ganymede', fill(np.clip(l + (a - l) * .8, 0, 1) * 1.05, l[..., 0] < .02, [.4, .37, .33]), [2048])
if want('callisto') and (src / 'callisto.tif').exists():
    l = luma(fit(read('callisto.tif'), 2048))
    c = palette(l, [(0, '#0e0b09'), (.3, '#4b4036'), (.55, '#867664'), (.8, '#c9baa2'), (1, '#fff6e2')])
    save('callisto', fill(c, l[..., 0] < .02, [.33, .29, .24]), [2048])
if want('enceladus'):
    a = fit(read('PIA18435.jpg'), 2048)
    l = luma(a)
    save('enceladus', np.clip((l + (a - l) * .35 - .12) * 1.45, 0, 1) ** .6 * [.98, 1, 1.02], [2048])
if want('triton'):
    a = fit(read('PIA18668.jpg'), 2048)
    l = luma(a)
    hole = l[..., 0] < .03
    c = np.clip(l + (a - l) * .35, 0, 1) * [1.12, 1.03, .98]
    save('triton', fill(c, hole, [.34, .32, .30]), [2048])
if want('pluto'):
    a = fit(read('PIA11707.jpg'), 2048)
    l = luma(a)
    hole = l[..., 0] < .02
    hole[:560] = False
    save('pluto', fill(a ** .92 * [1.06, 1.02, .96], hole, [.30, .25, .21]), [2048, 1024])


def slopes(name, h, radius_km, w=1440):
    """East-west and north-south slope, one above the other in a single grey picture."""
    h = cv2.resize(h.astype(np.float32), (w, w // 2), interpolation=cv2.INTER_AREA)
    lat = np.deg2rad(90 - (np.arange(w // 2) + .5) * 180 / (w // 2))
    px = 2 * np.pi * radius_km / w
    dx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) / (2 * px * np.maximum(np.cos(lat), .12)[:, None])
    dy = np.gradient(h, axis=0) / px
    # A gentle curve keeps plains and crater walls in the same eight bits.
    code = lambda s: np.sign(s) * np.clip(np.abs(s) / .5, 0, 1) ** .7 * .5 + .5
    both = np.concatenate([code(dx), code(dy)])
    Image.fromarray((both * 255 + .5).astype(np.uint8)).save(out / f'{name}-normal.webp', quality=52, method=6)
    print(name, 'relief', (out / f'{name}-normal.webp').stat().st_size, np.quantile(np.abs(dx), [.5, .9, .99]))


if want('mars-relief'):
    h = np.fromfile(src / 'mola.img', '>i2').reshape(2880, 5760).astype(np.float32) / 1000
    slopes('mars', np.roll(h, 2880, 1), 3389.5)
if want('moon-relief') and (src / 'LDEM_16.IMG').exists():
    h = np.fromfile(src / 'LDEM_16.IMG', '<i2').reshape(2880, 5760).astype(np.float32) * .0005
    slopes('moon', np.roll(h, 2880, 1), 1737.4)

if want('earth'):
    # Small stand-ins for the maps of the Earth this site already has.
    here = Path(__file__).resolve().parent.parent / 'public/assets'
    for name, file in (('earth', 'solar-system/earth-bmng-4k.webp'), ('earth-clouds', 'earth-spin-orbit/clouds-nasa-2k.webp')):
        save(name, np.asarray(Image.open(here / file).convert('RGB')).astype(np.float32) / 255, [1024])

if want('milky-way'):
    import os
    os.environ['OPENCV_IO_ENABLE_OPENEXR'] = '1'
    a = cv2.imread(str(src / 'milkyway.exr'), cv2.IMREAD_UNCHANGED)
    if a is None:
        import subprocess
        subprocess.run(['magick', str(src / 'milkyway.exr'), '-depth', '16', '-colorspace', 'RGB', str(src / 'milkyway.tif')], check=True)
        a = cv2.imread(str(src / 'milkyway.tif'), cv2.IMREAD_UNCHANGED).astype(np.float32) / 65535
    a = fit(a[..., 2::-1].astype(np.float32), 2048)
    a = cv2.GaussianBlur(a, (0, 0), 1.2)
    print('sky', np.quantile(a, [.5, .9, .99, 1]))
    a = a / np.quantile(a, .998)
    a = 1 - np.exp(-1.7 * a)
    a = np.clip(a - .012, 0, 1) ** (1 / 1.9)
    save('milky-way', a, [2048])

if want('stars'):
    # Yale Bright Star Catalogue: direction, brightness and colour of everything the eye can see.
    stars = []
    for line in gzip.open(src / 'bsc5.gz', 'rt', encoding='latin1'):
        try:
            ra = (int(line[75:77]) + int(line[77:79]) / 60 + float(line[79:83]) / 3600) * 15
            dec = (int(line[84:86]) + int(line[86:88]) / 60 + int(line[88:90]) / 3600) * (-1 if line[83] == '-' else 1)
            mag = float(line[102:107])
        except ValueError:
            continue
        bv = float(line[109:114]) if line[109:114].strip() else .5
        if mag <= 5.8:
            stars.append((mag, ra, dec, bv))
    stars.sort()
    rows = np.zeros((len(stars), 6), np.uint8)
    for i, (mag, ra, dec, bv) in enumerate(stars):
        rows[i, :2] = divmod(round(ra / 360 * 65535), 256)
        rows[i, 2:4] = divmod(round((dec + 90) / 180 * 65535), 256)
        rows[i, 4] = round((mag + 1.5) / 7.5 * 255)
        rows[i, 5] = round(np.clip((bv + .4) / 2.4, 0, 1) * 255)
    (out / 'stars.bin').write_bytes(rows.tobytes())
    print('stars', len(stars), rows.nbytes)
