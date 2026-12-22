# ---- bridges (run inside build.py) -----------------------------------------
edge = circle(0, 0, 14.35, 360); SCREWS = Mesh()       # screws stay loose, so they can be drawn out first
def bridge(shape, holes, screws, z0=DECK, z1=TOP, feet=None, bevel=.2, name='bridge'):
    """Striped top, wide polished bevel, sunk jewels and blued screws, on feet that reach the plate."""
    m = Mesh(); cut = unary_union([C(p, r) for p, r in holes] + [C(p, .66) for p in screws]) if holes or screws else Polygon()
    m.prism(shape.difference(cut), z0, z1, 'bridge', 'satin', 'bevel', b=bevel, drop=bevel * .8, bottom='under')
    if feet is not None:
        for poly in polys(feet): m.wall(poly, 0, z0, 'satin'); m.cap(poly, z1 - .3, 'bridge')
    for p in screws:
        m.cap(C(p, .7), z1 - .3, 'bevel'); SCREWS.merge(screw(Mesh(), 0, 0, 0, .56, math.atan2(p[1], p[0]) * 3.1 + .5, .24), (p[0], p[1], z1 - .26)); SCREWS.lathe([(0, z1 - 2.1), (.26, z1 - 2.1), (.28, z1 - 2.05), (.28, z1 - .26)], 'steelPolish', 20, p)
    return m

# barrel bridge: carries the barrel, the center wheel's edge and the winding wheels
lobe = unary_union([C(BAR, 5.0), C(KEY, 4.0), sector(8.2, 16, -12, 124)])
barrel_bridge = smooth(lobe, 1.1, 24).intersection(edge)
barrel_bridge = smooth(barrel_bridge, .9, 24)
at_deg = lambda r, a: (r * math.cos(math.radians(a)), r * math.sin(math.radians(a)))
bb_screws = [at_deg(12.6, 118), at_deg(12.9, 25), at_deg(12.3, -8)]
bb_feet = sector(11.2, 14.1, -9, 16).union(sector(11.2, 14.1, 24, 120)).difference(C(BAR, 5.8))
m = bridge(barrel_bridge.difference(smooth(box(KX + CROWN_R - .55, -1.75, KX + CROWN_R + 1.0, 1.75), .3)), [(BAR, 1.1)], bb_screws, feet=None); BARREL_SCREWS, SCREWS = SCREWS, Mesh()
m.wall(bb_feet, 0, DECK, 'satin')
def engrave(m, text, r, middle, size, z, mat='gold', spacing=.0):
    """Gold-filled lettering along an arc, read from the centre outwards."""
    from matplotlib.textpath import TextPath
    from matplotlib.font_manager import FontProperties
    font = FontProperties(fname=FONT); x = 0; glyphs = []
    for ch in text:
        wide = TextPath((0, 0), ch + 'n', size=size, prop=font).get_extents().x1 - TextPath((0, 0), 'n', size=size, prop=font).get_extents().x1 if ch != ' ' else size * .3
        if ch != ' ':
            g = Polygon()
            for loop in TextPath((0, 0), ch, size=size, prop=font).to_polygons():
                if len(loop) > 3: g = g.symmetric_difference(Polygon(loop).buffer(0))
            glyphs.append((g, x + wide / 2, wide / 2))
        x += wide + spacing
    for g, c, half in glyphs:
        a = math.radians(middle) + (x / 2 - c) / r
        m.cap(affinity.translate(affinity.rotate(affinity.translate(g, -half, 0), a - math.pi / 2, origin=(0, 0), use_radians=True), r * math.cos(a), r * math.sin(a)), z, mat)
engrave(m, 'SHAPE OF THE WORLD', 12.75, 86.5, 1.0, TOP + .006, spacing=.1)
engrave(m, '28,800 A/H', 12.85, 46, .62, TOP + .006, spacing=.07)
node('barrelBridge', (0, 0), m)

# train bridge: two fingers from one anchor
anchor = sector(11.0, 16, 132, 192)
fingers = unary_union([
    LineString(curve([(-12.2, 5.6), (-8.4, 3.0), THI, CEN])).buffer(.95, quad_segs=24), C(CEN, 1.3), C(THI, 1.15),
    LineString(curve([(-12.6, -.6), (-9.0, -2.3), FOU])).buffer(.86, quad_segs=24), C(FOU, 1.1)])
