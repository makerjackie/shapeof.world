"""Real outlines (OpenStreetMap) and real colours (Sentinel-2) of West Lake, made ready for Blender."""
import numpy as np, json
from PIL import Image, ImageDraw
from scipy.ndimage import gaussian_filter, distance_transform_edt as edt, map_coordinates
import geo
SIZE, N = 3200, 3200
X, Y = geo.grid(SIZE, N); lon, lat = geo.lonlat(X, Y); s2, _ = geo.sentinel(lon, lat, 3)
s2 = np.clip(s2 / 255, 0, 1)
E = geo.elements(); px = lambda x, y: (x / SIZE * N + N / 2, N / 2 - y / SIZE * N)
def pts(g): a = np.array([[p['lat'], p['lon']] for p in g]); x, y = geo.xy(a[:, 0], a[:, 1]); return np.stack([x, y], 1)
def rings(ways):
    """Joins the pieces of an outline end to end."""
    left = [list(map(tuple, np.round(w, 2))) for w in ways if len(w) > 1]; out = []
    while left:
        r = left.pop(0); go = True
        while r[0] != r[-1] and go:
            go = False
            for k, w in enumerate(left):
                if w[0] == r[-1]: r += w[1:]
                elif w[-1] == r[-1]: r += w[::-1][1:]
                elif w[-1] == r[0]: r = w[:-1] + r
                elif w[0] == r[0]: r = w[::-1][:-1] + r
                else: continue
                left.pop(k); go = True; break
        out.append(r)
    return out
SS = 2
def fill(im, r, v): ImageDraw.Draw(im).polygon([tuple(c * SS for c in px(*p)) for p in r], fill=v)
water = Image.new('L', (N * SS, N * SS), 0); inner = []; island = None
def is_water(t): return t.get('natural') == 'water' or t.get('waterway') in ('riverbank', 'dock')
for e in E:
    t = e.get('tags', {})
    if e['type'] == 'relation' and is_water(t):
        for r in rings([pts(m['geometry']) for m in e['members'] if m['role'] == 'outer' and 'geometry' in m]): fill(water, r, 255)
        inner += rings([pts(m['geometry']) for m in e['members'] if m['role'] == 'inner' and 'geometry' in m])
for r in inner: fill(water, r, 0)
for e in E:
    if e['type'] == 'way' and is_water(e.get('tags', {})) and 'geometry' in e and e['geometry'][0] == e['geometry'][-1]: fill(water, pts(e['geometry']), 255)
    if e['id'] == 5740510: island = e
O = rings([pts(m['geometry']) for m in island['members'] if m['role'] == 'outer']); I = rings([pts(m['geometry']) for m in island['members'] if m['role'] == 'inner'])
for r in O: fill(water, r, 0)
for r in I: fill(water, r, 255)
print('island rings', len(O), len(I), [len(r) for r in I])
water = np.asarray(water.resize((N, N), Image.BOX), np.float32) / 255
roads = Image.new('L', (N, N), 0); paths = Image.new('L', (N, N), 0); W = {'motorway': 24, 'trunk': 22, 'primary': 20, 'secondary': 16, 'tertiary': 11, 'residential': 7, 'unclassified': 7, 'service': 5, 'pedestrian': 6}
strips = []
for e in E:
    t = e.get('tags', {})
    if 'highway' in t and 'geometry' in e and t.get('tunnel') != 'yes':
        g = pts(e['geometry']); w = W.get(t['highway'].replace('_link', ''), 0)
        if np.abs(g).max(0).min() > SIZE: continue
        (ImageDraw.Draw(roads) if w else ImageDraw.Draw(paths)).line([px(*p) for p in g], fill=255, width=max(2, int(w)) if w else 2, joint='curve')
        if np.abs(g).max() < 330: strips.append({'p': g.tolist(), 'bridge': t.get('bridge') == 'yes'})
