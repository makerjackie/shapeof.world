"""Heads placed on the shared necks; hats, hair and beards shaped round the skulls."""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from outfits import *
import heads
MEN = ['m1', 'm2', 'm3', 'm4', 'm5', 'm6', 'm7', 'old1', 'old2', 'monk', 'hu']; LADIES = ['w1', 'w2', 'w3']; KIDS = ['k1', 'k2']; RIG = {**{h: 'man' for h in MEN}, **{h: 'woman' for h in LADIES}, **{h: 'child' for h in KIDS}}
def head(i):
    def make():
        h = [q for q in heads.HEADS if q['id'] == i][0]; H = heads.build(h); d = body(RIG[i]).P[3] - H['P'][3]; J = H['J']; E = heads.eyeballs(H)
        return dict(v=H['v'] + d, t=H['t'], w=H['w'], n=H['n'], uv=H['uv'], img=H['img'], sc=H['sc'], eyes=[(q + d, f, uv) for q, f, uv in E], lip=J['oris05____head'] + d, low=J['oris01____head'] + d, chin=J['jaw____tail'] + d, eye=(J['eye.L____head'] + J['eye.R____head']) / 2 + d, skin=h['skin'], gray=h.get('gray', 0), nose=J['special03____tail'] + d, P=H['P'] + d)
    return memo('head2-' + i, make)
class Skull:
    def __init__(s, ids):
        s.H = [head(i) for i in ids]; s.e = float(np.mean([h['eye'][1] for h in s.H])); s.top = float(max(h['v'][:, 1].max() for h in s.H)); s.k = float(np.mean([h['sc'] for h in s.H])); z = np.concatenate([h['v'][h['v'][:, 1] > s.e] for h in s.H]); s.C = np.array([0, s.e + .035 * s.k, (z[:, 2].max() + z[:, 2].min()) / 2]); s.pts = [h['v'][(h['v'][:, 1] > h['eye'][1] - .01) & (np.abs(h['v'][:, 0]) < .078 * s.k)] for h in s.H]
    def r(s, D): return np.max([reach(p, s.C, D.reshape(-1, 3), .15).reshape(D.shape[:-1]) for p in s.pts], 0)
    def dome(s, low, off, nu=36, nv=12, top=math.pi / 2, slot=HAIR, kind='hair', part=.3, lean=0., uv=1., lod=None):
        """A shell from the line `low(th)` (elevation) up to the crown. off(th, elevation) metres."""
        th = math.pi - 2 * math.pi * np.arange(nu) / nu; a = np.array([low(t) for t in th]); X = np.zeros((nv, nu, 3))
        for j in range(nv): t = j / (nv - 1); e = a + (top - a) * t ** .92; D = np.stack([np.sin(th) * np.cos(e), np.sin(e), np.cos(th) * np.cos(e)], 1); X[j] = s.C + D * (s.r(D) + np.array([off(q, w) for q, w in zip(th, e)]) * s.k)[:, None]
        X = X[::-1]; return grid_piece(X, np.broadcast_to(one(head=1), (nv, nu, 32)).copy(), slot, None, True, part, kind=kind) | dict(keep=1, thin=(1, .45, .22))
def bump(D0, size, sharp=2.):
    d = norm(np.array(D0, float)); return lambda th, e: math.exp(-(math.acos(max(-1, min(1, math.sin(th) * math.cos(e) * d[0] + math.sin(e) * d[1] + math.cos(th) * math.cos(e) * d[2]))) / size) ** sharp)
deg = math.radians
def line(front, side, back):  # hairline in degrees of elevation
    return lambda t: deg(np.interp(abs(t), [0, .7, 1.35, 1.75, 2.3, math.pi], [front, lerp(front, side, .25), side, lerp(side, back, .3), lerp(side, back, .8), back]))
