"""Builds the phone and everything inside it. An invented phone: ordinary sizes, nobody's product.
Blender -b --factory-startup -P phone.py -- <folder> [look]     writes the parts and layout.json; with `look` also a test picture"""
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import *
args = sys.argv[sys.argv.index('--') + 1:]; OUT = args[0]; os.makedirs(OUT, exist_ok=True)
W, H, R = 7.2, 15., 1.16
RX = lambda a: Matrix.Rotation(math.radians(a), 4, 'X')
RY = lambda a: Matrix.Rotation(math.radians(a), 4, 'Y')
RZ = lambda a: Matrix.Rotation(math.radians(a), 4, 'Z')
RECT = {'board': (0, 0, 1300, 820), 'battery': (1312, 0, 724, 810), 'boardback': (0, 832, 975, 615), 'sub': (0, 1460, 400, 500), 'plate': (1312, 820, 336, 725), 'oled': (1660, 820, 336, 725), 'flex': (990, 832, 310, 610)}
LAB = []; shelf = [412, 1560, 0]
def label(name, w, h, kind, px=160):
    w, h = round(w * px), round(h * px)
    if shelf[0] + w > 2030: shelf[0] = 412; shelf[1] += shelf[2] + 6; shelf[2] = 0
    r = (shelf[0], shelf[1], w, h); shelf[0] += w + 6; shelf[2] = max(shelf[2], h); RECT[name] = r; LAB.append({'name': name, 'kind': kind}); return name

# ---------- 1 cover glass
plate('glass', rr(W - .12, H - .12, R - .06, 14), .33, .405, 'gloss', .028, res=2, flat=True)
plate('border', rr(W - .15, H - .15, R - .075, 14), .3275, .3295, 'gloss', 0, [rr(W - .50, H - .50, R - .25, 14)], flat=True)
plate('border', ring(.27, 40, 0, 6.83), .3275, .3295, 'gloss', 0, [ring(.19, 40, 0, 6.83)], flat=True)
# ---------- 2 the sheet that feels fingers, 3 the picture
plate('touch', rr(6.74, 14.54, .95, 14), .318, .322, 'gloss', 0, flat=True)
plate('screen', rr(6.70, 14.50, .93, 14), .305, .3052, 'gloss', 0, flat=True)
plate('oled', rr(6.74, 14.54, .95, 12), .262, .304, 'black', .006, paint={'rect': 'oled', 'face': -1, 'box': (-3.37, -7.27, 3.37, 7.27)}, flat=True)
ribbon('oled', curve([(0.1, -7.2, .27), (0.1, -7.24, .235), (0.1, -7.1, .205), (0.1, -6.2, .20), (0.1, -5.6, .19)], 6), (1, 0, 0), 3.4, .014, 'poly', 'flex')
box('oled', (0.1, -6.55, .182), (1.9, .16, .035), 'epoxy', .008)
box('oled', (0.1, -5.62, .172), (.9, .2, .03), 'black', .006); box('oled', (0.1, -5.62, .155), (.72, .08, .012), 'gold', .003)
for i in range(14): box('oled', (-1.4 + i * .23, -6.05, .185), (.1, .05, .03), 'cap', .003)

