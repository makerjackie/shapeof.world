"""Builds the movement for the watch-movement world.

  See README.md: python build.py layout.json movement.glb engraving.ttf
"""
import json, sys
from solid import *
from parts_small import *

L = json.load(open(sys.argv[1])); FONT = sys.argv[3]; W = {w['id']: w for w in L['wheels']}
at = lambda k: (W[k]['x'], W[k]['y'])
BAR, CEN, THI, FOU, ESC = map(at, ('barrel', 'center', 'third', 'fourth', 'escape'))
FORK, BAL = tuple(L['fork']), tuple(L['balance']); R = L['plate']
RATCHET_R, CROWN_R = 4.0, 3.1
KX = BAR[0] + math.sqrt((RATCHET_R + CROWN_R) ** 2 - BAR[1] ** 2); KEY = (KX, 0.0)
nodes = []
def node(name, at_xy, mesh, z=0): nodes.append((name, (at_xy[0], at_xy[1], z), mesh))
def local(turn): return lambda p: (math.cos(turn) * p[0] - math.sin(turn) * p[1], math.sin(turn) * p[0] + math.cos(turn) * p[1])
lever = local(L['turn'])
def esc_world(p): q = lever(p); return (ESC[0] + q[0], ESC[1] + q[1])
C = lambda p, r: circle(p[0], p[1], r)

# ---- heights ---------------------------------------------------------------
DECK, TOP = 2.2, 3.05            # underside and top of the bridges
Z = dict(barrel=(.22, .62), center=(1.52, 1.72), third=(.8, .98), fourth=(1.17, 1.33), escape=(1.72, 1.92), fork=(1.72, 1.94))

# ---- main plate ------------------------------------------------------------
disc = circle(0, 0, R, 360)
pocket = smooth(unary_union([C(ESC, 2.95), C(FORK, 1.75), LineString([ESC, FORK]).buffer(1.5)]), .5)
well = C(BAL, 5.35)
barrel_sink = C(BAR, 5.75)
bores = unary_union([C(p, .4) for p in (CEN, THI, FOU, ESC, FORK, BAL)] + [C(BAR, .7)])
recess = unary_union([pocket, well, barrel_sink])
plate = Mesh()
upper = disc.difference(recess).difference(bores)
plate.prism(upper, -.3, 0, 'plate', 'satin', 'bevel', b=.07)
# A window under the balance, so it can be seen beating from the dial side too; one bar carries its lower bearing.
spine = math.atan2(BAL[1], BAL[0]); bar = LineString([(BAL[0] - 6 * math.cos(spine), BAL[1] - 6 * math.sin(spine)), (BAL[0] + 6 * math.cos(spine), BAL[1] + 6 * math.sin(spine))]).buffer(1.0)
window = smooth(C(BAL, 4.7).difference(fillet(unary_union([bar, C(BAL, 1.35)]), .7)).difference(C(FORK, 2.0)), .35)
lower = disc.difference(bores).difference(window)
plate.cap(recess.intersection(lower), -.3, 'plate')
plate.prism(lower, -1.15, -.3, 'plate', 'satin', 'bevel', under=.1, bottom='plate')
plate.prism(ring_poly(0, 0, R - .02, R + .32, 360), -.95, -.42, 'bevel', 'bevel', b=.05, under=.05)
for p in (THI, FOU, ESC, FORK): plate.merge(jewel(Mesh(), 0, 0, 0, .4, 0), (p[0], p[1], 0 if p in (THI, FOU) else -.3))
plate.merge(jewel(Mesh(), 0, 0, 0, .5, .2), (*CEN, 0)); plate.merge(jewel(Mesh(), 0, 0, 0, .5, .25), (*BAL, -.3))
for a in (-127,): plate.merge(screw(sink(Mesh(), 0, 0, 0, .62, .12), 0, 0, -.12, .5, a, .17), (13.4 * math.cos(math.radians(a)), 13.4 * math.sin(math.radians(a)), 0))
under = Mesh()                    # what the dial side of the plate shows
for p in (THI, FOU, ESC, FORK, BAL): under.merge(jewel(Mesh(), 0, 0, 1.15, .4, .22), (p[0], -p[1], 0))
under.merge(jewel(Mesh(), 0, 0, 1.15, .5, .26, .2), (CEN[0], -CEN[1], 0)); under.lathe([(1.05, 1.13), (1.05, 1.22), (1.0, 1.27), (.6, 1.27), (.56, 1.0)], 'brassPolish', 48, (BAR[0], -BAR[1]))
under.lathe([(.2, 1.1), (.2, 2.08), (.15, 2.12), (0, 2.12)], 'steelPolish', 24, (2.4 * math.cos(math.radians(-62)), 2.4 * math.sin(math.radians(-62))))
for a in (18, 128, 205, 292): under.merge(screw(sink(Mesh(), 0, 0, 1.15, .66, .12), 0, 0, 1.03, .52, a, .16), (13.3 * math.cos(math.radians(a)), 13.3 * math.sin(math.radians(a)), 0))
plate.merge(under.tilt([[1, 0, 0], [0, -1, 0], [0, 0, -1]]))
node('plate', (0, 0), plate)

