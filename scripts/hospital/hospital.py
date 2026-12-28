# The building, its furniture and its lamps. Everything is original and built from the shapes in kit.py.
import math, random, numpy as np
from kit import Props, Arch

LV = {-1: -3.9, 0: 0., 1: 4., 2: 7.7, 3: 11.4, 4: 15.1}
TALL = {-1: 3.5, 0: 3.6, 1: 3.3, 2: 3.3, 3: 3.3, 4: 3.3}
W, D, T = 12., 6.4, .14
BAYX = [-4.6, -2.2, .2, 2.6, 5., 7.4]
CUT, WHITE, OFF, GREY, MID, DARK, WOOD = '#dcd7cb', '#f0eee8', '#e2dfd6', '#b9bdbd', '#8d9496', '#434a4e', '#b28d66'
ED, WARD, DESK, THEATRE, SERVICE, SKY, SCREEN = 1, 2, 3, 4, 5, 6, 7
a, p, lamps = Arch(), Props(), []

def lamp(group, x, y, z, w, d, watts, up=False, spread=math.pi): lamps.append((group, x, y, z, w, d, watts, up, spread))
def panel(group, x, y, z, w, d, watts, spread=2.6):
    p.box('#ffffff', x, y - .02, z, w, .04, d, .008, 9, group); lamp(group, x, y - .05, z, w, d, watts, spread=spread)

# ---------------------------------------------------------------- shell
rooms = [  # level, from, to, floor, wall, ceiling
    (0, -12, -5.8, '#a6b3b2', '#e9ebe9', '#f1f2f0'), (0, -5.8, 8.6, '#a6b3b2', '#e6eae9', '#f1f2f0'), (0, 8.6, 12, '#a2aead', '#dfe3e2', '#f1f2f0'),
    (1, -12, -1, '#bdc4c5', '#e6e8e8', '#efefec'), (1, -1, 8.6, '#c2bcb0', '#e8e3d8', '#efede6'), (1, 8.6, 12, '#b9bebd', '#dfe0dc', '#efede6'),
    (2, -12, -8.2, '#b7bbb9', '#dedfda', '#ecebe6'), (2, -8.2, -1, '#9cb2ab', '#abc4ba', '#e8ece8'), (2, -1, 8.6, '#9cb2ab', '#a3bab1', '#e4e8e4'), (2, 8.6, 12, '#b9bebd', '#dfe0dc', '#efede6')]
for n in (3, 4): rooms += [(n, -12, -5.8, '#c3ad8d', '#efe7d8', '#f3efe6'), (n, -5.8, -1, '#c3ad8d', '#efe6d6', '#f3efe6'), (n, -1, 3.8, '#c3ad8d', '#efe6d6', '#f3efe6'), (n, 3.8, 8.6, '#c3ad8d', '#efe6d6', '#f3efe6'), (n, 8.6, 12, '#bfae94', '#e6dfd1', '#f3efe6')]
rooms += [(-1, -12, -5.8, '#8e8f8c', '#b1afa8', '#c9c7c0'), (-1, -5.8, 1.4, '#aeb9bd', '#dde4e6', '#eceeed'), (-1, 1.4, 4, '#aeb9bd', '#d5dcde', '#e6e8e7'), (-1, 4, 8.6, '#a9adaa', '#cfcdc6', '#dcdad4'), (-1, 8.6, 12, '#a9b1b2', '#d3d6d4', '#e4e4e0')]
colour = {}
for n, x0, x1, floor, wall, ceil in rooms:
    y, h = LV[n], TALL[n]; colour[n, x0] = wall
    a.quad((x0, y, 0), (x1 - x0, 0, 0), (0, 0, -D), floor); a.quad((x0, y + h, -D), (x1 - x0, 0, 0), (0, 0, D), ceil, .45)
    if x0 != 8.6: a.quad((x0, y, -D), (x1 - x0, 0, 0), (0, h, 0), wall)
def wallof(n, x):
    left = [c for (m, x0), c in colour.items() if m == n and x0 < x]; keys = sorted(k[1] for k in colour if k[0] == n)
    l = [k for k in keys if k < x]; r = [k for k in keys if k >= x - .01]; return colour[n, l[-1]], colour[n, r[0]]
def partition(n, x, front, low=0, y1=None):
    y, h = LV[n] + low, TALL[n] - low; cl, cr = wallof(n, x); x0, x1 = x - T / 2, x + T / 2
    a.quad((x0, y, -D), (0, 0, D + front), (0, h, 0), cl, .7); a.quad((x1, y, front), (0, 0, -D - front), (0, h, 0), cr, .7)
    a.quad((x0, y, front), (T, 0, 0), (0, h, 0), CUT if front == 0 else cl, .7, 9 if front == 0 else 0)
    if low: a.quad((x0, y, 0), (T, 0, 0), (0, 0, -D), cl)
for n, xs in {0: [-5.8, 8.6], 1: [8.6], 2: [8.6], 3: [-5.8, -1, 3.8, 8.6], 4: [-5.8, -1, 3.8, 8.6], -1: [1.4, 4, 8.6]}.items():
    for x in xs: partition(n, x, -2.5)
for n, x in ((1, -1), (2, -8.2), (2, -1), (-1, -5.8)): partition(n, x, 0)
# slabs, outer walls, roof
order = [-1, 0, 1, 2, 3, 4]
for i, n in enumerate(order):
    top = LV[n + 1] if n < 4 else 18.8; y = LV[n] + TALL[n]
    a.quad((-W - .3, y, 0), (2 * W + .6, 0, 0), (0, top - y, 0), CUT, .7, 9)