def lump(c, r, slot, part, kind='hair', nu=12, nv=7, bone='head', tilt=None, close=.02):
    c = np.array(c, float); r = np.broadcast_to(np.array(r, float), (3,)); a = 2 * math.pi * np.arange(nu) / nu; e = np.linspace(1.5, -1.5, nv); X = np.stack([np.stack([np.sin(-a) * r[0] * math.cos(q), np.full(nu, r[1] * math.sin(q)), np.cos(a) * r[2] * math.cos(q)], 1) for q in e])
    if tilt is not None: cx, sx = math.cos(tilt[0]), math.sin(tilt[0]); cz, sz = math.cos(tilt[1]), math.sin(tilt[1]); X = X @ np.array([[1, 0, 0], [0, cx, -sx], [0, sx, cx]]).T @ np.array([[cz, -sz, 0], [sz, cz, 0], [0, 0, 1]]).T
    return grid_piece(X + c, np.broadcast_to(one(**{bone: 1}), (nv, nu, 32)).copy(), slot, None, True, part, kind=kind) | dict(keep=1, thin=(1, .55, .35))
def rod(path, r, slot, part, kind='cloth', nu=6, bone='head', flat=1., shade=1., n=None, keep=0):
    L, _ = tube_path(path, n or max(3, len(path) * 2)); R = np.interp(np.linspace(0, 1, len(L)), np.linspace(0, 1, len(r)), r) if hasattr(r, '__len__') else np.full(len(L), r); X = ring(L, R, nu, (1, .01, 0) if flat != 1 else (0, -1, .01))
    if flat != 1: X = L[:, None] + (X - L[:, None]) * [1, flat, flat]
    return grid_piece(X, np.broadcast_to(one(**({bone: 1} if isinstance(bone, str) else bone)), (*X.shape[:2], 32)).copy(), slot, None, True, part, kind=kind, shade=shade) | dict(keep=keep, thin=(1, .6, .5))
def ribbon(path, w0, w1, slot, part, bone='tail', face=(0, 0, 1), first='head', kind='cloth'):
    L, _ = tube_path(path, 9); t = np.linspace(0, 1, 9); d = norm(np.gradient(L, axis=0)); a = norm(np.cross(np.array(face, float), d)); f = np.cross(d, a); Y = np.stack([L + a * (s * (w0 + (w1 - w0) * t))[:, None] + f * (.003 * (1 - abs(s) * 2)) for s in (-.5, 0, .5)], 1); W = one(**{first: 1})[None] * (1 - ss(0, .35, t))[:, None] + one(**{bone: 1})[None] * ss(0, .35, t)[:, None]; return grid_piece(Y, np.repeat(W[:, None], 3, 1), slot, None, False, part, kind=kind)
def turned(prof, slot, part, C, kind='mat', nu=30, bone='head', sq=None, uvs=1., shade=1., turn=0., open_=None):
    """Rings: height, radius x, radius z, shift z. `sq` squares them off."""
    a = math.pi - 2 * math.pi * np.arange(nu) / nu + turn; X = []
    for q in prof:
        y, rx, rz, dz = (*q, 0, 0)[:4] if len(q) > 2 else (q[0], q[1], q[1], 0); c, s_ = np.cos(a), np.sin(a); m = 1 if not sq else (np.abs(c) ** sq + np.abs(s_) ** sq) ** (-1 / sq); X.append(np.stack([s_ * rx * m, np.full(nu, y), c * rz * m + dz], 1))
    X = np.array(X) @ np.array([[math.cos(turn), 0, math.sin(turn)], [0, 1, 0], [-math.sin(turn), 0, math.cos(turn)]]) + np.array([0, 0, 0]) if turn else np.array(X); p = grid_piece(X + C, np.broadcast_to(one(**{bone: 1}), (len(prof), nu, 32)).copy(), slot, None, True, part, kind=kind, shade=shade) | dict(keep=1, thin=(1, .5, .35), uvs=uvs); return p