# ---------- 4 the metal frame
cuts = [(3.6, 5.2, .06, 0), (-3.6, 5.2, .06, 0), (3.6, -5.6, .06, 0), (-3.6, -5.6, .06, 0), (2.0, 7.5, .06, 0), (-2.0, -7.5, .06, 0)]
sweep('frame', W, H, R, [(.0, .24), (.018, .29), (.06, .325), (.13, .33), (.15, .325), (.155, .25), (.24, .24), (.24, .19), (.17, .18), (.16, -.24), (.15, -.325), (.13, -.33), (.06, -.325), (.018, -.29), (.0, -.24)], 'frame', 16, cuts=cuts)
win = [rr(.9, .5, .12, 4, 2.2, 3.5), rr(1.4, .34, .12, 4, .1, -5.55), rr(.5, .9, .12, 4, -2.55, 2.1), rr(4.0, 1.1, .5, 6, 0, 5.86), ring(.24, 24, 0, 6.83), rr(.9, .28, .1, 4, -1.7, -4.4)]
plate('frame', rr(W - .44, H - .44, R - .22, 14), .185, .235, 'plate', .008, win, paint={'rect': 'plate', 'face': 1, 'box': (-3.37, -7.27, 3.37, 7.27)}, flat=True)
for x, y in ((-2.88, 6.62), (2.88, 6.62), (-3.04, 3.16), (3.04, 3.16), (-2.95, -4.45), (3.0, -4.45), (-2.95, -6.6), (3.0, -6.6), (.9, -4.45)): lathe('frame', (x, y, .0), [(.14, .185), (.14, -.04), (.125, -.055), (.08, -.055), (.07, -.045), (.07, .1)], 'machined', 24)
for x0, y0, w_, h_ in ((0, -.72, 6.35, 7.1),): plate('frame', rr(w_, h_, .25, 6, x0, y0), .2352, .243, 'machined', .003, [rr(w_ - .16, h_ - .16, .18, 6, x0, y0)], flat=True)
for i in range(6): box('frame', (0, -3.4 + i * 1.08, .2385), (5.9, .035, .007), 'machined', .002)
for x0, y0, w_, h_ in ((-2.95, 5.0, .10, 1.6), (2.95, 5.0, .10, 1.6), (0, 7.08, 3.4, .10), (-1.9, -6.95, 1.6, .10), (1.9, -6.95, 1.6, .10)): box('frame', (x0, y0, .25), (w_, h_, .03), 'rubber', .006)
for y, h in ((2.7, 1.05), (.9, 2.1)):
    box('frame', (3.602, y, 0), (.03, h + .06, .24), 'black', .01); box('frame', (3.62, y, 0), (.06, h, .19), 'frame', .026, 3)
lathe('frame', (0, -7.49, 0), [(0, 0), (.0, 0)], 'black', 3) if False else None
box('frame', (0, -7.497, 0), (.92, .02, .30), 'black', .009)
for i in range(6):
    for g in (-1, 1): lathe('frame', (g * (1.05 + i * .2), -7.5005, 0), [(.062, 0), (.058, .004), (0, .0045)], 'black', 16, RX(90))
for x, y, s in ((-1.0, 7.5005, -90), (1.0, 7.5005, -90)): lathe('frame', (x, y, 0), [(.04, 0), (.036, .004), (0, .0045)], 'black', 14, RX(s))
for x in (-.72, .72): lathe('frame', (x, -7.4995, 0), [(.075, 0), (.075, .012), (.06, .02), (.035, .02), (.03, .008), (0, .008)], 'steel', 20, RX(90))

# ---------- 5 battery
BX, BY = 0, -.72; bw, bh = 6.2, 6.95
box('battery', (BX, BY, -.03), (bw, bh, .42), 'pouch', .07, 4, paint={'rect': 'battery', 'face': 1, 'box': (BX - bw / 2, BY - bh / 2, BX + bw / 2, BY + bh / 2)}, crease=50)
box('battery', (BX, BY + bh / 2 + .05, -.03), (bw - .5, .16, .30), 'poly', .03, 2)
box('battery', (BX - .2, BY + bh / 2 + .07, .125), (3.0, .13, .02), 'pcb', .004); [box('battery', (BX - 1.5 + i * .3, BY + bh / 2 + .07, .145), (.12, .07, .03), ('epoxy', 'cap', 'cap2')[i % 3], .004) for i in range(9)]
ribbon('battery', curve([(-2.35, 2.8, .13), (-2.35, 2.92, .165), (-2.35, 3.02, .17), (-2.35, 3.10, .165)], 5), (1, 0, 0), .8, .014, 'poly', 'flex'); box('battery', (-2.35, 3.10, .185), (.82, .2, .035), 'black', .008)
ribbon('battery', curve([(2.2, -4.05, .19), (2.2, -4.35, .195), (2.2, -4.5, .16), (2.2, -4.62, .12)], 5), (1, 0, 0), .5, .008, 'white')