train_bridge = fillet(smooth(unary_union([anchor, fingers]), .3), 1.0, 24).intersection(edge)
train_bridge = smooth(train_bridge.difference(barrel_bridge.buffer(.3)), .8, 24)
tb_screws = [at_deg(12.6, 139), at_deg(12.7, 163), at_deg(12.6, 186)]
m = bridge(train_bridge, [(CEN, .86), (THI, .66), (FOU, .66)], tb_screws)
m.wall(sector(11.6, 14.1, 134, 190), 0, DECK, 'satin')
m.merge(jewel(Mesh(), 0, 0, 0, .56, .3, .14), (*CEN, TOP)); [m.merge(jewel(Mesh(), 0, 0, 0, .42, .24), (*p, TOP)) for p in (THI, FOU)]
node('trainBridge', (0, 0), m)

# escape wheel cock and pallet cock: slim, so the working parts stay in view
foot = sector(11.4, 14.35, 204, 222)
ec = fillet(unary_union([foot, LineString(curve([at_deg(12.6, 213), at_deg(10.2, 219), ESC])).buffer(.62, quad_segs=24), C(ESC, .95)]), .9, 24).intersection(edge)
m = bridge(smooth(ec, .6, 20), [(ESC, .58)], [at_deg(12.9, 208.5), at_deg(12.9, 218)], bevel=.14)
m.wall(sector(11.8, 14.1, 205.5, 220.5), 0, DECK, 'satin'); m.merge(jewel(Mesh(), 0, 0, 0, .36, .22, .06), (*ESC, TOP)); node('escapeCock', (0, 0), m)
base = (-4.6, -12.0)
pc = fillet(unary_union([C(base, 1.25), LineString(curve([base, (-2.6, -9.6), FORK])).buffer(.5, quad_segs=24), C(FORK, .8)]), .8, 24)
m = bridge(smooth(pc, .3), [(FORK, .5)], [base], z1=2.85, bevel=.12)
m.wall(C(base, 1.05), 0, DECK, 'satin'); m.merge(jewel(Mesh(), 0, 0, 0, .3, .2, .06), (*FORK, 2.85)); node('palletCock', (0, 0), m)

# balance cock
CT0, CT1 = 3.72, 4.5
well_rim = C(BAL, 5.3)
bf = smooth(sector(10.0, 14.35, -42, -16).difference(well_rim).difference(barrel_bridge.buffer(.3)), .8, 24).intersection(edge)
bc = unary_union([bf, LineString(curve([at_deg(12.6, -28), at_deg(10.6, -40), BAL])).buffer(1.05, quad_segs=30), C(BAL, 1.65)])
bc = smooth(fillet(bc, 1.5, 24).intersection(edge), .7, 24)
bs = [at_deg(12.9, -23.5)]
m = bridge(bc, [(BAL, 1.05)], bs, CT0, CT1, bevel=.2)
m.wall(bf.buffer(-.12), 0, CT0, 'satin')
ring = Mesh()
ring.lathe([(1.0, -.25), (1.0, .02), (.95, .07), (.76, .07), (.72, .03), (.72, -.2)], 'gold', 64)
ring.merge(jewel(Mesh(), 0, 0, 0, .46, 0, .001))
spring = unary_union([ring_poly(0, 0, .5, .56, 60)] + [stroke([(0, .52), (.0, .74)], .07)] + [stroke([(.12, .3), (.5 * math.cos(a), .5 * math.sin(a))], .05) for a in (.2,)])
lyre = unary_union([affinity.rotate(LineString(curve([(.52, .0), (.42, .26), (.12, .3), (.1, .5), (.0, .72)], 12)).buffer(.032), 120 * i, origin=(0, 0)) for i in range(3)] + [ring_poly(0, 0, .5, .565, 60)])
ring.prism(lyre, .03, .075, 'gold', 'gold')
m.merge(ring, (*BAL, CT1))
# regulator arm and stud for the hairspring
away = math.radians(L['line'] + 118); reg = fillet(unary_union([ring_poly(0, 0, 1.08, 1.36, 80), stroke([(1.2 * math.cos(away), 1.2 * math.sin(away)), (2.95 * math.cos(away), 2.95 * math.sin(away))], .26), circle(2.95 * math.cos(away), 2.95 * math.sin(away), .24)]), .2).difference(circle(0, 0, 1.08, 80))
s = Mesh(); s.prism(reg, CT1 + .02, CT1 + .2, 'steelPolish', 'steelPolish', b=.04); node('regulator', BAL, s)
node('balanceCock', (0, 0), m); node('screws', (0, 0), BARREL_SCREWS); node('screwsTrain', (0, 0), SCREWS)

