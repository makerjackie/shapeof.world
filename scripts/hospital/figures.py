# blender -b -P figures.py -- <out dir> : small plaster people, in one smooth piece each, with soft joints
import bpy, bmesh, sys, os, math, numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import Props, lin
out = sys.argv[sys.argv.index('--') + 1]; os.makedirs(out, exist_ok=True)
def loft(p, rings, x=0, z=0, n=26):
    P, N, T = [], [], []
    for i, r in enumerate(rings):
        y, rx, rz = r[:3]; ox = r[3] if len(r) > 3 else 0; oz = r[4] if len(r) > 4 else 0
        for k in range(n):
            t = 2 * math.pi * k / n; P.append((x + ox + rx * math.cos(t), y, z + oz + rz * math.sin(t))); N.append((math.cos(t), 0, math.sin(t)))
    for i in range(len(rings) - 1):
        for k in range(n): a, b = i * n + k, i * n + (k + 1) % n; T += [(a, b, a + n), (b, b + n, a + n)]
    for i, sg in ((0, -1), (len(rings) - 1, 1)):
        b = len(P); P += P[i * n:i * n + n]; N += [(0, sg, 0)] * n; T += [(b, b + k, b + k + 1) for k in range(1, n - 1)]
    p.add(P, N, T, '#ffffff')
def body(kind):
    p = Props(); f = kind in ('woman',); sx = .9 if f else 1
    for s in (-1, 1):
        lx = .088 * s * sx
        p.ball('#ffffff', lx + .008 * s, .042, .045, .088, .084, .265, 14, 10); p.tube('#ffffff', [(lx, .07, -.015), (lx, .2, -.012), (lx, .34, -.02), (lx, .48, .004)], .046, 14, r1=.057)
        p.tube('#ffffff', [(lx, .46, .004), (lx, .66, .006), (lx * .98, .9, 0)], .061, 14, r1=.09)
        ax = (.198 if not f else .176) * s
        p.ball('#ffffff', ax * .9, 1.375, -.008, .12, .125, .13, 14, 10); p.tube('#ffffff', [(ax * .95, 1.375, -.008), (ax + .018 * s, 1.27, -.015), (ax + .03 * s, 1.135, -.02)], .053, 12, r1=.045)
        p.tube('#ffffff', [(ax + .03 * s, 1.14, -.02), (ax + .032 * s, 1.0, .008), (ax + .026 * s, .885, .04)], .045, 12, r1=.034); p.ball('#ffffff', ax + .02 * s, .822, .056, .046, .15, .082, 12, 9)
    if kind == 'man': loft(p, [(.8, .168, .116), (.92, .178, .124), (1.06, .168, .12), (1.2, .18, .126), (1.33, .198, .126), (1.41, .19, .112), (1.465, .12, .085), (1.5, .062, .06)])
    if kind == 'staff': loft(p, [(.66, .18, .128), (.8, .174, .124), (.95, .17, .118), (1.08, .16, .114), (1.2, .174, .12), (1.33, .194, .122), (1.41, .186, .108), (1.465, .115, .08), (1.5, .06, .058)])
    if kind == 'woman': loft(p, [(.5, .2, .158), (.62, .188, .146), (.8, .17, .128), (.95, .155, .115), (1.08, .134, .1), (1.2, .148, .112), (1.32, .17, .116), (1.41, .162, .1), (1.465, .1, .075), (1.5, .055, .053)])
    if kind == 'elder': loft(p, [(.6, .196, .15, 0, -.004), (.74, .19, .144), (.9, .188, .14), (1.06, .184, .136), (1.2, .19, .138), (1.33, .204, .136), (1.42, .196, .122), (1.485, .125, .105), (1.545, .098, .094)])
    p.tube('#ffffff', [(0, 1.45, -.004), (0, 1.58, .014)], .052 if not f else .046, 14)
    p.ball('#ffffff', 0, 1.645, .018, .148, .222, .19, 18, 12); p.ball('#ffffff', 0, 1.60, .062, .1, .12, .09, 14, 9)
    if kind == 'woman': loft(p, [(1.5, .082, .05, 0, -.045), (1.56, .09, .064, 0, -.036), (1.64, .092, .092, 0, -.014), (1.71, .08, .092, 0, -.002), (1.755, .048, .06, 0, 0)])
    elif kind == 'elder': loft(p, [(1.665, .09, .112, 0, .008), (1.69, .092, .114, 0, .006), (1.735, .082, .1, 0, 0), (1.775, .052, .064, 0, -.004), (1.795, .02, .024, 0, -.004)])
    elif kind == 'staff': loft(p, [(1.655, .084, .104, 0, .002), (1.7, .086, .106, 0, 0), (1.745, .07, .086, 0, -.006), (1.77, .034, .045, 0, -.008)])
    else: loft(p, [(1.6, .074, .06, 0, -.045), (1.66, .083, .1, 0, -.008), (1.715, .078, .098, 0, 0), (1.757, .045, .058, 0, 0)])
    return p
