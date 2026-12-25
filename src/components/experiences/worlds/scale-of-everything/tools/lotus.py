# Part of lake.py: the lotus, the boat, the picker, the dragonfly and the drops. HOME is x = y = 0, on one leaf.
import bpy
q = np.random.default_rng(5)
veins = bpy.data.images.load(os.path.abspath('veins.png')); veins.colorspace_settings.name = 'Non-Color'
HOME_LEAF = (-.115, .075, 1.05, .315)   # middle x, y, height, radius
def leaf_shape(rings, seg, wave=1., seed=0, dip=.16):
    g = np.random.default_rng(seed); r = np.linspace(.004, 1, rings) ** .9; a = np.linspace(0, 2 * np.pi, seg, endpoint=False); A, Rr = np.meshgrid(a, r, indexing='ij'); ph = g.uniform(0, 6.28, 5); z = dip * Rr ** 2 + wave * Rr ** 3 * (.055 * np.sin(2 * A + ph[0]) + .045 * np.sin(3 * A + ph[1]) + .028 * np.sin(5 * A + ph[2]) + .014 * np.sin(9 * A + ph[3])) - .035 * np.exp(-(Rr / .1) ** 2); out = 1 + .025 * np.sin(4 * A + ph[4]) + .012 * np.sin(11 * A + ph[1])
    x, y = Rr * out * np.cos(A), Rr * out * np.sin(A); uv = np.stack([Rr * np.cos(A) * .5 + .5, Rr * np.sin(A) * .5 + .5, Rr], -1); return np.stack([x, y, z], -1).reshape(-1, 3), grid_faces(seg, rings, True), uv.reshape(-1, 3)
def leaf_mat(name, fine):
    m = Mat(name); uv = m.attr('uvr'); v = m.n('TexImage', [uv.outputs['Color']], image=veins, extension='EXTEND').outputs[0]; r = m.n('ObjectInfo').outputs['Random']; pos = m.n('NewGeometry').outputs['Position']; rad = m.n('SeparateColor', [uv.outputs['Color']]).outputs[2]
    if fine: base = m.mix(m.noise(pos, 9, 5), (.050, .118, .046), (.074, .158, .058))
    else: base = m.ramp(r, (0, (.030, .082, .030)), (.4, (.050, .118, .040)), (.75, (.080, .158, .046)), (.93, (.135, .185, .052)), (1, (.20, .17, .06))); base = m.mix(m.math('MULTIPLY', m.noise(pos, 4, 4), .6), base, (.045, .10, .055))
    c = m.mix(m.math('MULTIPLY', v, .62), base, (.215, .33, .135)); edge = m.range(rad, .9, 1.); c = m.mix(m.math('MULTIPLY', edge, .35), c, (.20, .22, .07)); h = m.math('MULTIPLY', v, -.6)
    if fine:
        warp = m.n('VectorMath', [pos, m.n('VectorMath', [m.n('TexNoise', {'Vector': pos, 'Scale': 240.}).outputs[1], (.0016, .0016, .0016)], operation='MULTIPLY')], operation='ADD')
        for size, amount in ((.0066, .24), (.0021, .20), (.0008, .18)):
            e = m.n('TexVoronoi', {'Vector': warp, 'Scale': 1 / size}, feature='DISTANCE_TO_EDGE', voronoi_dimensions='2D').outputs[0]; line = m.range(e, .0, .085, 1, 0); c = m.mix(m.math('MULTIPLY', line, amount), c, (.20, .32, .13)); h = m.math('ADD', h, m.math('MULTIPLY', line, -.055 * size / .002))
        frost = m.noise(pos, 5200, 3, .8); c = m.mix(1., c, m.ramp(frost, (.25, .72), (.75, 1.3)), 'MULTIPLY')
    b = m.bump(h, .55, .004 if not fine else .0011); p = m.principled(Base_Color=c, Roughness=.62, Specular_IOR_Level=.35, Normal=b, Sheen_Weight=.35, Sheen_Roughness=.45, Sheen_Tint=(.62, .85, .80)); t = m.n('BsdfTranslucent', [m.mix(1., c, (1.7, 2.0, .6), 'MULTIPLY')]); return m.done(m.n('MixShader', [.22, p, t]))