# ---------- 6 main board, 7 what is soldered on it
outline = [(-3.25, 2.95), (3.25, 2.95), (3.25, 6.45), (2.75, 7.05), (2.52, 7.05), (2.52, 5.02), (2.4, 4.9), (-2.4, 4.9), (-2.52, 5.02), (-2.52, 7.05), (-2.75, 7.05), (-3.25, 6.45)]
SPOTS = [(-2.88, 6.62), (2.88, 6.62), (-3.04, 3.16), (3.04, 3.16)]; holes = [ring(.09, 16, x, y) for x, y in SPOTS]
plate('board', outline, 0, .075, 'pcb', .004, holes, paint={'rect': 'board', 'face': 1, 'box': (-3.25, 2.95, 3.25, 7.05)}, flat=True)
o = PARTS['board'][-1]; o2 = o.copy(); o2.data = o.data.copy(); S.collection.objects.link(o2); o2.data.transform(Matrix.Translation((0, 0, -.0004))); o2['paint'] = json.dumps({'rect': 'boardback', 'face': -1, 'box': (-3.25, 2.95, 3.25, 7.05)})
bm = bmesh.new(); bm.from_mesh(o.data); bmesh.ops.delete(bm, geom=[f for f in bm.faces if f.normal.z < -.9], context='FACES'); bm.to_mesh(o.data); bm.free()
bm = bmesh.new(); bm.from_mesh(o2.data); bmesh.ops.delete(bm, geom=[f for f in bm.faces if f.normal.z > -.9], context='FACES'); bm.to_mesh(o2.data); bm.free(); PARTS['board'].append(o2)
ID = [0]; BOX = []; TOP = .075; pads = []; BITS = []; KINDS = ['cap', 'cap2', 'res', 'tant', 'choke', 'solder', 'gold', 'black', 'can', 'epoxy']
def dot(x, y, z, w, h, t, mat, id):
    """A plain little block; the page builds these itself from eight numbers."""
    box('bits', (x, y, z), (w, h, t), mat, 0, id=id); BITS.append((x, y, z, w, h, t, KINDS.index(mat), id))
def nid(): ID[0] += 1; return ID[0]
def taken(x, y, w, h, m=.02): return any(abs(x - a) < (w + c) / 2 + m and abs(y - b) < (h + d) / 2 + m for a, b, c, d in BOX)
def inside(x, y, w, h, m=.05):
    for sx in (-1, 1):
        for sy in (-1, 1):
            px, py = x + sx * (w / 2 + m), y + sy * (h / 2 + m)
            if not (-3.25 < px < 3.25 and 2.95 < py < 7.05) or (abs(px) < 2.54 and py > 4.88) or (py > 6.45 and 3.25 - abs(px) - (py - 6.45) * .83 < .06): return False
    return True
def chip(x, y, w, h, t, name, kind='epoxy', side=1, ido=None, part='chips'):
    BOX.append((x, y, w, h)) if side > 0 else BACK.append((x, y, w, h)); i = ido or nid(); base = TOP if side > 0 else 0; r = label(name, w, h, kind); pads.append((x, y, w, h, kind, side))
    f = lambda z: base + z * side
    if kind == 'bga':
        box(part, (x, y, f(.013)), (w - .02, h - .02, .018), 'edge', .002, id=i); box(part, (x, y, f(.02 + t / 2)), (w - .05, h - .05, t), 'epoxy', .012, 2, id=i, paint={'rect': r, 'face': side, 'box': (x - w / 2, y - h / 2, x + w / 2, y + h / 2)})
        for a in range(int(w / .09)):
            for s in (-1, 1): dot(x - w / 2 + .06 + a * .09, y + s * (h / 2 - .02), f(.008), .036, .036, .016, 'solder', i)
    elif kind == 'can': box(part, (x, y, f(t / 2)), (w, h, t), 'can', .022, 2, id=i, paint={'rect': r, 'face': side, 'box': (x - w / 2, y - h / 2, x + w / 2, y + h / 2)})
    elif kind == 'conn':
        dot(x, y, f(.03), w, h, .06, 'black', i); dot(x, y, f(.062), w - .1, h * .36, .02, 'epoxy', i); n = int((w - .16) / .05)
        for a in range(n):
            for s in (-1, 1): dot(x - (n - 1) * .025 + a * .05, y + s * h * .31, f(.055), .026, .055, .02, 'gold', i)
        for s in (-1, 1): dot(x + s * (w / 2 - .02), y, f(.04), .05, h * .8, .055, 'can', i)
    else:
        box(part, (x, y, f(.005 + t / 2)), (w - .04, h - .04, t), 'epoxy', .01, 1, id=i, paint={'rect': r, 'face': side, 'box': (x - w / 2, y - h / 2, x + w / 2, y + h / 2)}); n = max(3, int(w / .085))
        for a in range(n):
            for s in (-1, 1): dot(x - (n - 1) * .0425 + a * .085, y + s * (h / 2 - .018), f(.008), .045, .045, .016, 'solder', i)
    return i