def men():
    S = Skull([h for h in MEN if h != 'monk']); C, k, top = S.C, S.k, S.top; out = {}; base = line(17, 14, -14); back = bump((0, .8, -.62), .50); hi = S.top - C[1]
    crease = lambda t, e: .0022 * math.sin(t * 9 + e * 6) + .0016 * math.sin(t * 17 - e * 9)
    # Worker's head cloth: a wrap with a knot behind, the bun pushing up under it.
    out['cloth'] = [S.dome(base, lambda t, e: .009 + .030 * back(t, e) + crease(t, e) * (1.4 if e < 1.2 else .4), slot=HAT, kind='cloth'), S.dome(lambda t: base(t), lambda t, e: .0135 + crease(t, e), nv=5, top=deg(34), slot=HAT, kind='cloth', part=.38) | dict(keep=0)]
    z = C[2] - .098 * k; y = C[1] - .010 * k; out['cloth'] += [lump((0, y, z), (.020, .015, .013), HAT, .52, 'cloth', 8, 5), ribbon([(.008, y, z - .005), (.030, y - .012, z - .022), (.045, y - .062, z - .018)], .020, .030, HAT, .6, face=(0, .2, -1)), ribbon([(-.008, y, z - .005), (-.026, y - .02, z - .02), (-.030, y - .08, z - .012)], .020, .028, HAT, .66, face=(0, .2, -1))]
    # Soft futou: low front, a two-lobed crest behind, ribbons that hang.
    crest = lambda t, e: .062 * (bump((.30, .80, -.42), .34)(t, e) + bump((-.30, .80, -.42), .34)(t, e)) - .012 * bump((0, .9, -.45), .16)(t, e)
    def futou(h=1.): return [S.dome(line(19, 15, -8), lambda t, e: .008 + h * crest(t, e) + .008 * bump((0, .75, .62), .4)(t, e) + .4 * crease(t, e), nu=44, nv=16, slot=HAT, kind='gauze'), S.dome(line(19, 15, -8), lambda t, e: .0115, nv=3, top=deg(27), nu=30, slot=HAT, kind='gauze', part=.36) | dict(keep=0)]
    z = C[2] - .100 * k; y = C[1] + .004 * k; out['futou'] = futou() + [ribbon([(s * .014, y, z), (s * .055, y + .004, z - .030), (s * .085, y - .060, z - .034), (s * .092, y - .150, z - .020)], .020, .036, HAT, .6 + .05 * s, face=(0, .1, -1), kind='gauze') for s in (1, -1)] + [ribbon([(s * .004, top + .010, C[2] + .050), (s * .022, top + .020, C[2] + .066), (s * .034, top + .006, C[2] + .078)], .010, .012, HAT, .7, bone='head', face=(0, 1, .3), kind='gauze') for s in (1, -1)]
    out['wings'] = futou(1.15) + [ribbon([(s * .02, y + .01, z), (s * .12, y + .012, z - .012), (s * .24, y + .016, z - .012), (s * .34, y + .010, z - .006)], .026, .020, HAT, .6, bone='head', face=(0, .06, -1), kind='gauze') for s in (1, -1)]
    # A scholar's tall square cap, an outer wall folded up round it.
    y0 = C[1] + .018 * k; f = lambda hgt, r, d=0: (hgt, r * .92 * k, r * 1.10 * k, d); out['tall'] = [turned([f(.175, .012, -.012), f(.176, .070, -.012), f(.168, .083, -.012), f(.08, .088, -.004), f(-.004, .092, 0)], HAT, .3, [0, y0, C[2] + .004], 'gauze', 28, sq=5.5), turned([f(.112, .097, -.004), f(.05, .099, 0), f(-.006, .098, 0)], HAT, .43, [0, y0, C[2] + .004], 'gauze', 28, sq=5.5), rod([(0, y0 + .112, C[2] + .117 * k), (0, y0 + .05, C[2] + .1155 * k), (0, y0 - .004, C[2] + .114 * k)], .0026, HAT, .5, 'gauze', 4, shade=.6), S.dome(line(24, 20, -26), lambda t, e: .004, top=deg(40), nv=4)] + [ribbon([(s * .012, y0, z), (s * .02, y0 - .05, z - .014), (s * .026, y0 - .16, z)], .016, .02, HAT, .62, face=(0, .1, -1), kind='gauze') for s in (1, -1)]
    # Bare head, hair drawn up to a knot.
    hair = lambda t, e: .006 + .0012 * math.sin(t * 23); knot = np.array([0, top + .022, C[2] - .020]); out['knot'] = [S.dome(line(27, 22, -30), hair), lump(knot, (.026, .028, .026), HAIR, .45), rod([knot + [.024 * math.cos(a), -.018, .024 * math.sin(a)] for a in np.linspace(0, 6.283, 9)], .0055, SASH, .52, nu=5), rod([knot + [-.046, .004, .01], knot + [.046, .010, -.006]], .0026, HAT, .57, nu=5)]
    out['bald'] = [S.dome(line(24, 26, -30), lambda t, e: .005 - .012 * bump((0, .96, .28), .55)(t, e), slot=HAIR, top=deg(62), nv=6), lump((0, C[1] + .045, C[2] - .100 * k), (.020, .022, .016), HAIR, .45, nu=9, nv=5), rod([(-.034, C[1] + .045, C[2] - .10 * k), (.034, C[1] + .049, C[2] - .10 * k)], .0025, HAT, .57, nu=5)]
    # Taoist: the knot under a small lotus crown with a pin.
    out['taoist'] = [S.dome(line(27, 22, -30), hair), turned([(.052, .004), (.050, .016), (.038, .026), (.016, .031), (0, .026)], HAT, .5, knot - [0, .020, 0], 'gauze', 12), rod([knot + [-.062, .002, 0], knot + [.062, .008, 0]], .0030, SASH, .57, nu=5)]
    # Broad hats of split bamboo and of straw, worn over the head cloth.
    y0 = C[1] + .048 * k; und = lambda pr, sh=.45, sl=HAT: turned([(h - .004, r) for h, r in pr][::-1], sl, .36, [0, y0, C[2]], 'mat', 30, shade=sh); cone = [(.150, .004), (.128, .040), (.082, .118), (.034, .212), (.006, .286)]; out['bamboo'] = [turned(cone, HAT, .3, [0, y0, C[2]], 'mat', 32), und(cone[2:]), turned([(.157, .003), (.152, .014), (.140, .018)], HAT, .42, [0, y0, C[2]], 'mat', 8, shade=.7), rod([(.29 * math.cos(a), y0 + .006, C[2] + .29 * math.sin(a)) for a in np.linspace(0, 6.283, 30)], .004, HAT, .45, 'mat', 4, shade=.7, n=30)] + out['cloth'][:1]
    dome = [(.105, .004), (.102, .040), (.082, .074), (.046, .094), (.006, .102), (-.004, .118), (-.012, .165), (-.022, .215)]; out['straw'] = [turned(dome, HAT, .3, [0, y0, C[2]], 'mat', 32), und(dome[4:], .5), turned([(.026, .1035), (.004, .1055)], SASH, .5, [0, y0, C[2]], 'cloth', 24)] + [S.dome(line(27, 22, -30), hair)]
    # The black travelling hat with cloth falling behind.
    y0 = C[1] + .044 * k; wide = [(.100, .004), (.097, .046), (.078, .080), (.030, .098), (.004, .104), (-.002, .130), (-.006, .19), (-.010, .245)]; veil = []
    for j, (h_, r_) in enumerate(zip(np.linspace(-.010, -.30, 8), (.238, .232, .220, .208, .200, .196, .194, .194))): a = np.linspace(1.15, 2 * math.pi - 1.15, 26); q = r_ + .007 * j / 7 * np.sin(a * 11 + j * .2); veil.append(np.stack([np.sin(a) * q * .86, np.full(26, y0 + h_), C[2] + np.cos(a) * q * (.80 if j > 1 else .95) - .004 * j], 1))
    vw = np.stack([one(head=1) * (1 - t) + one(head=.5, chest=.5) * t for t in np.linspace(0, 1, 8)]); out['travel'] = [turned(wide, HAT, .3, [0, y0, C[2]], 'gauze', 32), turned([(h - .004, r) for h, r in wide[4:]][::-1], HAT, .36, [0, y0, C[2]], 'gauze', 30, shade=.6), grid_piece(np.array(veil), np.repeat(vw[:, None], 26, 1), HAT, None, False, .47, kind='gauze') | dict(keep=1, thin=(1, .5, .35)), S.dome(line(27, 22, -30), hair, nv=6)]
    # Pointed felt hat of the camel men.
    y0 = C[1] + .030 * k; out['felt'] = [turned([(.215, .004, .004, -.05), (.20, .018, .018, -.046), (.150, .046, .05, -.026), (.085, .080, .094, -.006), (.03, .094, .112, 0), (0, .098, .116, 0)], HAT, .3, [0, y0, C[2] + .002], 'cloth', 26), turned([(.040, .108, .127), (.018, .110, .128), (-.004, .103, .120), (-.002, .096, .114)], SASH, .42, [0, y0, C[2] + .002], 'cloth', 26), S.dome(line(27, 22, -30), hair, nv=5)]
    return out, S
