"""Draught and pack animals of the scroll, built up from bone and muscle sections, then joined, smoothed and thinned. Side view: z ahead, y up, metres."""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from pack import *
from lod import decimate
import base64
BONE = ['body', 'rump', 'chest', 'neck1', 'neck2', 'head', 'jaw', 'earL', 'earR', 'tail1', 'tail2', 'tail3'] + [f'{a}{s}{i}' for a in 'FH' for s in 'LR' for i in range(4)]; BI = {n: i for i, n in enumerate(BONE)}
def spline(P, n):
    P = np.array(P, float); t = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P[:, :3], axis=0), axis=1) ** .7)]; t /= t[-1]; from scipy.interpolate import PchipInterpolator as Q; return Q(t, P)(np.linspace(0, 1, n)), t
def sect(a, sq, bias):
    """A body section: rounder above, keel below."""
    c, s = np.cos(a), np.sin(a); m = (np.abs(c) ** sq + np.abs(s) ** sq) ** (-1 / sq); return c * m * (1 + bias * s), s * m
def loft(P, W, n=40, nu=28, sq=2.2, bias=0., up=(0, 1, 0), cap=True):
    """Stations [x, y, z, across, along]; W: bone weights per station. Sections stand square to the path."""
    S, t = spline(P, n); w = np.stack([np.interp(np.linspace(0, 1, n), t, W[:, k]) for k in range(32)], 1); L = S[:, :3]; d = norm(np.gradient(L, axis=0)); u = np.array(up, float); X = []
    for i in range(n):
        side = norm(np.cross(u, d[i])) if abs(d[i] @ u) < .97 else np.array([1., 0, 0]); 
        if side[0] < 0: side = -side
        hi = norm(np.cross(d[i], side)); hi = hi if (hi @ np.array([0, 1, .001]) if abs(d[i][1]) < .8 else hi[2]) >= 0 else -hi; a = 2 * math.pi * np.arange(nu) / nu; c, s = sect(a, sq, bias if np.ndim(bias) == 0 else np.interp(i / (n - 1), t, bias)); X.append(L[i] + side * (c * S[i, 3])[:, None] + hi * (s * S[i, 4])[:, None])
    X = np.array(X); T = []; V = X.reshape(-1, 3)
    for j in range(n - 1):
        for i in range(nu): a, b = j * nu + i, j * nu + (i + 1) % nu; T += [[a, b, b + nu], [a, b + nu, a + nu]]
    if cap: k = len(V); V = np.concatenate([V, X[:1].mean(1), X[-1:].mean(1)]); T += [[k, (i + 1) % nu, i] for i in range(nu)] + [[k + 1, (n - 1) * nu + i, (n - 1) * nu + (i + 1) % nu] for i in range(nu)]; w = np.concatenate([np.repeat(w, nu, 0), w[:1], w[-1:]])
    else: w = np.repeat(w, nu, 0)
    return V, np.array(T), w
def bw(*l):
    W = np.zeros((len(l), 32))
    for i, d in enumerate(l):
        for n, x in d.items(): W[i, BI[n]] = x
    return W / W.sum(1, keepdims=True)
def fuse(parts, voxel, smooth, keep=.55):
    """One closed skin over all sections."""
    v = np.concatenate([p[0] for p in parts]); T = []; k = 0
    for p in parts: T.append(p[1] + k); k += len(p[0])
    m = bpy.data.meshes.new('b'); m.from_pydata(v.tolist(), [], np.concatenate(T).tolist()); m.update(); o = bpy.data.objects.new('b', m); bpy.context.scene.collection.objects.link(o); bpy.context.view_layer.objects.active = o
    import bmesh; b = bmesh.new(); b.from_mesh(m)
    r = o.modifiers.new('r', 'REMESH'); b.free(); r.mode = 'VOXEL'; r.voxel_size = voxel; r.adaptivity = 0; s = o.modifiers.new('s', 'CORRECTIVE_SMOOTH') if False else o.modifiers.new('s', 'SMOOTH'); s.factor = keep; s.iterations = smooth; dg = bpy.context.evaluated_depsgraph_get(); e = o.evaluated_get(dg).to_mesh(); V = np.zeros(len(e.vertices) * 3); e.vertices.foreach_get('co', V); e.calc_loop_triangles(); F = np.zeros(len(e.loop_triangles) * 3, int); e.loop_triangles.foreach_get('vertices', F); bpy.data.objects.remove(o); return V.reshape(-1, 3), F.reshape(-1, 3)
def vn(v, T): n = np.zeros_like(v); f = np.cross(v[T[:, 1]] - v[T[:, 0]], v[T[:, 2]] - v[T[:, 0]]); [np.add.at(n, T[:, k], f) for k in range(3)]; return norm(n)
def both(P): return [[(-q[0], *q[1:]) if s < 0 else tuple(q) for q in P] for s in (1, -1)]
# Each animal: trunk to poll, head, fore and hind leg stations [x, y, z, half-width, half-depth].
A = {}
A['horse'] = dict(trunk=[(0, 1.07, -.74, .05, .07), (0, 1.045, -.66, .16, .19), (0, 1.045, -.48, .245, .275), (0, 1.05, -.24, .235, .25), (0, 1.015, .04, .265, .295), (0, 1.03, .29, .235, .32), (0, 1.09, .47, .195, .30), (0, 1.23, .62, .125, .235), (0, 1.42, .76, .085, .165), (0, 1.58, .88, .068, .115), (0, 1.63, .93, .06, .085)],
  head=[(0, 1.645, .90, .062, .075), (0, 1.60, .985, .083, .125), (0, 1.525, 1.05, .082, .128), (0, 1.43, 1.12, .064, .100), (0, 1.33, 1.19, .050, .074), (0, 1.275, 1.225, .050, .062), (0, 1.245, 1.24, .030, .034)],
  fore=[(.12, 1.10, .40, .08, .18), (.15, .93, .42, .095, .145), (.145, .77, .35, .07, .095), (.138, .62, .36, .050, .058), (.133, .44, .37, .042, .047), (.133, .39, .37, .034, .042), (.133, .27, .365, .025, .031), (.133, .15, .37, .033, .038), (.133, .10, .39, .028, .032), (.133, .06, .405, .040, .046), (.133, .0, .425, .052, .060)],
  hind=[(.11, 1.10, -.46, .10, .20), (.155, .93, -.43, .11, .205), (.165, .78, -.40, .085, .15), (.145, .64, -.52, .055, .078), (.135, .50, -.62, .040, .058), (.133, .44, -.62, .034, .046), (.133, .30, -.60, .028, .034), (.133, .155, -.59, .034, .039), (.133, .10, -.565, .028, .032), (.133, .06, -.55, .040, .046), (.133, 0, -.53, .052, .060)],
  ear=(.050, 1.70, .905, .145, .036, .10), eye=(.076, 1.545, 1.035), nose=(.040, 1.30, 1.225), mouth=1.268, tail=[(0, 1.13, -.72), (0, 1.02, -.82), (0, .75, -.86), (0, .40, -.82)], tailr=(.03, .055, .062, .012), voxel=.0135, mane=(.62, 1.44, .93, 1.70), joints=dict(F=(.93, .415, .145), H=(.98, .80, .48, .15)), tone='horse')
