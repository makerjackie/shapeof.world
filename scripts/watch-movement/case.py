# ---- the rest of the watch (run inside build.py) ----------------------------
# Built in the dial's own frame: u towards three o'clock, v towards twelve, w up out of the dial.
FLIP = [[1, 0, 0], [0, -1, 0], [0, 0, -1]]
dial_of = lambda p: (p[0], -p[1])
def dialside(name, uv, mesh): node(name, (uv[0], -uv[1]), mesh.tilt(FLIP))
def disc_ring(m, r0, r1, z0, z1, mat, b=.05, n=200): return m.prism(ring_poly(0, 0, r0, r1, n), z0, z1, mat, mat, mat, b=b)
SEC, OPEN = dial_of(FOU), dial_of(BAL)
at_clock = lambda r, h: (r * math.sin(h * math.pi / 6), r * math.cos(h * math.pi / 6))

def words(m, text, x, y, size, z, mat, spacing=0.0):
    """Straight lettering, centred."""
    from matplotlib.textpath import TextPath
    from matplotlib.font_manager import FontProperties
    font = FontProperties(fname=FONT); width = lambda s: TextPath((0, 0), s, size=size, prop=font).get_extents().x1; pen, out = 0, []
    for ch in text:
        if ch == ' ': pen += size * .32; continue
        g = Polygon()
        for loop in TextPath((0, 0), ch, size=size, prop=font).to_polygons():
            if len(loop) > 3: g = g.symmetric_difference(Polygon(loop).buffer(0))
        out.append(affinity.translate(g, pen)); pen += width(ch + 'n') - width('n') + spacing
    for g in out: m.cap(affinity.translate(g, x - (pen - spacing) / 2, y), z, mat)

# ---- motion work: twelve to one ----------------------------------------------
def meshed(na, pa, nb, theta): return ((na + nb) * theta + nb * math.pi - math.pi - na * pa) / nb
turn_ = math.radians(-62); MW = (2.4 * math.cos(turn_), 2.4 * math.sin(turn_))
p1 = meshed(12, 0, 36, turn_); p2 = p1; ph = meshed(10, p2, 40, turn_ + math.pi)
m = Mesh(); m.prism(gear_outline(12, .1, True).difference(circle(0, 0, .16)), 1.3, 1.64, 'steelPolish', 'steelPolish', b=.025, under=.02)
m.lathe([(.46, 1.64), (.46, 3.4), (.4, 3.46), (.17, 3.46)], 'steelPolish', 40); dialside('cannon', dial_of(CEN), m)
m = Mesh(); holes = crossings(.75, 1.36, 4, .3, .12, .3)
m.prism(affinity.rotate(gear_outline(36, .1), p1, origin=(0, 0), use_radians=True).difference(holes).difference(circle(0, 0, .2)), 1.36, 1.54, 'brass', 'brassPolish', 'brassPolish', b=.025, under=.02)
m.prism(affinity.rotate(gear_outline(10, .096, True), p2, origin=(0, 0), use_radians=True).difference(circle(0, 0, .2)), 1.54, 1.96, 'steelPolish', 'steelPolish', b=.025); dialside('minuteWheel', MW, m)
m = Mesh(); m.prism(affinity.rotate(gear_outline(40, .096), ph, origin=(0, 0), use_radians=True).difference(circle(0, 0, .56)), 1.72, 1.9, 'brass', 'brassPolish', 'brassPolish', b=.025, under=.02)
m.lathe([(.8, 1.9), (.8, 3.02), (.76, 3.06), (.56, 3.06), (.56, 1.72)], 'brass', 48); dialside('hourWheel', dial_of(CEN), m)

# ---- dial ---------------------------------------------------------------------
W0 = 2.62; m = Mesh()
base = circle(0, 0, 15.55, 360).difference(circle(0, 0, .95, 64)).difference(circle(*SEC, 4.1, 160)).difference(circle(*OPEN, 4.9, 200))
m.prism(base, 2.3, W0, 'dial', 'dial', b=.03)
sub = Mesh(); sub.prism(circle(0, 0, 4.2, 160).difference(circle(0, 0, .2, 24)), 2.24, 2.42, 'dialSub', 'dialSub'); disc_ring(sub, 4.08, 4.26, 2.4, 2.69, 'steelPolish', .06)
for i in range(60):
    a = math.pi * i / 30; big = i % 5 == 0
    sub.cap(affinity.rotate(box(-.045 if big else -.022, 3.28 if big else 3.5, .045 if big else .022, 3.82), -a, origin=(0, 0), use_radians=True), 2.426, 'print')