roads, paths = np.asarray(roads, np.float32) / 255, np.asarray(paths, np.float32) / 255
B = []; bmask = Image.new('L', (N, N), 0)
rng = np.random.default_rng(7)
for e in E:
    t = e.get('tags', {})
    if 'building' in t and 'geometry' in e and t.get('craft') != 'sculptor':
        g = pts(e['geometry']);
        if np.abs(g).max() > SIZE / 2 - 5 or len(g) < 4: continue
        ImageDraw.Draw(bmask).polygon([px(*p) for p in g], fill=255); c = g.mean(0); u, v = px(*c); col = s2[int(np.clip(v, 0, N - 1)), int(np.clip(u, 0, N - 1))]
        try: h = float(t.get('height', 0)) or 3.2 * float(t.get('building:levels', 0))
        except ValueError: h = 0
        area = .5 * abs(np.dot(g[:-1, 0], g[1:, 1]) - np.dot(g[:-1, 1], g[1:, 0]))
        B.append({'p': g[:-1].tolist(), 'h': h or float(np.clip(4 + area ** .5 * .35 * rng.uniform(.6, 1.4), 4, 22)), 'c': col.tolist(), 'isle': bool(np.hypot(c[0] - 60, c[1] - 60) < 190)})
bmask = np.asarray(bmask, np.float32) / 255
towers = [geo.xy(np.mean([p['lat'] for p in e['geometry']]), np.mean([p['lon'] for p in e['geometry']])) for e in E if e.get('tags', {}).get('craft') == 'sculptor']
# Where the satellite sees leaves on land there are trees; bright green on a pond is lotus.
r, g, b = s2[..., 0], s2[..., 1], s2[..., 2]; green = gaussian_filter((g - r) / (g + r + .02), 1.5); land = water < .5
isle = Image.new('L', (N, N), 0)
for q in O: ImageDraw.Draw(isle).polygon([px(*p) for p in q], fill=255)
isle = np.asarray(isle) > 0; pond = isle & ~land
dist = edt(land); dwater = edt(~land)
veg = np.clip((green - .02) / .10, 0, 1) * np.clip(1 - (r - .16) / .14, 0, 1); veg[isle] = 1
veg = np.where(land, veg, 0) * (bmask < .5) * (roads < .3) * (paths < .3)
trees = []
def scatter(half, step, sizes, need, keep):
    a = np.arange(-half, half, step); gx, gy = np.meshgrid(a, a); gx = (gx + rng.uniform(-.45, .45, gx.shape) * step).ravel(); gy = (gy + rng.uniform(-.45, .45, gy.shape) * step).ravel(); u, v = px(gx, gy); ok = (u > 1) & (v > 1) & (u < N - 2) & (v < N - 2); gx, gy, u, v = [q[ok] for q in (gx, gy, u, v)]; ui, vi = u.astype(int), v.astype(int)
    ok = (rng.random(len(gx)) < veg[vi, ui] * keep) & (dist[vi, ui] > need); s = rng.uniform(*sizes, len(gx)); return np.stack([gx, gy, s], 1)[ok]
trees = np.concatenate([scatter(1590, 7.2, (6, 11), 2.0, .92), scatter(1590, 5.0, (3, 5.5), 1.2, .30)])
print('trees', len(trees), 'buildings', len(B))
gb = gaussian_filter(g, 3); bright = np.where(pond, gb, 0); med = np.median(gb[pond]); lotus = np.clip((gb - med * 1.18) / (med * .35), 0, 1) * pond * np.clip((dwater - 1.5) / 3, 0, 1)
hx, hy = X, Y; ragged = gaussian_filter(rng.standard_normal(X.shape), 5); ragged = ragged / ragged.std() * .30 + gaussian_filter(rng.standard_normal(X.shape), 2) * 1.2; home = np.clip(1.25 - (np.hypot((hx - 3) / 23, (hy + 1) / 16) + ragged * np.clip(np.hypot(hx, hy) / 12, 0, 1)) ** 2 * .9, 0, 1) * (dwater > 1.5) * pond; lotus = np.maximum(lotus, home)
print('lotus m2', lotus.sum() * (SIZE / N) ** 2, 'near home', lotus[N // 2 - 5:N // 2 + 5, N // 2 - 5:N // 2 + 5].mean())
np.savez_compressed('lake.npz', s2=(s2 * 255).astype(np.uint8), water=(water * 255).astype(np.uint8), roads=(roads * 255).astype(np.uint8), paths=(paths * 255).astype(np.uint8), lotus=(lotus * 255).astype(np.uint8), trees=trees.astype(np.float32), isle=isle, green=green.astype(np.float32), size=SIZE)
json.dump({'buildings': B, 'strips': strips, 'towers': [list(map(float, t)) for t in towers], 'outer': O, 'inner': I}, open('lake.json', 'w'))
Image.fromarray(np.stack([water * 255, veg * 255, np.maximum(lotus * 255, np.maximum(roads, bmask) * 128)], -1).astype(np.uint8)).save('lakemask.jpg')