BACK = []
chip(-.55, 4.05, 1.42, 1.42, .10, 'soc', 'bga'); chip(.95, 4.05, 1.2, 1.0, .09, 'flash', 'bga'); chip(-1.92, 4.12, .86, .86, .07, 'modem', 'bga'); chip(2.14, 4.12, .74, .74, .06, 'pmic', 'bga')
chip(2.86, 4.05, .44, .50, .06, 'pmic2', 'qfn'); chip(-2.88, 4.05, .42, .46, .06, 'audio', 'qfn'); chip(-2.88, 5.12, .52, .60, .07, 'rf1', 'can'); chip(-2.88, 5.86, .50, .42, .06, 'pa1', 'qfn'); chip(2.88, 5.86, .50, .42, .06, 'pa2', 'qfn'); chip(2.88, 5.1, .54, .62, .08, 'wifi', 'can'); chip(1.92, 3.46, .42, .36, .05, 'charge', 'qfn'); chip(-1.95, 3.44, .42, .36, .05, 'nfc', 'qfn')
for x, y, w, h, n in ((.55, 3.10, .9, .22, 'c1'), (1.65, 3.10, .9, .22, 'c2'), (-.5, 3.10, .8, .22, 'c3'), (-1.42, 3.10, .7, .2, 'c4'), (-2.35, 3.10, .8, .22, 'c5')): chip(x, y, w, h, .06, n, 'conn')
for x, y in SPOTS: BOX.append((x, y, .26, .26))
SIZES = {'0201': (.066, .034, .034), '0402': (.105, .055, .05), '0603': (.165, .085, .08), 'tant': (.21, .13, .10), 'choke': (.24, .20, .10)}
def passive(x, y, kind, turn, side=1, part='chips'):
    w, h, t = SIZES[kind]; ww, hh = (h, w) if turn else (w, h); used = BOX if side > 0 else BACK
    if any(abs(x - a) < (ww + c) / 2 + .018 and abs(y - b) < (hh + d) / 2 + .018 for a, b, c, d in used) or not inside(x, y, ww, hh): return False
    used.append((x, y, ww, hh)); i = nid(); base = TOP if side > 0 else 0; z = base + side * (t / 2 + .003); rot = RZ(90) if turn else None; pads.append((x, y, ww, hh, 'r' if turn else 'c', side)); d = (0, 1) if turn else (1, 0); ob = side
    if kind == 'choke': dot(x, y, z, ww, hh, t, 'choke', i); return True
    body = 'tant' if kind == 'tant' else random.choice(('cap', 'cap', 'cap', 'cap2', 'res')); e = w * .24; q = (w - e * 1.2, h * .96); dot(x, y, z, *(q[::-1] if turn else q), t * .96, body, i)
    for s in (-1, 1): dot(x + d[0] * s * (w - e) / 2, y + d[1] * s * (w - e) / 2, z, *((h, e) if turn else (e, h)), t, 'solder', i)
    return True
def rows(side, chips_, tries):
    for x, y, w, h in chips_:
        for s, turn in ((1, 0), (-1, 0), (1, 1), (-1, 1)):
            for lane in range(2):
                kind = random.choice(('0201', '0402', '0402')); a, b, _ = SIZES[kind]; step = b + .035; off = .055 + a / 2 + lane * (a + .035); L = (w if not turn else h); n = int(L / step)
                for i in range(n):
                    q = -L / 2 + step * (i + .5)
                    passive(x + q if not turn else x + s * (w / 2 + off), y + s * (h / 2 + off) if not turn else y + q, kind, 1 if not turn else 0, side) if random.random() < .86 else None
    for _ in range(tries):
        kind = random.choices(('0201', '0402', '0603', 'tant', 'choke'), (5, 6, 3, .55, 1.6))[0]; x, y, turn = random.uniform(-3.2, 3.2), random.uniform(3, 7), random.random() < .5
        x, y = round(x / .06) * .06, round(y / .06) * .06; a, b, _ = SIZES[kind]
        if passive(x, y, kind, turn, side):
            for k in range(1, random.choice((2, 4, 6))): passive(x + (k * (b + .03) if turn else 0), y + (0 if turn else k * (b + .03)), kind, turn, side)