for t, h in (('60', 0), ('15', 3), ('30', 6), ('45', 9)): x, y = at_clock(2.72, h); words(sub, t, x, y - .3, .92, 2.426, 'print')
m.merge(sub, (*SEC, 0))
lip = Mesh(); lip.lathe([(5.32, W0 - .02), (5.32, 2.8), (5.24, 2.88), (5.02, 2.88), (4.86, 2.72), (4.84, 2.3)], 'steelPolish', 200); m.merge(lip, (*OPEN, 0))
clear_ = circle(*OPEN, 5.45, 100)
for i in range(60):
    big = i % 5 == 0; t = affinity.rotate(box(-.09 if big else -.035, 14.35, .09 if big else .035, 14.98), -math.pi * i / 30, origin=(0, 0), use_radians=True)
    if not t.intersects(clear_): m.cap(t, W0 + .006, 'print')
words(m, 'SHAPE OF THE WORLD', 0, -7.35, 1.12, W0 + .006, 'print', .12); words(m, 'HAND-WOUND  ·  40 HOURS'.replace('·', ' '), 0, -8.75, .72, W0 + .006, 'print', .09)
dialside('dial', (0, 0), m)

def baton(m, w, l, z0, z1, mat):
    """A long roof with a ridge; its two slopes catch different lamps."""
    a, h = w / 2, z1 - z0; low = h * .35
    for s in (1, -1):
        n = np.array([s * (h - low), 0, a]); n = n / np.linalg.norm(n)
        q = [(s * a, -l / 2, z0 + low), (s * a, l / 2, z0 + low), (0, l / 2 - a * .8, z1), (0, -l / 2 + a * .8, z1)]
        if s < 0: q = q[::-1]
        m.add(mat, [q[0], q[1], q[2], q[0], q[2], q[3]], [tuple(n)] * 6)
        n = np.array([0, s * (h - low), a * .8]); n = n / np.linalg.norm(n)
        e = [(-a, s * l / 2, z0 + low), (a, s * l / 2, z0 + low), (0, s * (l / 2 - a * .8), z1)]
        m.add(mat, e if s < 0 else e[::-1], [tuple(n)] * 3)
    m.wall(box(-a, -l / 2, a, l / 2), z0, z0 + low, mat); return m
m = Mesh()
for h in range(12):
    if h == 1: continue
    for dx in ((-.52, .52) if h == 0 else (0,)):
        l = 2.3 if h % 3 == 0 else 1.9; b_ = baton(Mesh(), .72, l, W0, W0 + .42, 'hand'); b_.merge(Mesh())
        a = -h * math.pi / 6; r = 14.05 - l / 2; m.merge(affine(b_, a), (-math.sin(a) * r + dx * math.cos(a), math.cos(a) * r + dx * math.sin(a), 0))
dialside('markers', (0, 0), m)

# ---- hands: two polished slopes with a lit groove ------------------------------
def hand(length, wide, tail, z0, z1, eye, bore, glow=True):
    m = Mesh(); y1 = length * .2; h = z1 - z0; low = z0 + h * .3
    left = [(0, length), (-wide / 2, y1), (-wide * .2, -tail), (0, -tail)]
    for s in (1, -1):
        pts = [(s * -x, y) for x, y in left]                       # right side for s = 1
        n = np.array([s * h * .7, 0, wide / 2]); n = n / np.linalg.norm(n)
        top = [(x, y, low if abs(x) > 1e-6 else (low if y in (length, -tail) else z1)) for x, y in pts]
        ridge = [(0, y1, z1)]; o = top[0], top[1], ridge[0]; q = [o, (ridge[0], top[1], top[2]), (ridge[0], top[2], top[3])]
        for t in q:
            t = list(t); c = np.cross(np.subtract(t[1], t[0]), np.subtract(t[2], t[0])); t = t if c[2] > 0 else t[::-1]
            m.add('hand' if s > 0 else 'handDark', t, [tuple(n)] * 3)
    out = Polygon([(0, length), (-wide / 2, y1), (-wide * .2, -tail), (wide * .2, -tail), (wide / 2, y1)]); m.wall(out, z0, low, 'hand'); m.cap(out, z0, 'hand', up=False)
    m.lathe([(eye, z0), (eye, z1 + .04), (eye - .08, z1 + .1), (bore, z1 + .1)], 'hand', 48); return m
dialside('hourHand', (0, 0), hand(8.3, 1.5, 2.2, 3.0, 3.28, 1.12, .5)); m = hand(13.6, 1.12, 2.8, 3.42, 3.68, .9, .16); m.lathe([(.3, 3.7), (.3, 3.84), (.24, 3.9), (0, 3.92)], 'steelPolish', 32); dialside('minuteHand', (0, 0), m)
m = Mesh(); needle = unary_union([Polygon([(-.05, 3.72), (.05, 3.72), (.1, -1.1), (-.1, -1.1)]), circle(0, -1.15, .26, 32), circle(0, 0, .3, 40)]); m.prism(needle, 2.62, 2.74, 'gold', 'gold', b=.02)
dialside('secondHand', SEC, m)

