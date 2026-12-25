"""The skin of a lotus leaf and the cells under it. One unit is one micrometre. Sizes and counts are measured ones (SOURCE.md); the arrangement is made up.
   blender -b -P micro.py -- skin|cells OUT RES SAMPLES SIZE[,SIZE...]"""
import bpy, sys, math, os, numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import *
part, out, res, samples, sizes = sys.argv[sys.argv.index('--') + 1:][:5]; res, samples = int(res), int(samples); sizes = [float(s) for s in sizes.split(',')]
os.makedirs(out, exist_ok=True); clean(); g = np.random.default_rng(23)
def poisson(half, step, jitter=.36, seed=1):
    """Cells: a six-sided pattern shaken about."""
    r = np.random.default_rng(seed); a = np.arange(-half, half + step, step); b = np.arange(-half, half + step, step * .866); X, Y = np.meshgrid(a, b); X = X + (np.arange(len(b)) % 2)[:, None] * step / 2; P = np.stack([X.ravel(), Y.ravel()], 1); return P + r.uniform(-jitter, jitter, P.shape) * step
if part == 'skin':
    setup(samples, exposure=.55); sun(277.3, 31, 5.2, (1.0, .80, .55), 1.2); sky((.36, .50, .74), (.95, .82, .62), strength=.72)
    big = max(sizes); STEP = 18.4   # 3431 papillae per square millimetre
    m = Mat('wax'); pos = m.n('NewGeometry').outputs['Position']; tone = m.attr('tone').outputs['Fac']; r = m.n('ObjectInfo').outputs['Random']; base = m.mix(r, (.060, .135, .050), (.095, .185, .066)); c = m.mix(m.math('MULTIPLY', tone, .60), base, (.40, .50, .40)); fine = m.noise(pos, 1.7, 4, .75); p = m.principled(Base_Color=m.mix(1., c, m.ramp(fine, (.25, .7), (.75, 1.25)), 'MULTIPLY'), Roughness=.8, Specular_IOR_Level=.25, Normal=m.bump(fine, .55, .5), Subsurface_Weight=.35, Subsurface_Radius=(3., 6., 1.5), Subsurface_Scale=1., Sheen_Weight=.35, Sheen_Tint=(.75, .95, .85)); wax = m.done(p)
    m = Mat('tubes'); hair = m.done(m.n('MixShader', [.4, m.n('BsdfDiffuse', [(.62, .70, .56)]), m.n('BsdfTranslucent', [(.55, .68, .45)])]))
    cells = hidden('cells'); bpy.context.scene.collection.children.link(cells); fuzzy = big <= 260
    def profile(r, H, W): return H * (1 / (1 + (r / W) ** 4.2)) + .9 * np.exp(-(r / 7.) ** 2)
    for k in range(9):
        q = np.random.default_rng(100 + k); H, W = q.uniform(8.5, 14), q.uniform(3.6, 4.7); ph = q.uniform(0, 6.28, 4); rr = np.linspace(0, 1, 26) ** .85 * 11.5; aa = np.linspace(0, 2 * np.pi, 40, endpoint=False); A, Rr = np.meshgrid(aa, rr, indexing='ij'); wob = 1 + .07 * np.sin(2 * A + ph[0]) + .05 * np.sin(3 * A + ph[1]); lx, ly = q.normal(0, .8, 2); z = profile(Rr / wob, H, W) - 1.1 * np.clip((Rr - 7.4) / 2.2, 0, 1) ** 2 - 1.6 * np.clip((Rr - 9.6) / 2, 0, 1); lean = np.clip(z / H, 0, 1); x, y = Rr * np.cos(A) + lx * lean, Rr * np.sin(A) + ly * lean; v = np.stack([x, y, z], -1).reshape(-1, 3); f = grid_faces(40, 26, True); o = [mesh('c', v, f, wax, attrs={'tone': np.clip(.25 + .75 * lean, 0, 1).ravel()}, link=not fuzzy, coll=cells)]
        if fuzzy:
            parts = []; n = 1700; tri = v[f]; nr = np.cross(tri[:, 1] - tri[:, 0], tri[:, 3] - tri[:, 0]); area = np.linalg.norm(nr, axis=1); nr /= area[:, None] + 1e-9; nr *= np.sign(nr[:, 2:3] + 1e-9); ok = np.hypot(tri[:, :, 0].mean(1), tri[:, :, 1].mean(1)) < 10; pk = q.choice(len(f), n, p=area * ok / (area * ok).sum()); u, w = q.random((2, n, 1)); base = tri[pk, 0] * (1 - u) * (1 - w) + tri[pk, 1] * u * (1 - w) + tri[pk, 2] * u * w + tri[pk, 3] * (1 - u) * w; d = nr[pk] + q.normal(0, .62, (n, 3)); d /= np.linalg.norm(d, axis=1)[:, None]; L = q.uniform(.35, 1.05, (n, 1)); bend = q.normal(0, .28, (n, 3)); s = np.cross(d, q.normal(0, 1, (n, 3))); s /= np.linalg.norm(s, axis=1)[:, None]; t = np.cross(d, s); rad = .052
            ring = [np.stack([p0 + (s * math.cos(a) + t * math.sin(a)) * rad for a in (0, 2.094, 4.189)], 1) for p0 in (base - d * .05, base + d * L * .5 + bend * L * .3, base + d * L + bend * L)]; vv = np.stack(ring, 1).reshape(-1, 3); i0 = np.arange(n)[:, None, None] * 9; j = np.arange(3); ff = np.stack([np.stack([lv * 3 + j, lv * 3 + (j + 1) % 3, lv * 3 + 3 + (j + 1) % 3, lv * 3 + 3 + j], -1) for lv in (0, 1)]).reshape(1, -1, 4); o.append(mesh('h', vv, (i0 + ff).reshape(-1, 4), hair, False))
            o[0].data.materials.append(hair) if False else None
            bpy.context.scene.collection.objects.link(o[0])
            with bpy.context.temp_override(active_object=o[0], selected_editable_objects=o, selected_objects=o): bpy.ops.object.join()
            bpy.context.scene.collection.objects.unlink(o[0]); cells.objects.link(o[0])
        cells.objects[-1].location = (0, 0, -900)
    half = big * .52 + 30; P = poisson(half, STEP, .22, 5); P = P[np.hypot(P[:, 0], P[:, 1]) > 7.5]   # HOME is a dip between two papillae
    n = len(P); scatter('skin', cells, np.c_[P, np.zeros(n)], np.c_[g.normal(0, .05, (n, 2)), g.uniform(0, 6.28, n)], np.c_[np.full((n, 2), 1.), g.uniform(.65, 1.15, n)] * g.uniform(.92, 1.08, (n, 1)), g.integers(0, 9, n)); print('papillae', n)
    mesh('under', [(-half, -half, -.6), (half, -half, -.6), (half, half, -.6), (-half, half, -.6)], [(0, 1, 2, 3)], wax, attrs={'tone': [0, 0, 0, 0]})
    m = Mat('drop'); lp = m.n('LightPath'); drop = m.done(m.n('MixShader', [lp.outputs['Is Shadow Ray'], m.n('BsdfGlass', {'Color': (1, 1, 1), 'Roughness': .03, 'IOR': 1.333}), m.n('BsdfTransparent', [(.72, .80, .72)])])); b, bf = ball(96, 64)
    drops = [(1800, 2500, 100), (-1900, -1500, 70), (3600, -1300, 130), (-2400, 3600, 160), (2700, -4900, 420), (62, 34, 24), (-128, 71, 15), (-330, -180, 46), (420, -260, 31), (190, 390, 38), (-610, 420, 60)]; parts = [(b * (r, r, r * .96) + (x, y, r * .93 + 10.5), bf) for x, y, r in drops if max(abs(x), abs(y)) - r < half]
    if parts: mesh('drops', *join(parts), drop)
    lo, hi = -2., 16.