leaves = hidden('leaves'); lm = leaf_mat('leaf', False)
for k in range(8): v, f, u = leaf_shape(16, 56, 1.0 + .5 * (k % 3), k, .10 + .05 * (k % 4)); mesh(f'leaf{k}', v, f, lm, attrs={'uvr': u}, coll=leaves)
v, f, u = leaf_shape(9, 40, .15, 77, .0); mesh('leaf9', v, f, lm, attrs={'uvr': u}, coll=leaves)
BOAT = (2.10, -.30, math.radians(76)); bd = np.array([math.cos(BOAT[2]), math.sin(BOAT[2])]); be = np.array([-bd[1], bd[0]]); bo = np.array(BOAT[:2])
lane = np.array([bo + bd * 2.0, bo, bo - bd * 2.3, [1.15, -4.6], [1.5, -8], [4.2, -13], [9, -19], [16, -26]])
def to_lane(p):
    best = np.full(len(p), 1e9)
    for a, b in zip(lane[:-1], lane[1:]): t = np.clip(((p - a) @ (b - a)) / ((b - a) @ (b - a)), 0, 1); best = np.minimum(best, np.linalg.norm(p - a - t[:, None] * (b - a), axis=1))
    return best
half = 190.; step = .37; a = np.arange(-half, half, step); gx, gy = np.meshgrid(a, a); P = np.stack([gx.ravel(), gy.ravel()], 1) + q.uniform(-.5, .5, (gx.size, 2)) * step
gap = np.sin(P[:, 0] * .83 + 1.7 * np.sin(P[:, 1] * .31)) * np.sin(P[:, 1] * .71 + 1.3 * np.sin(P[:, 0] * .43 + 2)) + .5 * np.sin(P[:, 0] * 2.1 + P[:, 1] * 1.3); den = at(D['lotus'], P[:, 0], P[:, 1]) / 255.; keep = q.random(len(P)) < den * np.clip(1.02 - .75 * np.clip(gap - .45, 0, 1) / .5, .06, 1); P = P[keep]; n = len(P)
size = q.uniform(.15, .36, n) * q.choice([.8, 1, 1.12], n); z = .25 + size * 2.2 + q.uniform(-.2, .45, n); floats = q.random(n) < .13; z[floats] = .02; far_lane = to_lane(P) - size * .9; d = np.hypot(P[:, 0] - HOME_LEAF[0], P[:, 1] - HOME_LEAF[1]); ok = (far_lane > .58) & ~((d < HOME_LEAF[3] + size * .97) & (z > .86)) & (d > .12) & ~((np.hypot(P[:, 0] + .385, P[:, 1] + .215) < size + .05) & (z > .7))
west = (P[:, 0] < -.1) & (P[:, 0] > -2.6) & (np.abs(P[:, 1] - .02 + P[:, 0] * -.128) < size + .10); z[west] = np.minimum(z[west], 1.05 + .54 * np.maximum(-P[west, 0] - size[west] - .20, -.2) * .9)
P, size, z, floats = P[ok], size[ok], z[ok], floats[ok]; n = len(P); tilt = np.where(floats, 0, q.normal(0, .16, n)); rot = np.c_[tilt, np.where(floats, 0, q.normal(0, .16, n)), q.uniform(0, 6.28, n)]; scatter('field', leaves, np.c_[P, z], rot, size, np.where(floats, 8, q.integers(0, 8, n)))
print('leaves', n)
m = Mat('stem'); stem = m.done(m.principled(Base_Color=(.05, .10, .03), Roughness=.6)); close = np.hypot(P[:, 0], P[:, 1]) < 9
if near:
    parts = [tube([(x + .02, y, -.05), (x + .03, y + .02, h * .5), (x, y, h)], .006, 5) for (x, y), h, fl in zip(P[close], z[close], floats[close]) if not fl]
    if parts: mesh('stems', *join(parts), stem)
    v, f, u = leaf_shape(260, 900, .55, 21, .10); hx, hy, hz, hr = HOME_LEAF; w = v * hr; inner = np.hypot(w[:, 0] - (0 - hx), w[:, 1] - (0 - hy)); here = np.argmin(inner); w[:, 2] += hz - w[here, 2]; w[:, 0] += hx; w[:, 1] += hy; mesh('home', w, f, leaf_mat('fine', True), attrs={'uvr': u}); home_v = w
    mesh('home stem', *tube([(hx, hy, 0), (hx + .02, hy, .5), (hx, hy, hz - .01)], .006, 8), stem)