# ---- barrel ----------------------------------------------------------------
b = Mesh(); g = gear_outline(96, W['barrel']['module'])
b.prism(g.difference(circle(0, 0, .5)), *Z['barrel'], 'brass', 'brassPolish', 'brassPolish', b=.035, under=.03)
b.lathe([(4.86, .62), (4.86, 1.26), (4.82, 1.3), (4.64, 1.3), (4.6, 1.26), (4.6, .62)], 'brassPolish', 144); node('barrel', BAR, b)
b = Mesh(); b.prism(ring_poly(0, 0, .66, 4.78, 144), 1.3, 1.42, 'brass', 'brassPolish', 'brassPolish', b=.04); b.lathe([(1.05, 1.42), (1.05, 1.48), (1.0, 1.52), (.66, 1.52)], 'brassPolish', 48); node('barrelLid', BAR, b)
b = Mesh(); b.lathe([(0, -1.4), (.5, -1.4), (.5, .56), (.72, .6), (.72, 1.22), (.5, 1.27), (.5, 1.7), (.42, 1.76)], 'steelPolish', 40); b.prism(box(-.3, -.3, .3, .3), 1.7, 3.2, 'steelPolish', 'steelPolish', b=.04); node('arbor', BAR, b)

# ---- going train -----------------------------------------------------------
w = train_wheel(Mesh(), 80, W['center']['module'], *Z['center'], hub=.8, phase=0)
pinion(w, 12, .11, .14, .74); arbor(w, .0, DECK + .0, .3, .14, .5); w.lathe([(0, -3.75), (.13, -3.75), (.15, -3.7), (.15, 0)], 'steelPolish', 24); node('center', CEN, w)
w = train_wheel(Mesh(), 75, W['third']['module'], *Z['third'], hub=.56); pinion(w, 10, .09, 1.36, 1.9); arbor(w, .05, DECK - .05, .17); node('third', THI, w)
w = train_wheel(Mesh(), 96, W['fourth']['module'], *Z['fourth'], hub=.5); pinion(w, 10, .08, .62, 1.12); arbor(w, .05, DECK - .05, .16); w.lathe([(0, -2.76), (.05, -2.76), (.06, -2.72), (.06, 0)], 'steelPolish', 16); node('fourth', FOU, w)

# ---- escape wheel ----------------------------------------------------------
tooth = Polygon(L['tooth']); teeth = [affinity.rotate(tooth, i * 360 / L['teeth'], origin=(0, 0)) for i in range(L['teeth'])]
root = 1.79; rim = ring_poly(0, 0, 1.44, root, 180)
body = unary_union(teeth + [rim, circle(0, 0, .46)])
body = unary_union([body] + [stroke([(0, 0), (1.6 * math.cos(a), 1.6 * math.sin(a))], .2) for a in (math.radians(45 + 90 * i) for i in range(4))])
inner = body.intersection(circle(0, 0, 1.6)); inner = fillet(inner, .16).intersection(circle(0, 0, 1.6)); body = unary_union([body, inner])
e = Mesh(); e.prism(body.difference(circle(0, 0, .1)), *Z['escape'], 'steel', 'steelPolish', 'steelPolish', b=.022, under=.022)
e.lathe([(.32, 1.92), (.32, 1.99), (.28, 2.03), (.1, 2.03)], 'steel', 40)
pinion(e, 6, .066, 1.0, 1.6, L['escapePinion']); arbor(e, -.24, DECK - .02, .13, .05, .2); node('escape', ESC, e)

# ---- pallet fork (own frame: staff at the origin, balance along +y) --------
P = L['pallet']; D = L['lever']; rel = lambda p: (p[0] - P[0], p[1] - P[1])
entry, exit_ = [Polygon([rel(p) for p in L[k]]) for k in ('entry', 'exit')]
def mid(s): c = list(s.exterior.coords); return ((c[2][0] + c[3][0]) / 2, (c[2][1] + c[3][1]) / 2)
def holder(s):
    """Steel around the outer half of a stone, open towards the wheel."""
    c = [np.array(q) for q in list(s.exterior.coords)[:4]]; back = (c[2] + c[3]) / 2; front = (c[0] + c[1]) / 2; u = (back - front) / np.linalg.norm(back - front)
    return LineString([tuple(front + u * .47), tuple(back + u * .02)]).buffer(.27, cap_style='flat').buffer(.09, quad_segs=8).buffer(-.05, quad_segs=8), tuple(back - u * .22)
he, me = holder(entry); hx, mx = holder(exit_)
arms = unary_union([LineString(curve([me, (me[0] * .62, .26 + me[1] * .25), (0, .06)])).buffer(.17), LineString(curve([mx, (mx[0] * .62, .26 + mx[1] * .25), (0, .06)])).buffer(.17), circle(0, 0, .46), he, hx])
pr, pd = L['pinR'], L['pin']; clear = pd + .02
head = unary_union([Polygon([(-.17, D - pr - 1.5), (.17, D - pr - 1.5), (.5, D - pr - .25), (.74, D - pr + .42), (-.74, D - pr + .42), (-.5, D - pr - .25)]), stroke([(0, 0), (0, D - pr - .6)], .3)])
slot = box(-clear, D - pr - pd - .1, clear, D)
def bankside(sign):
    a = math.radians(-sign * L['bank']); cx, cy = (-math.sin(a) * D, math.cos(a) * D)
    return circle(cx, cy, pr + pd + .035, 160).intersection(box(-5 if sign > 0 else 0, 0, 0 if sign > 0 else 5, 9))