a.quad((-W - .3, -4.4, 0), (2 * W + .6, 0, 0), (0, .5, 0), CUT, .7, 9)
for sg in (-1, 1):
    x0, x1 = (-W - .3, -W) if sg < 0 else (W, W + .3)
    for n in order:
        y, h = LV[n], TALL[n]
        door = n == 0 and sg < 0
        ins = [((y + 2.5 if door else y), y + h, -D, 0)] + ([(y, y + 2.5, -D, -2.9), (y, y + 2.5, -.5, 0)] if door else [])
        inner = colour[n, -12] if sg < 0 else colour[n, 8.6]
        for lo, hi, z0, z1 in ins:
            if sg < 0: a.quad((x1, lo, z1), (0, 0, z0 - z1), (0, hi - lo, 0), inner, .7)
            else: a.quad((x0, lo, z0), (0, 0, z1 - z0), (0, hi - lo, 0), inner, .7)
            if z1 == 0: a.quad((x0, lo, 0), (.3, 0, 0), (0, hi - lo, 0), CUT, .7, 9)
        if n >= 0:
            for lo, hi, z0, z1 in ins:
                if sg < 0: a.quad((x0, lo, z0), (0, 0, z1 - z0), (0, hi - lo, 0), '#cfcac0', .4)
                else: a.quad((x1, lo, z1), (0, 0, z0 - z1), (0, hi - lo, 0), '#cfcac0', .4)
            t = LV[n + 1] if n < 4 else 18.8
            if sg < 0: a.quad((x0, y + h, -D), (0, 0, D), (0, t - y - h, 0), '#cfcac0', .4)
            else: a.quad((x1, y + h, 0), (0, 0, -D), (0, t - y - h, 0), '#cfcac0', .4)
a.quad((-W - .3, 18.8, 0), (2 * W + .6, 0, 0), (0, 0, -D), '#b9b6ae', .5)
a.box(-W - .3, 18.8, -.22, W + .3, 19.35, 0, CUT, 'uf', .6, CUT); a.box(-W - .3, 18.8, -D, W + .3, 19.35, -D + .22, CUT, 'uf', .5)
for x0, x1 in ((-W - .3, -W - .08), (W + .08, W + .3)): a.box(x0, 18.8, -D, x1, 19.35, 0, CUT, 'ulr', .5)
# lift shaft: a recess behind each landing
for n in order:
    y, h = LV[n], TALL[n]; c = colour[n, 8.6]; z = -2.3
    a.quad((8.6, y, z), (.5, 0, 0), (0, h, 0), c, .8); a.quad((11.3, y, z), (.7, 0, 0), (0, h, 0), c, .8); a.quad((9.1, y + 2.5, z), (2.2, 0, 0), (0, h - 2.5, 0), c, .8)
    s = '#5d6467'; a.quad((9.1, y, z), (0, 0, -2.3), (0, 2.5, 0), s, .6); a.quad((11.3, y, z - 2.3), (0, 0, 2.3), (0, 2.5, 0), s, .6); a.quad((9.1, y, z - 2.3), (2.2, 0, 0), (0, 2.5, 0), s, .6)
    for x in (9.07, 11.33): p.box(MID, x, y + 1.25, z + .02, .07, 2.5, .08)
    p.box(MID, 10.2, y + 2.54, z + .02, 2.33, .08, .08); p.box('#ffffff', 10.2, y + 2.72, z + .03, .3, .1, .02, emit=SCREEN)
    for x in (9.45, 10.95): p.box('#737a7c', x, y + 1.25, z - 2.2, .05, 2.5, .05)
# ground outside
a.quad((-30, 0, 0), (17.7, 0, 0), (0, 0, -13), '#a5a49d', .5); a.quad((12.3, 0, 0), (17.7, 0, 0), (0, 0, -13), '#a5a49d', .3); a.quad((-30, -.5, 0), (17.7, 0, 0), (0, .5, 0), CUT, .2, 9); a.quad((12.3, -.5, 0), (17.7, 0, 0), (0, .5, 0), CUT, .2, 9)

# ---------------------------------------------------------------- pieces
def bed(x, y, z, flip=1, made=True):
    p.at(x, y, z, flip=flip)
    p.box(MID, 0, .2, 0, 1.45, .07, .56, .02); p.box(GREY, -.42, .33, 0, .34, .22, .4, .02); p.box(GREY, .46, .33, 0, .34, .22, .4, .02)
    for cx in (-.72, .72):
        for cz in (-.3, .3): p.cyl(DARK, cx, .07, cz, .07, .045, 12, axis='z'); p.box(MID, cx, .14, cz, .05, .09, .05)
    p.box(GREY, 0, .47, 0, 1.96, .06, .84, .02)
    p.box(WHITE, .34, .565, 0, 1.3, .13, .86, .045, .45)
    p.at(-.31, .515, 0, tilt=-.42); p.box(WHITE, -.35, .05, 0, .72, .13, .86, .045, .4); p.box('#faf8f2', -.47, .15, 0, .36, .11, .6, .05, .3); p.up()
    p.box(OFF, -1.03, .74, 0, .045, .66, .9, .022); p.box(OFF, 1.0, .64, 0, .045, .44, .9, .022)
    for zz in (-.47, .47):
        for yy in (.68, .8): p.tube(MID, [(-.62, yy, zz), (-.02, yy, zz)], .013, 6)
        for xx in (-.62, -.32, -.02): p.tube(MID, [(xx, .48, zz), (xx, .8, zz)], .013, 6)
    p.up()
def drip(x, y, z):
    p.at(x, y, z); p.tube(GREY, [(0, .05, 0), (0, 1.92, 0)], .013, 6); p.tube(GREY, [(-.13, 1.86, 0), (-.1, 1.93, 0), (.1, 1.93, 0), (.13, 1.86, 0)], .009, 5); p.box('#f4f5f2', .12, 1.7, 0, .11, .22, .04, .02)
    p.tube('#dfe3e3', [(.12, 1.58, 0), (.13, 1.25, .02), (.02, .95, .1)], .005, 4)
    for k in range(5): t = k * 1.2566; p.tube(MID, [(0, .08, 0), (.22 * math.cos(t), .045, .22 * math.sin(t))], .014, 5)
    p.up()