def ladies():
    S = Skull(LADIES); C, k, top = S.C, S.k, S.top; hair = lambda t, e: .010 + .014 * math.exp(-((abs(t) - 1.25) / .42) ** 2 - ((e - .25) / .35) ** 2) + .001 * math.sin(t * 25); hl = line(30, 14, -30); out = {}
    b = np.array([0, top + .030, C[2] - .012]); out['high'] = [S.dome(hl, hair, nu=40), lump(b, (.040, .046, .034), HAIR, .42, tilt=(.30, 0), nu=16, nv=9), lump(b + [0, -.034, -.002], (.034, .012, .032), SASH, .5, 'cloth', 12, 5), lump(b + [.036, .010, .002], (.022, .034, .020), HAIR, .46), lump(b + [-.036, .010, .002], (.022, .034, .020), HAIR, .49), rod([b + [-.075, -.012, .012], b + [.075, -.004, .010]], .0026, HAT, .57, nu=5), lump(b + [.024, -.028, .032], (.010, .010, .006), SASH, .61, 'cloth', 7, 5), rod([(math.sin(a) * .034, top - .006 + math.cos(a) * .012, C[2] + .058 + .006 * math.cos(a)) for a in np.linspace(-1.3, 1.3, 7)], .005, HAT, .63, nu=5)]
    c = np.array([0, C[1] + .035, C[2] - .108 * k]); out['low'] = [S.dome(hl, hair, nu=36), lump(c, (.040, .036, .028), HAIR, .42, nu=14, nv=8), rod([c + [-.052, .012, 0], c + [.052, .020, 0]], .0026, HAT, .57, nu=5), S.dome(lambda t: deg(np.interp(abs(t), [0, 1.35, math.pi], [44, 40, 4])), lambda t, e: .0155 + .002 * math.sin(t * 14), top=deg(58), nv=3, slot=SASH, kind='cloth', part=.35)]
    out['scarf'] = [S.dome(line(36, 8, -34), lambda t, e: .016 + .022 * bump((0, .75, -.66), .5)(t, e) + .0022 * math.sin(t * 9 + e * 6), slot=SASH, kind='cloth'), S.dome(hl, hair, nv=4, top=deg(44)), lump((0, C[1] - .010, C[2] - .10 * k), (.022, .016, .014), SASH, .52, 'cloth', 8, 5), ribbon([(0, C[1] - .012, C[2] - .11 * k), (.02, C[1] - .04, C[2] - .13 * k), (.022, C[1] - .10, C[2] - .12 * k)], .024, .034, SASH, .6, face=(0, .1, -1))]
    # 帷帽: thin silk gathered under the brim, open at the face, falling in folds onto the shoulders.
    y0 = C[1] + .046 * k; V = []; n = 56
    for j in range(10):
        t = j / 9; o = .98 + .30 * ss(0, .8, t); u = np.linspace(0, 1, n); a = o + (2 * math.pi - 2 * o) * u; side, rear = np.abs(np.sin(a)), np.clip(-np.cos(a), 0, 1); r_ = .150 - .012 * math.sin(math.pi * min(1, t * 1.5)) + ss(.55, 1, t) * (.052 * side + .020 * rear); f = np.sin(u * 2 * math.pi * 11 + .9 * np.sin(u * 9) + .5 * t); q = r_ + (.0025 + .0125 * t) * f * (.7 + .3 * np.sin(u * 23))
        V.append(np.stack([np.sin(a) * q * .95, y0 - .008 - .285 * t - .02 * t * rear + .010 * t * side + .003 * t * f, C[2] + np.cos(a) * q * .95 - .012 * t], 1))
    hat = [(.094, .004), (.091, .045), (.076, .078), (.030, .093), (.010, .101), (.002, .130), (-.010, .164)]; vw = np.stack([one(head=1) * (1 - t) + one(head=.35, chest=.65) * t for t in np.linspace(0, 1, 10) ** 1.3]); out['veil'] = [turned(hat, HAT, .3, [0, y0, C[2]], 'mat', 30), turned([(h - .004, r) for h, r in hat[4:]][::-1], HAT, .36, [0, y0, C[2]], 'mat', 26, shade=.55), grid_piece(np.array(V), np.repeat(vw[:, None], n, 1), TRIM, None, False, .47, kind='veil') | dict(keep=1, thin=(1, .5, .3), uvs=1), S.dome(hl, hair, nv=6)]
    return out, S