else:
    setup(samples, exposure=.5); sun(277.3, 40, 3.6, (1.0, .84, .60), 9); sky((.40, .62, .95), (.55, .85, .80), (.10, .20, .14), strength=.36)
    # Light comes up through the leaf, as under a microscope.
    m = Mat('lamp'); mesh('lamp', [(-400, -400, -34), (400, -400, -34), (400, 400, -34), (-400, 400, -34)], [(0, 1, 2, 3)], m.done(m.n('Emission', [(.006, .022, .018), 1.])))
    def soft(name, col, trans, sub=.0, rough=.45, bumpy=None, coat=0., alpha=None, bright=1.):
        m = Mat(name); pos = m.n('NewGeometry').outputs['Position']; c = col if not callable(col) else col(m, pos); h = bumpy(m, pos) if bumpy else None; nn = m.bump(h, .5, .25) if h else None; p = m.principled(Base_Color=c, Roughness=rough, Coat_Weight=coat, Coat_Roughness=.2, Subsurface_Weight=sub, Subsurface_Radius=(1.2, 1.6, .8), Subsurface_Scale=1.); 
        if nn: m.to(nn, p.inputs['Normal'])
        s = m.n('MixShader', [trans, p, m.n('BsdfTranslucent', [m.mix(1., c, (bright * 1.6, bright * 1.6, bright * 1.6), 'MULTIPLY')])])
        if name == 'chloroplast': s = m.n('AddShader', [s, m.n('Emission', [c, .16])])
        if alpha is not None: s = m.n('MixShader', [alpha(m) if callable(alpha) else alpha, m.n('BsdfTransparent'), s])
        return m.done(s)
    wall = soft('cell wall', (.30, .56, .30), .5, rough=.3, alpha=lambda m: m.math('ADD', .42, m.math('MULTIPLY', m.n('LayerWeight', [.35]).outputs[1], .6))); cut = soft('cut wall', (.86, .84, .50), .35)
    def grana(m, pos): e = m.n('TexVoronoi', {'Vector': pos, 'Scale': 1.9}).outputs[0]; return e
    green = soft('chloroplast', lambda m, pos: m.mix(m.range(grana(m, pos), .10, .42), (.012, .085, .020), m.mix(m.n('ObjectInfo').outputs['Random'], (.050, .30, .045), (.17, .42, .040))), .34, .3, .30, lambda m, pos: m.math('MULTIPLY', grana(m, pos), -1.), .4, bright=1.25)
    mito = soft('mitochondrion', (.80, .30, .10), .35, .4, .4); film = soft('vacuole skin', (.25, .72, .78), .5, rough=.2, alpha=lambda m: m.math('ADD', .02, m.math('MULTIPLY', m.n('LayerWeight', [.5]).outputs[1], .42)))
    def outline_old(k, R): q = np.random.default_rng(300 + k); p = q.uniform(0, 6.28, 4); a = q.uniform(.02, .07, 3); return lambda t: R * (1 + a[0] * np.cos(2 * t + p[0]) + a[1] * np.cos(3 * t + p[1]) + a[2] * .5 * np.cos(5 * t + p[2]))
    ALL = None
    def outline(cx, cy, gap):
        """Neighbours press each other flat, but the corners stay round and hold a little air."""
        d = ALL - (cx, cy); q = np.hypot(d[:, 0], d[:, 1]); ok = (q > .1) & (q < 46); d, q = d[ok], q[ok]; ph = np.arctan2(d[:, 1], d[:, 0]); half = q * .5 - gap
        def f(t): t = np.asarray(t, float); c = np.cos(t[..., None] - ph); w = np.where(c > .05, half / np.maximum(c, .05), 1e3); return np.minimum((w ** -11.).sum(-1) ** (-1 / 11.), 11.6)
        return f
    glow_m = Mat('floor'); a = glow_m.attr('fade').outputs['Fac']; pos = glow_m.n('NewGeometry').outputs['Position']; c = glow_m.ramp(a, (0, (.004, .030, .022)), (.45, (.018, .105, .060)), (1, (.050, .235, .120))); floor_m = glow_m.done(glow_m.n('Emission', [glow_m.mix(1., c, glow_m.ramp(glow_m.noise(pos, .5, 5, .6), (.3, .6), (.7, 1.35)), 'MULTIPLY'), 1.]))
    protos = hidden('cells'); bpy.context.scene.collection.children.link(protos); green_c = hidden('green'); bpy.context.scene.collection.children.link(green_c); b, bf = ball(36, 22)
    for k in range(4):
        q = np.random.default_rng(k); v = b * (2.55 * q.uniform(.9, 1.1), 2.05 * q.uniform(.9, 1.1), 1.02); v[:, 2] += -.05 * (v[:, 0] ** 2) + .05; mesh(f'chl{k}', v, bf, green, coll=green_c)
    mesh('chl4', b * (.95, .34, .34), bf, mito, coll=green_c)
    mesh('chl5', b, bf, soft('bubble', (.70, .90, .80), .5, rough=.2, coat=.6), coll=green_c)
    for o in green_c.objects: o.location = (0, 0, -900)
    cp, cr, cs, ci = [], [], [], []
    def cell(cx, cy, k, R, deep, spin, coll=None):
        spin = 0.
        q = np.random.default_rng(900 + k * 7 + int(abs(cx * 13 + cy * 7))); f0 = outline(cx, cy, .30); t = np.linspace(0, 2 * np.pi, 180, endpoint=False); R = float(f0(t).mean()); s = np.linspace(0, 1, 22)
        def shell(off, top):
            prof = np.concatenate([np.stack([np.ones(12), np.linspace(0, -deep * .72, 12)], 1), np.stack([np.cos(np.linspace(.12, 1.57, 12)), -deep * .72 - deep * .28 * np.sin(np.linspace(.12, 1.57, 12))], 1)]); rad = np.maximum(f0(t)[:, None] - off, .01) * (prof[None, :, 0] ** .7); z = np.where(prof[None, :, 1] > -.001, top, prof[None, :, 1] + off * .6) * np.ones((180, 1)); c, sn = np.cos(t + spin)[:, None], np.sin(t + spin)[:, None]; return np.stack([rad * c + cx, rad * sn + cy, z], -1).reshape(-1, 3), grid_faces(180, 24, True)
        a, fa = shell(0, 0); mesh('w', a, fa, wall); a2, _ = shell(.30, 0); mesh('w', a2, fa, wall)
        ring = np.r_[a.reshape(180, 24, 3)[:, 0], a2.reshape(180, 24, 3)[:, 0]]; j = np.arange(180); mesh('cut', ring + (0, 0, .02), np.stack([j, (j + 1) % 180, (j + 1) % 180 + 180, j + 180], 1), cut, False); a3, _ = shell(3.3, -.9); mesh('v', a3, fa, film); rr = np.linspace(0, 1, 10); Tq, Rq = np.meshgrid(t, rr, indexing='ij'); mesh('floor', np.stack([cx + Rq * f0(t)[:, None] * .97 * np.cos(Tq), cy + Rq * f0(t)[:, None] * .97 * np.sin(Tq), -deep * .97 + 2.4 * Rq ** 4], -1).reshape(-1, 3), grid_faces(180, 10, True), floor_m, attrs={'fade': (1 - Rq ** 2 * .8).ravel()})
        # Chloroplasts sit side by side along the wall, flat against it.
        z = -.7
        while z > -deep * .74:
            num = int(2 * np.pi * (R - 1.6) / 5.0); a0 = q.uniform(0, 6.28)
            for i in range(num):
                if q.random() < .14: continue
                an = a0 + i / num * 6.283 + q.normal(0, .05); r0 = float(f0(np.array(an))) - 1.62; cp.append((cx + r0 * math.cos(an + spin), cy + r0 * math.sin(an + spin), z + q.normal(0, .35))); cr.append(Euler((math.pi / 2, 0, an + spin + math.pi / 2), 'XYZ')); cs.append(q.uniform(.86, 1.08)); ci.append(int(q.integers(0, 4)))
            z -= 4.1
        for i in range(int((R / 3.4) ** 2)): r0 = (R - 3.6) * math.sqrt(q.random()); an = q.uniform(0, 6.28); cp.append((cx + r0 * math.cos(an), cy + r0 * math.sin(an), -deep * (.93 - .10 * (r0 / R) ** 2) + 1.0)); cr.append(Euler((q.normal(0, .2), q.normal(0, .2), q.uniform(0, 6.28)))); cs.append(q.uniform(.70, .92)); ci.append(int(q.integers(0, 4)))
        for i in range(9): an = q.uniform(0, 6.28); r0 = float(f0(np.array(an))) - q.uniform(2.6, 3.7); cp.append((cx + r0 * math.cos(an + spin), cy + r0 * math.sin(an + spin), -q.uniform(.2, 5))); cr.append(Euler((q.normal(0, .4), q.normal(0, .4), q.uniform(0, 6.28)))); cs.append(q.uniform(.7, 1.3)); ci.append(4)
        for i in range(34): an = q.uniform(0, 6.28); r0 = float(f0(np.array(an))) - q.uniform(.9, 3.4); cp.append((cx + r0 * math.cos(an), cy + r0 * math.sin(an), -q.uniform(.0, 7))); cr.append(Euler((0, 0, 0))); cs.append(q.uniform(.10, .30)); ci.append(5)
    HOME = (4.6, -3.0, 10.8); C = poisson(max(sizes) * .55 + 24, 17.0, .17, 8); d = np.hypot(C[:, 0] - HOME[0], C[:, 1] - HOME[1]); near_c = np.argmin(d); C = C + np.array(HOME[:2]) - C[near_c]; d = np.hypot(C[:, 0] - HOME[0], C[:, 1] - HOME[1]); ALL = C + ((C - HOME[:2]) / np.maximum(d, .1)[:, None]) * (np.clip(1 - (d - 17) / 26, 0, 1) * 2.6 * (d > .1))[:, None]
    for i, (x, y) in enumerate(C):
        if d[i] < .1: cell(HOME[0], HOME[1], 2, HOME[2], 17, .4); continue
        if max(abs(x), abs(y)) < max(sizes) * .55 + 10: push = max(0, 1 - (d[i] - 17) / 10) * 2.1 if d[i] < 27 else 0; u = (np.array([x, y]) - HOME[:2]) / d[i]; cell(ALL[i][0], ALL[i][1], i % 9, g.uniform(7.6, 8.9), g.uniform(13, 19), g.uniform(0, 6.28))
    cp = np.array(cp); keep = np.hypot(cp[:, 0] - .5, cp[:, 1] + .3) > 5.0; keep |= cp[:, 2] < -7.5; scatter('chloroplasts', green_c, cp[keep], np.array([tuple(e) for e in cr])[keep], np.array(cs)[keep], np.array(ci)[keep]); print('cells', len(C), 'bodies', keep.sum())
    
    # ---- the nucleus, cut open: skin with pores, dense knots, a nucleolus
    NR, nc = 3.25, np.array([.55, -.35, -.55]); t = np.linspace(0, 2 * np.pi, 140, endpoint=False); top = math.acos(-nc[2] / NR); w = np.linspace(top, np.pi, 60); Tt, Ww = np.meshgrid(t, w, indexing='ij')
    pores = soft('envelope', lambda m, pos: m.mix(m.range(m.n('TexVoronoi', {'Vector': pos, 'Scale': 2.6}).outputs[0], .12, .2, 1, 0), (.46, .26, .74), (.12, .05, .25)), .4, .3, .35, coat=.4)
    for rad in (NR, NR - .07): v = np.stack([np.cos(Tt) * np.sin(Ww), np.sin(Tt) * np.sin(Ww), np.cos(Ww)], -1).reshape(-1, 3) * rad + nc; mesh('env', v, grid_faces(140, 60, True), pores)
    rc = math.sqrt(NR ** 2 - nc[2] ** 2); q = np.random.default_rng(4)
    gaps = q.random(140) < .16; edge = np.r_[np.stack([np.cos(t) * rc, np.sin(t) * rc, t * 0 + .035], 1), np.stack([np.cos(t) * (rc - .11), np.sin(t) * (rc - .11), t * 0 + .035], 1)] + (*nc[:2], 0); j = np.arange(140); mesh('rim', edge, np.stack([j, (j + 1) % 140, (j + 1) % 140 + 140, j + 140], 1)[~gaps], soft('rim', (.80, .58, .95), .3), False)
    m = Mat('chromatin'); pos = m.n('NewGeometry').outputs['Position']; big_n = m.noise(pos, 1.05, 3, .5); warp = m.n('VectorMath', [pos, m.n('VectorMath', [m.n('TexNoise', {'Vector': pos, 'Scale': 3.}).outputs[1], (.6, .6, .6)], operation='MULTIPLY')], operation='ADD'); th = m.noise(warp, 9, 6, .75); th2 = m.noise(warp, 34, 4, .7); f0 = m.math('ADD', m.math('MULTIPLY', th, .6), m.math('MULTIPLY', th2, .4)); c = m.ramp(f0, (.34, (.045, .016, .095)), (.48, (.20, .085, .36)), (.60, (.62, .36, .50)), (.72, (1.0, .72, .42))); c = m.mix(m.range(big_n, .52, .62), c, m.mix(f0, (.055, .02, .12), (.34, .16, .46))); chrom = m.done(m.n('MixShader', [.35, m.principled(Base_Color=c, Roughness=.6, Normal=m.bump(f0, .8, .12)), m.n('BsdfTranslucent', [c])]))
    # Knots and channels: the cut face is not flat.
    n = 620; q9 = np.random.default_rng(12); fx = np.fft.fftfreq(n) * n; K = np.hypot(*np.meshgrid(fx, fx)); W0 = np.fft.fft2(q9.standard_normal((n, n))); band = lambda lo, hi, p: (lambda f: f / f.std())(np.real(np.fft.ifft2(W0 * np.where((K > lo) & (K < hi), np.maximum(K, 1) ** -p, 0)))); lump = band(3, 14, 1.); fib = 1 - np.abs(band(16, 60, .6)); fib2 = 1 - np.abs(band(60, 240, .6)); h = .20 * lump + .13 * fib + .05 * fib2; ax = np.linspace(-1, 1, n) * (rc - .1); X9, Y9 = np.meshgrid(ax, ax, indexing='ij'); R9 = np.hypot(X9, Y9); f9 = grid_faces(n, n); ok = (R9.ravel()[f9] < rc - .09).all(1); hh = .30 * h - .24 - .25 * np.clip((R9 / rc - .85) / .15, 0, 1); lvl = np.clip((h - h.mean()) / h.std() * .19 + .42, 0, 1)
    m = Mat('chromatin'); a = m.attr('lvl').outputs['Fac']; pos = m.n('NewGeometry').outputs['Position']; th = m.noise(pos, 30, 5, .75); f0 = m.math('ADD', m.math('MULTIPLY', a, .72), m.math('MULTIPLY', th, .30)); c = m.ramp(f0, (.26, (.030, .010, .075)), (.44, (.15, .055, .31)), (.58, (.46, .22, .46)), (.72, (.98, .58, .34)), (.86, (1., .80, .50))); chrom = m.done(m.n('MixShader', [.25, m.principled(Base_Color=c, Roughness=.55, Normal=m.bump(th, .7, .06)), m.n('BsdfTranslucent', [c])])); mesh('inside', np.stack([X9 + nc[0], Y9 + nc[1], hh], -1).reshape(-1, 3), f9[ok], chrom, attrs={'lvl': lvl.ravel()}); mesh('inside floor', [(nc[0] + rc * math.cos(k / 24 * 6.283) * .99, nc[1] + rc * math.sin(k / 24 * 6.283) * .99, -.75) for k in range(24)] , [(0, k, k + 1, k + 1) for k in range(1, 23)], chrom)
    v = b * (.98, .90, .62) + (1.75, .75, -.10); v *= 1; mesh('nucleolus', v, bf, soft('nucleolus', lambda m, pos: m.mix(m.noise(pos, 7, 5, .7), (.42, .12, .30), (.85, .38, .46)), .3, .4, .5, lambda m, pos: m.noise(pos, 6, 5), bright=1.1))
    lo, hi = -14., 3.
for s in sizes:
    f = f'{out}/{part}-{s:g}'; shot(f + '.png', res, s, clip=(.01, 3000)); height(f + '-z.png', res // 2, s, lo, hi, clip=(.01, 3000))