def monitor(x, y, z, yaw=0, k=1):
    p.at(x, y, z, yaw=yaw, k=k); p.box(DARK, 0, 0, 0, .4, .28, .05, .012); p.box('#cfe0de', 0, .005, .028, .35, .22, .004, emit=SCREEN); p.box(MID, 0, -.02, -.05, .07, .07, .07); p.up()
def cabinet(x, y, z, w=.46, h=.72, d=.44, c=WHITE, rows=3):
    p.box(c, x, y + h / 2 + .04, z, w, h, d, .014); p.box(GREY, x, y + h + .05, z, w + .03, .025, d + .03, .01)
    for i in range(rows): p.box(MID, x, y + .04 + h * (i + .72) / rows, z + d / 2 + .008, w * .4, .014, .014)
def headwall(x0, x1, y, z=-6.37, c=OFF):
    p.box(c, (x0 + x1) / 2, y + 1.36, z, x1 - x0, .2, .07, .015, .6)
    for i in range(int((x1 - x0) / .32)): p.box(MID, x0 + .2 + i * .32, y + 1.36, z + .04, .07, .07, .015)
def curtain(x, y, top=2.35, z0=-6.3, z1=-2.75, c='#d6dedb', seed=0):
    n = 46; g = []; rng = random.Random(seed); f = rng.random() * 6
    for i in range(7):
        t = i / 6; yy = y + .32 + (top - .32) * (1 - t); g.append([(x + (.045 + .035 * t) * math.sin(k * 1.35 + f + .4 * t), yy, z0 + (z1 - z0) * k / n) for k in range(n + 1)])
    p.sheet(c, g); p.box(GREY, x, y + top + .03, (z0 + z1) / 2, .03, .03, z1 - z0)
    for zz in (z0 + .5, z1 - .1): p.tube(GREY, [(x, y + top + .03, zz), (x, y + 3.6, zz)], .008, 5)
def door(x, y, z=-6.4, w=.95, h=2.12, c=WOOD, glass=True):
    p.box(GREY, x, y + h / 2 + .02, z + .015, w + .14, h + .08, .05, .01); p.box(c, x, y + h / 2, z + .035, w, h, .05, .01)
    if glass: p.box('#5e6b70', x + w * .2, y + 1.5, z + .064, .14, .56, .01)
    p.box(MID, x - w * .36, y + 1.02, z + .09, .12, .02, .02)
def chair(x, y, z, c='#8fa0a3'):
    p.at(x, y, z); p.box(c, 0, .44, .02, .5, .045, .45, .02, .3); p.at(0, .66, -.2, 0); p.box(c, 0, .02, 0, .5, .4, .04, .018, .3); p.up(); p.up()
def row(xs, y, z):
    for x in xs: chair(x, y, z)
    p.box(MID, (xs[0] + xs[-1]) / 2, y + .38, z - .05, xs[-1] - xs[0] + .5, .05, .06, .01)
    for x in (xs[0], xs[-1]): p.box(MID, x, y + .2, z - .05, .05, .36, .05); p.box(MID, x, y + .03, z - .02, .06, .04, .5, .01)
def computer(x, y, z, yaw=0):
    p.at(x, y, z, yaw=yaw); p.box(DARK, 0, .3, 0, .52, .32, .03, .01); p.box('#d5e2e3', 0, .305, .017, .48, .28, .004, emit=SCREEN); p.box(MID, 0, .1, -.02, .05, .14, .04); p.box(MID, 0, .012, 0, .22, .02, .16, .008); p.box(DARK, 0, .012, .24, .4, .02, .14, .006); p.up()
def stool(x, y, z, h=.56, c=DARK):
    p.at(x, y, z); p.cyl(c, 0, h, 0, .19, .07, 16); p.tube(MID, [(0, .1, 0), (0, h, 0)], .025, 8)
    for k in range(5): t = k * 1.2566; p.tube(MID, [(0, .1, 0), (.24 * math.cos(t), .05, .24 * math.sin(t))], .016, 5)
    p.up()
def plant(x, y, z, k=1, seed=1):
    r = random.Random(seed); p.at(x, y, z, k=k); p.cyl(OFF, 0, .2, 0, .15, .4, 14, r1=.19)
    for i in range(15):
        t, l, h = i * 2.4, .16 + r.random() * .22, .55 + r.random() * .6; q = np.array([math.cos(t), 0, math.sin(t)])
        pts = [np.array([0, .38, 0]), q * l * .5 + (0, h * .75, 0), q * l + (0, h, 0)]; p.tube('#7f8f7c', pts, .006, 4)
        s = np.cross(q, (0, 1, 0)) * .055; b = q * l + np.array([0, h, 0]); tip = b + q * .17 + np.array([0, .06, 0]); m = (b + tip) / 2 + (0, .03, 0)
        p.sheet(['#7b9079', '#8fa28a', '#6d826d'][i % 3], [[b, m - s, tip], [b, m, tip], [b, m + s, tip]], .004)
    p.up()
def window(x, y, z=-6.4, w=2.2, h=1.5):
    p.box('#ffffff', x, y, z + .01, w, h, .02, seg=.5, emit=SKY); lamp(SKY, x, y, z + .06, w, h, 11 * w * h, spread='front')
    for dx in (-w / 2, -w / 6, w / 6, w / 2): p.box(WHITE, x + dx, y, z + .05, .05, h + .06, .08, .008)
    for dy in (-h / 2, h / 2): p.box(WHITE, x, y + dy, z + .05, w + .05, .05, .1 if dy > 0 else .2, .008)