big = list(BOX[:12]); rows(1, big, 700)
chip(-1.7, 4.0, 1.25, 1.0, .08, 'ram', 'bga', -1); chip(1.9, 4.1, .9, .7, .07, 'gps', 'can', -1); chip(.6, 4.0, .8, .8, .06, 'sense', 'qfn', -1); chip(-.35, 4.1, .6, .7, .07, 'rf2', 'can', -1); chip(2.85, 5.2, .5, .5, .06, 'sec', 'qfn', -1)
for x, y in SPOTS: BACK.append((x, y, .26, .26))
rows(-1, list(BACK[:5]), 260)
print('soldered', ID[0])
# the lid over the hot chips
sx0, sx1, sy0, sy1 = -2.42, 1.62, 3.29, 4.82
plate('shield', rr(sx1 - sx0, sy1 - sy0, .08, 4, (sx0 + sx1) / 2, (sy0 + sy1) / 2), .235, .255, 'can', .008, [ring(.035, 10, sx0 + .2 + i * .19, sy0 + .16) for i in range(20)] + [ring(.035, 10, sx0 + .2 + i * .19, sy1 - .16) for i in range(20)])
for c, s in ((((sx0 + sx1) / 2, sy0 + .01, .165), (sx1 - sx0 - .14, .02, .15)), (((sx0 + sx1) / 2, sy1 - .01, .165), (sx1 - sx0 - .14, .02, .15)), ((sx0 + .01, (sy0 + sy1) / 2, .165), (.02, sy1 - sy0 - .14, .15)), ((sx1 - .01, (sy0 + sy1) / 2, .165), (.02, sy1 - sy0 - .14, .15))): box('shield', c, s, 'can', .004)
plate('shield', rr(3.2, .95, .06, 4, -.4, 4.05), .2555, .262, 'graphite', .002)

# ---------- 8 cameras; their glass looks out of the back
CX, CY = 0, 5.95
def lens(x, y, r, z0=.14, z1=-.44):
    box('camera', (x, y, .02), (r * 2 + .34, r * 2 + .34, .28), 'black', .05, 3); box('camera', (x, y, .165), (r * 2 + .2, r * 2 + .2, .03), 'polyd', .01)
    for s in (-1, 1):
        box('camera', (x + s * (r + .125), y, .0), (.06, r * 1.4, .19), 'magnet', .01); box('camera', (x, y + s * (r + .125), .0), (r * 1.4, .06, .19), 'magnet', .01)
    lathe('camera', (x, y, 0), [(r + .09, -.1), (r + .09, -.2), (r + .06, -.23), (r + .02, -.235), (r + .02, -.38), (r - .01, -.41), (r * .84, -.41), (r * .80, -.395), (r * .62, -.30), (r * .56, -.30)], 'black', 56); lathe('camera', (x, y, 0), [(r + .024, -.30), (r + .034, -.31), (r + .034, -.335), (r + .024, -.345)], 'backring', 56)
    for k in range(4): lathe('camera', (x, y, 0), [(r * (.80 - .05 * k), -.392 + .024 * k), (r * (.76 - .05 * k), -.386 + .024 * k)], 'gloss', 56)
    lathe('lens', (x, y, 0), [(0, -.345), (r * .3, -.342), (r * .5, -.332), (r * .66, -.314), (r * .70, -.30)], 'coat', 48, crease=80); lathe('lens', (x, y, 0), [(0, -.28), (r * .24, -.284), (r * .26, -.27), (0, -.262)], 'lens', 32, crease=80)
L2 = [(-1.42, .56), (1.42, .56)]
for x, r in L2: lens(CX + x, CY, r)
plate('camera', rr(4.75, 1.72, .3, 6, CX, CY), .145, .175, 'can', .008, [ring(.34, 24, CX + x, CY) for x, r in L2])
box('camera', (CX, CY + .02, .0), (.62, .9, .22), 'polyd', .02); [box('camera', (CX - .2 + i * .13, CY - .52, .1), (.09, .05, .05), ('cap', 'cap2', 'res')[i % 3], .004) for i in range(4)]
for q in (1.65, .55): ribbon('camera', curve([(q * .8, 5.2, .16), (q * .85, 5.0, .20), (q, 4.6, .275), (q, 3.6, .275), (q, 3.3, .20), (q, 3.1, .165)], 6), (1, 0, 0), .62, .014, 'poly', 'flex'); box('camera', (q, 3.10, .18), (.86, .2, .035), 'black', .008)
lathe('camera', (CX, CY + .12, 0), [(.21, -.1), (.21, -.30), (.19, -.32), (.16, -.32), (.15, -.30), (0, -.30)], 'white', 32); box('camera', (CX, CY + .12, -.31), (.16, .16, .02), 'flash', .01)