def ss(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
def seg(p, a, b): a, b = np.array(a), np.array(b); d = b - a; t = np.clip(((p - a) @ d) / (d @ d), 0, 1); return np.linalg.norm(p - a - t[:, None] * d, axis=1)
res = {}
for kind, target in (('man', 1500), ('woman', 1500), ('staff', 1500), ('elder', 2200)):
    bpy.ops.wm.read_factory_settings(use_empty=True); P, N, C, E, T = body(kind).arrays()
    me = bpy.data.meshes.new(kind); me.from_pydata(P.tolist(), [], T.tolist()); ob = bpy.data.objects.new(kind, me); bpy.context.scene.collection.objects.link(ob); bpy.context.view_layer.objects.active = ob; ob.select_set(True)
    m = ob.modifiers.new('r', 'REMESH'); m.mode = 'VOXEL'; m.voxel_size = .0085; m = ob.modifiers.new('s', 'SMOOTH'); m.factor = .5; m.iterations = 7
    bpy.ops.object.modifier_apply(modifier='r'); bpy.ops.object.modifier_apply(modifier='s'); m = ob.modifiers.new('d', 'DECIMATE'); m.ratio = target / (2 * len(ob.data.polygons)); bpy.ops.object.modifier_apply(modifier='d')
    f = kind == 'woman'; hem = {'man': .8, 'woman': .5, 'staff': .66, 'elder': .6}[kind]; neck = 1.5 if kind != 'elder' else 1.552
    # Hems, cuffs and hairlines are real cuts through the mesh, so two materials meet in a clean line.
    bm = bmesh.new(); bm.from_mesh(ob.data); flat = [(hem + .004, 0), (.092, 0), (.872, 0), (neck, 0)] + {'man': [(1.585, 0), (1.7, 0)], 'woman': [(1.7, 0)], 'staff': [(1.672, 0), (1.55, 0)], 'elder': [(1.67, 0), (1.56, 0)]}[kind]
    for co, no, low in [((0, h, 0), (0, 1, 0), -1) for h, _ in flat] + [((0, 0, {'man': -.012, 'woman': .02, 'staff': -.02, 'elder': -.03}[kind]), (0, 0, 1), 1.5)]:
        fs = [q for q in bm.faces if q.calc_center_median().y > low]; geom = list({e for q in fs for e in q.edges} | {w for q in fs for w in q.verts}) + fs
        bmesh.ops.bisect_plane(bm, geom=geom, plane_co=co, plane_no=no, dist=.0015)
    bmesh.ops.triangulate(bm, faces=bm.faces); bm.normal_update(); bm.to_mesh(ob.data); bm.free(); me = ob.data
    v = np.array([q.co[:] for q in me.vertices]); n = np.array([q.normal[:] for q in me.vertices]); t = np.array([q.vertices[:] for q in me.polygons]); ax = .176 if f else .198; inner = {'man': .178, 'woman': .165, 'staff': .172, 'elder': .19}[kind]
    def sort(v):
        m = np.c_[abs(v[:, 0]), v[:, 1:]]; arm = np.minimum(seg(m, (ax, 1.4, -.008), (ax + .03, 1.135, -.02)), seg(m, (ax + .03, 1.135, -.02), (ax + .02, .78, .056))); x, y, z = v.T
        isarm = (arm < .075) & (y < 1.47) & ((abs(x) > inner) | ((abs(x) > .15) & (y > 1.33)))
        if f: isarm &= ~((y < .8) & (abs(x) < .19))
        kindv = np.where(isarm, 2, np.where(y < 1.0, 1, 0)); side = np.where(isarm, (x > 0) * 1., ss(-.05, .05, x))
        w1 = np.where(isarm, ss(ax - .07, ax - .01, abs(x)), 1 - ss(.8, .98, y)); w2 = np.where(isarm, 1 - ss(1.09, 1.18, y), 1 - ss(.42, .54, y))
        skirt = (~isarm) & (y > hem - .02) & (y < .98); w2 = np.where(skirt, w2 * .35, w2)
        if kind != 'man': w1 = np.where(skirt, w1 * (1 - .25 * ss(.55, .9, 1.45 - y)), w1)
        part = np.zeros(len(v)); part[(y < hem + .004) & ~isarm] = 1; part[(y < .092) & ~isarm] = 4; part[isarm & (y < .872)] = 2; part[y > neck] = 2
        if kind == 'elder': part[y > 1.67] = 3; part[(y > 1.56) & (y <= 1.67) & (z < -.03)] = 5
        elif kind == 'staff': part[y > 1.672] = 3; part[(y > 1.55) & (y <= 1.672) & (z < -.02)] = 5
        elif f: part[(y > 1.5) & ((z < .02) | (y > 1.7))] = 3
        else: part[(y > 1.585) & ((z < -.012) | (y > 1.7))] = 3
        return np.c_[kindv, side, w1, w2, part]
    W = sort(v); own = sort(v[t].mean(1))[:, 4]; key = {}; pick = []; nt = np.zeros_like(t)
    for a in range(len(t)):
        for b in range(3):
            k2 = (int(t[a, b]), int(own[a])); nt[a, b] = key.setdefault(k2, len(key))
            if len(pick) < len(key): pick.append(k2)
    vi = np.array([q[0] for q in pick]); W = W[vi]; W[:, 4] = [q[1] for q in pick]; v, n, t = v[vi], n[vi], nt
    res |= {f'{kind}_p': v, f'{kind}_n': n, f'{kind}_t': t, f'{kind}_w': W}
    print('FIGURE', kind, len(v), len(t))
# someone lying down, under a blanket; bed space, head towards -x
p = Props(); part = []
def mark(k): part.append((p.n, k))
top = lambda q: .632 + max(0, -.3 - q) * .447
g = []
for i in range(23):
    u = i / 22; x = .97 - u * 1.62; w = .47; line = []
    leg = math.exp(-((x - .1) / .75) ** 6) if x > -.1 else 1; feet = .1 * math.exp(-((x - .86) / .075) ** 2); hip = .035 * math.exp(-((x + .1) / .2) ** 2); knee = .03 * math.exp(-((x - .38) / .14) ** 2)
    for j in range(17):
        s = j / 8 - 1; a = abs(s); r = (.2 if x > -.15 else .23) / w; h = (.125 + feet + hip + knee) * max(0, 1 - (a / (r * 1.25)) ** 2) ** .62
        crease = (.055 if x < .7 else .02) * math.exp(-(s / .1) ** 2) * (1 if x > .1 else 0); over = max(0, a - .9) / .1; yy = top(x) + .012 + h - crease - over * (.17 + .02 * math.sin(i * 1.3 + s)); line.append((x, yy, s * w * (1 if a < .9 else 1.0) + .006 * math.sin(i * .9)))
    g.append(line)
mark(0); p.sheet('#ffffff', g, .02)
mark(6); e = g[-1]; p.sheet('#ffffff', [[(q[0] + .10, q[1] - .012 + .03, q[2]) for q in e], [(q[0] - .015, q[1] + .022, q[2]) for q in e], [(q[0] - .02, q[1] - .02, q[2]) for q in e]], .012)
mark(6); p.at(-.31, .515, 0, tilt=-.42); p.ball('#ffffff', -.24, .185, 0, .36, .2, .43, 18, 10); mark(2); p.tube('#ffffff', [(-.4, .2, 0), (-.47, .215, 0)], .05, 12); p.ball('#ffffff', -.535, .245, 0, .21, .185, .152, 18, 12); mark(3); p.ball('#ffffff', -.585, .232, 0, .165, .18, .168, 16, 10); p.up()
mark(6); p.tube('#ffffff', [(-.42, .83, .24), (-.2, .76, .3), (.02, .735, .24)], .042, 10, r1=.034); mark(2); p.ball('#ffffff', .06, .742, .22, .13, .05, .075, 10, 8)
P, N, C, E, T = p.arrays(); pt = np.zeros(len(P)); bounds = part + [(len(P), 0)]
for (a, k), (b, _) in zip(bounds, bounds[1:]): pt[a:b] = k
res |= dict(lying_p=P, lying_n=N, lying_t=T, lying_w=np.c_[np.zeros((len(P), 4)), pt]); print('LYING', len(P), len(T))
# the trolley that takes people upstairs
p = Props(); G, M2, DK, WH = '#b9bdbd', '#8d9496', '#434a4e', '#f0eee8'
p.box(M2, 0, .24, 0, 1.4, .05, .5, .02); p.box(G, 0, .47, 0, 1.9, .06, .66, .02); p.box(WH, .34, .565, 0, 1.3, .13, .66, .045); p.at(-.31, .515, 0, tilt=-.42); p.box(WH, -.35, .05, 0, .72, .13, .66, .045); p.up()
for cx in (-.7, .7):
    p.box(M2, cx * .6, .35, 0, .08, .24, .36, .01)
    for cz in (-.25, .25): p.cyl(DK, cx, .08, cz, .08, .045, 12, axis='z'); p.box(M2, cx, .17, cz, .045, .1, .045)
for zz in (-.36, .36):
    p.tube(M2, [(-.55, .82, zz), (.35, .82, zz)], .013, 6)
    for xx in (-.55, -.1, .35): p.tube(M2, [(xx, .5, zz), (xx, .82, zz)], .013, 6)
p.tube(M2, [(-1.0, .5, -.25), (-1.08, .95, -.25), (-1.08, .95, .25), (-1.0, .5, .25)], .016, 7)
P, N, C, E, T = p.arrays(); res |= dict(trolley_p=P, trolley_n=N, trolley_t=T, trolley_c=C)
np.savez(f'{out}/figures.npz', **res)
# contact sheet
bpy.ops.wm.read_factory_settings(use_empty=True); s = bpy.context.scene; s.render.engine = 'CYCLES'; s.cycles.samples = 24; s.cycles.use_denoising = True
pal = {0: '#cfcac0', 1: '#7f8688', 2: '#d9c0ab', 3: '#6b6660', 4: '#55595b', 5: '#a9a59e', 6: '#eeeae0'}
for i, k in enumerate(('man', 'woman', 'staff', 'elder', 'lying')):
    v = res[k + '_p'].copy(); v[:, 0] += [-1.6, -.8, 0, .8, 2.3][i]; q = np.stack([v[:, 0], -v[:, 2], v[:, 1]], 1); me = bpy.data.meshes.new(k); me.from_pydata(q.tolist(), [], res[k + '_t'].tolist()); me.normals_split_custom_set_from_vertices(np.stack([res[k + '_n'][:, 0], -res[k + '_n'][:, 2], res[k + '_n'][:, 1]], 1).tolist())
    col = np.array([lin('#d8452c' if (k in ('elder', 'lying') and w == 0) else pal[int(w)]) for w in res[k + '_w'][:, 4]]); at = me.color_attributes.new('Col', 'FLOAT_COLOR', 'POINT'); at.data.foreach_set('color', np.c_[col, np.ones(len(col))].astype(np.float32).ravel())
    m = bpy.data.materials.new(k); m.use_nodes = True; nn = m.node_tree.nodes; vc = nn.new('ShaderNodeVertexColor'); vc.layer_name = 'Col'; m.node_tree.links.new(vc.outputs[0], nn['Principled BSDF'].inputs['Base Color']); nn['Principled BSDF'].inputs['Roughness'].default_value = .8; me.materials.append(m); o = bpy.data.objects.new(k, me); s.collection.objects.link(o)
bpy.ops.mesh.primitive_plane_add(size=30); w = bpy.data.worlds.new('w'); s.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (.6, .65, .7, 1); w.node_tree.nodes['Background'].inputs[1].default_value = .6
l = bpy.data.lights.new('l', 'AREA'); l.size = 2; l.energy = 260; o = bpy.data.objects.new('l', l); o.location = (-2, -3, 4); from mathutils import Vector; o.rotation_euler = (Vector((0, 0, .8)) - o.location).to_track_quat('-Z', 'Y').to_euler(); s.collection.objects.link(o)
cam = bpy.data.cameras.new('c'); cam.angle = math.radians(26); o = bpy.data.objects.new('c', cam); o.location = (1.6, -11, 1.9); o.rotation_euler = (Vector((.75, 0, .85)) - o.location).to_track_quat('-Z', 'Y').to_euler(); s.collection.objects.link(o); s.camera = o; s.render.resolution_x, s.render.resolution_y = 1500, 700; s.render.image_settings.file_format = 'JPEG'; s.render.filepath = f'{out}/figures.jpg'; bpy.ops.render.render(write_still=True)