# ---------------------------------------------------------------- ground floor: emergency
y = 0
for i, x in enumerate(BAYX):
    bed(x, y, -4.6); cabinet(x + .93, y, -6.05); monitor(x - .55, y + 1.86, -6.2); drip(x - .98, y, -5.35); headwall(x - 1.1, x + 1.1, y)
    panel(ED, x, y + 3.6, -4.5, 1.3, .32, 46); panel(ED, x, y + 3.6, -1.25, 1.3, .22, 30)
    p.box('#f7f7f3', x + .93, y + .86, -6.05, .2, .12, .14, .02)
for i, x in enumerate([-3.4, -1, 1.4, 3.8, 6.2]): curtain(x, y, seed=i)
SEATS = [(-9.95 + .62 * i, -3.05) for i in range(6)] + [(-9.64 + .62 * i, -5.35) for i in range(6)]
row([s[0] for s in SEATS[:6]], y, -3.15); row([s[0] for s in SEATS[6:]], y, -5.45)
for x in (-10.8, -8.9, -7): panel(ED, x, y + 3.6, -4.3, 1.2, .3, 36); panel(ED, x, y + 3.6, -1.4, 1.2, .3, 34)
panel(ED, 10.2, y + 3.6, -1.2, 1.2, .3, 26)
# triage desk
p.box(WHITE, -11.2, y + .5, -4.35, .62, 1.0, 1.7, .03, .4); p.box(GREY, -11.16, y + 1.02, -4.35, .78, .045, 1.82, .02, .4); p.box(WHITE, -11.2, y + .06, -4.35, .58, .08, 1.62); computer(-11.3, y + 1.04, -4.7, math.pi / 2 + .5)
p.box('#ffffff', -10.885, y + .72, -4.35, .01, .1, 1.2, emit=SCREEN)
p.box(OFF, -8.4, y + 2.35, -6.34, 1.5, .8, .06, .015); p.box('#dce9ea', -8.4, y + 2.35, -6.3, 1.42, .72, .006, emit=SCREEN)
door(-6.5, y); plant(-6.35, y, -5.3, 1.15, 4); p.box(GREY, -10.9, y + 1.2, -6.35, 1.1, .8, .04, .01)
for i in range(3): p.box(WHITE, -11.22 + i * .34, y + 1.2, -6.32, .28, .6, .01)
# sliding entrance, canopy
for z in (-2.9, -.5): p.box(MID, -12.15, y + 1.25, z, .3, 2.5, .07)
p.box(MID, -12.15, y + 2.5, -1.7, .3, .08, 2.45); p.box('#9fb0b2', -12.13, y + 1.22, -2.62, .04, 2.36, .5)
p.box(OFF, -14.3, y + 3.18, -2.1, 4.0, .16, 4.4, .03); p.box('#ffffff', -14.3, y + 3.09, -1.9, 3.2, .02, .16, emit=ED); lamp(ED, -14.3, y + 3.05, -1.9, 3.2, .5, 60)
for z in (-3.9, -.35): p.tube(GREY, [(-16.1, 0, z), (-16.1, 3.1, z)], .06, 12)

# ---------------------------------------------------------------- first floor: lab and pharmacy
y = LV[1]; r = random.Random(3)
p.box(WHITE, -6.7, y + .46, -5.95, 9.6, .8, .8, .02, .5); p.box('#3f4649', -6.7, y + .05, -5.95, 9.5, .1, .7); p.box(GREY, -6.7, y + .89, -5.94, 9.66, .05, .86, .015, .4)
for i in range(16): p.box(MID, -11.2 + i * .6, y + .74, -5.54, .2, .016, .016)
def analyser(x, w, h=.62, d=.6):
    p.box(WHITE, x, y + .92 + h / 2, -5.95, w, h, d, .05, .4); p.box('#4b565b', x, y + .92 + h * .62, -5.64, w * .82, h * .4, .02, .01); p.box('#cfe3e1', x + w * .3, y + .92 + h * .22, -5.64, w * .2, .08, .02, emit=SCREEN); p.box(GREY, x - w * .2, y + .92 + h * .2, -5.63, w * .4, .05, .03, .01)
for x, w, h in ((-10.6, 1.1, .7), (-9.2, 1.3, .58), (-7.6, 1.5, .78), (-5.9, .9, .5), (-4.7, 1.1, .66)): analyser(x, w, h)
p.box(OFF, -7, y + 2.05, -6.2, 8.4, .62, .36, .02, .6); p.box('#ffffff', -7, y + 1.725, -6.12, 8, .02, .08, emit=SERVICE); lamp(SERVICE, -7, y + 1.7, -6.1, 8, .12, 60)
for i in range(13): p.box(MID, -11 + i * .66, y + 1.82, -6.01, .12, .014, .014)
# island with racks of tubes
p.box(WHITE, -7.4, y + .43, -2.95, 5.2, .74, .8, .02, .5); p.box(GREY, -7.4, y + .83, -2.95, 5.36, .05, .94, .015, .4); p.box('#3f4649', -7.4, y + .04, -2.95, 5.1, .08, .7)
for k, x in enumerate((-9.5, -8.95, -8.4, -6.6, -6.1)):
    p.box(OFF, x, y + .9, -2.8, .42, .09, .2, .01)
    for i in range(6):
        for j in range(2): p.cyl('#f3efe8', x - .165 + i * .066, y + .96, -2.85 + j * .1, .013, .12, 7); p.cyl(['#8b9aa6', '#a89a8a', '#93a596'][(k + j) % 3], x - .165 + i * .066, y + 1.03, -2.85 + j * .1, .016, .035, 7)
