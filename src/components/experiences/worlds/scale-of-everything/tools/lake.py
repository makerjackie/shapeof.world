"""West Lake at the small island Xiaoyingzhou, 25 July 2026, 16:40: from the whole lake down to drops on one lotus leaf.
   blender -b -P lake.py -- OUT RES SAMPLES SIZE[,SIZE...] [look]"""
import bpy, sys, json, math, os, numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import *
out, res, samples, sizes = sys.argv[sys.argv.index('--') + 1:][:4]; res, samples = int(res), int(samples); sizes = [float(s) for s in sizes.split(',')]
os.makedirs(out, exist_ok=True); clean(); setup(samples, exposure=.55)
D = np.load('lake.npz'); J = json.load(open('lake.json')); SIZE = float(D['size']); rng = np.random.default_rng(11); near = min(sizes) < 60; far = max(sizes) > 200
sun(277.3, 28.3, 5.2, (1.0, .80, .55)); sky((.36, .50, .74), (.95, .82, .62), strength=.72)
N0 = D['water'].shape[0]
def at(a, x, y): i = np.clip((N0 / 2 - y / SIZE * N0).astype(int), 0, N0 - 1); j = np.clip((x / SIZE * N0 + N0 / 2).astype(int), 0, N0 - 1); return a[i, j]
# ---- ground and water
from_s2 = image('s2', np.clip(D['s2'] / 255. * .3558, 0, 1)); wet = image('wet', D['water'] / 255.); road = image('road', D['roads'] / 255. * .85); walk = image('walk', D['paths'] / 255. * .7); from scipy_free import soft; tone = image('tone', soft(D))
def flat(m): g = m.n('NewGeometry').outputs['Position']; return m.n('Mapping', {'Vector': g, 'Location': (.5, .5, 0), 'Scale': (1 / SIZE, 1 / SIZE, 1)}).outputs[0]
m = Mat('land'); uv = flat(m); c = m.n('TexImage', [uv], image=from_s2).outputs[0]; pos = m.n('NewGeometry').outputs['Position']; n1 = m.noise(pos, .35, 8, .65); c = m.mix(.45, c, m.ramp(n1, (.3, (.035, .05, .018)), (.7, (.10, .115, .045)))); c = m.mix(m.n('TexImage', [uv], image=road).outputs[0], c, (.15, .145, .13)); c = m.mix(m.n('TexImage', [uv], image=walk).outputs[0], c, (.26, .235, .19)); land_mat = m.done(m.principled(Base_Color=c, Roughness=.95, Normal=m.bump(m.noise(pos, 2.5, 6), .5, .15)))
def terrain(half, n, name, hole=0):
    a = np.linspace(-half, half, n); X, Y = np.meshgrid(a, a, indexing='ij'); from_w = at(D['water'], X, Y) / 255.
    # Soft outline: average a few points so the shore is not a staircase.
    s = 0; k = 0
    for dx in (-1.2, -.4, .4, 1.2):
        for dy in (-1.2, -.4, .4, 1.2): s = s + at(D['water'], X + dx, Y + dy) / 255.; k += 1
    w = s / k; Z = .75 - 2.6 * w + .18 * np.sin(X * .21) * np.cos(Y * .17) * (1 - w); f = grid_faces(n, n)
    if hole: mid = f.reshape(-1, 4); cx = X.ravel()[mid].mean(1); cy = Y.ravel()[mid].mean(1); f = mid[~((abs(cx) < hole) & (abs(cy) < hole))]
    return mesh(name, np.stack([X.ravel(), Y.ravel(), Z.ravel()], 1), f, land_mat)