# ---- keyless works on top of the barrel bridge -----------------------------
def saw(z, r, m):
    pts = []
    for i in range(z):
        a = 2 * math.pi * i / z; s = 2 * math.pi / z
        for k, rr in ((-.30, r - m * 1.05), (-.17, r + m * .55), (-.06, r + m * .85), (.06, r + m * .85), (.17, r + m * .55), (.30, r - m * 1.05)): pts.append((rr * math.cos(a + k * s), rr * math.sin(a + k * s)))
    return Polygon(pts)
def winding(z, r, hub, top):
    k = Mesh(); k.prism(saw(z, r, .1).difference(circle(0, 0, .3)), TOP + .06, top, 'snail', 'steelPolish', 'steelPolish', b=.05, under=.03); return k
k = winding(80, RATCHET_R, 1, TOP + .42); k.merge(screw(Mesh(), 0, 0, 0, 1.05, .6, .24), (0, 0, TOP + .42)); node('ratchet', BAR, k)
k = winding(62, CROWN_R, 1, TOP + .42)
k.lathe([(1.15, TOP + .42), (1.15, TOP + .5), (1.1, TOP + .54), (.8, TOP + .54)], 'steelPolish', 64); k.merge(screw(Mesh(), 0, 0, 0, .8, 1.9, .2), (0, 0, TOP + .5)); node('crownWheel', KEY, k)
# click, holding the ratchet wheel
cd = 128; tip = (BAR[0] + (RATCHET_R + .05) * math.cos(math.radians(cd)), BAR[1] + (RATCHET_R + .05) * math.sin(math.radians(cd)))
cp = (BAR[0] + 5.35 * math.cos(math.radians(cd + 22)), BAR[1] + 5.35 * math.sin(math.radians(cd + 22)))
click = fillet(unary_union([C(cp, .62), Polygon([tip, (cp[0] + .25, cp[1] + .55), (cp[0] - .1, cp[1] - .5)])]), .2)
k = Mesh(); k.prism(click, TOP + .06, TOP + .34, 'steel', 'steelPolish', 'steelPolish', b=.05); k.merge(screw(Mesh(), 0, 0, 0, .42, .3, .16), (*cp, TOP + .34)); node('click', (0, 0), k)

# stem, winding pinion, crown (built along z, then laid along +x)
LAY = [[0, 0, 1], [1, 0, 0], [0, 1, 0]]
s = Mesh(); s.lathe([(0, 9.2), (.32, 9.2), (.42, 9.3), (.42, 19.2), (0, 19.2)], 'steelPolish', 40)
s.prism(gear_outline(20, .15, True), KX + CROWN_R - .35, KX + CROWN_R + .75, 'steelPolish', 'steelPolish', b=.08, under=.08)
s.lathe([(.62, 14.7), (.8, 14.8), (.8, 17.4), (.62, 17.5)], 'steelPolish', 48)
CR = 2.35; pts = []
for i in range(48):
    a = 2 * math.pi * i / 48
    for j in range(8):
        t = j / 8; pts.append(((CR - .13 * abs(math.cos(math.pi * t)) ** 1.6) * math.cos(a + t * 2 * math.pi / 48), (CR - .13 * abs(math.cos(math.pi * t)) ** 1.6) * math.sin(a + t * 2 * math.pi / 48)))
grip = Polygon(pts); s.prism(grip, 18.95, 21.85, 'crown', 'crown', 'crown', b=.2, under=.2)
s.lathe([(2.12, 21.83), (2.05, 21.97), (1.6, 22.11), (.8, 22.2), (0, 22.23)], 'crown', 96)
s.tilt(LAY); node('crown', (0, 0), s, 1.55)
