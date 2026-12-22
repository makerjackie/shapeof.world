"""Rebuilds the data of this world from downloaded originals (see SOURCE.md).

  python build.py <originals folder> <world folder> <public/assets/no-tibet/v1>
"""
import glob, gzip, json, math, os, sys
import netCDF4, numpy as np
from PIL import Image
from scipy.interpolate import RegularGridInterpolator
from scipy.ndimage import gaussian_filter, zoom

SRC, HERE, PUB = sys.argv[1:4]
DAYS = np.array([31, 28.25, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31])
# Climate grid shared by both models.
LON = np.arange(30, 160.01, 1.25); LAT = np.arange(-10, 60.01, 1.0)
MODELS = {'fgoals': ('FGOALS-f3-L', 'gr', 'FGOALS'), 'fio': ('FIO-ESM-2-0', 'gn', 'FIO')}
JIANGNAN = (27, 32, 113, 122)

def month_mean(x): return np.nanmean(x.reshape(36, 12, *x.shape[1:]), 0)

def rain(name, grid, exp):
    d = netCDF4.Dataset(f'{SRC}/nc/pr_Amon_{name}_{exp}_r1i1p1f1_{grid}_197901-201412.nc')
    return d['lat'][:].filled(), d['lon'][:].filled(), d['pr'][:].filled(0) * 86400

def box(lat, lon, field, b):
    y = (lat >= b[0]) & (lat <= b[1]); x = (lon >= b[2]) & (lon <= b[3])
    w = np.cos(np.radians(lat[y]))[:, None]
    return (field[..., y, :][..., x] * w).sum((-2, -1)) / (w.sum() * x.sum())

def regrid(lat, lon, field):
    gy, gx = np.meshgrid(LAT, LON, indexing='ij')
    return RegularGridInterpolator((lat, lon), field, bounds_error=False, fill_value=None)((gy, gx))

def climate():
    out = {}
    for key, (name, grid, short) in MODELS.items():
        planes = []; out[key] = {}
        for exp, tag in (('amip', 'amip'), ('amip-TIP', 'tip')):
            lat, lon, pr = rain(name, grid, exp)
            area = box(lat, lon, pr, JIANGNAN).reshape(36, 12)
            years = (area * DAYS).sum(1)
            out[key][tag] = {'daily': [round(float(v), 2) for v in area.mean(0)], 'annual': round(float(years.mean())),
                             'driestYear': round(float(years.min())), 'sdYear': round(float(years.std(ddof=1)))}
            mean = month_mean(pr)
            wu, wv = (np.load(f'{SRC}/nc/w_{short}_{tag}_{v}.npz') for v in ('ua', 'va'))
            for m in range(12):
                planes.append(np.clip(np.sqrt(np.clip(regrid(lat, lon, mean[m]), 0, None) / 30) * 255, 0, 255).round().astype('u1'))
            for w in (wu, wv):
                f = month_mean(np.where(abs(w['x']) > 200, np.nan, w['x']))
                for m in range(12):
                    g = f[m]; bad = ~np.isfinite(g)
                    v = regrid(w['lat'], w['lon'], np.where(bad, 0, g)); miss = regrid(w['lat'], w['lon'], bad.astype(float)) > .35
                    planes.append((np.where(miss, 0, np.clip(np.round(v * 5), -127, 127) + 128)).astype('u1'))
        raw = np.stack(planes).astype('i2')
        # Neighbour differences along longitude squeeze far better; the page adds them back up.
        delta = np.diff(raw, axis=2, prepend=0).astype('u1')
        with gzip.GzipFile(f'{HERE}/data/{key}.bin.gz', 'wb', 9, mtime=0) as f: f.write(delta.tobytes())
        print(key, os.path.getsize(f'{HERE}/data/{key}.bin.gz'))
    d = netCDF4.Dataset(f'{SRC}/raw/gpcc.nc'); print(list(d.variables))
    v = 'precip' if 'precip' in d.variables else [k for k in d.variables if d[k].ndim >= 3][0]
    p = np.ma.filled(d[v][:], np.nan); p = p.reshape(-1, *p.shape[-2:]); lat, lon = d['lat'][:].filled(), d['lon'][:].filled()
    print(v, d[v].shape, getattr(d[v], 'units', ''), lat[:2], lon[:2])
    p = p[:12]
    def near(la, lo):
        i, j = np.argmin(abs(lat - la)), np.argmin(abs(lon - lo)); return round(float(np.nansum(p[:, i, j])))
    y = (lat >= 27) & (lat <= 32); x = (lon >= 113) & (lon <= 122); q = p[:, y][:, :, x]
    w = np.cos(np.radians(lat[y]))[:, None] * np.isfinite(q[0])
    out['observed'] = {'daily': [round(float(np.nansum(q[m] * w) / w.sum() / DAYS[m]), 2) for m in range(12)], 'annual': round(float(sum(np.nansum(q[m] * w) / w.sum() for m in range(12))))}
    out['places'] = {n: near(*c) for n, c in {'cairo': (30, 31.2), 'sahara': (30, 5), 'basra': (30.5, 47.8), 'multan': (30.2, 71.5), 'lhasa': (29.7, 91.1), 'hangzhou': (30.3, 120.2), 'houston': (29.8, -95.4), 'neworleans': (30, -90.1), 'jacksonville': (30.3, -81.7), 'sonora': (30.3, -112.5), 'beijing': (39.9, 116.4), 'xian': (34.3, 108.9), 'dunhuang': (40.1, 94.7), 'london': (51.5, -.1), 'paris': (48.9, 2.3), 'jinan': (36.7, 117), 'zhengzhou': (34.7, 113.6)}.items()}
    json.dump(out, open(f'{HERE}/data/climate.json', 'w'), separators=(',', ':')); print(json.dumps(out))