def kids():
    S = Skull(KIDS); C, k, top = S.C, S.k, S.top; out = {}
    def cap(D, size, th=.004): d = norm(np.array(D, float)); up = norm(np.cross(d, [1, 0, .01])); sd = np.cross(up, d); X = []; [X.append(np.array([(lambda q: S.C + q * (S.r(q[None])[0] + th * (1 - (a / size) ** 4)))(norm(d * math.cos(a) + (sd * math.cos(b) + up * math.sin(b)) * math.sin(a))) for b in np.arange(14) / 14 * 2 * math.pi])) for a in np.linspace(.03, size, 5)]; return np.array(X), S.C + d * (S.r(d[None])[0])
    def tuft(D, size, l=.05, r=.012, out_=(0, 1, 0), tie=1):
        X, c = cap(D, size); p = [grid_piece(X, np.broadcast_to(one(head=1), (*X.shape[:2], 32)).copy(), HAIR, None, True, .4 + size, kind='hair') | dict(keep=1, thin=(1, .6, .5))]; o = norm(np.array(out_, float)); q = c + o * .008; p.append(rod([q, q + o * l * .35 + [0, .004, 0], q + o * l * .75 + [0, .002, 0], q + o * l + [0, -.010, 0]], [r * .55, r, r * .8, .001], HAIR, .5 + size, 'hair', 7, keep=1))
        if tie: p.append(rod([q + (np.cos(a) * norm(np.cross(o, [0, .3, 1])) + np.sin(a) * norm(np.cross(o, np.cross(o, [0, .3, 1])))) * r * .75 for a in np.linspace(0, 6.283, 8)], .0045, SASH, .56 + size, nu=5))
        return p
    out['tuft'] = tuft((0, .80, .60), .40, .045, .013, (0, .9, .35)); out['tufts'] = tuft((.62, .74, .20), .36, .05, .013, (.7, .7, .1)) + tuft((-.62, .74, .20), .36, .05, .013, (-.7, .7, .1))
    hair = lambda t, e: .010 + .001 * math.sin(t * 25); hl = lambda t: deg(np.interp(abs(t), [0, .55, .8, 1.3, 1.8, math.pi], [30, 28, 10, -2, -36, -40])); y = top + .008; out['buns'] = [S.dome(hl, hair, nu=36)] + [q for s in (1, -1) for q in (lump((s * .056 * k, y, C[2] - .008), (.029, .029, .027), HAIR, .45 + s * .04, nu=11), rod([(s * .050 * k + .021 * math.cos(a), y - .016, C[2] - .008 + .021 * math.sin(a)) for a in np.linspace(0, 6.283, 8)], .005, SASH, .55 + s * .05, nu=5), ribbon([(s * .064 * k, y - .018, C[2]), (s * .088 * k, y - .034, C[2] + .008), (s * .092 * k, y - .075, C[2] + .01)], .010, .014, SASH, .62 + s * .04, face=(s, 0, .4)))]
    return out, S
