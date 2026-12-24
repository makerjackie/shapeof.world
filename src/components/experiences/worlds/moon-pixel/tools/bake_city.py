"""Around a basketball on Sheep Meadow, Central Park, New York: nested aerial pictures, outlines of buildings and places of trees.
Pictures: USGS The National Map (USDA NAIP), NASA GIBS (Landsat WELD 1999, Blue Marble); outlines: OpenStreetMap, saved by city.sh as src/ny.json.
Usage: bake_city.py <folder for the results>"""
import io, json, math, os, struct, sys, urllib.parse, urllib.request, concurrent.futures as cf
import numpy as np
from PIL import Image, ImageDraw
LAT, LON = 40.77107, -73.97464
C = math.cos(math.radians(LAT)); KX = 111320 * C; KY = 110574 + 1118 * math.sin(math.radians(LAT)) ** 2
MX, MY = math.radians(LON) * 6378137, math.asinh(math.tan(math.radians(LAT))) * 6378137
WIDE = dict(a=560, b=1800, c=7200, d=24000, e=150000)
OUT = sys.argv[1]; os.makedirs('out/ny', exist_ok=True)
def fetch(url, wait=90):
    for i in range(4):
        try: return urllib.request.urlopen(urllib.request.Request(url, headers={'User-Agent': 'aerial-picture-fetch/1.0'}), timeout=wait).read()
        except Exception as e: err = e
    raise SystemExit(f'{url[:120]} {err}')
def kept(name, make):
    p = f'out/ny/{name}.png'
    if not os.path.exists(p): make().save(p)
    return Image.open(p)
def naip(wide, px, bands='0,1,2'):
    h = wide / 2 / C; q = dict(bbox=f'{MX-h},{MY-h},{MX+h},{MY+h}', bboxSR=3857, imageSR=3857, size=f'{px},{px}', format='png', f='image', interpolation='RSP_CubicConvolution', bandIds=bands)
    return Image.open(io.BytesIO(fetch('https://imagery.nationalmap.gov/arcgis/rest/services/USGSNAIPPlus/ImageServer/exportImage?' + urllib.parse.urlencode(q)))).convert('RGB')
def tiles(wide, z, px):
    n = 2 ** z; fx, fy = (LON + 180) / 360 * n, (1 - math.asinh(math.tan(math.radians(LAT))) / math.pi) / 2 * n; half = wide / (40075016.686 * C / n) / 2; w = round(half * 512)
    jobs = [(x, y) for x in range(int(fx - half), int(fx + half) + 1) for y in range(int(fy - half), int(fy + half) + 1)]; im = Image.new('RGB', (w, w))
    get = lambda a: Image.open(io.BytesIO(fetch(f'https://basemap.nationalmap.gov/arcgis/rest/services/USGSImageryOnly/MapServer/tile/{z}/{a[1]}/{a[0]}', 30))).convert('RGB')
    with cf.ThreadPoolExecutor(5) as p:
        for (x, y), t in zip(jobs, p.map(get, jobs)): im.paste(t, (round((x - fx + half) * 256), round((y - fy + half) * 256)))
    return im.resize((px, px), Image.LANCZOS)
def gibs(layer, day, dlat, dlon, px): return Image.open(io.BytesIO(fetch(f'https://gibs.earthdata.nasa.gov/wms/epsg4326/best/wms.cgi?SERVICE=WMS&REQUEST=GetMap&LAYERS={layer}&VERSION=1.3.0&CRS=EPSG:4326&BBOX={LAT-dlat},{LON-dlon},{LAT+dlat},{LON+dlon}&WIDTH={px}&HEIGHT={px}&FORMAT=image/png&TIME={day}', 120))).convert('RGB')
raw = dict(a=kept('a', lambda: naip(560, 1024)), b=kept('b', lambda: naip(1800, 1536)), c=kept('c', lambda: tiles(7200, 15, 1536)), d=kept('d', lambda: tiles(24000, 13, 1280)),
           e=kept('e', lambda: gibs('Landsat_WELD_CorrectedReflectance_TrueColor_Global_Annual', '1999-12-01', 75000 / KY, 75000 / KX, 1280)))
infra = kept('infra', lambda: naip(1800, 1536, '3,0,1'))

lin = lambda p: (lambda a: np.where(a <= .04045, a / 12.92, ((a + .055) / 1.055) ** 2.4))(np.asarray(p.convert('RGB')).astype(float) / 255)
srgb = lambda a: Image.fromarray((np.clip(np.where(a <= .0031308, a * 12.92, 1.055 * np.clip(a, 1e-9, 1) ** (1 / 2.4) - .055), 0, 1) * 255 + .5).astype('uint8'))
def blur(a, s):
    r = int(s * 3); k = np.exp(-np.arange(-r, r + 1) ** 2 / 2 / s / s); k /= k.sum(); p = np.pad(a, ((r, r), (r, r), (0, 0)), 'edge'); f = lambda v: np.convolve(v, k, 'valid')
    return np.apply_along_axis(f, 1, np.apply_along_axis(f, 0, p))