p.cyl(WHITE, -7.5, y + 1.0, -2.95, .26, .3, 24); p.cyl(MID, -7.5, y + 1.165, -2.95, .2, .03, 24); computer(-5.5, y + .85, -3.0, .2); stool(-6.2, y, -1.9); stool(-8.6, y, -1.95)
p.box(WHITE, -2.35, y + 1.02, -5.95, 1.0, 1.96, .76, .03, .5); p.box('#5b686d', -2.35, y + 1.12, -5.56, .8, 1.5, .02, .01, .5)
for i in range(4): p.box('#cfd6d6', -2.35, y + .55 + i * .37, -5.545, .74, .02, .01)
door(-1.55, y, w=.0001) if False else None
for x in (-10.4, -7.9, -5.4, -2.9): panel(SERVICE, x, y + 3.3, -3.0, 1.2, .3, 20)
# pharmacy shelves
for u in range(5):
    x = .05 + u * 1.42; p.box(OFF, x, y + 1.2, -6.28, 1.36, 2.36, .04)
    for sx in (-.67, .67): p.box(OFF, x + sx, y + 1.2, -6.08, .03, 2.36, .42)
    for s in range(7):
        yy = y + .12 + s * .36; p.box(OFF, x, yy, -6.08, 1.34, .025, .42)
        xx = x - .62
        while xx < x + .5 and s < 6:
            w = .07 + r.random() * .13; h = .12 + r.random() * .15
            if r.random() > .1: p.box(r.choice(['#e8e4da', '#cdd3d2', '#b9c4c6', '#d9cdb9', '#a7b0b1', '#c8bca8', '#94a2a6']), xx + w / 2, yy + .013 + h / 2, -6.02 + r.random() * .05, w * .92, h, .24)
            xx += w
p.box(WOOD, 4.3, y + .5, -3.0, 5.4, .98, .1, .02, .5); p.box(WHITE, 4.3, y + 1.0, -3.2, 5.5, .05, .66, .02, .5); computer(2.9, y + 1.02, -3.25, math.pi - .2); computer(5.6, y + 1.02, -3.25, math.pi + .2)
p.box(OFF, 6.6, y + 1.12, -3.15, .5, .18, .3, .02); door(7.9, y); plant(.0, y, -1.6, 1, 9)
panel(SERVICE, 2.9, y + 3.3, -3.6, 1.2, .3, 12); panel(SERVICE, 5.8, y + 3.3, -3.6, 1.2, .3, 12); panel(SERVICE, 10.2, y + 3.3, -1.2, 1, .26, 12)

# ---------------------------------------------------------------- second floor: theatre
y = LV[2]
door(-9.0, y, c='#9aa5a5'); p.box(WOOD, -10.55, y + .44, -5.95, 2.3, .06, .5, .02); p.box(WOOD, -10.55, y + .74, -6.24, 2.3, .4, .05, .02)
for x in (-11.5, -9.6): p.box(MID, x, y + .2, -5.95, .06, .42, .42)
panel(THEATRE, -10.1, y + 3.3, -3.2, 1.0, .26, 10)
X = -4.6
p.box(MID, X, y + .08, -3.7, 1.0, .14, .52, .04); p.cyl(GREY, X, y + .45, -3.7, .15, .66, 18); p.box(GREY, X, y + .84, -3.7, 2.05, .08, .56, .03)
g = [[(X - 1.0 + 2.0 * k / 24, y + .9 + (.2 * math.exp(-((k / 24 - .5) / .3) ** 4) + .015 * math.sin(k * 1.7)) * math.cos(v * 1.25) ** .5 - (.62 * max(0, abs(v) - .82) / .18 if abs(v) > .82 else 0), -3.7 + v * .52 + .02 * math.sin(k * .9)) for k in range(25)] for v in np.linspace(-1, 1, 17)]
p.sheet('#8fb0a6', g)
for lx, lz, ly, tl in ((X - .55, -3.95, 2.35, .16), (X + .62, -3.5, 2.5, -.2)):
    p.at(lx, y + ly, lz, tilt=tl); p.cyl(WHITE, 0, .05, 0, .36, .09, 28, r1=.24); p.cyl('#ffffff', 0, -.003, 0, .31, .012, 28, emit=THEATRE)
    p.up(); p.tube(GREY, [(lx, y + ly + .1, lz), (lx, y + ly + .45, lz), (X, y + 3.05, -3.7), (X, y + 3.3, -3.7)], .035, 10)
    lamps.append((THEATRE, lx, y + ly - .02, lz, .5, .5, 150, False, 1.15))
p.box(WHITE, X - 2.0, y + .8, -4.7, .6, 1.3, .6, .03); monitor(X - 2.0, y + 1.75, -4.6, .3, 1.2); p.cyl(GREY, X - 1.75, y + .6, -4.3, .06, .7, 12); p.cyl('#cfd9d7', X - 2.2, y + .95, -4.3, .07, .4, 12)
p.box(GREY, X + 1.7, y + .9, -3.2, .8, .03, .5, .01); p.box('#8fb0a6', X + 1.7, y + .92, -3.2, .84, .03, .54, .012)
for sx in (-.36, .36):
    for sz in (-.2, .2): p.tube(MID, [(X + 1.7 + sx, y, -3.2 + sz), (X + 1.7 + sx, y + .9, -3.2 + sz)], .012, 6)