def scaled(src, s, **k):
    a = json.loads(json.dumps(A[src])); f = lambda l: [tuple(c * s for c in q) for q in l]
    for q in ('trunk', 'head', 'fore', 'hind', 'tail'): a[q] = f(a[q])
    a['tailr'] = tuple(c * s for c in a['tailr']); a['ear'] = tuple(c * s for c in a['ear'][:5]) + (a['ear'][5],); a['eye'] = tuple(c * s for c in a['eye']); a['nose'] = tuple(c * s for c in a['nose']); a['mouth'] *= s; a['mane'] = tuple(c * s for c in a['mane']) if a.get('mane') else None; a['voxel'] *= s; a['joints'] = {q: tuple(c * s for c in v) for q, v in a['joints'].items()}; a.update(k); return a
A['donkey'] = dict(trunk=[(0, .84, -.58, .04, .05), (0, .81, -.52, .125, .145), (0, .81, -.38, .19, .215), (0, .81, -.18, .195, .205), (0, .775, .04, .225, .24), (0, .79, .25, .19, .255), (0, .83, .39, .15, .235), (0, .92, .52, .10, .185), (0, 1.04, .64, .070, .135), (0, 1.145, .745, .062, .100), (0, 1.18, .79, .055, .075)],
  head=[(0, 1.19, .755, .062, .075), (0, 1.16, .835, .080, .115), (0, 1.09, .90, .080, .118), (0, 1.00, .955, .064, .095), (0, .905, 1.01, .054, .076), (0, .855, 1.035, .055, .066), (0, .825, 1.045, .032, .036)],
  fore=[(.09, .84, .33, .06, .14), (.115, .72, .345, .072, .115), (.11, .60, .295, .055, .075), (.105, .49, .30, .040, .047), (.102, .355, .31, .035, .039), (.102, .31, .31, .028, .034), (.102, .21, .305, .021, .026), (.102, .12, .31, .027, .031), (.102, .08, .325, .023, .027), (.102, .05, .337, .030, .035), (.102, 0, .35, .038, .045)],
  hind=[(.085, .85, -.36, .08, .155), (.12, .73, -.34, .085, .16), (.125, .62, -.315, .066, .115), (.112, .505, -.41, .044, .062), (.104, .395, -.49, .032, .047), (.102, .35, -.49, .028, .037), (.102, .24, -.475, .023, .028), (.102, .125, -.465, .028, .032), (.102, .08, -.447, .023, .027), (.102, .05, -.435, .030, .035), (.102, 0, -.42, .038, .045)],
  ear=(.048, 1.24, .76, .235, .036, .16), eye=(.074, 1.105, .885), nose=(.040, .875, 1.035), mouth=.845, tail=[(0, .87, -.57), (0, .76, -.63), (0, .56, -.65), (0, .36, -.63)], tailr=(.018, .014, .022, .008), tuft=1, voxel=.0115, mane=(.50, 1.06, .77, 1.245), joints=dict(F=(.73, .335, .115), H=(.77, .63, .38, .12)), tone='donkey')
A['mule'] = scaled('donkey', 1.26, tone='mule'); A['mule']['ear'] = (.062, 1.56, .955, .20, .038, .13)
A['ox'] = dict(trunk=[(0, 1.02, -.92, .05, .07), (0, .98, -.84, .20, .24), (0, .965, -.62, .315, .33), (0, .945, -.34, .33, .33), (0, .905, .02, .365, .36), (0, .93, .32, .32, .385), (0, .96, .54, .265, .375), (0, .98, .72, .185, .30), (0, 1.00, .88, .145, .225), (0, 1.02, 1.02, .125, .165), (0, 1.03, 1.08, .10, .12)],
  head=[(0, 1.065, 1.00, .115, .115), (0, 1.055, 1.10, .125, .145), (0, .995, 1.19, .115, .145), (0, .90, 1.28, .090, .115), (0, .80, 1.355, .078, .088), (0, .745, 1.39, .082, .072), (0, .71, 1.40, .050, .040)],
  fore=[(.14, 1.02, .46, .10, .21), (.195, .82, .47, .11, .17), (.185, .64, .42, .085, .115), (.172, .50, .43, .062, .068), (.165, .36, .435, .055, .058), (.163, .31, .435, .042, .050), (.163, .22, .43, .034, .040), (.163, .125, .435, .044, .048), (.163, .085, .45, .038, .042), (.163, .055, .46, .052, .056), (.163, 0, .475, .066, .072)],
  hind=[(.14, 1.02, -.66, .13, .22), (.21, .82, -.62, .13, .23), (.215, .68, -.56, .10, .17), (.185, .555, -.69, .066, .092), (.172, .43, -.80, .050, .072), (.168, .37, -.80, .044, .055), (.166, .25, -.77, .036, .042), (.166, .135, -.755, .045, .050), (.166, .088, -.735, .038, .042), (.166, .055, -.72, .052, .056), (.166, 0, -.70, .066, .072)],
  ear=(.135, 1.115, 1.03, .16, .048, 1.35), eye=(.118, 1.03, 1.165), nose=(.045, .775, 1.415), mouth=.735, tail=[(0, 1.10, -.90), (0, .96, -1.00), (0, .66, -1.03), (0, .36, -1.00)], tailr=(.030, .017, .015, .008), tuft=1.7, voxel=.0165, mane=None, horns=1, dewlap=1, joints=dict(F=(.84, .345, .12), H=(.92, .69, .41, .13)), tone='ox')