def grade(a, haze, gain, full): a = np.clip(a - haze, 0, 1); l = a @ np.array([.2126, .7152, .0722]); return np.clip((l[..., None] + (a - l[..., None]) * full) * gain * np.array([.95, 1., 1.06]), 0, 1)
def crop(a, share, n): s = a.shape[0]; h = s * share / 2; return lin(srgb(a).crop((s / 2 - h, s / 2 - h, s / 2 + h, s / 2 + h)).resize((n, n), Image.BICUBIC))
def rim(a, outer):
    """Take on the colours of the wider picture towards the edge."""
    n = a.shape[0]; y, x = np.mgrid[0:n, 0:n]; q = np.maximum(abs(x - n / 2), abs(y - n / 2)) / (n / 2); w = np.clip((q - .42) / .42, 0, 1)[..., None]; w = w * w * (3 - 2 * w); s = n / 24
    return a * (1 - w) + np.clip(a * np.clip((blur(outer, s) + .004) / (blur(a, s) + .004), .3, 2.6), 0, 1) * w
def coast():
    """Landsat where there is any, Blue Marble over the open sea."""
    fine = np.asarray(gibs('Landsat_WELD_CorrectedReflectance_TrueColor_Global_Annual', '1999-12-01', 6, 6, 2048)).astype(float); sea = np.asarray(gibs('BlueMarble_NextGeneration', '2004-08-01', 6, 6, 1024).resize((2048, 2048), Image.BICUBIC)).astype(float)
    # Scan lines out at sea are cut away: only what lies within some 25 km of land on the Blue Marble counts. The rim is Blue Marble again.
    land = blur(((sea[..., 1] > sea[..., 2] * .92) & (sea.max(2) > 26)).astype(float)[..., None], 24); y, x = np.mgrid[0:2048, 0:2048]; q = np.maximum(abs(x - 1024), abs(y - 1024)) / 1024
    k = np.clip((blur((fine.max(2) > 6).astype(float)[..., None], 5) - .55) / .4, 0, 1) * np.clip((land - .04) / .2, 0, 1) * np.clip((.97 - q) / .4, 0, 1)[..., None]
    return Image.fromarray(((fine / 255) ** 1.12 * 240 * k + sea * (1 - k)).clip(0, 255).astype('uint8')).resize((1536, 1536), Image.LANCZOS)
region = kept('coast2', coast); done = {}
done['e'] = grade(lin(raw['e']), .004, .82, 1.0); n = 1280; k = WIDE['e'] / KX / 12, WIDE['e'] / KY / 12; s = region.size[0]
done['e'] = rim(done['e'], lin(region.crop((s * (.5 - k[0] / 2), s * (.5 - k[1] / 2), s * (.5 + k[0] / 2), s * (.5 + k[1] / 2))).resize((n, n), Image.BICUBIC)))
for name, out, haze in (('d', 'e', .012), ('c', 'd', .012), ('b', 'c', .010), ('a', 'b', .010)):
    a = grade(lin(raw[name]), haze, .80, 1.25); done[name] = rim(a, crop(done[out], WIDE[name] / WIDE[out], a.shape[0]))
for name, q in (('a', 60), ('b', 60), ('c', 48), ('d', 48), ('e', 56)): p = f'{OUT}/city-{name}.webp'; srgb(done[name]).save(p, quality=q, method=6); print(name, os.path.getsize(p))
region.save(f'{OUT}/region.webp', quality=50, method=6); print('region', os.path.getsize(f'{OUT}/region.webp')); region.resize((900, 900)).save('out/ny/coast.jpg', quality=88)
sheet = Image.new('RGB', (2500, 500)); [sheet.paste(srgb(done[x]).resize((500, 500)), (i * 500, 0)) for i, x in enumerate('abcde')]; sheet.save('out/ny/sheet.jpg', quality=88)

# ---- buildings
num = lambda s: float(''.join(c for c in str(s).split(';')[0] if c in '0123456789.') or 0)
def outline(ring):
    q = [((p['lon'] - LON) * KX, (p['lat'] - LAT) * KY) for p in ring]
    if len(q) > 3 and q[0] == q[-1]: q = q[:-1]
    keep = True
    while keep and len(q) > 4:
        keep = False
        for i in range(len(q)):
            (ax, ay), (bx, by), (cx, cy) = q[i - 1], q[i], q[(i + 1) % len(q)]; L = math.hypot(cx - ax, cy - ay) or 1
            if abs((bx - ax) * (cy - ay) - (by - ay) * (cx - ax)) / L < .9: q.pop(i); keep = True; break
    if len(q) < 3 or len(q) > 60: return None
    area = sum(q[i - 1][0] * q[i][1] - q[i][0] * q[i - 1][1] for i in range(len(q))) / 2
    if area < 0: q.reverse()
    return q, abs(area), sum(p[0] for p in q) / len(q), sum(p[1] for p in q) / len(q)