if far: terrain(1600, 1601, 'land far', 299)
terrain(300, 1201, 'land near')
m = Mat('water'); pos = m.n('NewGeometry').outputs['Position']; n1 = m.noise(pos, 5.5, 4, .6); n2 = m.noise(pos, .9, 3); n3 = m.noise(pos, .018, 5, .6)
c = m.mix(m.range(n3, .30, .72), (.013, .035, .023), (.019, .045, .028)); c = m.mix(1., c, m.n('TexImage', [flat(m)], image=tone).outputs[0], 'MULTIPLY'); fres = m.n('LayerWeight', [.35]).outputs[0]
ripple = m.math('ADD', m.math('MULTIPLY', n1, .3), n2); w = m.principled(Base_Color=c, Roughness=.06, IOR=1.333, Specular_IOR_Level=.55, Normal=m.bump(ripple, .16, .05)); mesh('water', [(-1600, -1600, 0), (1600, -1600, 0), (1600, 1600, 0), (-1600, 1600, 0)], [(0, 1, 2, 3)], m.done(w))
# ---- trees: thousands of small cards of leaves around lumps
def leafcard(name, colors, trans=.35):
    m = Mat(name); r = m.n('ObjectInfo').outputs['Random']; own = m.attr('tone').outputs['Fac']; c = m.ramp(r, *colors); c = m.mix(1., c, m.ramp(own, (0, .45), (1, 1.5)), 'MULTIPLY'); d = m.n('BsdfDiffuse', [c]); t = m.n('BsdfTranslucent', [m.mix(1., c, (1.15, 1.6, .75), 'MULTIPLY')]); return m.done(m.n('MixShader', [trans, d, t]))
tree_mat = leafcard('tree', [(0, (.022, .050, .013)), (.35, (.035, .075, .018)), (.7, (.060, .100, .022)), (1, (.085, .115, .030))])
trees = hidden('trees'); bpy.context.scene.collection.children.link(trees); trees.hide_render = False
def tree(k, cards=5200):
    q = np.random.default_rng(40 + k); lumps = q.normal(0, 1, (26, 3)); lumps /= np.linalg.norm(lumps, axis=1)[:, None]; lumps[:, 2] = abs(lumps[:, 2]) * .9; lumps = lumps * q.uniform(.22, .40, (26, 1)); size = q.uniform(.10, .19, 26); w = q.integers(0, 26, cards); d = q.normal(0, 1, (cards, 3)); d /= np.linalg.norm(d, axis=1)[:, None]; p = lumps[w] + d * size[w][:, None] * q.uniform(.75, 1.05, (cards, 1)); p[:, 2] = p[:, 2] * .8 + .62
    nrm = d * .8 + q.normal(0, .55, (cards, 3)); nrm /= np.linalg.norm(nrm, axis=1)[:, None]; a = np.cross(nrm, q.normal(0, 1, (cards, 3))); a /= np.linalg.norm(a, axis=1)[:, None]; b = np.cross(nrm, a); s = q.uniform(.010, .021, (cards, 1)); v = np.stack([p - a * s - b * s * .6, p + a * s - b * s * .6, p + a * s * .7 + b * s, p - a * s * .7 + b * s], 1).reshape(-1, 3); tone = np.repeat(np.clip(.25 + .75 * (p[:, 2] - .45) / .5 + q.normal(0, .12, cards), 0, 1), 4)
    mesh(f'tree{k}', v, np.arange(cards * 4).reshape(-1, 4), tree_mat, False, {'tone': tone}, coll=trees)
