"""Puts the new pictures into the set the page uses. BASE is the folder made by pack.py; the new files, the small sheet and plates.json go to OUT.
   pack_ends.py BASE BASE_PLATES.json OUT"""
import json, os, sys, shutil
import numpy as np, tifffile
from PIL import Image
sys.argv, (B, J, O) = [sys.argv[0]], sys.argv[1:4]; import milkyway_colour as LG
os.makedirs(O, exist_ok=True); N = 2048
def webp(a, path, q, most):
    im = Image.fromarray((np.clip(a, 0, 1) * 255 + .5).astype(np.uint8))
    while True:
        im.save(path, quality=q, method=6)
        if os.path.getsize(path) <= most * 1024 or q <= 46: return
        q -= 6
NEW = [('far', 'web', s, f'../out/web-{s}.tif') for s in ('1.15e+27', '7e+26', '4.2e+26', '2.5e+26', '1.5e+26', '8.5e+25', '4.6e+25', '2.5e+25', '1.4e+25', '4e+24', '1.3e+24')] + [('far', 'galaxy', s, None) for s in ('5e+22', '1.7e+22', '6e+21', '2.2e+21', '8.5e+20', '3.4e+20', '1.35e+20', '5.4e+19', '2.1e+19')]
ATOM = [f for f in ('21', '8.5', '3.5', '1.5', '0.65') if os.path.exists(f'../out/dens-{f}.npy')]; NEW += [('near', 'chroma', f'{float(s) * 1e-9:g}', f'../out/dens-{s}.npy') for s in ATOM]
base = json.load(open(J)); gone = lambda p: p['kind'] in ('web', 'galaxy') or (ATOM and p['kind'] == 'chroma' and p['size'] < 3e-8); kept = [p for p in base if not gone(p)]; free = sorted(set(range(64)) - {p['tile'] for p in kept})
sheet = np.asarray(Image.open(f'{B}/all.webp').convert('RGB'), np.float32) / 255; sheet = sheet.copy(); total = small = 0; rows = []; count = {'far': 0, 'near': 0}
# The same stretch of sky is equally bright in every picture of it.
linear = lambda a: np.where(a < .04045, a / 12.92, ((a + .055) / 1.055) ** 2.4); unlin = lambda a: np.where(a < .0031308, a * 12.92, 1.055 * np.maximum(a, 1e-6) ** (1 / 2.4) - .055); LEVEL = {}; was = None
for s in ('4e+24', '1.4e+25', '2.5e+25', '4.6e+25', '8.5e+25', '1.5e+26', '2.5e+26', '4.2e+26', '7e+26', '1.15e+27'):
    I = linear(tifffile.imread(f'../out/web-{s}.tif').astype(np.float32) / 65535); l = I.mean(-1)
    if was: h = int(N * was[0] / float(s) / 2); LEVEL[s] = float(np.clip(was[1] * 1.05 / l[N // 2 - h:N // 2 + h, N // 2 - h:N // 2 + h].mean(), .3, 2.5))
    was = (float(s), float(l.mean()) * LEVEL.get(s, 1)); print('level', s, LEVEL.get(s, 1))
for group, kind, size, path in NEW:
    z = None
    if path is None: a = LG.show(LG.grade(LG.load(size)))
    elif path.endswith('tif'): a = unlin(linear(tifffile.imread(path).astype(np.float32) / 65535) * LEVEL.get(size, 1.))
    else: d = np.load(path, allow_pickle=True).item(); a, z = d['a'].astype(np.float32), d['z']
    if len(a) < N: a = np.clip(np.stack([np.asarray(Image.fromarray(a[..., i]).resize((N, N), Image.BICUBIC)) for i in range(3)], -1), 0, 1)     # the last two are smooth, and were marched at half size
    name = f'{group}-{count[group]:02d}'; count[group] += 1; tile = free.pop(0); sheet[tile // 8 * 256:tile // 8 * 256 + 256, tile % 8 * 256:tile % 8 * 256 + 256] = a.reshape(256, 8, 256, 8, 3).mean((1, 3))
    webp(a, f'{O}/{name}.webp', 84, 520); webp(a.reshape(1024, 2, 1024, 2, 3).mean((1, 3)), f'{O}/{name}-s.webp', 80, 180); row = dict(name=name, size=float(size), kind=kind, tile=tile)
    if z is not None:
        # Heights far below the surface are cut off, as in pack.py.
        top = z[1]; low = max(z[0], top - .6 * float(size)); h = (z[0] + d['h'] * (z[1] - z[0]) - low) / (top - low); Image.fromarray((h * 255 + .5).clip(0, 255).astype(np.uint8)).save(f'{O}/{name}-z.webp', quality=95, method=6); row['z'] = [low, top]
    rows.append(row); l, s = os.path.getsize(f'{O}/{name}.webp'), os.path.getsize(f'{O}/{name}-s.webp'); total += l; small += s; print(name, kind, size, l // 1024, s // 1024, 'KB', flush=True)
Image.fromarray((sheet.clip(0, 1) * 255).astype(np.uint8)).save(f'{O}/all.webp', quality=72, method=6)
for f in ('stars.bin', 'disc.bin', 'galaxies.bin'): shutil.copy(f'../out/{f}', O)
out = sorted(kept + rows, key=lambda p: -p['size']); k = [i for i, p in enumerate(out) if p['kind'] == 'cells']; ch = [p for p in kept if p['kind'] == 'chroma']
order = {'web': 0, 'galaxy': 1, 'ground': 2, 'lake': 3, 'skin': 4, 'cells': 5, 'chroma': 6}; out.sort(key=lambda p: (order[p['kind']], -p['size'])); json.dump(out, open('../out/plates.json', 'w')); print('plates', len(out), 'new large', total // 1024, 'small', small // 1024, 'sheet', os.path.getsize(f'{O}/all.webp') // 1024, 'was', os.path.getsize(f'{B}/all.webp') // 1024)
