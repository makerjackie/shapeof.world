"""The cut-open office building, as plain quads. Metres, x right, y up, z towards the viewer; the cut is z = 0.

Every face is one parallelogram with its own patch of the light map, so nothing needs unwrapping.
  python building.py <out>            geometry + quick preview
  blender -b -P bake.py -- <out>      light
"""
import json, math, random, sys
import numpy as np

FLOORS = [0, 5.0, 8.6, 12.2, 15.8, 19.4, 23.0, 26.6]
ROOF = 30.2
SLAB = .42
XL, XR, DEEP, HALL = -11.6, 11.6, -6.0, -3.8
SHAFTS = [-2.9, 0, 2.9]
OPEN = 1.18  # half width of a shaft's glass front
MAT = dict(plain=0, tile=1, wood=2, terrazzo=3, carpet=4, cut=5, lamp=6, leaf=7, soil=8, shaft=9, metal=10, pave=11)
INK = '#1c2825'


def rgb(h):
    h = h.lstrip('#')
    return tuple(int(h[i:i + 2], 16) for i in (0, 2, 4))


class Model:
    def __init__(self, seed=7):
        self.P, self.U, self.V, self.C, self.M, self.F, self.D, self.S = [], [], [], [], [], [], [], []
        self.floor = 0
        self.r = random.Random(seed)
        self.seen = True
        self.seats = []

    def quad(self, p, u, v, c, m='plain', d=11, seen=None):
        self.P.append(p); self.U.append(u); self.V.append(v)
        self.C.append(rgb(c) if isinstance(c, str) else c)
        self.M.append(MAT[m]); self.F.append(self.floor); self.D.append(d)
        self.S.append(self.seen if seen is None else seen)

    def box(self, x0, x1, y0, y1, z0, z1, c, m='plain', d=11, skip='', cut=False, under=None):
        """z0 is the far side, z1 the near side. The far face is never seen."""
        dx, dy, dz = x1 - x0, y1 - y0, z1 - z0
        if '+' not in skip: self.quad((x1, y0, z1), (0, 0, -dz), (0, dy, 0), c, m, d)
        if '-' not in skip: self.quad((x0, y0, z0), (0, 0, dz), (0, dy, 0), c, m, d)
        if 't' not in skip: self.quad((x0, y1, z1), (dx, 0, 0), (0, 0, -dz), c, m, d)
        if 'u' not in skip and (under if under is not None else y0 > 10 or y0 > 1.9): self.quad((x0, y0, z0), (dx, 0, 0), (0, 0, dz), c, m, d)
        if 'f' not in skip: self.quad((x0, y0, z1), (dx, 0, 0), (0, dy, 0), INK if cut else c, 'cut' if cut else m, 2 if cut else d)

    def prism(self, x, y0, y1, z, r0, r1, n, c, m='plain', d=8, top=True):
        a = [2 * math.pi * k / n for k in range(n + 1)]
        for k in range(n):
            mid = (a[k] + a[k + 1]) / 2
            if math.sin(mid) < -.35: continue
            p = (x + r0 * math.cos(a[k + 1]), y0, z + r0 * math.sin(a[k + 1]))
            q = (x + r0 * math.cos(a[k]), y0, z + r0 * math.sin(a[k]))
            t = (x + r1 * math.cos(a[k + 1]), y1, z + r1 * math.sin(a[k + 1]))
            self.quad(p, tuple(q[i] - p[i] for i in range(3)), tuple(t[i] - p[i] for i in range(3)), c, m, d)
        if top:
            s = r1 * .72
            self.quad((x - s, y1, z + s), (2 * s, 0, 0), (0, 0, -2 * s), c, m, d)

    # ---- things in the rooms
    def leaf(self, p, yaw, lift, length, width, c):
        cy, sy, cl, sl = math.cos(yaw), math.sin(yaw), math.cos(lift), math.sin(lift)
        f = (cy * cl * length, sl * length, sy * cl * length); s = (-sy * width, 0, cy * width)
        # a kite: base corner, two half diagonals
        u = tuple(f[i] * .5 + s[i] * .5 for i in range(3)); v = tuple(f[i] * .5 - s[i] * .5 for i in range(3))
        self.quad(p, u, v, c, 'leaf', 3)

    def plant(self, x, y, z, h, n=26, pot='#b06a48', tone=0):
        r = self.r
        self.prism(x, y, y + h * .22, z, h * .10, h * .14, 8, pot)
        greens = [['#4f7146', '#66854f', '#3e5f3f', '#7c9558'], ['#5c7a52', '#8a9a55', '#4a6b4c', '#a0a860'], ['#35564a', '#4b7160', '#2f4c42', '#5f866f']][tone % 3]
        for k in range(n):
            t = k / n
            yaw = k * 2.399 + r.random() * .5; lift = 1.35 - 1.5 * t + r.random() * .3; base = h * (.24 + .52 * (1 - t) * r.random())
            self.leaf((x, y + base, z), yaw, lift, h * (.36 + .2 * r.random()), h * .15, r.choice(greens))

    def chair(self, x, y, z, face, c):
        """face +1: the sitter looks to +x"""
        self.box(x - .22, x + .22, y + .43, y + .49, z - .22, z + .22, c, d=6)
        b = x - face * .24
        self.box(b - .025, b + .025, y + .55, y + .98, z - .2, z + .2, c, d=6)
        self.box(x - .02, x + .02, y + .06, y + .43, z - .02, z + .02, '#4a4f4c', 'metal', 3, 't')
        self.box(x - .24, x + .24, y + .03, y + .06, z - .02, z + .02, '#4a4f4c', 'metal', 3)
        self.box(x - .02, x + .02, y + .03, y + .06, z - .24, z + .24, '#4a4f4c', 'metal', 3)

    def desks(self, cx, y, z, top='#d9bb92', chair='#39534a', lamp=True, seats=True):
        """two people face to face"""
        self.box(cx - .78, cx + .78, y + .71, y + .75, z - .75, z + .75, top, 'wood')
        for sx in (-.72, .72):
            for sz in (-.7, .66): self.box(cx + sx - .02, cx + sx + .02, y, y + .71, z + sz, z + sz + .04, '#e8e3d9', 'metal', 3, 't')
        self.box(cx - .015, cx + .015, y + .75, y + 1.1, z - .72, z + .72, '#a9b8a5', d=6)
        for s in (-1, 1):
            m = cx + s * .22
            for dz in ((-.12,) if self.r.random() < .55 else (-.4, .28)):
                self.box(m - .015, m + .015, y + .88, y + 1.2, z + dz - .28, z + dz + .28, '#2b302f', d=6)
            self.box(cx + s * .5 - .1, cx + s * .5 + .1, y + .75, y + .765, z - .3, z + .08, '#efece4', d=4)
            if self.r.random() < .7: self.box(cx + s * .6 - .11, cx + s * .6 + .1, y + .75, y + .75 + .03 + self.r.random() * .08, z + .36, z + .62, self.r.choice(['#c98d5a', '#e9dfcb', '#7e9a93', '#a9543c', '#d8b25f']), d=4)
            if self.r.random() < .5: self.prism(cx + s * .42, y + .75, y + .85, z + .5, .035, .04, 6, self.r.choice(['#f2ede2', '#c2603f', '#33574b']), d=3)
            if seats:
                self.chair(cx + s * 1.12, y, z, -s, chair)
                self.seats.append(dict(f=self.floor, x=round(cx + s * 1.1, 2), z=round(z, 2), face=-s, sit=1))
        if lamp: self.pendant(cx, y + 2.28, z, 1.5)

    def pendant(self, x, y, z, w, drop=None):
        self.box(x - w / 2, x + w / 2, y, y + .07, z - .06, z + .06, '#30352f', 'metal', 4)
        self.quad((x - w / 2, y - .004, z - .06), (w, 0, 0), (0, 0, .12), '#ffe2ae', 'lamp', 3)
        self.quad((x - w / 2, y - .03, z + .061), (w, 0, 0), (0, .035, 0), '#ffe2ae', 'lamp', 3)
        top = drop if drop else 3.18 - 2.28
        for s in (-.42, .42): self.box(x + s * w - .006, x + s * w + .006, y + .07, y + top, z - .006, z + .006, '#30352f', d=1, skip='t')

    def globe(self, x, y, z, r, top):
        n = 10
        for j in range(5):
            a0, a1 = math.pi * j / 5 - math.pi / 2, math.pi * (j + 1) / 5 - math.pi / 2
            self.prism(x, y + r * math.sin(a0), y + r * math.sin(a1), z, max(.004, r * math.cos(a0)), max(.004, r * math.cos(a1)), n, '#ffe7bd', 'lamp', 2, False)
        self.box(x - .008, x + .008, y + r, top, z - .008, z + .008, '#30352f', d=1, skip='t')

    def shelf(self, x0, x1, y, h, z, rows=5, frame='#7a5236', full=.85):
        d = .3
        self.box(x0, x0 + .04, y, y + h, z, z + d, frame, 'wood', 6); self.box(x1 - .04, x1, y, y + h, z, z + d, frame, 'wood', 6)
        self.quad((x0, y, z + .01), (x1 - x0, 0, 0), (0, h, 0), '#5f4230', 'wood', 6)
        for k in range(rows + 1):
            yy = y + (h - .04) * k / rows
            self.box(x0 + .04, x1 - .04, yy, yy + .04, z, z + d, frame, 'wood', 6, skip='+-', under=yy > 10)
            if k == rows: break
            x = x0 + .07
            while x < x1 - .12:
                w = self.r.choice([.035, .045, .06, .08]); bh = (h / rows - .1) * (.62 + .36 * self.r.random())
                if self.r.random() < full:
                    self.box(x, min(x + w, x1 - .05), yy + .04, yy + .04 + bh, z + .06, z + .25, self.r.choice(['#b85c3e', '#d9c7a1', '#4f7a68', '#2f4a45', '#c9964f', '#8c9aa0', '#e8dfcc', '#7d4a3a', '#a9b18f']), d=2, skip='-', under=False)
                x += w + .006

    def board(self, x0, x1, y0, y1, z, notes=9):
        self.box(x0, x1, y0, y1, z, z + .04, '#f6f3ea', d=6)
        for _ in range(notes):
            w = .16 + .12 * self.r.random(); x = x0 + .1 + (x1 - x0 - .2 - w) * self.r.random(); yy = y0 + .08 + (y1 - y0 - .16 - w) * self.r.random()
            self.quad((x, yy, z + .045), (w, 0, 0), (0, w * self.r.choice([1, 1, .7, 1.3]), 0), self.r.choice(['#e0a85a', '#c8553a', '#7fa08c', '#efe0b6', '#94a9ad', '#33574b']), d=4)

    def sofa(self, x0, x1, y, z, c):
        self.box(x0, x1, y + .14, y + .42, z - .8, z, c, d=8); self.box(x0, x1, y + .42, y + .84, z - .8, z - .58, c, d=8)
        self.box(x0 - .16, x0, y + .1, y + .62, z - .8, z, c, d=8); self.box(x1, x1 + .16, y + .1, y + .62, z - .8, z, c, d=8)
        for k in range(1, int((x1 - x0) / .75)): self.box(x0 + k * .75 - .008, x0 + k * .75 + .008, y + .421, y + .43, z - .58, z, '#2a322f', d=2)

    def table(self, x, y, z, r, c='#e4d2b4', h=.73):
        self.prism(x, y + h - .04, y + h, z, r, r, 14, c, 'wood', 6)
        self.quad((x - r * .7, y + h + .001, z + r * .7), (r * 1.4, 0, 0), (0, 0, -r * 1.4), c, 'wood', 6)
        self.prism(x, y, y + h - .04, z, .05, .04, 6, '#3a403e', 'metal', 3, False); self.prism(x, y, y + .03, z, .28, .28, 10, '#3a403e', 'metal', 3)

    # ---- the building itself
    def window_wall(self, x0, x1, y0, y1, sill, head, bays, wall='#ece2d0'):
        z = DEEP
        self.quad((x0, y0, z), (x1 - x0, 0, 0), (0, sill, 0), wall)
        self.quad((x0, y0 + head, z), (x1 - x0, 0, 0), (0, y1 - y0 - head, 0), wall)
        w = (x1 - x0) / bays; pier = .34
        for k in range(bays + 1):
            c = x0 + k * w; a, b = max(x0, c - pier / 2), min(x1, c + pier / 2)
            self.quad((a, y0 + sill, z), (b - a, 0, 0), (0, head - sill, 0), wall)
            if a > x0: self.quad((a, y0 + sill, z - .28), (0, 0, .28), (0, head - sill, 0), wall, d=6)
            if b < x1: self.quad((b, y0 + sill, z), (0, 0, -.28), (0, head - sill, 0), wall, d=6)
        self.box(x0, x1, y0 + sill, y0 + sill + .05, z - .26, z + .1, '#dcc7a2', 'wood', 6)
        for k in range(bays):
            c = x0 + (k + .5) * w
            self.box(c - .025, c + .025, y0 + sill, y0 + head, z - .16, z - .1, '#33403b', 'metal', 3, 't')
            self.box(x0 + k * w + pier / 2, x0 + (k + 1) * w - pier / 2, y0 + head - .55, y0 + head - .51, z - .16, z - .1, '#33403b', 'metal', 3)

    def facade(self, side, y0, y1, door=False):
        x = XL if side < 0 else XR; o = side
        for k in range(6):
            z = -.06 - k * 1.17
            if door and k in (2,): continue
            self.box(min(x, x + o * .1), max(x, x + o * .1), y0, y1, z - .05, z + .02, '#33403b', 'metal', 4, 'tu', cut=k == 0)
        for h in ((.06, 1.0, 2.75) if y1 - y0 < 4 else (.06, 2.7, 3.9)):
            z1 = 0
            if door and h < 2: 
                self.box(min(x, x + o * .1), max(x, x + o * .1), y0 + h - .05, y0 + h, -1.23, 0, '#33403b', 'metal', 4); z1 = -3.6
            self.box(min(x, x + o * .1), max(x, x + o * .1), y0 + h - .05, y0 + h, DEEP, z1, '#33403b', 'metal', 4)
        if not door: # sun shades
            for h in (2.45, 2.8): self.box(min(x + o * .16, x + o * .72), max(x + o * .16, x + o * .72), y0 + h, y0 + h + .05, DEEP, 0, '#c9a06a', 'wood', 5, cut=True)

    def level(self, k):
        self.floor = k; y = FLOORS[k]; top = (FLOORS + [ROOF])[k + 1] - SLAB; h = top - y
        lobby = k == 0
        floors = ['#ded3bf', '#c79f72', '#9aa58f', '#c79f72', '#b88a6d', '#c9a87e', '#93a09a', '#cfae83']
        office = floors[k]; om = 'terrazzo' if lobby else 'wood' if k in (1, 3, 5, 7) else 'carpet'
        hall = '#ddd2be'
        # floor and ceiling
        self.quad((XL, y, 0), (-5 - XL, 0, 0), (0, 0, DEEP), office, om, 14); self.quad((5, y, 0), (XR - 5, 0, 0), (0, 0, DEEP), office, om, 14)
        self.quad((-5, y, 0), (10, 0, 0), (0, 0, HALL), hall, 'terrazzo', 16)
        ce = '#f1e9da'
        self.quad((XL, top, DEEP), (-5 - XL, 0, 0), (0, 0, -DEEP), ce, d=9); self.quad((5, top, DEEP), (XR - 5, 0, 0), (0, 0, -DEEP), ce, d=9); self.quad((-5, top, HALL), (10, 0, 0), (0, 0, -HALL), ce, d=9)
        # cut slab above, with the cut edge of the two outer walls
        self.quad((XL - .16, top, 0), (XR - XL + .32, 0, 0), (0, SLAB, 0), INK, 'cut', 1)
        for s in (-1, 1): self.quad((XL - .16 if s < 0 else XR + .16, top, DEEP if s < 0 else 0), (0, 0, 6 if s < 0 else -6), (0, SLAB, 0), '#cbbfa9', d=6)
        # core wall between the shafts
        g = '#467765'
        spans = [(-5, SHAFTS[0] - OPEN)] + [(SHAFTS[i] + OPEN, SHAFTS[i + 1] - OPEN) for i in range(2)] + [(SHAFTS[2] + OPEN, 5)]
        for a, b in spans:
            self.quad((a, y, HALL), (b - a, 0, 0), (0, h, 0), g, 'tile', 14)
            if a > -5: self.quad((a, y, HALL - .3), (0, 0, .3), (0, h, 0), '#3b4a43', d=6)
            if b < 5: self.quad((b, y, HALL), (0, 0, -.3), (0, h, 0), '#3b4a43', d=6)
        brass = '#c2944e'
        for c in SHAFTS:
            self.box(c - OPEN, c + OPEN, y + 2.32, y + 2.42, HALL - .08, HALL + .03, brass, 'metal', 6)
            for s in (-1, 1): self.box(c + s * .68 - .035, c + s * .68 + .035, y, y + 2.32, HALL - .06, HALL + .03, brass, 'metal', 6, 'tu')
            self.box(c - OPEN, c + OPEN, y - .02, y + .012, HALL - .22, HALL + .02, brass, 'metal', 5, 'u')
            self.box(c - OPEN, c + OPEN, top - .06, top, HALL - .08, HALL, '#2c3a35', 'metal', 5)
        # call button plate
        for c in (SHAFTS[0] + OPEN + .27, SHAFTS[1] + OPEN + .27): self.box(c - .07, c + .07, y + .95, y + 1.25, HALL, HALL + .02, brass, 'metal', 6)
        # unseen sides of the core keep the daylight out of the shafts
        for s in (-1, 1): self.quad((s * 5, y, HALL), (0, 0, DEEP - HALL), (0, h, 0), '#ece2d0', seen=False)
        if lobby:
            self.window_wall(XL, -5, y, top, .35, 4.1, 3); self.window_wall(5, XR, y, top, .35, 4.1, 3)
        else:
            self.window_wall(XL, -5, y, top, .82, 2.86, 3); self.window_wall(5, XR, y, top, .82, 2.86, 3)
        self.facade(-1, y, top, lobby); self.facade(1, y, top)
        # hall lights: two slim lines in the ceiling
        for x in (-3, 3) if not lobby else (): 
            self.box(x - 1.3, x + 1.3, top - .05, top, -1.7, -1.62, '#f7efdf', d=4, skip='t', under=False); self.quad((x - 1.3, top - .052, -1.72), (2.6, 0, 0), (0, 0, .12), '#ffe2ae', 'lamp', 3)
        getattr(self, 'fit%d' % (k + 1))(y, top)

    def fit1(self, y, top):
        for x, z, h, r in ((-9.9, -3.9, 3.35, .26), (-8.7, -2.2, 2.95, .2), (-7.4, -4.4, 3.6, .3), (-6.2, -2.7, 3.2, .22), (6.3, -4.2, 3.3, .24), (7.7, -2.4, 3.65, .3), (9.2, -3.9, 3.05, .22), (10.5, -2.6, 3.45, .2)): self.globe(x, y + h, z, r, top)
        # reception
        self.box(6.9, 10.1, 0, 1.08, -3.7, -3.05, '#8a5a3c', 'wood', 12); self.box(6.8, 10.2, 1.08, 1.14, -3.8, -2.95, '#efe6d6', 'terrazzo', 10)
        for k in range(16): self.box(6.95 + k * .2, 6.99 + k * .2, 0, 1.06, -3.05, -3.0, '#6f452d', 'wood', 4, 'tu')
        self.box(9.3, 9.36, 1.14, 1.5, -3.5, -3.0, '#2b302f', d=5); self.plant(10.85, 0, -4.7, 2.7, 40, '#d8cfbd', 2); self.plant(5.75, 0, -5.1, 2.0, 30, '#b06a48')
        self.plant(-10.7, 0, -5.0, 3.0, 44, '#d8cfbd', 2); self.plant(-5.6, 0, -5.2, 1.8, 26, '#33574b', 1)
        # bench
        self.box(-9.2, -6.6, .38, .46, -5.35, -4.85, '#a8744a', 'wood', 8); self.box(-9.0, -8.92, 0, .38, -5.3, -4.9, '#3a403e', 'metal', 3); self.box(-6.88, -6.8, 0, .38, -5.3, -4.9, '#3a403e', 'metal', 3)
        # entrance portal and mat
        x = XL
        self.box(x - .5, x + .3, 2.5, 2.7, -3.7, -1.15, '#c2944e', 'metal', 8)
        for z in (-3.7, -1.25): self.box(x - .5, x + .3, 0, 2.5, z, z + .1, '#c2944e', 'metal', 8, 't')
        self.quad((x + .3, .008, -1.35), (2.1, 0, 0), (0, 0, -2.2), '#54665d', 'carpet')

    def fit2(self, y, top):
        self.desks(-8.7, y, -1.3); self.desks(-8.7, y, -4.0); self.desks(8.4, y, -1.3); self.desks(8.4, y, -4.0)
        self.plant(-10.9, y, -5.2, 1.5); self.plant(11.0, y, -5.3, 1.3, tone=1); self.plant(5.7, y, -5.3, 1.7, tone=2); self.plant(-6.1, y, -5.4, 1.0)

    def fit3(self, y, top):
        self.desks(-8.7, y, -1.3, '#e9dfcc', '#b0583c'); self.desks(8.4, y, -1.3, '#e9dfcc', '#b0583c'); self.desks(8.4, y, -4.0, '#e9dfcc', '#b0583c')
        self.shelf(-10.9, -9.3, y, 2.2, -5.95); self.shelf(-9.2, -7.6, y, 2.2, -5.95); self.shelf(-7.5, -5.9, y, 2.2, -5.95)
        self.table(-8.5, y, -4.2, .62); self.chair(-9.5, y, -4.2, 1, '#d2a254'); self.chair(-7.5, y, -4.2, -1, '#d2a254')
        for s in (-1, 1): self.seats.append(dict(f=2, x=-8.5 + s, z=-4.2, face=-s, sit=1))
        self.pendant(-8.5, y + 2.0, -4.2, .7, 1.18); self.plant(11.0, y, -5.2, 1.6)

    def fit4(self, y, top):
        self.desks(-8.7, y, -1.3, '#caa070', '#3d4442'); self.desks(-8.7, y, -4.0, '#caa070', '#3d4442'); self.desks(8.4, y, -4.0, '#caa070', '#3d4442')
        self.sofa(6.6, 8.9, y, -1.5, '#b9694a'); self.table(9.8, y, -1.2, .34, '#efe6d6', .45); self.plant(10.9, y, -2.6, 1.6, tone=1)
        self.pendant(7.8, y + 2.28, -1.4, 1.2); self.plant(-11.0, y, -5.4, 1.2, tone=2)
        self.seats += [dict(f=3, x=7.1, z=-1.55, face=0, sit=1), dict(f=3, x=8.3, z=-1.55, face=0, sit=1)]

    def fit5(self, y, top):
        self.desks(-8.7, y, -1.3); self.desks(8.4, y, -1.3); self.desks(-8.7, y, -4.0)
        self.board(6.0, 8.2, y + .95, y + 2.2, -5.9, 14); self.board(8.6, 10.6, y + .95, y + 2.2, -5.9, 9)
        self.table(8.3, y, -4.0, .8, '#d9bb92'); 
        for s in (-1, 1): self.chair(8.3 + s * 1.15, y, -4.0, -s, '#39534a'); self.seats.append(dict(f=4, x=8.3 + s * 1.13, z=-4.0, face=-s, sit=1))
        self.pendant(8.3, y + 2.15, -4.0, 1.1, 1.03); self.plant(-6.0, y, -5.3, 1.7); self.plant(-10.9, y, -5.4, 1.2, tone=1)

    def fit6(self, y, top):
        self.desks(-8.7, y, -1.3, '#e9dfcc', '#cf9f4d'); self.desks(-8.7, y, -4.0, '#e9dfcc', '#cf9f4d'); self.desks(8.4, y, -1.3, '#e9dfcc', '#cf9f4d')
        self.shelf(5.9, 7.5, y, 2.5, -5.95, 6); self.shelf(7.6, 9.2, y, 2.5, -5.95, 6); self.shelf(9.3, 10.9, y, 2.5, -5.95, 6)
        self.sofa(7.2, 9.6, y, -3.8, '#4f7a68'); self.pendant(8.4, y + 2.28, -4.0, 1.4); self.plant(-6.0, y, -5.4, 1.3, tone=2); self.plant(5.6, y, -3.0, 1.1, tone=1)
        self.seats += [dict(f=5, x=7.8, z=-3.85, face=0, sit=1), dict(f=5, x=9.0, z=-3.85, face=0, sit=1)]

    def fit7(self, y, top):
        self.desks(-8.7, y, -1.3, '#caa070', '#8f4c37'); self.desks(8.4, y, -1.3, '#caa070', '#8f4c37'); self.desks(8.4, y, -4.0, '#caa070', '#8f4c37')
        self.board(-10.8, -8.2, y + .95, y + 2.3, -5.9, 16)
        self.table(-8.6, y, -4.0, .85, '#efe6d6')
        for s in (-1, 1): self.chair(-8.6 + s * 1.2, y, -4.0, -s, '#8f4c37'); self.seats.append(dict(f=6, x=-8.6 + s * 1.18, z=-4.0, face=-s, sit=1))
        self.pendant(-8.6, y + 2.15, -4.0, 1.2, 1.03); self.plant(-6.0, y, -5.2, 1.5, tone=1); self.plant(10.9, y, -5.3, 1.7)

    def fit8(self, y, top):
        self.desks(-8.7, y, -1.3); self.desks(-8.7, y, -4.0); self.desks(8.4, y, -4.0)
        for x, z, h, t in ((6.0, -1.0, 1.5, 0), (10.9, -1.1, 1.9, 2), (5.9, -5.2, 2.0, 1), (11.0, -5.2, 1.6, 0), (-6.1, -5.3, 1.6, 2)): self.plant(x, y, z, h, 32, '#d8cfbd' if t else '#b06a48', t)
        self.sofa(7.2, 9.5, y, -1.4, '#cbb389'); self.pendant(8.3, y + 2.28, -1.4, 1.3)
        self.seats += [dict(f=7, x=7.7, z=-1.45, face=0, sit=1), dict(f=7, x=8.9, z=-1.45, face=0, sit=1)]

    def shell(self):
        """shafts, pit, machine room, roof, street"""
        self.floor = 9; r = self.r
        low, high = -1.9, ROOF + .3
        for c in SHAFTS:
            wall = '#8a8171'
            n = 9
            for k in range(n):
                a, b = low + (high - low) * k / n, low + (high - low) * (k + 1) / n
                self.quad((c - 1.3, a, DEEP), (2.6, 0, 0), (0, b - a, 0), wall, 'shaft', 7)
                self.quad((c - 1.3, a, DEEP), (0, 0, HALL - DEEP - .3), (0, b - a, 0), wall, 'shaft', 7); self.quad((c + 1.3, a, HALL - .3), (0, 0, DEEP - HALL + .3), (0, b - a, 0), wall, 'shaft', 7)
            for s in (-1, 1): self.box(c + s * 1.16 - .03, c + s * 1.16 + .03, low, high, -4.95, -4.85, '#a7a89f', 'metal', 3, 'tu')
            for y in FLOORS[1:]: self.box(c - 1.3, c + 1.3, y - .34, y - .22, DEEP, DEEP + .1, '#6e6a5f', 'metal', 3)
            self.quad((c - 1.3, low, HALL), (2.6, 0, 0), (0, 0, DEEP - HALL), '#6f675a', 'shaft', 6)
            for s in (-.45, .45): self.prism(c + s, low, low + .75, -4.9, .1, .1, 8, '#c2944e', 'metal', 4)
            # pit is open to the viewer: its cut front
        # pit walls (cut) and foundation
        x0 = SHAFTS[0] - 1.3; x1 = SHAFTS[2] + 1.3
        self.quad((XL - .16, -.42, 0), (x0 - XL + .16, 0, 0), (0, .42, 0), INK, 'cut', 1); self.quad((x1, -.42, 0), (XR + .16 - x1, 0, 0), (0, .42, 0), INK, 'cut', 1)
        self.quad((x0, -.42, 0), (x1 - x0, 0, 0), (0, .42, 0), INK, 'cut', 1)
        # soil, a few layers
        soil = ['#6d5240', '#5d4637', '#4b392f', '#3c2f28', '#2f2622']; ys = [-.42, -1.5, -2.9, -4.6, -6.8, -14]
        for k in range(5): self.quad((-90, ys[k + 1], -.001), (180, 0, 0), (0, ys[k] - ys[k + 1], 0), soil[k], 'soil', .4)
        # street
        for a, b in ((-90, XL - .16), (XR + .16, 90)):
            self.quad((a, -.06, 0), (b - a, 0, 0), (0, 0, -9), '#cfc4b2', 'pave', 4); self.quad((a, -.42, 0), (b - a, 0, 0), (0, .36, 0), INK, 'cut', 1)
            self.quad((a, -.12, -9), (b - a, 0, 0), (0, 0, -9), '#8c8a83', 'pave', 2)
        # roof
        self.floor = 8
        for a, b in ((XL, -5), (5, XR)): self.quad((a, ROOF, 0), (b - a, 0, 0), (0, 0, DEEP), '#d8ccb8', 'pave', 10)
        for s in (-1, 1):
            a, b = (XL - .16, XL + .12) if s < 0 else (XR - .12, XR + .16)
            self.box(a, b, ROOF, ROOF + .75, DEEP, 0, '#d9ccb6', d=8, cut=True, under=False)
        self.box(XL, -5.2, ROOF, ROOF + .75, DEEP - .2, DEEP, '#d9ccb6', d=8, under=False); self.box(5.2, XR, ROOF, ROOF + .75, DEEP - .2, DEEP, '#d9ccb6', d=8, under=False)
        # machine room
        y, t = ROOF, ROOF + 2.7
        self.quad((-5, y, 0), (10, 0, 0), (0, 0, DEEP), '#a59c8b', 'pave', 9); self.quad((-5, y, DEEP), (10, 0, 0), (0, 2.7, 0), '#cfc4b0', d=9)
        self.quad((-5, t, DEEP), (10, 0, 0), (0, 0, -DEEP), '#cfc4b0', d=6)
        for s in (-1, 1):
            self.quad((s * 5, y, DEEP if s < 0 else 0), (0, 0, -DEEP if s < 0 else DEEP), (0, 2.7, 0), '#cfc4b0', d=8)
            self.quad((s * 5 + s * .22, y, 0 if s > 0 else DEEP), (0, 0, DEEP if s > 0 else -DEEP), (0, 2.7, 0), '#467765', 'tile', 9)
            self.quad((min(s * 5, s * 5.22), y, 0), (.22, 0, 0), (0, 2.7, 0), INK, 'cut', 1)
        self.quad((-5.4, t, 0), (10.8, 0, 0), (0, .3, 0), INK, 'cut', 1); self.quad((-5.4, t + .3, 0), (10.8, 0, 0), (0, 0, DEEP - .3), '#d8ccb8', 'pave', 6)
        for c in SHAFTS:
            self.box(c - 1.2, c + 1.2, y, y + .3, -5.3, -4.4, '#4d5450', 'metal', 7); self.box(c + .15, c + 1.05, y + .3, y + .95, -5.6, -5.0, '#467765', 'metal', 8)
            for k in range(6): self.box(c + .22 + k * .14, c + .26 + k * .14, y + .32, y + 1.0, -5.0, -4.96, '#355a4d', 'metal', 3, 'tu')
        for x in (-4.45, 4.0): self.box(x, x + .5, y, y + 1.9, -5.9, -5.4, '#d6d2c6', 'metal', 8)
        for x in (-1.45, 1.45): self.box(x - .7, x + .7, t - .06, t, -2.6, -2.5, '#f7efdf', d=4, skip='t'); self.quad((x - .7, t - .062, -2.62), (1.4, 0, 0), (0, 0, .14), '#ffe2ae', 'lamp', 3)
        # roof garden
        for a, b in ((-11.2, -6.0),):
            self.box(a, b, y, y + .5, -5.6, -4.6, '#a8744a', 'wood', 7, under=False); self.box(a, b, y, y + .42, -1.5, -.8, '#a8744a', 'wood', 7, under=False)
            for z in (-5.1, -1.15):
                for k in range(46):
                    self.leaf((a + .15 + (b - a - .3) * r.random(), y + .42, z + .3 * (r.random() - .5)), r.random() * 6.28, 1.0 + .5 * r.random(), .5 + .6 * r.random(), .09, r.choice(['#7f8f4f', '#a3a55c', '#5f7d4c', '#c0b269', '#4f7046']))
        self.box(-9.6, -7.4, y + .4, y + .46, -3.4, -2.9, '#c08d5c', 'wood', 7); self.box(-9.4, -9.3, y, y + .4, -3.35, -2.95, '#3a403e', d=3); self.box(-7.7, -7.6, y, y + .4, -3.35, -2.95, '#3a403e', d=3)
        # water tank
        for s in ((7.5, -3.9), (9.5, -3.9), (7.5, -2.5), (9.5, -2.5)): self.box(s[0] - .05, s[0] + .05, y, y + 1.0, s[1] - .05, s[1] + .05, '#3a403e', 'metal', 3, 't')
        self.box(7.3, 9.7, y + .95, y + 1.05, -4.1, -2.3, '#3a403e', 'metal', 4); self.prism(8.5, y + 1.05, y + 2.7, -3.2, 1.05, 1.0, 18, '#a8744a', 'wood', 8, False); self.prism(8.5, y + 2.7, y + 3.25, -3.2, 1.12, .06, 18, '#5b6d64', 'metal', 7, False)
        for h in (1.35, 1.9, 2.45): self.prism(8.5, y + h, y + h + .05, -3.2, 1.07, 1.07, 18, '#3a403e', 'metal', 3, False)
        self.floor = 9
        # trees on the street
        for x, z, h, t in ((-17.6, -3.4, 6.4, 0), (17.4, -3.2, 7.2, 1), (26.5, -4.6, 6.0, 0), (-29, -4.8, 7.0, 1), (37, -4, 6.6, 1), (-41, -4, 6.4, 0)):
            self.prism(x, -.06, h * .5, z, .15, .09, 7, '#6f5a48', d=4, top=False)
            for a in range(4):
                yaw = a * 1.7 + r.random(); L = h * .3
                self.quad((x, h * .42, z), (math.cos(yaw) * L, L * .9, math.sin(yaw) * L * .6), (.06, 0, .06), '#6f5a48', d=3)
            tones = [['#7d9155', '#93a35f', '#66804c', '#a9b06b', '#5a7447'], ['#8d9a56', '#a7a45c', '#74884e', '#bfae66', '#66804c']][t]
            clumps = [(0, .74, 0, .23)] + [(math.cos(i * 1.26 + x) * .17, .66 + .12 * r.random(), math.sin(i * 1.26 + x) * .15, .13 + .05 * r.random()) for i in range(5)] + [(.04, .9, 0, .13)]
            for _ in range(620):
                cx, cy, cz, cr = clumps[int(r.random() ** 1.3 * len(clumps))]
                u, v, w = r.gauss(0, 1), r.gauss(0, 1), r.gauss(0, 1); n = math.sqrt(u * u + v * v + w * w) + 1e-6; q = r.random() ** .33
                self.leaf((x + (cx + u / n * q * cr) * h, (cy + v / n * q * cr * .9) * h, z + (cz + w / n * q * cr) * h), r.random() * 6.28, r.random() * 2 - 1, .5, .4, r.choice(tones))
        for x in (-22.5, 21.6):
            self.box(x - .05, x + .05, -.06, 4.2, -5.05, -4.95, '#33403b', 'metal', 3); self.box(x - .05, x + .75, 4.2, 4.28, -5.06, -4.94, '#33403b', 'metal', 3)
        for x in (-19.8, 19.4): self.box(x - .9, x + .9, .36, .43, -4.4, -4.0, '#a8744a', 'wood', 5); self.box(x - .7, x - .63, -.06, .36, -4.38, -4.02, '#3a403e', d=3); self.box(x + .63, x + .7, -.06, .36, -4.38, -4.02, '#3a403e', d=3)

    def arrays(self):
        k = np.array(self.S); a = lambda v, t=np.float32: np.array(v, t)
        return dict(P=a(self.P), U=a(self.U), V=a(self.V), C=a(self.C, np.uint8), M=a(self.M, np.uint8), F=a(self.F, np.uint8), D=a(self.D), S=k)