# Terrain patch: 25-150 E, 0-57 N, plain latitude/longitude.
W, E, S, N = 25, 150, 0, 57
def terrain():
    z = 6; n = 2 ** z * 256
    lon = W + (np.arange(4096) + .5) / 4096 * (E - W); H = round(4096 * (N - S) / (E - W)); lat = N - (np.arange(H) + .5) / H * (N - S)
    tx = sorted({int(os.path.basename(p).split('_')[1]) for p in glob.glob(f'{SRC}/raw/t/*.png')}); ty = sorted({int(p[:-4].split('_')[-1]) for p in glob.glob(f'{SRC}/raw/t/*.png')})
    big = np.zeros((len(ty) * 256, len(tx) * 256), 'f4')
    for j, b in enumerate(ty):
        for i, a in enumerate(tx):
            t = np.asarray(Image.open(f'{SRC}/raw/t/{z}_{a}_{b}.png').convert('RGB')).astype('f4'); big[j * 256:j * 256 + 256, i * 256:i * 256 + 256] = t[..., 0] * 256 + t[..., 1] + t[..., 2] / 256 - 32768
    px = (lon + 180) / 360 * n - tx[0] * 256; py = (1 - np.arcsinh(np.tan(np.radians(lat))) / math.pi) / 2 * n - ty[0] * 256
    gy, gx = np.meshgrid(py, px, indexing='ij')
    from scipy.ndimage import map_coordinates
    h = np.clip(map_coordinates(gaussian_filter(big, .6), [gy, gx], order=1), 0, None)
    # Mesh height in steps of 8 m: neighbour differences, high bytes first.
    lo = np.asarray(Image.fromarray(gaussian_filter(h, 2.4)).resize((768, round(H * 768 / 4096)), Image.BOX)); q = (lo / 8).round().astype('u2')
    step = np.diff(q.astype('i4'), axis=1, prepend=0).astype('u2')
    with gzip.GzipFile(f'{HERE}/data/height.bin.gz', 'wb', 9, mtime=0) as f: f.write((step >> 8).astype('u1').tobytes() + (step & 255).astype('u1').tobytes())
    # Slopes for the light, one picture above the other so that no colour subsampling blurs them.
    m = np.asarray(Image.fromarray(h).resize((2048, H // 2), Image.BOX)); dy, dx = np.gradient(m)
    kx = 111320 * (E - W) / 2048 * np.cos(np.radians(lat[::2][:H // 2]))[:, None]; ky = 111320 * (N - S) / (H // 2)
    enc = lambda s: (np.clip(np.sign(s) * np.sqrt(abs(s) / .12), -1, 1) * 127 + 128).astype('u1')
    Image.fromarray(np.vstack([enc(dx / kx), enc(-dy / ky)])).save(f'{PUB}/slope.webp', quality=62, method=6)
    np.save(f'{SRC}/h.npy', h)
    a = Image.open(f'{SRC}/raw/asia.png').convert('RGB'); aw, ah = a.size
    crop = a.crop((round((W - 22) / 130 * aw), round((60 - N) / 62 * ah), round((E - 22) / 130 * aw), round((60 - S) / 62 * ah)))
    crop.resize((4096, H), Image.LANCZOS).save(f'{PUB}/asia.webp', quality=66, method=6)
    Image.open(f'{SRC}/raw/globe.png').convert('RGB').resize((2048, 1024), Image.LANCZOS).save(f'{HERE}/data/globe.webp', quality=66, method=6)
    for f in glob.glob(f'{HERE}/data/*') + glob.glob(f'{PUB}/*'): print(os.path.basename(f), os.path.getsize(f) // 1024, 'KB')

# Close view of the lower Yangtze, 108-126 E, 25-35 N, with its hills shaded into the picture.
def jiangnan():
    from scipy.ndimage import map_coordinates
    z = 8; n = 2 ** z * 256; w, h = 2304, 1280
    files = glob.glob(f'{SRC}/raw/t8/*.png'); tx = sorted({int(os.path.basename(p).split('_')[1]) for p in files}); ty = sorted({int(p[:-4].split('_')[-1]) for p in files})
    big = np.vstack([np.hstack([(lambda t: t[..., 0] * 256 + t[..., 1] + t[..., 2] / 256 - 32768)(np.asarray(Image.open(f'{SRC}/raw/t8/{z}_{a}_{b}.png').convert('RGB')).astype('f4')) for a in tx]) for b in ty])
    lon = 108 + (np.arange(w) + .5) / w * 18; lat = 35 - (np.arange(h) + .5) / h * 10
    px = (lon + 180) / 360 * n - tx[0] * 256; py = (1 - np.arcsinh(np.tan(np.radians(lat))) / math.pi) / 2 * n - ty[0] * 256
    e = np.clip(map_coordinates(gaussian_filter(big, .8), list(np.meshgrid(py, px, indexing='ij')), order=1), 0, None)
    dy, dx = np.gradient(e); k = 5 / 850
    nx, ny = -dx * k, dy * k; light = (nx * -.55 + ny * .5 + .67) / np.sqrt(nx ** 2 + ny ** 2 + 1) / .67
    c = np.asarray(Image.open(f'{SRC}/raw/jn.png').convert('RGB').resize((w, h), Image.LANCZOS)).astype('f4') * np.clip(light, .35, 1.7)[..., None]
    Image.fromarray(np.clip(c, 0, 255).astype('u1')).save(f'{HERE}/data/jiangnan.webp', quality=66, method=6)
    print('jiangnan', os.path.getsize(f'{HERE}/data/jiangnan.webp') // 1024, 'KB')

steps = sys.argv[4:] or ['climate', 'terrain', 'jiangnan']
for step in steps: globals()[step]()