# ---- case ---------------------------------------------------------------------
m = Mesh(); m.lathe([(17.9, 3.72), (18.25, 3.85), (18.3, 4.3), (18.1, 4.62), (17.5, 5.0), (16.75, 5.2), (16.4, 5.2), (16.34, 5.12), (16.34, 4.4)], 'steelPolish', 240, crease=22)
m.lathe([(16.36, 4.45), (15.3, 2.78), (15.26, 2.3)], 'flange', 200); dialside('bezel', (0, 0), m)
m = Mesh(); top = [(16.3, 4.6), (16.3, 5.22), (16.1, 5.42)] + [(r, 6.05 - (r / 16.1) ** 2 * .6) for r in np.linspace(15.8, 0, 14)]; m.lathe(top, 'glass', 160, crease=50); dialside('crystal', (0, 0), m)
m = Mesh(); m.lathe([(17.2, -4.98), (17.9, -4.7), (18.5, -3.9)], 'steelPolish', 240); m.lathe([(18.5, -3.9), (18.6, -3.7), (18.6, 2.8)], 'caseBrush', 240); m.lathe([(18.6, 2.8), (18.55, 3.0), (17.95, 3.72)], 'steelPolish', 240, crease=40)
m.lathe([(17.95, 3.72), (15.75, 3.72)], 'caseInner', 200); m.lathe([(15.75, 3.72), (15.75, -4.98)], 'caseBrush', 200); m.lathe([(15.75, -4.98), (17.2, -4.98)], 'caseInner', 200)
side = curve([(12.6, 3.25), (16.5, 3.32), (19.0, 2.5), (21.1, .9), (22.4, -1.6), (22.65, -3.4), (22.25, -4.35)], 14) + curve([(21.7, -4.5), (19.7, -4.0), (17.0, -3.95), (12.6, -4.1)], 10)
side = Polygon(side).buffer(0); lug = Mesh(); lug.prism(side.difference(circle(20.5, -1.3, .52, 40)), 0, 2.7, 'caseSide', 'caseTop', 'steelPolish', b=.42, under=.3, bottom='satin')
lug.prism(circle(20.5, -1.3, .56, 40), 2.2, 2.62, 'steelPolish', 'steelPolish', b=.06)
right = Mesh().merge(lug); right.tilt(LAY)
for s in (1, -1):
    for k in (0, 1):
        one = Mesh().merge(right, (10.05, 0, 0))
        if s < 0: one = Mesh()._mirror(Mesh().merge(right, (10.05, 0, 0)))
        m.merge(one, turn=math.pi * k)
bar = Mesh(); bar.lathe([(0, -10.1), (.42, -10.1), (.42, 10.1), (0, 10.1)], 'steelPolish', 20); bar.tilt(LAY)
for v_ in (20.5, -20.5): m.merge(bar, (0, v_, -1.3))
tube = Mesh(); tube.lathe([(1.25, 17.6), (1.25, 18.86), (1.1, 18.92), (.5, 18.92)], 'steelPolish', 40); tube.tilt(LAY); m.merge(tube, (0, 0, -1.55))
dialside('caseBody', (0, 0), m)
m = Mesh(); m.lathe([(17.3, 4.99), (17.3, 5.45), (16.7, 5.98)], 'steelPolish', 200, crease=20); m.lathe([(16.7, 5.98), (13.95, 5.98)], 'caseRing', 200); m.lathe([(13.95, 5.98), (13.6, 5.8), (13.55, 4.99)], 'steelPolish', 200, crease=20)
m.cap(ring_poly(0, 0, 13.55, 17.3, 200), 4.99, 'caseInner', up=False)
for i in range(6):
    a = math.pi / 3 * i + .26; m.cap(circle(16.1 * math.cos(a), 16.1 * math.sin(a), .42, 32), 5.984, 'blueDark')
engrave(m, 'HAND-WOUND MOVEMENT', 14.85, 90, 1.2, 5.985, 'ink', .16); engrave(m, '28,800 BEATS AN HOUR', 14.85, 210, 1.2, 5.985, 'ink', .16); engrave(m, 'RUNS FORTY HOURS', 14.85, 330, 1.2, 5.985, 'ink', .16)
m.lathe([(13.6, 5.5), (13.6, 5.74), (0, 5.74)], 'glass', 120); node('caseBack', (0, 0), m)