for i in range(7): p.box('#dfe3e2', X + 1.42 + i * .09, y + .945, -3.2, .02, .012, .24)
p.box(DARK, X + 1.9, y + 1.95, -6.33, 1.3, .76, .05, .01); p.box('#c5d8d6', X + 1.9, y + 1.95, -6.3, 1.24, .7, .005, emit=SCREEN)
p.box(WHITE, X - 2.35, y + 1.2, -6.2, 1.5, 1.7, .36, .02, .5); p.box('#708188', X - 2.35, y + 1.2, -6.01, 1.36, 1.52, .01, seg=.6); door(X + .2, y, w=1.4, c='#c5cfcb'); drip(X + 1.25, y, -4.6)
panel(THEATRE, X - 1.6, y + 3.3, -3.6, .4, 1.6, 12); panel(THEATRE, X + 1.6, y + 3.3, -3.6, .4, 1.6, 12)
# the second theatre is dark tonight
X = 3.8; p.box(MID, X, y + .08, -3.9, 1.0, .14, .52, .04); p.cyl(GREY, X, y + .45, -3.9, .15, .66, 18); p.box(DARK, X, y + .87, -3.9, 2.0, .12, .56, .04)
p.at(X, y + 2.5, -3.9, tilt=.5); p.cyl(WHITE, 0, .05, 0, .36, .09, 28, r1=.24); p.up(); p.tube(GREY, [(X, y + 2.6, -3.9), (X, y + 3.3, -3.9)], .035, 10)
p.box(WHITE, 1.2, y + 1.2, -6.2, 2.4, 1.7, .36, .02, .5); p.box('#708188', 1.2, y + 1.2, -6.01, 2.2, 1.52, .01, seg=.6); door(5.9, y, w=1.4, c='#c5cfcb'); p.box(WHITE, 6.6, y + .7, -4.4, .6, 1.2, .6, .03)
panel(THEATRE, 10.2, y + 3.3, -1.2, 1, .26, 8)

# ---------------------------------------------------------------- two wards
for n in (3, 4):
    y = LV[n]
    for i, x in enumerate(BAYX):
        f = 1 if i % 2 == 0 else -1; hx = x - f * 1.1
        bed(x, y, -4.6, f); cabinet(x + f * .92 if False else x - f * .88, y, -5.75, c='#eadfcb'); monitor(hx + f * .1, y + 1.62, -5.4, f * 1.1, .8)
        p.box(OFF, hx + f * .06, y + 1.95, -4.6, .1, .09, .9, .03); p.box('#ffffff', hx + f * .07, y + 1.9, -4.6, .08, .015, .84, emit=WARD); lamp(WARD, hx + f * .16, y + 1.86, -4.6, .1, .8, 24); lamp(WARD, hx + f * .16, y + 2.02, -4.6, .1, .8, 10, up=True)
        if i % 2 == 0: curtain(x + 1.2, y, 2.3, -6.3, -3.4, '#e2d8c5', n * 7 + i); 
        if (i + n) % 3 == 0: drip(x - f * .95, y, -3.85)
    for x in (-3.4, 1.4, 6.2): window(x, y + 1.85, w=2.5, h=1.35); p.box(WHITE, x, y + .42, -6.3, 1.5, .52, .1, .01, .5)
    for x in (-3.4, 1.4, 6.2): panel(WARD, x, y + 3.3, -1.3, 1, .22, 9)
    # nurses' station
    p.box(WOOD, -9.0, y + .54, -2.75, 3.4, 1.06, .09, .02, .4); p.box(WHITE, -9.0, y + 1.09, -2.86, 3.52, .05, .42, .02, .4); p.box(OFF, -9.0, y + .74, -3.3, 3.3, .05, .74, .02, .4)
    for sx in (-10.72, -7.28): p.box(WOOD, sx, y + .54, -3.2, .07, 1.06, .95, .02, .4)
    p.box('#ffffff', -9, y + 1.05, -3.04, 3.2, .02, .04, emit=DESK); lamp(DESK, -9, y + 1.03, -3.08, 3.2, .12, 16)
    p.box('#ffffff', -9, y + .1, -2.69, 3.3, .025, .015, emit=DESK); lamp(DESK, -9, y + .09, -2.62, 3.3, .06, 3)
    computer(-9.8, y + .77, -3.3, math.pi); computer(-8.3, y + .77, -3.3, math.pi); p.box('#e9e4d8', -9.05, y + 1.17, -2.85, .3, .1, .22, .01)
    p.box(OFF, -9.0, y + 2.42, -3.0, 3.3, .12, .5, .02, .5); p.box('#ffffff', -9.0, y + 2.352, -3.0, 3.1, .012, .3, emit=DESK); lamp(DESK, -9, y + 2.33, -3.0, 3.1, .3, 62, spread=2.3)
    for sx in (-10.4, -7.6): p.tube(GREY, [(sx, y + 2.48, -3.0), (sx, y + 3.3, -3.0)], .012, 6)
    p.box(WOOD, -10.2, y + 1.15, -6.2, 2.4, 2.2, .36, .02, .5)
    for s in range(5):
        p.box('#8a6b4c', -10.2, y + .3 + s * .42, -6.03, 2.28, .36, .02)
        xx = -11.3
        while xx < -9.15:
            w = .05 + r.random() * .05; h = .2 + r.random() * .1; p.box(r.choice(['#e6e0d2', '#c8ccc9', '#a9b1b2', '#cdbda3', '#93887a']), xx + w / 2, y + .13 + s * .42 + h / 2, -6.0, w * .9, h, .1); xx += w
    door(-7.9, y); plant(-6.45, y, -5.7, 1.1, n); panel(DESK, 10.2, y + 3.3, -1.2, .9, .2, 4)
EXTRA = [(-7.0, 3, -4.45)]