for k in range(6): tree(k)
T = D['trees']; T = T[np.hypot(T[:, 0], T[:, 1]) > 9]
n = len(T); s = T[:, 2]; scatter('wood', trees, np.c_[T[:, :2], np.full(n, .3)], np.c_[np.zeros((n, 2)), rng.uniform(0, 6.28, n)], np.c_[s, s, s * rng.uniform(.8, 1.25, n)], rng.integers(0, 6, n))
for o in trees.objects: o.location = (0, 0, -500)
# ---- buildings, paths, stone towers
m = Mat('tile'); pos = m.n('NewGeometry').outputs['Position']; g = m.noise(pos, 3, 5); c = m.mix(g, (.055, .058, .062), (.12, .115, .11)); tile_mat = m.done(m.principled(Base_Color=c, Roughness=.75)); m = Mat('wall'); wall_mat = m.done(m.principled(Base_Color=(.62, .58, .50), Roughness=.9)); m = Mat('roof'); c = m.attr('col').outputs['Color']; g = m.noise(m.n('NewGeometry').outputs['Position'], .6, 6, .7); roof_mat = m.done(m.principled(Base_Color=m.mix(1., c, m.ramp(g, (.2, .65), (.8, 1.25)), 'MULTIPLY'), Roughness=.85))
rv, rf, rc, tv, tf, wv, wf = [], [], [], [], [], [], []; k1 = k2 = k3 = 0
for b in J['buildings']:
    p = np.array(b['p']); n = len(p); h = b['h']
    
    if np.sum(p[:, 0] * np.roll(p[:, 1], -1) - np.roll(p[:, 0], -1) * p[:, 1]) < 0: p = p[::-1]
    j = np.arange(n); side = np.stack([j, (j + 1) % n, (j + 1) % n + n, j + n], 1)
    if b['isle']:
        h = 4.; mid = p.mean(0); big = mid + (p - mid) * 1.12; long = p[np.argmax(np.linalg.norm(p - mid, axis=1))] - mid; u = long / np.linalg.norm(long); top = mid + ((p - mid) @ u)[:, None] * u * .55
        wv.append(np.r_[np.c_[p, np.full(n, .5)], np.c_[p, np.full(n, h)]]); wf.append(side + k3); k3 += 2 * n; tv.append(np.r_[np.c_[big, np.full(n, h - .1)], np.c_[top, np.full(n, h + 2.6)]]); tf.append(side + k2); k2 += 2 * n
    else:
        c = np.clip(np.array(b['c']) * .3558 * 1.15 + .03, .05, .5); mid = p.mean(0); inset = mid + (p - mid) * .94; v = np.r_[np.c_[p, np.full(n, .3)], np.c_[p, np.full(n, h + .3)], np.c_[inset, np.full(n, h + .3)], np.c_[inset, np.full(n, h - .5)], [[*mid, h - .5]]]; f = np.r_[side, side + n, side + 2 * n, np.stack([j + 3 * n, (j + 1) % n + 3 * n, np.full(n, 4 * n), np.full(n, 4 * n)], 1)]; rv.append(v); rf.append(f[: 3 * n] + k1); rc.append(np.tile(c, (len(v), 1))); k1 += len(v)
        rv.append(np.c_[inset, np.full(n, h - .45)]); rc.append(np.tile(c * .9, (n, 1))); q = np.stack([np.zeros(n - 2, int), np.arange(1, n - 1), np.arange(2, n)], 1); rf.append(np.c_[q, q[:, 2]] + k1); k1 += n
def quads(v, f, name, mat, attrs=None):
    if v: bm = mesh(name, np.concatenate(v), np.concatenate(f), mat, False, attrs)
if far: quads(rv, rf, 'city', roof_mat, {'col': np.concatenate(rc) if rc else None})
quads(wv, wf, 'walls', wall_mat); quads(tv, tf, 'tiles', tile_mat)
m = Mat('stone'); pos = m.n('NewGeometry').outputs['Position']; stone_mat = m.done(m.principled(Base_Color=m.mix(m.noise(pos, 1.6, 7, .7), (.23, .215, .19), (.44, .41, .36)), Roughness=.9, Normal=m.bump(m.noise(pos, 6, 5), .3, .04)))
for s in J['strips']:
    p = np.array(s['p']); L = np.r_[0, np.cumsum(np.linalg.norm(np.diff(p, axis=0), axis=1))]; n = max(2, int(L[-1] / 1.2)); q = np.linspace(0, L[-1], n); p = np.c_[np.interp(q, L, p[:, 0]), np.interp(q, L, p[:, 1])]; t = np.gradient(p, axis=0); t /= np.linalg.norm(t, axis=1)[:, None] + 1e-9; nr = np.c_[-t[:, 1], t[:, 0]]; over = at(D['water'], p[:, 0], p[:, 1]) > 128; z = np.where(over, .95, .86); w = np.where(over, 1.35, .95)[:, None]
    v = np.r_[np.c_[p - nr * w, z], np.c_[p + nr * w, z]]; j = np.arange(n - 1); mesh('path', v, np.stack([j, j + 1, j + 1 + n, j + n], 1), stone_mat, False)
    if over.any():
        for sg in (-1, 1):
            e = p + nr * w * sg; v = np.r_[np.c_[e - nr * .09, z], np.c_[e + nr * .09, z], np.c_[e - nr * .09, z + .75], np.c_[e + nr * .09, z + .75]]; f = np.concatenate([np.stack([j, j + 1, j + 1 + 2 * n, j + 2 * n], 1), np.stack([j + n, j + 1 + n, j + 1 + 3 * n, j + 3 * n], 1), np.stack([j + 2 * n, j + 1 + 2 * n, j + 1 + 3 * n, j + 3 * n], 1)]); keep = np.tile(over[:-1], 3); mesh('rail', v, f[keep], stone_mat, False)