A['camel'] = dict(trunk=[(0, 1.42, -.81, .06, .07), (0, 1.38, -.72, .175, .21), (0, 1.39, -.52, .265, .285), (0, 1.36, -.24, .315, .355), (0, 1.31, .08, .345, .395), (0, 1.33, .38, .305, .385), (0, 1.37, .60, .235, .325), (0, 1.36, .80, .170, .235), (0, 1.33, .98, .135, .185), (0, 1.41, 1.16, .115, .155), (0, 1.60, 1.27, .098, .128), (0, 1.80, 1.31, .080, .100), (0, 1.90, 1.33, .062, .072)],
  head=[(0, 1.935, 1.30, .062, .075), (0, 1.935, 1.39, .080, .100), (0, 1.90, 1.48, .074, .092), (0, 1.855, 1.58, .058, .070), (0, 1.81, 1.68, .054, .062), (0, 1.785, 1.73, .050, .052), (0, 1.77, 1.755, .028, .030)],
  humps=[(0, 1.60, .30, .15, .20, .36), (0, 1.60, -.38, .15, .20, .36)],
  fore=[(.14, 1.42, .47, .10, .19), (.19, 1.20, .47, .115, .165), (.18, 1.00, .42, .095, .115), (.165, .80, .42, .068, .074), (.155, .60, .43, .058, .060), (.153, .53, .43, .044, .050), (.153, .34, .425, .033, .038), (.153, .16, .43, .044, .048), (.153, .10, .45, .040, .045), (.153, .055, .465, .070, .085), (.153, 0, .475, .085, .105)],
  hind=[(.13, 1.42, -.54, .11, .19), (.19, 1.22, -.52, .125, .20), (.19, 1.02, -.48, .105, .155), (.17, .84, -.60, .068, .084), (.155, .64, -.71, .048, .062), (.153, .57, -.71, .042, .050), (.153, .36, -.68, .033, .038), (.153, .17, -.665, .044, .048), (.153, .10, -.645, .040, .045), (.153, .055, -.63, .070, .085), (.153, 0, -.615, .085, .105)],
  ear=(.060, 1.985, 1.33, .075, .030, .5), eye=(.072, 1.915, 1.455), nose=(.030, 1.815, 1.735), mouth=1.78, tail=[(0, 1.42, -.80), (0, 1.26, -.88), (0, 1.04, -.89), (0, .86, -.87)], tailr=(.022, .015, .018, .007), tuft=1.2, voxel=.0175, mane=None, woolly=1, joints=dict(F=(1.18, .57, .16), H=(1.26, 1.04, .62, .17)), tone='camel')
A['pig'] = dict(trunk=[(0, .50, -.50, .03, .04), (0, .47, -.45, .11, .13), (0, .455, -.32, .165, .185), (0, .43, -.10, .185, .205), (0, .42, .12, .18, .205), (0, .435, .30, .155, .185), (0, .455, .42, .125, .155), (0, .46, .52, .105, .125)],
  head=[(0, .475, .46, .10, .125), (0, .455, .56, .095, .115), (0, .40, .66, .070, .080), (0, .345, .745, .050, .055), (0, .315, .795, .046, .048), (0, .305, .815, .044, .045)],
  fore=[(.075, .46, .27, .05, .10), (.095, .34, .27, .052, .075), (.092, .25, .255, .038, .045), (.09, .17, .262, .028, .031), (.09, .10, .26, .023, .026), (.09, .055, .265, .026, .030), (.09, .03, .272, .027, .032), (.09, 0, .28, .026, .034)],
  hind=[(.07, .47, -.33, .06, .11), (.10, .36, -.32, .062, .105), (.10, .27, -.32, .044, .062), (.095, .20, -.38, .030, .038), (.092, .12, -.385, .023, .028), (.092, .06, -.375, .027, .030), (.092, .03, -.368, .027, .032), (.092, 0, -.36, .026, .034)],
  ear=(.075, .545, .54, .15, .052, 1.0), eye=(.070, .475, .62), nose=(.016, .305, .822), mouth=.275, tail=[(0, .55, -.50), (0, .52, -.55), (0, .47, -.55), (0, .44, -.53)], tailr=(.012, .008, .006, .003), voxel=.0095, mane=(.0, .62, .50, .60), bristle=1, joints=dict(F=(.33, .135, .055), H=(.36, .27, .12, .055)), tone='pig')
A['dog'] = dict(trunk=[(0, .50, -.33, .025, .03), (0, .485, -.29, .065, .08), (0, .48, -.20, .085, .10), (0, .475, -.05, .085, .095), (0, .45, .10, .098, .125), (0, .455, .21, .085, .125), (0, .50, .30, .062, .10), (0, .565, .37, .050, .078), (0, .615, .42, .045, .06)],
  head=[(0, .635, .39, .050, .060), (0, .635, .45, .056, .064), (0, .615, .50, .044, .048), (0, .59, .555, .029, .032), (0, .575, .60, .024, .025), (0, .57, .62, .014, .015)],
  fore=[(.05, .47, .19, .032, .075), (.066, .37, .20, .032, .05), (.064, .29, .175, .023, .030), (.062, .20, .185, .017, .019), (.062, .13, .185, .015, .017), (.062, .06, .19, .016, .018), (.062, .03, .20, .019, .026), (.062, 0, .21, .020, .034)],
  hind=[(.045, .47, -.21, .04, .08), (.07, .37, -.20, .042, .075), (.07, .28, -.19, .028, .044), (.064, .215, -.255, .017, .022), (.062, .16, -.295, .014, .019), (.062, .08, -.275, .014, .017), (.062, .03, -.262, .018, .025), (.062, 0, -.25, .019, .033)],
  ear=(.038, .69, .42, .065, .024, .35), eye=(.040, .640, .495), nose=(.0, .578, .628), mouth=.555, tail=[(0, .54, -.32), (0, .63, -.40), (0, .74, -.39), (0, .78, -.32)], tailr=(.020, .024, .026, .008), voxel=.0068, mane=None, joints=dict(F=(.36, .155, .05), H=(.39, .28, .165, .055)), tone='dog')