# ---- flowers
def petal(L, wide, lift, curl, cup, nu=12, nv=9):
    s = np.linspace(0, 1, nu); t = np.linspace(-1, 1, nv); S, Tt = np.meshgrid(s, t, indexing='ij'); W = wide * np.sin(np.pi * np.clip(S, 0, 1) ** .82 * .97 + .06) ** .85; ang = lift + curl * S; x = np.cumsum(np.cos(ang), 0) / nu * L; zz = np.cumsum(np.sin(ang), 0) / nu * L; y = W * Tt; up = cup * W * Tt ** 2; return np.stack([x - up * np.sin(ang), y, zz + up * np.cos(ang)], -1).reshape(-1, 3), grid_faces(nu, nv), np.stack([S, np.abs(Tt), S * 0], -1).reshape(-1, 3)
def bloom(k):
    g = np.random.default_rng(60 + k); parts, cols = [], []; opened = [1., .75, .4][k % 3]
    for num, L, wide, lift, curl, cup in ((7, 1., .30, .10 + (1 - opened) * .7, .75, .55), (7, .97, .31, .42 + (1 - opened) * .6, .7, .6), (6, .84, .28, .80 + (1 - opened) * .4, .55, .7)):
        a0 = g.uniform(0, 6.28)
        for j in range(num): v, f, u = petal(L * g.uniform(.92, 1.05), wide * g.uniform(.9, 1.08), lift + g.normal(0, .07), curl + g.normal(0, .12), cup); a = a0 + j / num * 2 * np.pi + g.normal(0, .07); c, s = math.cos(a), math.sin(a); v = np.stack([v[:, 0] * c - v[:, 1] * s + .06 * c, v[:, 0] * s + v[:, 1] * c + .06 * s, v[:, 2]], 1); parts.append((v, f)); cols.append(u)
    return join(parts), np.concatenate(cols)
m = Mat('petal'); u = m.n('SeparateColor', [m.attr('uvr').outputs['Color']]); t = u.outputs[0]; r = m.n('ObjectInfo').outputs['Random']; streak = m.noise(m.n('CombineXYZ', [m.math('MULTIPLY', u.outputs[1], 26), m.math('MULTIPLY', t, 1.5), 0]).outputs[0], 1, 2); c = m.ramp(t, (0, (.86, .80, .60)), (.22, (.88, .66, .66)), (.65, (.84, .33, .46)), (1, (.74, .10, .28))); c = m.mix(m.math('MULTIPLY', r, .55), c, (.93, .80, .80)); c = m.mix(m.math('MULTIPLY', streak, .3), c, (.80, .28, .42)); p = m.principled(Base_Color=c, Roughness=.5, Sheen_Weight=.2); petal_mat = m.done(m.n('MixShader', [.38, p, m.n('BsdfTranslucent', [c])]))
m = Mat('pod'); pod_mat = m.done(m.principled(Base_Color=m.mix(m.noise(m.n('NewGeometry').outputs['Position'], 40), (.30, .34, .07), (.52, .50, .10)), Roughness=.6)); m = Mat('stamen'); stamen = m.done(m.principled(Base_Color=(.90, .60, .08), Roughness=.6)); m = Mat('seed'); seed = m.done(m.principled(Base_Color=(.10, .17, .04), Roughness=.5))
def lathe(prof, n=28): prof = np.array(prof, float); a = np.linspace(0, 2 * np.pi, n, endpoint=False); A, k = np.meshgrid(a, np.arange(len(prof)), indexing='ij'); return np.stack([prof[k, 0] * np.cos(A), prof[k, 0] * np.sin(A), prof[k, 1]], -1).reshape(-1, 3), grid_faces(n, len(prof), True)
flowers = hidden('flowers')
def together(name, objs, coll):
    for o in objs: bpy.context.view_layer.objects.active = o
    with bpy.context.temp_override(active_object=objs[0], selected_editable_objects=objs, selected_objects=objs): bpy.ops.object.join()
    o = objs[0]; o.name = name; bpy.context.scene.collection.objects.unlink(o); coll.objects.link(o)