def beards(S):
    H = head('m1'); L, D, E = H['lip'], H['low'], H['chin']; tree = cKDTree(H['v']); on = lambda x, y, out=.002: (lambda q: H['v'][q].mean(0) * [0, 0, 1] + [x, y, out])(np.argsort(np.hypot(H['v'][:, 0] - x, H['v'][:, 1] - y) + (H['v'][:, 2] < E[2] - .06) * 9)[:3]); jw = 'jaw'; mix = dict(head=.6, jaw=.4); y0 = L[1] + .006
    def mous(l=1., droop=.5, fat=1.): return [rod([on(s * .003, y0, .001), on(s * .014, y0 + .001, .003), on(s * .026, y0 - .004 - .004 * droop, .003), on(s * .036 * l ** .3, y0 - .012 - .016 * droop * l, .002) + [s * .003, -.004 * l, .004]], [.0032 * fat, .0046 * fat, .0036 * fat, .0006], HAIR, .4 + s * .05, 'hair', 6, bone=mix) for s in (1, -1)]
    c = on(0, E[1] + .012, 0.); tuft = lambda p, l, r, dz=.012, part=.5: rod([np.array(p) + [0, .010, -.010], np.array(p) + [0, -.004, .002], np.array(p) + [0, -l * .45, dz], np.array(p) + [0, -l, dz * .5]], [r * .8, r, r * .72, .0008], HAIR, part, 'hair', 8, bone=jw, n=9)
    out = dict(moustache=mous(1.2, .7), goatee=mous(1., .4, .9) + [tuft(c, .060, .0125), tuft([0, D[1] - .010, on(0, D[1] - .010)[2]], .02, .006, .002, .55)], long=mous(1.5, 1., 1.1) + [tuft(c, .140, .0165, .020), tuft(c + [.0085, .003, -.002], .122, .0125, .018, .51), tuft(c + [-.0085, .003, -.002], .130, .0125, .019, .49), tuft([0, D[1] - .010, on(0, D[1] - .010)[2]], .03, .007, .002, .50)] + [tuft(on(s * .049, E[1] + .046, -.007), .075, .0042, .005, .6 + s * .04) for s in (1, -1)])
    # A full short beard: hair standing out from ear to ear along the jaw, its lower edge broken into points.
    n = 34; t = np.linspace(-1, 1, n); xs = np.sign(t) * np.interp(np.abs(t), [0, .3, .6, .85, 1], [0, .026, .048, .061, .066]); ys = np.interp(np.abs(t), [0, .3, .6, .85, 1], [E[1] + .008, E[1] + .012, E[1] + .030, E[1] + .056, E[1] + .086]); far = np.array([on(x, y, 0.) for x, y in zip(xs, ys)]); 
    for _ in range(3): far[1:-1] = (far[:-2] + 2 * far[1:-1] + far[2:]) / 4
    o = norm(np.stack([xs * 1.1, np.full(n, -.030), far[:, 2] - H['P'][4][2] + .01], 1)); up = np.array([0, 1, 0]); ln = np.interp(np.abs(t), [0, .3, .7, 1], [.046, .036, .022, .010]) * (1 + .35 * np.where(np.arange(n) % 2, 1, -1) * .8); r0 = far + up * np.interp(np.abs(t), [0, .3, 1], [.012, .020, .012])[:, None] + o * .001; Y = np.stack([r0, far + o * .006, far + o * (ln * .5)[:, None] + [0, 0, 0] - up * (ln * .35)[:, None], far + o * (ln * .62)[:, None] - up * (ln * .95)[:, None], far - up * (ln * .2)[:, None] - o * .012], 0); out['full'] = mous(1.1, .8, 1.35) + [grid_piece(Y, np.broadcast_to(one(jaw=1), (*Y.shape[:2], 32)).copy(), HAIR, None, False, .5, kind='hair') | dict(keep=1, thin=(1, .6, .3)), tuft([0, D[1] - .010, on(0, D[1] - .010)[2]], .025, .009, .002, .58)]
    return out