def rest(a):
    """Joint positions."""
    P = np.zeros((32, 3)); tr, hd = np.array(a['trunk'])[:, :3], np.array(a['head'])[:, :3]; n = len(tr); at = lambda q: tr[int(round(q * (n - 1)))]; P[0] = [0, tr[n // 3][1], 0]; P[1] = at(.28); P[2] = at(.52); P[3] = tr[n - 4 if n > 9 else n - 3] - [0, 0, .06]; P[4] = tr[-2]; P[5] = hd[0]; P[6] = hd[1] - [0, abs(np.array(a['head'])[1][4]) * .5, 0]; e = a['ear']; P[7] = [e[0], e[1] - .02, e[2]]; P[8] = [-e[0], e[1] - .02, e[2]]; t = np.array(a['tail']); P[9:12] = t[:3]
    for L, key in (('F', 'fore'), ('H', 'hind')):
        S = np.array(a[key]); ys = a['joints'][L]; J = [np.array([np.interp(-y, -S[:, 1], S[:, c]) if c != 1 else y for c in range(3)]) for y in ys]
        if L == 'F': J.append(J[-1] * [1, .5, 1] + [0, 0, .01]); J = [J[0], J[1], J[2], J[3]]
        for s, sx in (('L', 1), ('R', -1)):
            for k in range(4): P[BI[f'{L}{s}{k}']] = J[k] * [sx, 1, 1]
    return P
def sculpt(a):
    n = len(a['trunk']); f = lambda i: i / (n - 1); W = []
    for i in range(n):
        t = f(i); d = {}; r = float(np.clip((.42 - t) / .18, 0, 1)); c = float(np.clip((t - .40) / .16, 0, 1)); nk = float(np.clip((t - (.62 if n > 9 else .72)) / .10, 0, 1)); n2 = float(np.clip((t - .84) / .10, 0, 1)); d['rump'] = r * .8; d['body'] = max(.05, 1 - r - c); d['chest'] = c * (1 - nk); d['neck1'] = nk * (1 - n2); d['neck2'] = n2; W.append(d)
    parts = [loft(a['trunk'], bw(*W), 64, 36, 2.15, -.10 if a['tone'] in ('ox', 'pig', 'camel') else -.04)]; hw = [dict(head=.5, neck2=.5)] + [dict(head=1)] * (len(a['head']) - 1); parts.append(loft(a['head'], bw(*hw), 36, 28, 2.4, .12))
    for i, h in enumerate(a.get('humps', [])): x, y, z, rx, rz, h_ = h; top = [(0, y - .14, z, rx * 1.5, rz * 1.45), (0, y + .02, z, rx * 1.05, rz * 1.05), (0, y + .18, z - .01, rx * .72, rz * .72), (0, y + h_ * .8, z - .02, rx * .36, rz * .4), (0, y + h_ * .92, z - .025, .02, .03)]; parts.append(loft(top, bw(*[{('chest' if i == 0 else 'rump'): .5, 'body': .5}] * 5), 20, 24, 2.1, 0, (0, 0, 1)))
    if a.get('dewlap'): parts.append(loft([(0, .62, .52, .05, .10), (0, .66, .66, .035, .11), (0, .76, .80, .028, .10), (0, .86, .94, .025, .06)], bw(dict(chest=1), dict(chest=.7, neck1=.3), dict(neck1=1), dict(neck1=.5, neck2=.5)), 18, 14)); parts.append(loft([(0, 1.22, .14, .05, .05), (0, 1.27, .34, .10, .085), (0, 1.27, .50, .09, .075), (0, 1.20, .66, .05, .05)], bw(*[dict(chest=1)] * 4), 16, 16))
    for key, L in (('fore', 'F'), ('hind', 'H')):
        J = a['joints'][L]; m = len(a[key])
        for S, s in zip(both(a[key]), 'LR'):
            w = []
            for i, q in enumerate(S):
                y = q[1]; k = [f'{L}{s}{j}' for j in range(4)]; top = 'chest' if L == 'F' else 'rump'; h = .035 * J[0]
                if L == 'F': f1, f2 = ss(J[1] + h, J[1] - h, y), ss(J[2] + h, J[2] - h, y); w.append({top: float(1 - ss(J[0] + .22 * J[0], J[0] - .06 * J[0], y)) * .9 + 1e-6, k[0]: float(ss(J[0] + .22 * J[0], J[0] - .06 * J[0], y) * (1 - f1)), k[1]: float(f1 * (1 - f2)), k[2]: float(f2 * .5), k[3]: float(f2 * .5)})
                else: f1, f2, f3 = ss(J[1] + 2 * h, J[1] - 2 * h, y), ss(J[2] + h, J[2] - h, y), ss(J[3] + h, J[3] - h, y); t0 = ss(J[0] + .16 * J[0], J[0] - .10 * J[0], y); w.append({top: float(1 - t0) * .9 + 1e-6, k[0]: float(t0 * (1 - f1)), k[1]: float(f1 * (1 - f2)), k[2]: float(f2 * (1 - f3)), k[3]: float(f3)})
            parts.append(loft(S, bw(*w), 44, 22, 2.2, 0, (0, 0, 1)))
    ref_v = np.concatenate([p[0] for p in parts]); ref_w = np.concatenate([p[2] for p in parts]); v, T = fuse(parts, a['voxel'], 9); d, i = cKDTree(ref_v).query(v, k=16); q = 1 / (d + a['voxel'] * .8) ** 2.2; q /= q.sum(1, keepdims=True); w = (ref_w[i] * q[..., None]).sum(1); w[w < .03] = 0; return v, T, w / w.sum(1, keepdims=True)
def shade(a, v, n, w):
    """Ink and wash: dark points, pale belly, hollows a little deeper. Colour multiplies the hide."""
    k = a['tone']; c = np.ones((len(v), 3)); y, z = v[:, 1], v[:, 2]; H = np.array(a['trunk'])[:, 1].max(); mz = np.array(a['head'])[-3]; nose = 1 - ss(.35, 1.5, np.linalg.norm(v - mz[:3], axis=1) / (np.linalg.norm(np.array(a['head'])[0][:3] - mz[:3]) * .42)); leg = 1 - ss(.18, .52, y / a['joints']['F'][0]); belly = ss(.25, .9, -n[:, 1]) * (1 - leg) * (np.abs(z) < abs(a['trunk'][0][2]))
    mix = lambda t, col: c.__setitem__(slice(None), c * (1 - t[:, None]) + np.array(col) * t[:, None])
    c *= (.90 + .10 * ss(-1, .5, n[:, 1]))[:, None]
    if k in ('donkey', 'mule'): mix(belly * .55, (1.5, 1.45, 1.35)); mix(nose * .75, (1.6, 1.55, 1.45)); mix(leg * .3, (.6, .6, .6)); back = np.exp(-(v[:, 0] / .022) ** 2) * ss(.4, .9, n[:, 1]); mix(back * .6, (.35, .33, .3)); cross = np.exp(-((z - .30 * (1.26 if k == 'mule' else 1)) / .03) ** 2) * ss(.55, 1, y / H) * (z < .5); mix(cross * .5, (.35, .33, .3))
    elif k == 'horse': mix(leg * .7, (.35, .32, .30)); mix(nose * .5, (.5, .46, .44)); blaze = np.exp(-(v[:, 0] / .022) ** 2) * (w[:, BI['head']] > .6) * ss(.1, .5, n[:, 2]) * (y > 1.32); mix(blaze * .7, (1.7, 1.65, 1.5))
    elif k == 'ox': mix(nose * .8, (.75, .66, .62)); mix(belly * .3, (1.3, 1.25, 1.15)); mix(leg * .35, (.6, .56, .5))
    elif k == 'camel': wool = ss(1.62, 1.95, y) * (np.abs(z) < .7); mix(wool * .6, (.55, .5, .45)); th = (z > .8) & (z < 1.35) & (n[:, 2] > .2); mix(th * .4, (.6, .55, .5)); mix(nose * .3, (1.25, 1.2, 1.15))
    elif k == 'pig': mix(nose * .4, (1.5, 1.35, 1.3)); mix(belly * .3, (1.35, 1.3, 1.25))
    elif k == 'dog': mix(belly * .6, (1.45, 1.4, 1.3)); mix(nose * .6, (.4, .36, .34)); mix(leg * .3, (1.3, 1.25, 1.2))
    E = a['eye']; r = a['voxel'] * 1.9; 
    for s in (1, -1): d = np.linalg.norm((v - np.array([E[0] * s, E[1], E[2]])) * [1, 1.15, .85], axis=1); mix((1 - ss(r * 1.3, r * 2.7, d)) * .55, (.35, .3, .28)); N = a['nose']; d = np.linalg.norm(v - np.array([N[0] * s, N[1], N[2]]), axis=1); mix((1 - ss(r * .5, r * 1.25, d)) * .9, (.12, .1, .1))
    d = np.abs(y - a['mouth'] - .12 * (np.array(a['head'])[-2][2] - z)); side = (w[:, BI['head']] + w[:, BI['jaw']] > .7) & (z > np.array(a['head'])[-4][2]) & (n[:, 1] < .75); mix(side * (1 - ss(a['voxel'] * .35, a['voxel'] * 1.0, d)) * .75, (.2, .17, .16)); return np.clip(c / 1.75, 0, 1)
def bits(a):
    """Ears, eyes, horns, mane, tail, hoofs: (grid piece, colour slot, colour)."""
    out = []; e = a['ear']; vx = a['voxel']
    def tube(path, r, bone, slot, col, nu=8, n=9, part=.3, flat=1, axis=(1, .01, 0)):
        L, _ = tube_path(path, n); R = np.interp(np.linspace(0, 1, n), np.linspace(0, 1, len(r)), r); X = ring(L, R, nu, axis)
        if flat != 1: q = X - L[:, None]; d = norm(np.gradient(L, axis=0)); f = norm(np.cross(d, np.array([1., 0, .01]))); X = X + f[:, None] * ((q * f[:, None]).sum(-1) * (flat - 1))[..., None]
        t = np.linspace(0, 1, n); W = np.zeros((n, 32))
        if isinstance(bone, str): W[:, BI[bone]] = 1
        else:
            for k in range(n): x = t[k] * (len(bone) - 1); i = min(int(x), len(bone) - 2); W[k, BI[bone[i]]] += 1 - (x - i); W[k, BI[bone[i + 1]]] += x - i
        out.append((grid_piece(X, np.repeat(W[:, None], nu, 1), slot, None, True, part, kind='skin') | dict(keep=1, thin=(1, .6, .5)), col))
    for s, b in ((1, 'earL'), (-1, 'earR')):
        p = np.array([e[0] * s, e[1] - .02, e[2]]); d = np.array([math.sin(e[5]) * s, math.cos(e[5]) * (1 if e[5] < 1.2 else .6), -.12 if e[5] < 1.2 else 0]); d = d if a['tone'] != 'pig' else np.array([.55 * s, -.25, .8]); l = e[3]; r = e[4]; path = [p, p + d * l * .35, p + d * l * .7, p + d * l]; L, _ = tube_path(path, 8); t = np.linspace(0, 1, 8); wd = np.interp(t, [0, .25, .6, 1], [.55, 1, .8, .04]) * r; out_ = np.array([0, 0, 1.]) if a['tone'] != 'pig' else np.array([0, 1., .3]); sd = norm(np.cross(norm(d), out_)); fc = norm(np.cross(sd, norm(d))); X = []
        for k in range(8): X.append(np.stack([L[k] + sd * (math.cos(q) * wd[k]) + fc * ((math.sin(q) * .32 - (.42 * (1 - abs(math.cos(q))) if math.sin(q) > 0 else 0)) * wd[k]) for q in 2 * math.pi * np.arange(12) / 12]))
        X = np.array(X); W = np.zeros((8, 12, 32)); W[..., BI[b]] = 1; inner = [np.sin(2 * math.pi * i / 12) > .2 for i in range(12)]; out.append((grid_piece(X, W, 0, None, True, .31 + s * .02, kind='skin') | dict(keep=1, thin=(1, .6, .5)), (.72, .70, .66)))
        E = np.array([a['eye'][0] * s, a['eye'][1], a['eye'][2]]); r = vx * (1.55 if a['tone'] != 'pig' else 1.1); q = lump(E + [-s * r * .25, 0, 0], (r * .62, r * .80, r * 1.08), 255, .77, 'skin', 10, 7); W = np.zeros_like(q['W']); W[..., BI['head']] = 1; q['W'] = W; out.append((q, (.10, .075, .06))); g = lump(E + [s * r * .36, r * .30, r * .18], (r * .15, r * .16, r * .16), 255, .78, 'skin', 6, 4); g['W'] = np.broadcast_to(W[:1, :1], g['W'].shape).copy(); g['keep'] = 0; out.append((g, (.9, .86, .76)))
        # Upper lid, one stroke.
        tube([E + [s * r * .2, r * .45, -r * 1.3], E + [s * r * .42, r * .86, -r * .3], E + [s * r * .38, r * .72, r * .7], E + [s * r * .15, r * .1, r * 1.35]], (vx * .10, vx * .24, vx * .2, vx * .06), 'head', 255, (.13, .10, .08), 5, 7, .8)
        if a.get('horns'): h = np.array([.085 * s, 1.165, 1.045]); tube([h, h + [.10 * s, .035, -.01], h + [.20 * s, .115, .03], h + [.215 * s, .235, .075], h + [.17 * s, .33, .085]], (.036, .034, .026, .016, .003), 'head', 255, (.24, .20, .15), 10, 12, .5)
        for key, L in (('fore', 'F'), ('hind', 'H')):
            S = a[key]; q0, q1 = S[-2], S[-1]; X = []; hf = a['tone'] not in ('dog', 'camel')
            if hf:
                for f, y in ((1.05, q0[1] + .006), (1.10, q0[1] * .55), (1.04, .012), (1.0, .001), (.2, .001)): c = np.array([q0[0] * s, 0, lerp(q0[2], q1[2], 1 - y / q0[1])]); r0 = lerp(q0[3], q1[3], 1 - y / q0[1]) * f; r1 = lerp(q0[4], q1[4], 1 - y / q0[1]) * f; an = -2 * math.pi * np.arange(14) / 14; notch = 1 - (.16 * np.exp(-((np.arange(14) - 3.5) / 1.0) ** 2) if a['tone'] in ('ox', 'pig') else 0); X.append(np.stack([c[0] + np.cos(an) * r0, np.full(14, y), c[2] - np.sin(an) * r1 * notch], 1))
                W = np.zeros((5, 14, 32)); W[..., BI[f"{L}{'L' if s > 0 else 'R'}3"]] = 1; out.append((grid_piece(np.array(X), W, 255, None, True, .66, kind='skin') | dict(keep=1, thin=(1, .6, .5)), (.13, .105, .085)))
    t = a['tail']; r = a['tailr']
    if a.get('tuft'): tube(t, r, ['rump', 'tail1', 'tail2', 'tail3'], 0, (.62, .60, .56), 7, 12, .4); q = np.array(t[-1]); g = a['tuft']; tube([q + [0, .07 * g, -.005], q, q - [0, .08 * g, 0], q - [0, .17 * g, -.01]], (r[2] * .9, .030 * g ** .5, .024 * g ** .5, .003), 'tail3', 6, (.75, .72, .7), 8, 8, .42)
    elif a['tone'] == 'horse': tube(t, r, ['rump', 'tail1', 'tail2', 'tail3'], 6, (.8, .76, .72), 10, 16, .4)
    else: tube(t, r, ['rump', 'tail1', 'tail2', 'tail3'], 0, (.62, .60, .56), 7, 12, .4)
    if a.get('woolly'):
        # Winter wool, as painted: a beard from the jaw down the whole bend of the neck, a mop between the ears, tufts on the humps and long hair on the forearms.
        T_ = cKDTree(MESH['v']); rnd = np.random.default_rng(7)
        def locks(root, fall, part, col, pinch=.8, puff=.03, out_=None, rows=(0, .3, .65, 1)):
            root = np.array(root, float); fall = np.array(fall, float); m = len(root); o = norm(root - root.mean(0)) if out_ is None else np.array(out_, float); jag = np.where(np.arange(m) % 2, 1., .74) * rnd.uniform(.72, 1.12, m); X = []
            for t in rows: q = root + fall * (jag * t)[:, None] + o * (puff * math.sin(math.pi * min(1, .12 + t * .8))); q[:, 0] = root[:, 0] * (1 - t * t * (1 - pinch)) + (q[:, 0] - root[:, 0]); X.append(q)
            W = MESH['w'][T_.query(root)[1]]; W = (W + np.roll(W, 1, 0) + np.roll(W, -1, 0)) / 3; out.append((grid_piece(np.array(X), np.repeat(W[None], len(rows), 0), 0, None, False, part, kind='hair') | dict(keep=1, thin=(1, .75, .5)), col))
        S, _ = spline(a['trunk'], 90); d = norm(np.gradient(S[:, :3], axis=0)); f = np.cross(d, [1., 0, 0]); f *= np.sign(f[:, 2:] - f[:, 1:2]); i0 = int(np.argmin(np.abs(S[:, 2] - .66))); L = 12
        for j in range(L):
            u = j / (L - 1); i = int(round(i0 + (len(S) - 4 - i0) * (1 - (1 - u) ** 1.25))); wide = np.interp(u, [0, .3, .8, 1], [1.02, 1.42, 1.62, 1.5]); ph = np.linspace(-wide, wide, 25) + rnd.uniform(-.03, .03, 25); root = S[i, :3] + np.stack([np.sin(ph) * S[i, 3] * .98, 0 * ph, 0 * ph], 1) + f[i] * (np.cos(ph) * S[i, 4] * .97)[:, None]; long = np.interp(u, [0, .25, .5, .8, 1], [.20, .34, .34, .24, .15]); locks(root, np.stack([0 * ph, -long * (.30 + .70 * np.cos(ph / wide * 1.45)), .10 * long * np.cos(ph)], 1), .1, (.43 - .06 * u + .012 * (j % 3), .39 - .055 * u + .011 * (j % 3), .34 - .05 * u + .01 * (j % 3)), .66, .022, np.stack([np.sin(ph), 0 * ph, 0 * ph], 1) + f[i] * np.cos(ph)[:, None])
        def mop(c, r, h, end, part, n=23, lean=0.):
            t = 2 * math.pi * np.arange(n) / (n - 1); D = np.stack([np.sin(t), 0 * t, np.cos(t)], 1); c = np.array(c, float); jag = np.where(np.arange(n) % 2, 1.3, .8) * rnd.uniform(.8, 1.2, n); jag[-1] = jag[0]; X = np.stack([c + [0, h, lean] + D * .004, c + [0, h * .86, lean] + D * r * .5, c + [0, h * .4, 0] + D * r * .95, c + D * (r * .9 * (.6 + .4 * jag))[:, None] + np.outer(jag, [0, end, 0])]); W = np.repeat(np.repeat(MESH['w'][T_.query(c)[1]][None, None], 4, 0), n, 1); out.append((grid_piece(X, W, 0, None, False, part, kind='hair') | dict(keep=1, thin=(1, .75, .5)), (.38, .34, .29)))
        q = np.array(a['head'])[0]; mop((0, q[1] + q[4] * .60, q[2] + .035), .082, .075, -.055, .1); mop((0, q[1] + q[4] * .80, q[2] + .040), .074, .060, .050, .1, 19, .01); mop((0, q[1] + q[4] * .98, q[2] + .045), .046, .040, .062, .1, 13, .01)
        for hx, hy, hz, rx, rz, h_ in a['humps']: mop((0, hy + h_ * .60, hz - .015), .105, .135, -.05, .1, 21); mop((0, hy + h_ * .84, hz - .02), .05, .05, .03, .1, 13)
        for s in (1, -1):
            for y, long in ((1.10, .30), (.99, .27)):
                q = [float(np.interp(-y, [-k[1] for k in a['fore']], [k[c] for k in a['fore']])) for c in (0, 2, 3, 4)]; t = 2 * math.pi * np.arange(21) / 20; locks(np.stack([q[0] * s + np.sin(t) * q[2] * .98, np.full(21, y), q[1] + np.cos(t) * q[3] * .98], 1), np.stack([0 * t, np.full(21, -long), 0 * t], 1), .1, (.45, .41, .36), 1., .014)
    m = a.get('mane')
    if m:
        # Crest line of the neck, hair standing or falling to one side.
        z0, y0, z1, y1 = m; S, _ = spline(a['trunk'], 60); d = norm(np.gradient(S[:, :3], axis=0)); up = norm(np.cross(d, [1, 0, 0])); up *= np.sign(up[:, 1:2] + 1e-9); top = S[:, :3] + up * S[:, 4:5]; k = (S[:, 2] > z0 - .10) & (S[:, 2] < z1 + .05); C = top[k]; U = up[k]; n = 26; L = np.stack([np.interp(np.linspace(0, 1, n), np.linspace(0, 1, len(C)), C[:, j]) for j in range(3)], 1); Uu = norm(np.stack([np.interp(np.linspace(0, 1, n), np.linspace(0, 1, len(U)), U[:, j]) for j in range(3)], 1)); stiff = a['tone'] != 'horse'; h = np.interp(np.linspace(0, 1, n), [0, .15, .85, 1], [.01, .055, .06, .035]) * (1 if stiff else 3.5) * (.55 if a.get('bristle') else 1); jag = 1 + .28 * np.where(np.arange(n) % 2, 1, -1); X = []
        for f, o in ((-.25, .016), (.5, .013), (1., .002), (1., -.002), (.5, -.013), (-.25, -.016)):
            rise = h * f * (jag if f == 1 else 1); side = np.array([1., 0, 0])
            if stiff or f < 0: X.append(L + Uu * rise[:, None] + side * o)
            else: X.append(L + Uu * (rise * (.42 if f == 1 else .5))[:, None] + side * (o + math.copysign(.075, o) * f) - np.array([0, 1., 0]) * (rise * (.95 if f == 1 else .1))[:, None])   # parted, falling to both sides
        X = np.array(X).transpose(1, 0, 2); T_ = cKDTree(MESH['v']); dd, ii = T_.query(X.reshape(-1, 3)); W = MESH['w'][ii].reshape(n, 6, 32); W = np.repeat(W.mean(1, keepdims=True), 6, 1); out.append((grid_piece(X, W, 6, None, False, .45, kind='hair') | dict(keep=1, thin=(1, 1, .5)), (.8, .76, .72)))
        if a['tone'] in ('horse', 'donkey', 'mule'): q = np.array(a['head'])[0]; k_ = a['voxel'] / .0135; tube([(0, q[1] + q[4] * .9, q[2] - .01), (.004, q[1] + q[4] * .95, q[2] + .05 * k_), (.012, q[1] + q[4] * .2, q[2] + .115 * k_), (.012, q[1] - q[4] * .5, q[2] + .15 * k_)], (.022 * k_, .03 * k_, .02 * k_, .003), 'head', 6, (.8, .76, .72), 7, 8, .46)
    return out
MESH = {}
# ---- Movement.
def qx(a): c, s = math.cos(a), math.sin(a); return np.array([[1, 0, 0], [0, c, -s], [0, s, c]])
def qy(a): c, s = math.cos(a), math.sin(a); return np.array([[c, 0, s], [0, 1, 0], [-s, 0, c]])
def ang(v): return math.atan2(v[2], -v[1])   # how far ahead a downward bone points
def ik(S, T, a, b, pole):
    d = T - S; l = min(np.linalg.norm(d), (a + b) * .9995); l = max(l, abs(a - b) + .01); u = d / (np.linalg.norm(d) + 1e-9); c = (a * a + l * l - b * b) / (2 * a * l); h = a * math.sqrt(max(0, 1 - c * c)); p = np.array([0, 0, pole]) - u * (u[2] * pole); p = p / (np.linalg.norm(p) + 1e-9); return S + u * c * a + p * h, S + u * l
def row(P, Q, X): M = np.zeros((32, 3, 4)); M[:, :, :3] = Q; M[:, :, 3] = X - np.einsum('nij,nj->ni', Q, P); return M
def frame(a, P, t, mode):
    """mode: walk, stand, brace (refusing to go on)."""
    H = P[BI['FL0']][1]; Q = np.tile(np.eye(3), (32, 1, 1)); X = P.copy(); w = mode == 'walk'; tau = 2 * math.pi; bob = (.012 * math.cos(2 * tau * t) if w else .004 * math.sin(tau * t)) * H; pitch = .012 * math.sin(2 * tau * t + 1) if w else (.10 if mode == 'brace' else 0); sway = .02 * math.sin(tau * t) if w else 0
    base = qy(sway) @ qx(-pitch); O = np.array([0, P[0][1], 0]); shift = np.array([.008 * H * math.sin(tau * t) if w else 0, bob - H * (.02 if w else .006) - (.03 * H if mode == 'brace' else 0), -.10 * H if mode == 'brace' else 0]); place = lambda p, R=base: O + R @ (p - O) + shift
    for i in (0, 1, 2): Q[i] = base; X[i] = place(P[i])
    def child(c, p, R): X[c] = X[p] + Q[p] @ (P[c] - P[p]); Q[c] = Q[p] @ R
    nod = .06 * math.sin(2 * tau * t + 2) if w else .04 * math.sin(tau * t); low = dict(brace=-.30, graze=1.0).get(mode, 0); child(3, 2, qy(-sway * 1.5) @ qx(nod * .5 + low * .5)); child(4, 3, qx(nod * .4 + low * .4)); child(5, 4, qx(-nod * .6 - low * .45 + (-.35 if mode == 'brace' else 0)) @ qy(.10 * math.sin(tau * t) if mode == 'stand' else 0)); child(6, 5, qx(.10 * max(0, math.sin(tau * t * 3)) if mode == 'stand' else (.25 if mode == 'brace' else 0)))
    fl = .22 * max(0, math.sin(tau * t * 2)) ** 3; child(7, 5, qx(-.6 if mode == 'brace' else -fl)); child(8, 5, qx(-.6 if mode == 'brace' else .5 * fl)); sw = math.sin(tau * t * (1 if w else 2)); child(9, 1, qy(.12 * sw)); child(10, 9, qy(.22 * sw)); child(11, 10, qy(.30 * sw))
    A_ = .30 * H if a['tone'] != 'pig' else .24 * H
    def step(u):
        u %= 1
        if u < .64: k = u / .64; return A_ * (1 - 2 * k), max(0, (k - .8) / .2) ** 2 * .05 * H, max(0, (k - .75) / .25) * .5
        k = (u - .64) / .36; s_ = k * k * (3 - 2 * k); return A_ * (2 * s_ - 1), math.sin(k * math.pi) * .13 * H + .05 * H * (1 - k) ** 2, .5 * (1 - k) ** 2 + .8 * math.sin(k * math.pi)
    for s, ph in (('L', 0), ('R', .5)):
        F = [BI[f'F{s}{i}'] for i in range(4)]; dz, dy, fx = step(t + ph + .25) if w else (0, 0, 0)
        if mode == 'brace': dz = .16 * H
        X[F[0]] = place(P[F[0]]) + np.array([0, 0, dz * .10]); fet = P[F[2]] + np.array([0, dy, dz]); kn, fe = ik(X[F[0]], fet, np.linalg.norm(P[F[1]] - P[F[0]]), np.linalg.norm(P[F[2]] - P[F[1]]), 1); X[F[1]] = kn; X[F[2]] = fe; r0 = ang((P[F[1]] - P[F[0]])); Q[F[0]] = qx(-(ang(kn - X[F[0]]) - r0)); Q[F[1]] = qx(-(ang(fe - kn) - ang(P[F[2]] - P[F[1]]))); Q[F[2]] = qx(fx); X[F[3]] = fe + Q[F[2]] @ (P[F[3]] - P[F[2]]); Q[F[3]] = qx(fx)
        B = [BI[f'H{s}{i}'] for i in range(4)]; dz, dy, fx = step(t + ph) if w else (0, 0, 0)
        if mode == 'brace': dz = .12 * H
        X[B[0]] = place(P[B[0]]); fet = P[B[3]] + np.array([0, dy, dz]); tilt = -dz / H * .55 + fx * .55; ck = fet + qx(tilt) @ (P[B[2]] - P[B[3]]); st, hk = ik(X[B[0]], ck, np.linalg.norm(P[B[1]] - P[B[0]]), np.linalg.norm(P[B[2]] - P[B[1]]), 1); X[B[1]] = st; X[B[2]] = hk; Q[B[0]] = qx(-(ang(st - X[B[0]]) - ang(P[B[1]] - P[B[0]]))); Q[B[1]] = qx(-(ang(hk - st) - ang(P[B[2]] - P[B[1]]))); Q[B[2]] = qx(-(ang(fet - hk) - ang(P[B[3]] - P[B[2]]))); X[B[3]] = hk + Q[B[2]] @ (P[B[3]] - P[B[2]]); Q[B[3]] = qx(fx * .8)
    return row(P, Q, X)
def clip(a, P, mode, n): return base64.b64encode(np.stack([np.round(np.clip(frame(a, P, i / n, mode), -3.99, 3.99) * 8192) for i in range(n)]).astype('<i2').tobytes()).decode()
def make(name):
    a = A[name]; v, T, w = sculpt(a); MESH.update(v=v, w=w); n = vn(v, T); c = shade(a, v, n, w); levels = []; B = bits(a)
    for l, cnt in enumerate((5200, 1100, 190)):
        V, F, _ = decimate(v, T, cnt); d, i = cKDTree(v).query(V, k=4); q = 1 / (d + 1e-4) ** 2; q /= q.sum(1, keepdims=True); L = [(V, norm((n[i] * q[..., None]).sum(1)), (w[i] * q[..., None]).sum(1), np.stack([V[:, 2], V[:, 1]], 1), F, 0, 14, .1, (c[i] * q[..., None]).sum(1))]
        for p, col in B:
            r = lod(p, l)
            if r is None: continue
            L.append((r[0], r[1], r[2], r[3], r[4], p['tint'], KINDS.get(p['kind'], 14), p['part'], np.array(col)))
        levels.append(L)
    return a, levels
if __name__ == '__main__':
    P = Pack(); info = {}; args = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []; view.clear() if False else None; shots = []
    for name in A:
        a, L = make(name); P.add('beast-' + name, L); J = rest(a); leg = a['joints']['F'][0]
        info[name] = dict(rig=dict(p=np.round(J, 4).ravel().tolist(), tips={}, floor=0, k=1), saddle=round(float(np.array(a['trunk'])[4][1] + np.array(a['trunk'])[4][4]), 3), clips={'walk': dict(n=14, rate=0, gait=round(1.366 / (.30 * leg * 2 / .64), 3), rows=clip(a, J, 'walk', 14)), 'stand': dict(n=8, rate=.22, gait=1, rows=clip(a, J, 'stand', 8)), **({'brace': dict(n=6, rate=.5, gait=1, rows=clip(a, J, 'brace', 6))} if name in ('horse', 'mule', 'donkey') else {})}); print(name, [sum(len(q[4]) for q in l) for l in L], info[name]['saddle'])
    P.write(OUT + 'beasts.bin', dict(beasts=info))