# ---------------------------------------------------------------- basement
y = LV[-1]
# scanner: a ring that faces the reader
def gantry(cx, cy, cz):
    n = 56; prof = [(-.36, 0, 1), (-.34, .05, 1), (-.28, .1, 1)]; P = []; outer = lambda t: 1 / ((abs(math.cos(t)) / 1.04) ** 5 + (abs(math.sin(t)) / .98) ** 5) ** .2
    rings = [(1, .37, 0), (1, .4, .0), (1, .48, .035), (0, .9, .035), (0, .97, .0), (0, 1.0, -.07), (0, 1.0, -.38), (0, 1.0, -.73), (0, .96, -.8), (1, .48, -.8), (1, .37, -.74), (1, .37, -.4), (1, .37, 0)]
    grid = []
    for kind, k, z in rings:
        ring = []
        for i in range(n + 1):
            t = 2 * math.pi * i / n; rad = k if kind else outer(t) * k; ring.append((cx + rad * math.cos(t), cy + rad * math.sin(t), cz + z))
        grid.append(ring)
    G = np.array(grid)
    for i in range(len(rings) - 1):
        A, B = G[i], G[i + 1]; P, N, T = [], [], []
        for j in range(n + 1):
            jt = min(j, n - 1); tv = A[jt + 1] - A[jt]; if_ = B[j] - A[j]; q = np.cross(tv, if_); q /= np.linalg.norm(q) + 1e-9; mid = (A[j] + B[j]) / 2 - (cx, cy, cz - .36); s = 1
            if rings[i][0] and rings[i + 1][0] and rings[i][1] <= .37 and rings[i + 1][1] <= .37: s = -1
            if np.dot(q, mid) * s < 0: q = -q
            P += [A[j], B[j]]; N += [q, q]
        for j in range(n): k = 2 * j; T += [(k, k + 1, k + 2), (k + 1, k + 3, k + 2)]
        p.add(P, N, T, WHITE if i not in (10, 11) else GREY)
gantry(-2.2, y + 1.08, -4.6); p.box(GREY, -2.2, y + .06, -4.98, 1.9, .12, .8, .03)
p.cyl('#dfeceb', -2.2, y + 1.98, -4.555, .035, .02, 12, SCREEN, 'z'); p.box('#dfeceb', -1.35, y + 1.62, -4.555, .2, .13, .01, emit=SCREEN)
p.box(WHITE, -2.2, y + .42, -2.6, .5, .76, 1.7, .06, .5); p.box(GREY, -2.2, y + .05, -2.6, .66, .1, 1.9, .03); p.box(OFF, -2.2, y + .86, -3.05, .46, .07, 2.9, .03, .5)
cabinet(.55, y, -6.05, 1.2, .9, .5); door(-4.7, y, w=1.2, c='#aab4b6')
for x in (-4.2, -.2): panel(SERVICE, x, y + 3.5, -3.6, 1.2, .3, 22)
panel(SERVICE, -2.2, y + 3.5, -1.4, 1.2, .3, 18)
# control room, behind glass
p.box(OFF, 2.7, y + .74, -4.9, 2.2, .05, .8, .02, .5); computer(2.2, y + .77, -5.0, math.pi / 2 - .3); computer(2.9, y + .77, -5.05); p.box(MID, 1.8, y + .37, -4.9, .05, .72, .7); p.box(MID, 3.6, y + .37, -4.9, .05, .72, .7); panel(SERVICE, 2.7, y + 3.5, -4, .9, .26, 8)
# linen and stores
for u in range(2):
    x = 5.3 + u * 1.75
    for sx in (-.8, .8):
        for sz in (-.24, .24): p.box(MID, x + sx, y + 1.1, -5.95 + sz, .035, 2.2, .035)
    for s in range(5):
        yy = y + .15 + s * .5; p.box(GREY, x, yy, -5.95, 1.64, .03, .52); xx = x - .74
        while xx < x + .5 and s < 5:
            w = .3 + r.random() * .2; h = .16 + r.random() * .2; p.box(r.choice(['#e7e3d9', '#d9d3c5', '#c2c9c9', '#b7aa95']), xx + w / 2, yy + .015 + h / 2, -5.95, w * .92, h, .42, .02); xx += w
p.box(GREY, 7.6, y + .5, -3.4, 1.0, .06, .6, .02); p.box('#e7e3d9', 7.6, y + .75, -3.4, .9, .44, .5, .06)
for sx in (-.4, .4): p.cyl(DARK, 7.6 + sx, y + .08, -3.15, .08, .05, 12, axis='z'); p.box(MID, 7.6 + sx, y + .3, -3.4, .04, .4, .5)
panel(SERVICE, 6.3, y + 3.5, -3.4, 1.2, .26, 9); panel(SERVICE, 10.2, y + 3.5, -1.2, 1.1, .26, 16)
# plant room
for x, rr, h in ((-10.7, .62, 2.1), (-9.1, .62, 2.1)):
    p.cyl('#a4adad', x, y + .25 + h / 2, -4.9, rr, h, 30); p.ball('#a4adad', x, y + .25 + h, -4.9, rr * 2, .5, rr * 2, 30, 8)
    for yy in (.6, 1.9): p.cyl(MID, x, y + yy, -4.9, rr + .012, .05, 30)
    p.tube(MID, [(x, y + 2.55, -4.9), (x, y + 3.05, -4.9), (x + .9, y + 3.05, -4.9)], .06, 10); p.cyl(DARK, x, y + 1.35, -4.27, .1, .03, 16, axis='z')
for i in range(3):
    zz = -5.9 + i * .3; p.tube(['#9aa3a3', '#b3a58c', '#8d9696'][i], [(-11.9, y + 3.1 - i * .02, zz), (-5.95, y + 3.1 - i * .02, zz)], .06, 10)
    p.tube(['#9aa3a3', '#b3a58c', '#8d9696'][i], [(-7.6 + i * .28, y + 3.1, zz), (-7.6 + i * .28, y + .9, zz), (-7.6 + i * .28, y + .3, zz)], .05, 10)
p.box('#7d878a', -7.3, y + .45, -5.4, 1.3, .8, .7, .04, .5); p.cyl(MID, -7.3, y + .55, -4.8, .22, .5, 18, axis='z'); p.box(OFF, -6.35, y + 1.35, -6.2, .8, 1.5, .3, .02, .5)
panel(SERVICE, -9, y + 3.5, -2.8, 1.1, .2, 7)