# ---------- 9 motor: a heavy block that shakes
MX, MY = 2.22, -5.75; mw_, mh = 1.75, .92
def tray(part, x, y, w, h, z0, z1, mat, t=.03): box(part, (x, y, z0 + t / 2), (w, h, t), mat, .008); [box(part, (x + s * (w - t) / 2, y, (z0 + z1) / 2), (t, h, z1 - z0), mat, .006) for s in (-1, 1)]; [box(part, (x, y + s * (h - t) / 2, (z0 + z1) / 2), (w, t, z1 - z0), mat, .006) for s in (-1, 1)]
tray('motor', MX, MY, mw_, mh, -.20, .10, 'steel')
for s in (-1, 1): tube('motor', [(MX + s * .32 + .22 * math.cos(a) * 1.0, MY + .30 * math.sin(a), z) for z in (-.15,) for a in [2 * math.pi * i / 28 for i in range(28)]], .07, .07, 'coil', True, 6); [tube('motor', [(MX + s * .32 + q * math.cos(a), MY + (q + .08) * math.sin(a), -.145) for a in [2 * math.pi * i / 28 for i in range(28)]], .045, .05, 'coil', True, 6) for q in (.28, .16, .11)]
box('mass', (MX, MY, .02), (1.18, .78, .17), 'tungsten', .025, 2)
for i, x in enumerate((-.42, -.14, .14, .42)): box('mass', (MX + x, MY, .108), (.24, .56, .03), 'magnet', .008)
for s in (-1, 1):
    zig = [(MX + s * (.60 + .035 * i), MY + (.30 if i % 2 else -.30), .02) for i in range(7)]; tube('mass', curve(zig, 4), .022, .15, 'machined', False, 4)
plate('motorlid', rr(mw_, mh, .06, 4, MX, MY), .115, .14, 'steel', .008); label('motorlid', 1.6, .8, 'motor'); PARTS['motorlid'][0]['paint'] = json.dumps({'rect': 'motorlid', 'face': 1, 'box': (MX - .8, MY - .4, MX + .8, MY + .4)})
# ---------- 10 loudspeaker
def speaker(x, y, w, h, tag):
    tray(tag, x, y, w, h, -.24, .02, 'plastic', .05); plate(tag, rr(w * .84, h * .8, .2, 6, x, y), -.17, -.10, 'steel', .01)
    plate(tag, rr(w * .5, h * .42, .1, 5, x, y), -.10, .0, 'magnet', .012)
    for s in (-1, 1): box(tag, (x + s * w * .35, y, -.06), (w * .09, h * .6, .10), 'magnet', .01)
    ins = [rr(w * .84, h * .8, .18, 6, x, y), rr(w * .62, h * .56, .14, 6, x, y)]
    for q in range(4): tube(tag + 'cone', [(a, b, -.07 + .03 * q) for a, b in rr(w * .58, h * .52, .14, 6, x, y)], .03, .03, 'coil', True, 6)
    sweep_at(tag + 'cone', x, y, w * .9, h * .88, .22, [(0, .055), (.05, .062), (.10, .085), (.15, .092), (.20, .085), (.24, .06), (.28, .055)], 'membrane'); plate(tag + 'cone', rr(w * .9 - .5, h * .88 - .5, .12, 6, x, y), .05, .075, 'machined', .01)
    sweep_at(tag + 'cone', x, y, w, h, .12, [(0, .03), (0, .075), (.02, .085), (.09, .085), (.09, .03)], 'plastic')
def sweep_at(part, x, y, w, h, r, prof, mat): o = sweep(part, w, h, r, prof, mat, 8, closed=False); o.data.transform(Matrix.Translation((x, y, 0))); return o
speaker(-2.05, -5.72, 2.3, 2.2, 'speaker')
speaker(-1.3 + 1.05, 7.0, .001, .001, 'x') if False else None
# ---------- 11 charging socket on its own small board
plate('port', rr(2.0, 2.5, .1, 4, .15, -5.75), -.03, .03, 'pcb', .004, [ring(.08, 14, -.68, -4.7), ring(.08, 14, .98, -4.7)], paint={'rect': 'sub', 'face': 1, 'box': (-.85, -7.0, 1.15, -4.5)}, flat=True)
for rad, l, m in ((0, .74, 'steel'),):
    prof = rr(.90, .30, .148, 8); inn = rr(.83, .235, .115, 8); bm = bmesh.new(); A = [bm.verts.new((x, -7.44, z)) for x, z in prof]; B = [bm.verts.new((x, -6.68, z)) for x, z in prof]; C = [bm.verts.new((x, -7.44, z)) for x, z in inn]; D = [bm.verts.new((x, -6.72, z)) for x, z in inn]; n = len(prof)
    for i in range(n): j = (i + 1) % n; bm.faces.new((A[i], A[j], B[j], B[i])); bm.faces.new((C[i], D[i], D[j], C[j])); bm.faces.new((A[i], C[i], C[j], A[j]))
    bm.faces.new(B); bm.faces.new(D[::-1]); add('port', mesh(bm), m)