# ---- strap, flat: x across, y outwards from the spring bar, z away from the wrist ----
def strap(length, w0, w1, tip, holes):
    m = Mesh(); S = np.concatenate([[-1.42, -1.38, -1.25, -1.0, -.6], np.arange(0, length + .01, .8)]); n = 26
    def section(s):
        w = np.interp(s, [0, 58, 300], [w0, w1, w1]) / 2; pad = np.interp(s, [0, 5, 26, 60], [1.25, 1.55, 1.12, .92])
        if tip and s > length - 9: w *= math.sqrt(max(0, 1 - ((s - length + 9) / 9.02) ** 2.4))
        end = math.sqrt(max(0, 1 - (min(s, 0) / 1.425) ** 2)); pts = []          # folded round the spring bar
        for i in range(n):
            t = i / (n - 1) * 2 - 1; edge = 1 - abs(t) ** 7; pts.append((t * w, (.42 + (pad - .42) * (1 - abs(t) ** 3.2)) * edge ** .5 * end))
        return pts + [(x, -.95 * (1 - abs(x / max(w, 1e-6)) ** 9) ** .5 * end) for x, _ in pts[::-1][1:-1]]
    ring = [np.array(section(s)) for s in S]; k = len(ring[0])
    P = np.array([[(x, s, z) for x, z in r] for r, s in zip(ring, S)]); du = np.roll(P, -1, 1) - np.roll(P, 1, 1); dv = np.gradient(P, axis=0); N = np.cross(dv, du); N /= np.maximum(np.linalg.norm(N, axis=2), 1e-9)[:, :, None]
    c = P.mean(1, keepdims=True); N *= np.sign(((P - c) * N).sum(2).mean() or 1)
    for i in range(len(S) - 1):
        for j in range(k):
            q = (i, j), (i, (j + 1) % k), (i + 1, (j + 1) % k), (i + 1, j)
            tri = [q[0], q[1], q[2], q[0], q[2], q[3]]; p_ = np.array([P[a] for a in tri]); n_ = np.array([N[a] for a in tri])
            if np.dot(np.cross(p_[1] - p_[0], p_[2] - p_[0]) + np.cross(p_[4] - p_[3], p_[5] - p_[3]), n_.mean(0)) < 0: p_, n_ = p_[::-1], n_[::-1]
            m.add('leather' if j < n - 1 else 'lining', p_, n_)
    top = lambda x, s: np.interp(x, [q[0] for q in section(s)[:n]], [q[1] for q in section(s)[:n]])
    stitch = Mesh(); stitch.lathe([(0, -1.05), (.13, -.95), (.2, -.6), (.2, .6), (.13, .95), (0, 1.05)], 'thread', 10); stitch.tilt([[1, 0, 0], [0, 0, 1], [0, -1, 0]])
    s = 4.0
    while s < length - (11 if tip else 5):
        w = np.interp(s, [0, 58, 300], [w0, w1, w1]) / 2 - 1.75
        for d_ in (1, -1): m.merge(stitch, (d_ * w, s, top(w, s) + .02), turn=-.1 * d_)
        s += 3.1
    for d_ in (1, -1):                                     # the row across, next to the case
        x = d_ * 1.6
        while abs(x) < w0 / 2 - 2: m.merge(stitch, (x, 3.1, top(x, 3.1) + .02), turn=math.pi / 2); x += d_ * 3.1
    for i in range(holes): m.cap(circle(0, length - 24 - i * 6.2, .85, 24), .945 + .0, 'ink')
    return m
node('strapTwelve', (0, 0), strap(104, 19.8, 16, True, 6))
m = strap(66, 19.8, 16, False, 0); frame_ = smooth(box(-10.4, 62, 10.4, 73.5).difference(box(-8.3, 64.4, 8.3, 71)), .7)
m.prism(frame_, .1, 1.75, 'steelPolish', 'steelPolish', b=.35, under=.2); m.prism(smooth(box(-.75, 64, .75, 74), .3), 1.5, 2.1, 'steelPolish', 'steelPolish', b=.2)
for s_ in (46, 55): m.prism(smooth(box(-9.2, s_ - 2.4, 9.2, s_ + 2.4), .5), .75, 1.75, 'leather', 'leather', b=.25)
node('strapSix', (0, 0), m)

# ---- wrist and cuff --------------------------------------------------------------
import os
if os.path.exists('arm.npz'):
    A_ = np.load('arm.npz'); m = Mesh(); m.add('skin', A_['v'][A_['f']], A_['n'][A_['f']]); m.color = A_['tint'][A_['f']].reshape(-1, 3); node('arm', (0, 0), m)
    m = Mesh(); m.add('wool', A_['sv'][A_['sf']], A_['sn'][A_['sf']]); node('sleeve', (0, 0), m)