# ---------------------------------------------------------------- roof and street
y = 18.8
for x in (-8.6, -6.2, -3.8):
    p.box('#c6c6c0', x, y + .85, -3.6, 1.9, 1.3, 1.7, .04, .5); p.box(MID, x, y + .12, -3.6, 1.7, .16, 1.5)
    for i in range(9): p.box('#9da1a0', x, y + .4 + i * .11, -2.74, 1.66, .035, .02)
    p.cyl('#8c9192', x, y + 1.52, -3.6, .6, .06, 24)
p.box('#d3cfc5', 9.4, y + 1.35, -3.6, 4.2, 2.7, 3.6, .02, .7); p.box('#c4c0b6', 9.4, y + 2.76, -3.6, 4.4, .12, 3.8, .02, .7); p.box('#7f8787', 8.2, y + 1.02, -1.79, .8, 2.0, .02)
p.tube(MID, [(5.6, y, -4.4), (5.6, y + 3.6, -4.4)], .035, 8, r1=.012); p.tube('#a9abab', [(-1.4, y + .3, -5.2), (4.6, y + .3, -5.2)], .09, 12); p.cyl('#b9b9b3', 1.6, y + .8, -3.8, .5, 1.4, 26); p.ball('#b9b9b3', 1.6, y + 1.5, -3.8, 1.0, .3, 1.0, 26, 6)
def van(x, z, flip=1):
    p.at(x, 0, z, flip=flip); W2 = 1.0
    prof = [(-2.75, .42), (-2.78, 1.5), (-2.68, 2.32), (-2.5, 2.44), (.95, 2.44), (1.25, 2.34), (1.95, 1.42), (2.62, 1.2), (2.78, 1.0), (2.8, .5), (2.7, .4)]; n = len(prof); P, N, Tt = [], [], []
    c = np.array([0, 1.3])
    for i in range(n):
        q0, q1 = np.array(prof[i]), np.array(prof[(i + 1) % n]); d = q1 - q0; m = np.array([-d[1], d[0]]); m = m / np.linalg.norm(m); m = m if m.dot((q0 + q1) / 2 - c) > 0 else -m
        k = len(P); P += [(*q0, -W2), (*q1, -W2), (*q0, W2), (*q1, W2)]; N += [(m[0], m[1], 0)] * 4; Tt += [(k, k + 1, k + 2), (k + 1, k + 3, k + 2)]
    for sg in (-1, 1):
        k = len(P); P += [(0, 1.2, sg * W2)] + [(*q, sg * W2) for q in prof]; N += [(0, 0, sg)] * (n + 1); Tt += [(k, k + 1 + i, k + 1 + (i + 1) % n) for i in range(n)]
    p.add(P, N, Tt, '#efece4')
    for sg in (-1, 1):
        p.box('#5a676c', 1.22, 1.78, sg * 1.0, .72, .5, .03, .02); p.box('#5a676c', -1.7, 1.88, sg * 1.0, 1.3, .44, .03, .02); p.box('#c9cdca', -.6, 1.12, sg * 1.004, 4.0, .16, .02); p.box('#b8bcb9', .15, 1.4, sg * 1.003, .02, 1.9, .02)
        for cx in (-1.75, 1.75): p.cyl(DARK, cx, .4, sg * .86, .4, .26, 26, axis='z'); p.cyl(GREY, cx, .4, sg * 1.0, .2, .03, 20, axis='z')
    p.box('#d8dcda', .4, 2.52, 0, .34, .14, 1.3, .05); p.box('#ffffff', 2.8, .84, .68, .03, .14, .3, emit=ED); p.box('#ffffff', 2.8, .84, -.68, .03, .14, .3, emit=ED); p.up()
van(-19.4, -3.3, 1)
def tree(x, z, k=1, seed=0):
    r = random.Random(seed)
    def grow(o, d, l, rad, depth):
        e = o + d * l; m = (o + e) / 2 + np.array([r.uniform(-1, 1), 0, r.uniform(-1, 1)]) * l * .06; p.tube('#a39d92', [o, m, e], rad, 6 if depth > 1 else 4, r1=rad * .66, caps=False)
        if depth:
            for i in range(3 if depth > 2 else 2): v = d + np.array([r.uniform(-1, 1), r.uniform(-.1, .5), r.uniform(-1, 1)]) * .72; grow(e, v / np.linalg.norm(v), l * r.uniform(.66, .84), rad * .62, depth - 1)
    p.at(x, 0, z, k=k); grow(np.zeros(3), np.array([0, 1., 0]), 1.7, .085, 5); p.up()
tree(-24.6, -6.5, 1.15, 5); tree(15.4, -4.6, 1.1, 11); tree(20.6, -7.2, 1.35, 8); tree(-28.4, -4.2, 1, 14)
for x in (17.9,): p.tube(MID, [(x, 0, -2.4), (x, 4.6, -2.4), (x - .3, 4.9, -2.4), (x - 1.1, 4.95, -2.4)], .05, 8); p.box('#ffffff', x - 1.2, 4.9, -2.4, .6, .05, .2, .01, emit=DESK); lamp(DESK, x - 1.2, 4.85, -2.4, .6, .2, 60)
p.box(WOOD, 14.6, .44, -1.5, 1.7, .06, .44, .02); p.box(WOOD, 14.6, .74, -1.74, 1.7, .32, .05, .02)
for x in (13.95, 15.25): p.box(MID, x, .21, -1.5, .06, .42, .4)

layout = dict(levels=LV, bays=BAYX, bedz=-4.6, seats=SEATS, extra=EXTRA[0][0], extraz=EXTRA[0][2])