box('port', (0, -7.06, 0), (.66, .66, .07), 'black', .012)
for i in range(12):
    for s in (-1, 1): box('port', (-.275 + i * .05, -7.14, s * .036), (.026, .46, .006), 'gold', 0)
box('port', (0.15, -4.72, .055), (.95, .22, .05), 'black', .008); [box('port', (-.24 + i * .06, -4.72 + s * .07, .08), (.03, .05, .01), 'gold', 0) for i in range(14) for s in (-1, 1)]
for x, y, w, h, m in ((-.45, -5.5, .34, .26, 'can'), (.72, -5.4, .36, .36, 'epoxy'), (.7, -6.2, .26, .3, 'can'), (.1, -5.35, .42, .3, 'epoxy')): box('port', (x, y, .065), (w, h, .07), m, .01)
for i in range(26):
    x, y = random.uniform(-.7, 1.0), random.uniform(-6.4, -5.0)
    if all(abs(x - a) > c / 2 + .07 or abs(y - b) > d / 2 + .05 for a, b, c, d, _ in ((-.45, -5.5, .34, .26, 0), (.72, -5.4, .36, .36, 0), (.7, -6.2, .26, .3, 0), (.1, -5.35, .42, .3, 0))): box('port', (x, y, .055), (.1, .05, .045), random.choice(('cap', 'res', 'cap2')), .004); [box('port', (x + s * .04, y, .055), (.025, .052, .05), 'solder', 0) for s in (-1, 1)]
# ---------- 12 the long ribbon that joins the two boards
ribbon('cable', curve([(.15, -4.72, .10), (.15, -4.45, .13), (.15, -4.2, .205), (.15, -3.9, .213), (.15, -1, .213), (.15, 2.4, .213), (.15, 2.75, .205), (-.2, 2.95, .17), (-.5, 3.10, .16)], 6), (1, 0, 0), .78, .014, 'polyd', 'flex'); box('cable', (-.5, 3.10, .18), (.8, .2, .035), 'black', .008); box('cable', (.15, -4.72, .12), (.9, .2, .035), 'black', .008)
# ---------- 13 the coil that charges without a plug
QX, QY = 0, -.7
plate('coil', rr(5.3, 5.3, .5, 6, QX, QY), -.262, -.25, 'graphite', .002, flat=True); plate('coil', ring(2.0, 72, QX, QY), -.285, -.262, 'ferrite', .004, flat=True)
N, SEG = 11, 80; r0, pitch = .92, .098
tube('coil', [(QX + (r0 + pitch * i / SEG) * math.cos(2 * math.pi * i / SEG), QY + (r0 + pitch * i / SEG) * math.sin(2 * math.pi * i / SEG), -.302) for i in range(N * SEG)], .082, .036, 'coil', False, 6)
tube('coil', curve([(QX + r0, QY, -.302), (QX + r0 - .1, QY + .1, -.31), (QX + r0 + .4, QY + 1.2, -.325), (QX + 1.2, QY + 2.5, -.32), (QX + 1.2, QY + 3.2, -.27)], 6), .08, .03, 'coil', False, 6); tube('coil', curve([(QX + r0 + N * pitch, QY, -.302), (QX + 1.7, QY + 1.2, -.30), (QX + 1.4, QY + 2.4, -.30), (QX + 1.4, QY + 3.2, -.27)], 6), .08, .03, 'coil', False, 6)
for i in range(18):
    a = 360 / 18 * i; a0, a1 = math.radians(a - 8.2), math.radians(a + 8.2)
    if i in (4, 5): continue
    plate('coil', [(QX + q * math.cos(t), QY + q * math.sin(t)) for q, t in [(2.12, a0 + (a1 - a0) * j / 5) for j in range(6)] + [(2.42, a1 - (a1 - a0) * j / 5) for j in range(6)]][::1], -.30, -.262, 'magnet', .008)