def pack(A, size=2048, scale=1.0):
    """shelf packing: each quad gets w x h texels plus a one-texel border on every side"""
    lu, lv = np.linalg.norm(A['U'], axis=1), np.linalg.norm(A['V'], axis=1)
    w = np.clip(np.ceil(lu * A['D'] * scale), 2, size - 4).astype(int); h = np.clip(np.ceil(lv * A['D'] * scale), 2, size - 4).astype(int)
    flip = h > w; W, H = np.where(flip, h, w) + 2, np.where(flip, w, h) + 2
    order = np.lexsort((-W, -H)); x = y = shelf = 0; at = np.zeros((len(W), 2), int)
    for i in order:
        if x + W[i] > size: y += shelf; x = 0; shelf = 0
        if shelf == 0: shelf = H[i]
        at[i] = (x, y); x += W[i]
    used = y + shelf
    return at + 1, w, h, flip, used


def build():
    m = Model()
    for k in range(8): m.level(k)
    m.shell()
    return m


def preview(A, out, W=1440, H=900, cam=(-7.0, 13.0, 78), look=(-7.0, 14.6), f=2.35):
    """a rough look at the composition; the real light comes from the bake"""
    import struct, zlib
    L = np.array([-.8, .40, -.42]); L /= np.linalg.norm(L)
    img = np.zeros((H, W, 3)); g = np.linspace(0, 1, H)[:, None]; img[:] = ((1 - g) * np.array([.70, .80, .78]) + g * np.array([.98, .86, .70]))[:, None]
    zb = np.full((H, W), -1e9); n = np.cross(A['U'], A['V']); n /= np.linalg.norm(n, axis=1, keepdims=True) + 1e-9
    for i in np.nonzero(A['S'])[0]:
        q = np.array([A['P'][i], A['P'][i] + A['U'][i], A['P'][i] + A['U'][i] + A['V'][i], A['P'][i] + A['V'][i]]); d = cam[2] - q[:, 2]
        s = f * H / d; X = W / 2 + (q[:, 0] - look[0]) * s; Y = H / 2 - (q[:, 1] - look[1]) * s
        if A['M'][i] != 7 and n[i] @ (np.array(cam) - q[0]) <= 0: continue
        for t in ((0, 1, 2), (0, 2, 3)):
            a, b, c = t; x0, x1 = max(0, int(X[list(t)].min())), min(W, int(X[list(t)].max()) + 1); y0, y1 = max(0, int(Y[list(t)].min())), min(H, int(Y[list(t)].max()) + 1)
            if x1 <= x0 or y1 <= y0: continue
            den = (Y[b] - Y[c]) * (X[a] - X[c]) + (X[c] - X[b]) * (Y[a] - Y[c])
            if abs(den) < 1e-9: continue
            gx, gy = np.meshgrid(np.arange(x0, x1) + .5, np.arange(y0, y1) + .5)
            l0 = ((Y[b] - Y[c]) * (gx - X[c]) + (X[c] - X[b]) * (gy - Y[c])) / den; l1 = ((Y[c] - Y[a]) * (gx - X[c]) + (X[a] - X[c]) * (gy - Y[c])) / den; l2 = 1 - l0 - l1
            z = -(l0 * d[a] + l1 * d[b] + l2 * d[c]); k = (l0 >= 0) & (l1 >= 0) & (l2 >= 0) & (z > zb[y0:y1, x0:x1])
            if k.any():
                zb[y0:y1, x0:x1][k] = z[k]; lit = 1.15 if A['M'][i] == 6 else 1 if A['M'][i] == 5 else .16 if A['M'][i] == 9 else .62 + .3 * max(0, n[i] @ L) + .12 * n[i][1]
                img[y0:y1, x0:x1][k] = A['C'][i] / 255 * lit
    a = (np.clip(img, 0, 1) * 255).astype(np.uint8); raw = b''.join(b'\0' + a[y].tobytes() for y in range(H))
    ck = lambda t, d: struct.pack('>I', len(d)) + t + d + struct.pack('>I', zlib.crc32(t + d))
    open(out, 'wb').write(b'\x89PNG\r\n\x1a\n' + ck(b'IHDR', struct.pack('>IIBBBBB', W, H, 8, 2, 0, 0, 0)) + ck(b'IDAT', zlib.compress(raw, 6)) + ck(b'IEND', b''))


if __name__ == '__main__':
    out = sys.argv[1]; m = build(); A = m.arrays()
    at, w, h, flip, used = pack(A)
    print('quads', len(A['P']), 'seen', int(A['S'].sum()), 'atlas used', used, '/ 2048'); print('seats', len(m.seats))
    cnt = np.bincount(A['F']); print('per floor', cnt.tolist())
    json.dump(m.seats, open(out + '/seats.json', 'w'))
    preview(A, out + '/preview.png')