def inside(x, y, q):
    hit = False
    for i in range(len(q)):
        (ax, ay), (bx, by) = q[i - 1], q[i]
        if (ay > y) != (by > y) and x < (bx - ax) * (y - ay) / (by - ay) + ax: hit = not hit
    return hit
whole, parts, seen = [], [], set()
for e in json.load(open('src/ny.json'))['elements']:
    if (e['type'], e['id']) in seen: continue
    seen.add((e['type'], e['id'])); g = e['tags']; rings = [e['geometry']] if e['type'] == 'way' else [m['geometry'] for m in e.get('members', []) if m.get('role') == 'outer' and 'geometry' in m]
    high = num(g['height']) if 'height' in g else num(g.get('building:levels', 0)) * 3.4 + 3
    for r in rings:
        o = outline(r)
        if not o or o[1] < 30 or math.hypot(o[2], o[3]) > 3150: continue
        (parts if 'building:part' in g else whole).append([o, num(g.get('min_height', 0)), high if high > 4 else 12])
for p in parts:
    for w in whole:
        if inside(p[0][2], p[0][3], w[0][0]): w.append(p); break
shapes = list(parts)
for w in whole:
    if len(w) > 3: lows = [p[1] for p in w[3:] if p[1] > 8]; w[2] = max(12, min(min(lows) if lows else 40, w[2] * .4)); w = w[:3]
    if w[0][1] >= 60 or w[2] > 15: shapes.append(w)
# ---- trees: dark, rough, green to the infrared eye, and inside the park
b = np.asarray(raw['b']).astype(float); nir = np.asarray(infra).astype(float)[..., 0]; red = b[..., 0]; veg = (nir - red) / (nir + red + 1); lum = b @ np.array([.3, .59, .11])
soft = blur(lum[..., None], 2.2)[..., 0]; rough = np.sqrt(np.maximum(blur(((lum - soft) ** 2)[..., None], 3.2)[..., 0], 0)); vegs = blur(veg[..., None], 1.6)[..., 0]
N = b.shape[0]; M = N / WIDE['b']; lawn = Image.new('L', (N, N)); dr = ImageDraw.Draw(lawn); colour = np.asarray(srgb(done['b']))
rng = np.random.default_rng(7); trees = []; grid = {}
for x, y in rng.uniform(-690, 690, (60000, 2)):
    i, j = int((x * M) + N / 2), int(N / 2 - y * M)
    if not (0 <= i < N and 0 <= j < N) or math.hypot(x, y) > 690: continue
    if vegs[j, i] < .12 or not (rough[j, i] > 7.5 or soft[j, i] < 62): continue
    # Only between Central Park West, Fifth Avenue and 59th Street; shadows in the streets look like trees too.
    across, along = x * .8746 - y * .4848, x * .4848 + y * .8746
    if not -358 < across < 478 or along < -335: continue
    r = rng.uniform(3.6, 6.4); cell = (int(x // 8), int(y // 8))
    if any(math.hypot(x - t[0], y - t[1]) < (r + t[2]) * .74 for a in (-1, 0, 1) for c in (-1, 0, 1) for t in grid.get((cell[0] + a, cell[1] + c), ())): continue
    t = (x, y, r, r * rng.uniform(1.9, 2.7) + 2, *colour[max(0, j - 1):j + 2, max(0, i - 1):i + 2].reshape(-1, 3).mean(0)); grid.setdefault(cell, []).append(t); trees.append(t)
print(len(shapes), 'buildings', len(parts), 'parts;', len(trees), 'trees; nearest trees', sorted(round(math.hypot(t[0], t[1])) for t in trees)[:8])
near = [t for t in trees if math.hypot(t[0], t[1]) < 45 or (0 < t[0] * math.sin(math.radians(10)) + t[1] * math.cos(math.radians(10)) < 150 and abs(t[0] * math.cos(math.radians(10)) - t[1] * math.sin(math.radians(10))) < 14)]; print('in the way', [(round(t[0]), round(t[1])) for t in near]); trees = [t for t in trees if t not in near]
out = bytearray(struct.pack('<HH', len(shapes), len(trees)))
for (q, area, cx, cy), low, high in shapes:
    out += struct.pack('<HHH', int(low * 10), int(min(high - low if high > low else high, 6000) * 10), len(q))
    for x, y in q: out += struct.pack('<hh', *(int(max(-32767, min(32767, round(v * 10)))) for v in (x, y)))
for x, y, r, h, *c in trees: out += struct.pack('<hhBBBBB', int(x * 10), int(y * 10), int(r * 10), int(h * 5), *(int(v) for v in c))
open(f'{OUT}/city.bin', 'wb').write(out); print(len(out), 'bytes')
im = Image.open('out/ny/b.png').copy(); dr = ImageDraw.Draw(im)
for t in trees: x, y, r = t[0] * M + N / 2, N / 2 - t[1] * M, t[2] * M; dr.ellipse((x - r, y - r, x + r, y + r), outline=(255, 220, 0))
im.crop((268, 268, 1268, 1268)).save('out/ny/trees.jpg', quality=85)