# ---------- 14 back
plate('back', rr(W - .12, H - .12, R - .06, 14), -.40, -.33, 'back', .03, [], res=2, flat=True)
plate('back', rr(4.7, 1.72, .86, 20, CX, CY), -.475, -.39, 'backring', .035, [ring(r + .085, 56, CX + x, CY) for x, r in L2] + [ring(.20, 32, CX, CY + .12)], res=2, flat=True)
for x, r in L2: lathe('back', (CX + x, CY, 0), [(r + .09, -.44), (r + .115, -.478), (r + .105, -.525), (r + .06, -.535), (r + .03, -.515), (r + .02, -.41)], 'gold', 72); lathe('back', (CX + x, CY, 0), [(r + .02, -.425), (0, -.425)], 'lens', 48, flat=True); lathe('back', (CX + x, CY, 0), [(r * .62, -.426), (r * .60, -.432), (r * .56, -.4325), (0, -.4325)], 'coat', 48, flat=True)
lathe('back', (CX, CY + .12, 0), [(.20, -.468), (.19, -.476), (0, -.476)], 'flash', 32, flat=True); lathe('back', (CX, CY - .42, 0), [(.05, -.4752), (0, -.4752)], 'black', 16, flat=True)
# ---------- 15 screws
SC = [*SPOTS, (-2.95, -4.45), (-.68, -4.7), (.98, -4.7), (3.0, -6.6)]
for x, y in SC: lathe('screws', (x, y, .10), [(0, .045), (.03, .045), (.045, .062), (.085, .062), (.115, .045), (.12, .02), (.105, .0), (.055, -.005), (.055, -.03), (.063, -.036), (.055, -.05), (.063, -.06), (.055, -.075), (.063, -.085), (.05, -.10), (0, -.10)], 'gold', 18)
json.dump({'rects': RECT, 'labels': LAB, 'pads': [[round(q, 4) if not isinstance(q, str) else q for q in p] for p in pads], 'outline': outline, 'holes': SPOTS, 'win': [[list(p) for p in w] for w in win]}, open(f'{OUT}/layout.json', 'w'))

# ---------- the shade between things on the flat boards, seen from straight above
def above(name, part, bounds, size, side, hide=()):
    for q in PARTS:
        for o in PARTS[q]: o.hide_render = q not in part; o.visible_camera = o['flat']
    x0, y0, x1, y1 = bounds; cam = bpy.data.objects.get('cam') or bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); cam.name = 'cam'
    if cam.name not in S.collection.objects: S.collection.objects.link(cam)
    cam.data.type = 'ORTHO'; cam.data.ortho_scale = max(x1 - x0, y1 - y0); cam.location = ((x0 + x1) / 2, (y0 + y1) / 2, 5 * side); cam.rotation_euler = (0, 0 if side > 0 else math.pi, 0); S.camera = cam; S.render.resolution_x, S.render.resolution_y = size
    S.render.film_transparent = False; vl = bpy.context.view_layer; w = bpy.data.worlds.new('sky'); w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (1, 1, 1, 1); S.world = w; m = bpy.data.materials.get('chalk') or bpy.data.materials.new('chalk'); m.use_nodes = True; m.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (.3, .3, .3, 1); vl.material_override = m
    S.cycles.samples = 96; S.cycles.use_denoising = True; S.view_settings.view_transform = 'Raw'; S.render.image_settings.file_format = 'PNG'; S.render.image_settings.color_mode = 'BW'; S.render.filepath = f'{OUT}/shade-{name}.png'; bpy.ops.render.render(write_still=True); vl.material_override = None
    for q in PARTS:
        for o in PARTS[q]: o.visible_camera = True
if 'fast' not in args:
    above('board', ('board', 'chips', 'bits'), (-3.25, 2.95, 3.25, 7.05), (1300, 820), 1); above('boardback', ('board', 'chips', 'bits'), (-3.25, 2.95, 3.25, 7.05), (975, 615), -1); above('sub', ('port',), (-.85, -7, 1.15, -4.5), (400, 500), 1); above('plate', ('frame',), (-3.37, -7.27, 3.37, 7.27), (336, 725), 1)
PARTS.pop('bits'); export(OUT, RECT)
q = lambda v, a, b: max(0, min(65535, round((v - a) / (b - a) * 65535)))
open(f'{OUT}/bits.bin', 'wb').write(np.array([[q(x, -10, 10), q(y, -10, 10), q(z, -1, 1), q(w, 0, 2), q(h, 0, 2), q(t, 0, 2), m, i] for x, y, z, w, h, t, m, i in BITS], 'u2').T.tobytes()); print('bits', len(BITS))
if 'blend' in args: bpy.ops.wm.save_as_mainfile(filepath=f'{OUT}/phone.blend')