def pod_parts(s=1., z0=.0): return lathe([(.02, z0 - .02), (.10 * s, z0 + .06), (.205 * s, z0 + .27 * s), (.21 * s, z0 + .29 * s), (.19 * s, z0 + .305 * s), (.0, z0 + .30 * s)])
def seeds(s, z0): b, bf = ball(8, 6); return join([(b * (.026 * s, .026 * s, .02) + (rr * s * math.cos(a), rr * s * math.sin(a), z0 + .305 * s), bf) for rr, num in ((0, 1), (.075, 6), (.145, 12)) for a in np.arange(num) / num * 6.283 + rr * 9])
for k in range(3):
    (v, f), u = bloom(k); o = [mesh('f', v, f, petal_mat, attrs={'uvr': u}), mesh('p', *pod_parts(1.0, .02), pod_mat), mesh('s', *seeds(1., .02), seed)]
    st = []; g = np.random.default_rng(k)
    for _ in range(150): a = g.uniform(0, 6.283); l = g.uniform(.24, .34); e = g.uniform(.2, .9); d3 = np.array([math.cos(a) * math.cos(e), math.sin(a) * math.cos(e), math.sin(e)]); b0 = np.array([math.cos(a) * .10, math.sin(a) * .10, .05]); w = np.array([-math.sin(a), math.cos(a), 0]) * .008; st.append((np.array([b0 - w, b0 + w, b0 + d3 * l + w * 1.5, b0 + d3 * l - w * 1.5]), np.array([[0, 1, 2, 3]])))
    o.append(mesh('t', *join(st), stamen, False)); together(f'fl{k}', o, flowers)
prof = [(.0, 0), (.13, .03), (.26, .20), (.30, .42), (.25, .70), (.13, .94), (.02, 1.08), (0, 1.1)]; v, f = lathe(prof, 30); an = np.arctan2(v[:, 1], v[:, 0]); v[:, :2] *= (1 + .05 * np.cos(an * 5 + v[:, 2] * 2.5))[:, None]; together('fl3', [mesh('b', v * (.95, .95, 1), f, petal_mat, attrs={'uvr': np.stack([np.clip(.35 + v[:, 2] * .7, 0, 1), abs(np.sin(an * 2.5)), v[:, 2] * 0], 1)})], flowers)
together('fl4', [mesh('p', *pod_parts(1.9, -.2), pod_mat), mesh('s', *seeds(1.9, -.2), seed)], flowers)
half = 189.; a = np.arange(-half, half, 1.5); gx, gy = np.meshgrid(a, a); Q = np.stack([gx.ravel(), gy.ravel()], 1) + q.uniform(-.75, .75, (gx.size, 2)); den = at(D['lotus'], Q[:, 0], Q[:, 1]) / 255.; Q = Q[(q.random(len(Q)) < den * .75) & (to_lane(Q) > .95) & (np.hypot(Q[:, 0], Q[:, 1]) > 1.25)]; kind = q.choice([0, 1, 2, 3, 4], len(Q), p=[.36, .22, .12, .18, .12])
mine = [(.60, 1.02, 0, .185, 1.52), (-1.00, -1.02, 1, .17, 1.5), (3.55, .75, 0, .185, 1.45), (.72, -1.45, 3, .10, 1.3), (-1.65, .85, 0, .15, 1.5), (3.1, -1.75, 1, .14, 1.4), (1.05, .30, 4, .062, 1.25)]
Q = np.r_[Q, [m[:2] for m in mine]]; kind = np.r_[kind, [m[2] for m in mine]].astype(int); fs = np.where(kind == 3, .10, np.where(kind == 4, .062, .17)) * q.uniform(.85, 1.15, len(kind)); fz = q.uniform(1.25, 1.7, len(kind)); fs[-len(mine):] = [m[3] for m in mine]; fz[-len(mine):] = [m[4] for m in mine]
scatter('blooms', flowers, np.c_[Q, fz], np.c_[q.normal(0, .16, (len(Q), 2)), q.uniform(0, 6.28, len(Q))], fs, kind); print('flowers', len(Q))
def boxes(b):
    out = []
    for (x0, x1, y0, y1, z0, z1) in b: v = np.array([(x, y, z) for z in (z0, z1) for x, y in ((x0, y0), (x1, y0), (x1, y1), (x0, y1))], float); out.append((v, np.array([(0, 3, 2, 1), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)])))
    return join(out)