B, F = ball(20, 12)
for x, y in J['towers']:
    parts = [(B * (.62, .62, .55) + (x, y, 1.35), F), (B * (1.05, 1.05, .13) + (x, y, 1.95), F), (B * (.5, .5, .2) + (x, y, 2.1), F), (B * (.28, .28, .55) + (x, y, 2.4), F), (B * (1.25, 1.25, .3) + (x, y, .12), F), (B * (.8, .8, .35) + (x, y, .55), F)]; mesh('tower', *join(parts), stone_mat)
# ---- sightseeing boats on the open lake
m = Mat('canopy'); r = m.n('ObjectInfo').outputs['Random']; canopy = m.done(m.principled(Base_Color=m.ramp(r, (0, (.62, .37, .10)), (.5, (.42, .12, .06)), (1, (.55, .46, .32))), Roughness=.6)); m = Mat('foam'); a = m.attr('fade').outputs['Fac']; foam = m.done(m.n('MixShader', [m.math('MULTIPLY', a, m.range(m.noise(m.n('NewGeometry').outputs['Position'], 1.3, 6, .75), .35, .75)), m.n('BsdfTransparent'), m.n('BsdfDiffuse', [(.55, .60, .56)])]))
for x, y, a, L in [(-150, 60, 80, 14), (-120, -260, 35, 18), (-165, -20, 95, 12), (330, -120, 160, 16), (260, 330, 250, 14), (-420, 360, 100, 20), (90, -330, 200, 8), (520, 80, 70, 18), (-60, -215, 120, 7), (640, -330, 300, 16), (400, 620, 20, 20), (-260, -420, 60, 9), (150, -170, 330, 7)]:
    a = math.radians(a); d = np.array([math.cos(a), math.sin(a)]); e = np.array([-d[1], d[0]]); t = np.linspace(-1, 1, 25); wd = L * .13 * np.clip(1 - np.abs(t) ** 3.2, 0, 1) ** .5; c = np.array([x, y]); l = c + d * t[:, None] * L / 2; v = np.r_[np.c_[l - e * wd[:, None], np.full(25, .7)], np.c_[l + e * wd[:, None], np.full(25, .7)]]; j = np.arange(24); mesh('hull', v, np.stack([j, j + 1, j + 26, j + 25], 1), stone_mat, False)
    q = [(-.36, -.10), (.28, -.10), (.28, .10), (-.36, .10)]; v = [(*(c + d * p * L + e * w * L), 2.4) for p, w in q] + [(*(c + d * p * L * .9), 3.0) for p in (-.36, .28)]; mesh('canopy', v, [(0, 1, 5, 4), (2, 3, 4, 5)], canopy, False)
    n = 60; t = np.linspace(0, 1, n)
    for sg in (-1, 1): p = c - d * (t[:, None] * L * 6 - L * .35) + e * sg * (t[:, None] * L * 1.35 + L * .08); w = (L * (.05 + .30 * t))[:, None]; v = np.r_[np.c_[p - e * w, np.full(n, .02)], np.c_[p + e * w, np.full(n, .02)]]; j = np.arange(n - 1); fd = (1 - t) ** 1.6 * .34; mesh('wake', v, np.stack([j, j + 1, j + 1 + n, j + n], 1), foam, False, {'fade': np.r_[fd * .2, fd]})
exec(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'lotus.py')).read())
tops = {True: (-.5, 9.5), False: (-.1, 1.9)}
for s in sizes:
    f = f'{out}/lake-{s:g}'; k = s > 60; shot(f + '.png', res, s); height(f + '-z.png', res // 2, s, *tops[k])