head = head.difference(slot).difference(bankside(1)).difference(bankside(-1))
taper = Polygon([(-.2, 0), (.2, 0), (.13, D - pr - .9), (-.13, D - pr - .9)])
fork = fillet(unary_union([arms, taper, head]), .13).difference(slot).difference(bankside(1)).difference(bankside(-1))
fork = max(polys(fork), key=lambda p: p.area)
stones = unary_union([entry, exit_]).buffer(.006)
f = Mesh(); f.prism(fork.difference(stones).difference(circle(0, 0, .09)), *Z['fork'], 'steelLine', 'steelPolish', 'steelPolish', b=.055, under=.04)
for s in (entry, exit_): f.prism(s, 1.63, 2.03, 'ruby', 'ruby', b=.018, under=.018)
f.prism(Polygon([(-.09, D - pr - .62), (.09, D - pr - .62), (.045, D - .74), (0, D - .62), (-.045, D - .74)]), 1.5, 1.62, 'brass', 'brassPolish', b=.02)
f.lathe([(.05, 1.4), (.1, 1.4), (.1, 1.74)], 'brassPolish', 16, (0, D - pr - .45))
f.lathe([(.24, 1.94), (.24, 2.0), (.2, 2.04), (.1, 2.04)], 'steel', 32); arbor(f, -.24, DECK - .02, .12, .05, .2)
node('fork', FORK, f)

# ---- balance ---------------------------------------------------------------
q = Mesh(); RO, RI = 4.55, 3.98
arms = [math.radians(L['line'] + 0 + 120 * i) for i in range(3)]      # one arm points away from the fork at rest
rim = ring_poly(0, 0, RI, RO, 260)
q.prism(rim, 2.52, 3.02, 'brass', 'brassPolish', 'brassPolish', b=.06, under=.05)
spokes = unary_union([stroke([(0, 0), (4.1 * math.cos(a), 4.1 * math.sin(a))], .3) for a in arms] + [circle(0, 0, .5)])
spokes = fillet(unary_union([spokes, ring_poly(0, 0, RI - .02, RI + .2, 260)]), .24).intersection(circle(0, 0, RI + .01, 260))
q.prism(spokes.difference(circle(0, 0, .16)), 2.6, 2.8, 'brass', 'brassPolish', 'brassPolish', b=.04, under=.03)
for i in range(18):
    a = 2 * math.pi * i / 18 + math.radians(L['line'] + 10); s = Mesh()
    s.lathe([(.075, -.12), (.075, .08), (.17, .08), (.185, .1), (.185, .3), (.155, .335), (0, .335)], 'gold', 24)
    c, n = math.cos(a), math.sin(a); s.tilt([[-n, 0, c], [c, 0, n], [0, 1, 0]]); q.merge(s, (RO * c, RO * n, 2.77))
line = math.radians(L['line'] + 180); u = (math.cos(line), math.sin(line)); pin = (u[0] * pr, u[1] * pr)
table = fillet(unary_union([circle(0, 0, .5), stroke([(0, 0), pin], .22), circle(*pin, .225)]), .14)
q.prism(table.difference(circle(*pin, pd)), 2.12, 2.26, 'steel', 'steelPolish', 'steelPolish', b=.025, under=.02)
q.prism(circle(*pin, pd, 40), 1.6, 2.3, 'ruby', 'ruby', b=.02, under=.02)
safety = circle(0, 0, .74, 80).difference(circle(u[0] * .92, u[1] * .92, .34)).difference(circle(0, 0, .1))
q.prism(safety, 1.46, 1.66, 'steelPolish', 'steelPolish', b=.02, under=.02)
q.lathe([(.3, 1.6), (.3, 2.62)], 'steelPolish', 32)
q.lathe([(.3, 2.8), (.3, 2.9), (.26, 2.94), (.2, 2.94), (.2, 3.5), (.13, 3.56), (.075, 3.6), (.075, 3.78), (0, 3.8)], 'steelPolish', 40)
q.lathe([(0, -.46), (.075, -.44), (.075, -.2), (.2, -.12), (.2, 1.5)], 'steelPolish', 32)
node('balance', BAL, q)
q = Mesh(); q.prism(ring_poly(0, 0, .2, .5, 60).difference(box(0, -.03, .6, .03)), 3.2, 3.42, 'brass', 'brassPolish', b=.03, under=.03); node('collet', BAL, q)
exec(open(__file__.replace('build.py', 'bridges.py')).read())
exec(open(__file__.replace('build.py', 'case.py')).read())
write(sys.argv[2], nodes)