if __name__ == '__main__':
    A = sys.argv[sys.argv.index('--') + 1:]
    if A[0] == 'heads': [head(i) for i in A[1:]]; print('heads', A[1:])
    else:
        import view; from lod import lod, bpy; view.clear(); m, S = men(); w, _ = ladies(); k, _ = kids(); b = beards(S); pickle.dump(dict(m=m, w=w, k=k, b=b), open(ROOT + 'cache/hats.pkl', 'wb')); TINT = [(.82, .6, .42), (.62, .56, .43), (.75, .68, .52), (.34, .33, .3), (.55, .33, .22), (.16, .15, .14), (.12, .10, .09), (.3, .25, .2)]
        show = [('m1', m['cloth'], b['moustache']), ('m2', m['futou'], b['goatee']), ('m3', m['wings'], b['goatee']), ('m6', m['tall'], b['long']), ('m4', m['knot'], b['full']), ('old1', m['bald'], b['long']), ('old2', m['taoist'], b['long']), ('m7', m['bamboo'], b['moustache']), ('m1', m['straw'], b['goatee']), ('m2', m['travel'], []), ('hu', m['felt'], b['full']), ('w1', w['high'], []), ('w2', w['low'], []), ('w3', w['scarf'], []), ('w1', w['veil'], []), ('k1', k['tuft'], []), ('k2', k['tufts'], []), ('k2', k['buns'], [])]
        for i, (h, hat, bd) in enumerate(show):
            H = head(h); im = view.image(f'{h}{i}', H['img']); y = H['eye'][1]; off = H['chin'] - head('m1')['chin']; hc = np.array([.62, .58, .52]) * H['gray'] + np.array(TINT[6]) * (1 - H['gray'])
            for q, a in enumerate((0, .8, 2.6)):
                at = ((i % 6) * 1.35 + q * .45, 0, -(i // 6) * .62); view.mesh('h', H['v'] - [0, y, 0], H['t'], H['uv'], im, at=at, turn=a); [view.mesh('e', v - [0, y, 0], f, uv, im, at=at, turn=a) for v, f, uv in H['eyes']]
                for g, d in ((hat, 0), (bd, off)):
                    for p in g: v, nn, W, uv, T = lod(p, 0); c = hc if p['tint'] == 6 else TINT[p['tint']] if not (p['kind'] == 'mat' and p['tint'] == 5) else (.7, .55, .3); view.mesh('p', v - [0, y, 0] + d, T, color=tuple(np.array(c) * p.get('shade', 1)), at=at, turn=a)
        view.shoot(ROOT + 'hats.jpg', (3.8, -.60), 8.1, (1900, 480))