if near:
    # ---- boat, in its own frame: x along, y across
    B2 = Matrix.Translation((BOAT[0], BOAT[1], 0)) @ Matrix.Rotation(BOAT[2], 4, 'Z')
    def put(o): o.matrix_world = B2; return o
    m = Mat('wood'); obj = m.n('TexCoord').outputs['Object']; g = m.n('Mapping', {'Vector': obj, 'Scale': (1.2, 16, 9)}).outputs[0]; gr = m.noise(g, 2.2, 8, .7); plank = m.n('Mapping', {'Vector': obj, 'Scale': (.0001, 8.5, .0001)}).outputs[0]; ed = m.math('ABSOLUTE', m.math('SUBTRACT', m.math('FRACT', m.n('SeparateXYZ', [plank]).outputs[1]), .5)); c = m.ramp(gr, (.25, (.060, .036, .020)), (.55, (.155, .094, .050)), (.8, (.27, .185, .11))); c = m.mix(m.range(ed, .46, .5), c, (.02, .013, .009)); c = m.mix(m.math('MULTIPLY', m.noise(obj, 1.5, 5), .35), c, (.20, .19, .16)); wood = m.done(m.principled(Base_Color=c, Roughness=.62, Normal=m.bump(gr, .35, .004)))
    s = np.linspace(-1, 1, 61); t = np.linspace(-1, 1, 21); S, Tt = np.meshgrid(s, t, indexing='ij'); W = .54 * np.clip(1 - np.abs(S) ** 2.7, .0, 1) ** .75 + .015; lift = .16 * np.abs(S) ** 4; v = np.stack([S * 2.25, W * Tt, .10 + .33 * np.abs(Tt) ** 3 + lift], -1).reshape(-1, 3); put(mesh('hull', v, grid_faces(61, 21), wood))
    for sg in (-1, 1): put(mesh('rim', *tube(np.stack([s * 2.25, sg * W[:, 0], .45 + .16 * np.abs(s) ** 4], 1), .024, 8), wood))
    put(mesh('thwarts', *boxes([(-1.55, -1.33, -.40, .40, .36, .40), (.98, 1.18, -.42, .42, .36, .40), (-2.12, -1.86, -.24, .24, .44, .48), (1.80, 2.1, -.24, .24, .44, .48)]), wood, False))
    m = Mat('cloth'); p3 = m.n('TexCoord').outputs['Object']; f0 = m.noise(p3, 9, 5, .6); cloth = m.done(m.principled(Base_Color=m.mix(f0, (.018, .045, .105), (.045, .095, .19)), Roughness=.9, Normal=m.bump(m.noise(p3, 14, 4), .6, .02), Sheen_Weight=.3)); m = Mat('pants'); pants = m.done(m.principled(Base_Color=(.055, .055, .06), Roughness=.9, Normal=m.bump(m.noise(m.n('TexCoord').outputs['Object'], 14, 4), .6, .02))); m = Mat('skin'); skin = m.done(m.principled(Base_Color=(.50, .27, .16), Roughness=.5, Subsurface_Weight=.2, Subsurface_Scale=.01))
    b, bf = ball(32, 20); hx0 = -.95; put(mesh('body', *join([(b * (.155, .205, .30) + (hx0 + .03, 0, .66), bf), (b * (.12, .225, .085) + (hx0 + .04, 0, .90), bf)]), cloth))
    arm = [tube([(hx0 + .05, sg * .19, .90), (hx0 + .16, sg * .255, .78), (hx0 + .30, sg * .265, .66), (hx0 + .42, sg * .22, .62)], [.058, .056, .052, .046], 14) for sg in (-1, 1)]; put(mesh('sleeves', *join(arm), cloth)); hand = [tube([(hx0 + .42, sg * .22, .62), (hx0 + .50, sg * .17, .60), (hx0 + .55, sg * .14, .59)], [.030, .028, .026], 10) for sg in (-1, 1)] + [(b * (.05, .034, .026) + (hx0 + .585, sg * .115, .59), bf) for sg in (-1, 1)] + [(b * (.075, .036, .03) + (hx0 + .80, sg * .13, .17), bf) for sg in (-1, 1)]; put(mesh('hands', *join(hand), skin))
    leg = [tube([(hx0 + .05, sg * .10, .40), (hx0 + .25, sg * .16, .50), (hx0 + .43, sg * .17, .52), (hx0 + .56, sg * .155, .40), (hx0 + .70, sg * .135, .22)], [.088, .082, .072, .06, .05], 14) for sg in (-1, 1)]; put(mesh('legs', *join(leg), pants))
    m = Mat('straw'); u = m.attr('uvr').outputs['Color']; sep = m.n('SeparateColor', [u]); a0, r0 = sep.outputs[0], sep.outputs[1]; w1 = m.math('SINE', m.math('MULTIPLY', a0, 6.28318 * 90)); w2 = m.math('SINE', m.math('MULTIPLY', r0, 6.28318 * 17)); wv0 = m.math('MULTIPLY', w1, w2); c = m.mix(m.range(wv0, -1, 1), (.40, .27, .11), (.80, .62, .33)); c = m.mix(m.range(m.math('SINE', m.math('MULTIPLY', r0, 6.28318 * 4.)), .93, 1.), c, (.24, .14, .05)); c = m.mix(m.math('MULTIPLY', m.noise(m.n('TexCoord').outputs['Object'], 11, 4), .35), c, (.36, .25, .12)); straw = m.done(m.principled(Base_Color=c, Roughness=.75, Normal=m.bump(wv0, .5, .004)))
    rr = np.linspace(0, 1, 20); aa = np.linspace(0, 2 * np.pi, 97); A, Rr = np.meshgrid(aa, rr, indexing='ij'); v = np.stack([Rr * np.cos(A) * .245, Rr * np.sin(A) * .245, 1.24 - .165 * Rr ** .92], -1).reshape(-1, 3); hat = put(mesh('hat', v, grid_faces(97, 20), straw, attrs={'uvr': np.stack([A / (2 * np.pi), Rr, Rr * 0], -1).reshape(-1, 3)})); hat.matrix_world = B2 @ Matrix.Translation((hx0 + .06, 0, 0)) @ Matrix.Rotation(.10, 4, 'Y')
    m = Mat('bamboo'); o3 = m.n('TexCoord').outputs['Object']; bamboo = m.done(m.principled(Base_Color=m.mix(m.noise(o3, 4, 4), (.34, .25, .09), (.55, .44, .20)), Roughness=.4)); put(mesh('pole', *tube([(-1.9, .60, .50), (0, .545, .53), (2.6, .70, .50)], .017, 10), bamboo)); put(mesh('stick', *tube([(hx0 + .60, -.40, .60), (hx0 + .60, .40, .60)], .012, 8), bamboo))
    m = Mat('basket'); o3 = m.n('TexCoord').outputs['Object']; basket = m.done(m.principled(Base_Color=m.mix(m.noise(o3, 30, 3), (.22, .13, .05), (.50, .34, .15)), Roughness=.8, Normal=m.bump(m.noise(o3, 45, 2), .6, .01))); v, f = lathe([(.0, .16), (.24, .16), (.31, .50), (.33, .52), (.33, .50), (.26, .17)], 40); v = v + (.33, 0, 0); put(mesh('basket', v, f, basket))
    g = np.random.default_rng(9); L = []; k2 = []
    for j in range(15): a, r = j * 2.4, .055 * math.sqrt(j) + .02; p = B2 @ Vector((.33 + r * math.cos(a), r * math.sin(a), .47 + .02 * g.random())); L.append(p); k2.append(4)
    for j in range(4): p = B2 @ Vector((.33 + .19 * math.cos(j * 1.6 + .5), .19 * math.sin(j * 1.6 + .5), .54)); L.append(p); k2.append(3 if j % 2 else 2)
    scatter('picked', flowers, np.array(L), np.c_[g.normal(0, .5, (len(L), 2)), g.uniform(0, 6, len(L))], np.where(np.array(k2) == 4, .055, .085), k2)
    scatter('cut leaves', leaves, np.array([B2 @ Vector(p) for p in ((1.45, .05, .47), (1.40, -.10, .51))]), np.array([[.1, .05, 1.], [-.1, .1, 3.]]), np.array([.30, .27]), [0, 3])
    # ---- the dragonfly, on a bud about to open
    bx, by, bz = -.385, -.215, 1.08; scatter('bud', flowers, np.array([[bx, by, bz]]), np.array([[.05, .03, 1.]]), np.array([.062]), [3]); mesh('bud stem', *tube([(bx + .03, by, 0), (bx + .02, by, .6), (bx, by, bz + .01)], .005, 7), stem)
    F2 = Matrix.Translation((bx, by, bz + .0712)) @ Matrix.Rotation(math.radians(38), 4, 'Z') @ Matrix.Scale(.00118, 4)
    def fly(o): o.matrix_world = F2; return o
    m = Mat('red'); o3 = m.n('TexCoord').outputs['Object']; ring = m.math('FRACT', m.math('MULTIPLY', m.n('SeparateXYZ', [o3]).outputs[0], .235)); red = m.done(m.principled(Base_Color=m.mix(m.range(ring, .86, .95), (.62, .035, .018), (.10, .008, .006)), Roughness=.28, Coat_Weight=.5)); m = Mat('eye'); eye = m.done(m.principled(Base_Color=(.26, .03, .02), Roughness=.12, Coat_Weight=1.))
    fly(mesh('tail', *tube([(-4, 0, 1), (-9, 0, 1.2), (-16, 0, 1.2), (-26, 0, .8), (-36, 0, 0), (-39, 0, 0)], [2.2, 2.3, 1.7, 1.6, 1.3, .3], 16), red)); fly(mesh('chest', *join([(b * (5.8, 3.4, 3.6) + (.5, 0, 1.2), bf), (b * (1.8, 3.2, 2) + (6.6, 0, 1.4), bf)]), red)); fly(mesh('eyes', *join([(b * (2.1, 2.0, 2.0) + (7.6, sg * 1.75, 1.8), bf) for sg in (-1, 1)]), eye))
    m = Mat('wing'); o3 = m.n('TexCoord').outputs['Object']; e = m.n('TexVoronoi', {'Vector': m.n('Mapping', {'Vector': o3, 'Scale': (1, .62, 0)}).outputs[0], 'Scale': .62}, feature='DISTANCE_TO_EDGE', voronoi_dimensions='2D').outputs[0]; net = m.range(e, .02, .07, 1, 0); fr = m.attr('uvr').outputs['Color']; sp = m.n('SeparateColor', [fr]); spot = m.math('MULTIPLY', m.math('COMPARE', sp.outputs[0], .86, .045), m.math('GREATER_THAN', sp.outputs[1], .80)); solid = m.math('MAXIMUM', m.math('MAXIMUM', m.math('MULTIPLY', net, .75), m.math('GREATER_THAN', sp.outputs[1], .95)), spot); film = m.n('MixShader', [m.math('ADD', m.math('MULTIPLY', m.n('LayerWeight', [.3]).outputs[0], .5), .30), m.n('BsdfTransparent'), m.n('AddShader', [m.n('BsdfGlossy', [(.9, .85, .75), .25]), m.n('BsdfDiffuse', [(.55, .50, .36)])])]); wing = m.done(m.n('MixShader', [solid, film, m.n('BsdfDiffuse', [(.16, .05, .025)])]))
    parts, cols = [], []
    for x0, L0, chord, ang in ((3.4, 37, 8.5, .16), (-.2, 34, 11.5, -.22)):
        for sg in (-1, 1): s = np.linspace(0, 1, 26); t = np.linspace(0, 1, 9); S, Tt = np.meshgrid(s, t, indexing='ij'); w = chord * (np.sin(np.pi * np.clip(S * .93 + .07, 0, 1) ** (1.25 if chord < 10 else .72)) ** .55); x = x0 + S * L0 * math.sin(ang) + (Tt - .75) * w; y = sg * (2.2 + S * L0); parts.append((np.stack([x, y, 3.4 + S * 1.5 - 1.2 * S * S + .15 * np.sin(Tt * 9)], -1).reshape(-1, 3), grid_faces(26, 9))); cols.append(np.stack([S, Tt, S * 0], -1).reshape(-1, 3))
    fly(mesh('wings', *join(parts), wing, attrs={'uvr': np.concatenate(cols)}))
    # ---- water drops: big ones sag, small ones are round
    from mathutils.bvhtree import BVHTree
    tree_ = BVHTree.FromPolygons([tuple(p) for p in home_v], [tuple(x) for x in grid_faces(900, 260, True)])
    def ground(x, y): h = tree_.ray_cast(Vector((x, y, 3)), Vector((0, 0, -1))); return (h[0].z, h[1]) if h[0] else (None, None)
    m = Mat('drop'); lp = m.n('LightPath'); gl = m.n('BsdfGlass', {'Color': (1, 1, 1), 'Roughness': .035, 'IOR': 1.333}); drop = m.done(m.n('MixShader', [lp.outputs['Is Shadow Ray'], gl, m.n('BsdfTransparent', [(.72, .80, .72)])]))
    m = Mat('spot of sun'); a = m.attr('fade').outputs['Fac']; spot = m.done(m.n('AddShader', [m.n('BsdfTransparent'), m.n('Emission', [(1., .92, .55), m.math('MULTIPLY', a, .55)])]))
    g = np.random.default_rng(17); drops = [(-10.2, 3.4, 3.9), (9.5, -8.6, 2.1), (4.2, 11.5, 1.35), (-3.6, -9.8, 1.0), (13.8, 6.6, .8), (2.7, -4.9, .42), (6.4, 3.9, .36), (-4.9, 9.6, .5), (-23, -13, 3.0), (27, 15, 2.6), (-14, 24, 1.8), (19, -27, 3.3), (-38, 21, 2.4), (1.8, 2.5, .10), (-1.9, -1.5, .07), (3.6, -1.3, .13), (-2.4, 3.6, .16)]
    while len(drops) < 230:
        a, r = g.uniform(0, 6.283), g.uniform(.03, .98) ** .6 * 300; x, y = r * math.cos(a) + hx * 1000, r * math.sin(a) + hy * 1000; s = min(.35 + g.pareto(1.7) * .55, 5.2)
        if math.hypot(x, y) < 14 or any(math.hypot(x - p[0], y - p[1]) < s + p[2] + .6 for p in drops): continue
        drops.append((x, y, s))
    pool = (hx * 1000, hy * 1000, 17.); drops = [p for p in drops if math.hypot(p[0] - pool[0], p[1] - pool[1]) > 17 + p[2]] + [pool]; b2, bf2 = ball(48, 32); parts = []; spots = []; fades = []
    ru = np.linspace(0, 1, 9); au = np.linspace(0, 2 * np.pi, 28, endpoint=False); A, Rr = np.meshgrid(au, ru, indexing='ij'); disc = np.stack([Rr * np.cos(A), Rr * np.sin(A)], -1).reshape(-1, 2); dfade = np.clip(1 - Rr.ravel() ** 1.3, 0, 1) ** 2; dface = grid_faces(28, 9, True)
    for x, y, s in drops:
        z0, nn = ground(x / 1000, y / 1000)
        if z0 is None: continue
        tall = 2 * s / (1 + (s / 3.4) ** 1.35 * .62); sharp = 1 + .25 * min(1, s / 4); v = b2.copy(); rad = np.hypot(v[:, 0], v[:, 1]); v[:, 2] = np.sign(v[:, 2]) * np.abs(v[:, 2]) ** (1 / sharp); v = v * (s, s, tall / 2) + (x, y, tall * .5 + z0 * 1000 + .03 * s); parts.append((v / 1000, bf2))
        if s < 9 and math.hypot(x, y) < 160: c = disc * (s * .72, s * .46) + (x + s * .62, y - s * .06); zz = np.array([(ground(px_ / 1000, py_ / 1000)[0] or z0) for px_, py_ in c]); spots.append((np.c_[c / 1000, zz + .00012], dface)); fades.append(dfade)
    mesh('drops', *join(parts), drop); mesh('spots', *join(spots), spot, attrs={'fade': np.concatenate(fades)})
