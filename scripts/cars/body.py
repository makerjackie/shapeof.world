"""Master sections of an original front-engined GT, in the page coordinate system."""

from functools import lru_cache
from math import sin, cos, pi, exp
from surface import (
    V,
    shut_lines,
    X,
    Y,
    Z,
    mix,
    smooth,
    seq,
    spline,
    chain,
    path,
    patch,
    loft,
    mesh,
    mirror,
    normal,
    trimmed,
    ccw,
    offset,
    beam,
    tube,
    rod,
    box,
    subd,
    circle,
    round_rect,
)

AXLE = 1.3998715
HUB = 0.383759
ARCH = 0.433  # outer edge of the rolled pressing, inner opening at 0.411
NOSE, TAIL = 1.955, -1.935
COWL, BACK = 0.545, -1.62
CUT = 0.745
GAP = 0.004


# Elevation, plan and transverse sections. The two end stations turn into
# the bumper returns. Only the X coordinate advances around the corners.
def end_fall(x, start, finish):
    return max(0.0, (x - start) / (finish - start))


def fair(x):
    """Centre and half-width of the two haunches, then a cubic runout.
    Return dZ/dX as well as Z. Both halves use this exact tangent."""
    rear = (x + 1.426) / 0.741
    front = (x - 1.396) / 0.698
    a, b = 0.069 * exp(-(rear**2)), 0.059 * exp(-(front**2))
    f, r = end_fall(x, 1.365, NOSE), end_fall(x, -1.406, TAIL)
    return (
        1.055 + a + b - 0.049 * f**3 - 0.043 * r**3,
        -2 * (a * rear / 0.741 + b * front / 0.698) - 0.147 * f**2 / (NOSE - 1.365) + 0.129 * r**2 / (-TAIL - 1.406),
    )


def half_width(x):
    return fair(x)[0]


def waist(x):
    a, b = (x + 1.436) / 0.835, (x - 1.434) / 0.794
    u, v = 0.053 * exp(-(a**2)), 0.090 * exp(-(b**2))
    f, r = end_fall(x, 1.435, NOSE), end_fall(x, -1.432, TAIL)
    return (
        0.778 - 0.024 * x + u + v - (0.334 - 0.216 * f) * f**3 - 0.044 * r**3,
        -0.024
        - 2 * (u * a / 0.835 + v * b / 0.794)
        - (1.002 - 0.864 * f) * f**2 / (NOSE - 1.435)
        + 0.132 * r**2 / (-TAIL - 1.432),
    )


def hip(x):
    return waist(x)[0]


def crown(x):
    f = end_fall(x, 1.377, NOSE)
    return (
        0.899
        - 0.027 * x
        + 0.073 * exp(-(((x + 1.428) / 0.72) ** 2))
        + 0.052 * exp(-(((x - 1.42) / 0.64) ** 2))
        - (0.322 - 0.209 * f) * f**3
        - 0.043 * end_fall(x, -1.423, TAIL) ** 3
    )


def spine(x):
    # Use actual longitudinal distance on the swept bonnet. A single
    # convex generatrix replaces the old humps near the nose and scuttle.
    if x >= 0:
        q = x - 0.61
        b = max(x - 1.38, 0)
        return 0.876 - 0.021 * q - 0.021 * q * q - 0.059 * b**3, -0.021 - 0.042 * q - 0.177 * b * b
    q = x + 1.665
    b = max(0, -x - 1.91)
    return 0.998 - 0.062 * q - 0.065 * q * q + 0.58 * b**3, -0.062 - 0.130 * q - 1.74 * b * b


def smoother(a, b, x):
    u = min(1.0, max(0.0, (x - a) / (b - a)))
    return u**3 * (10 - 15 * u + 6 * u * u)


def deck(x):
    lo, hi = -1.53, 0.23
    if x <= lo or x >= hi:
        return spine(x)[0]
    a, da = spine(lo)
    b, db = spine(hi)
    return hermite(a, b, (hi - lo) * da, (hi - lo) * db, (x - lo) / (hi - lo))


roofline = spline(
    (-1.62, 1.006, 0.44),
    (-1.26, 1.192),
    (-0.95, 1.348),
    (-0.56, 1.418, 0),
    (-0.26, 1.397),
    (0.054, 1.271),
    (0.545, 0.864, -0.88),
)
rail = spline(
    (-1.62, 0.86, -0.26),
    (-1.1, 0.716, -0.24),
    (-0.65, 0.66, -0.027),
    (-0.24, 0.664),
    (0.168, 0.737),
    (0.545, 0.852, 0.33),
)


SWAGE = 0.882
BEAM = 1.073
TILT = 0.158


def width_fraction(t):
    if t <= SWAGE:
        return t * BEAM
    u = (t - SWAGE) / (1 - SWAGE)
    return hermite(SWAGE * BEAM, 1.0, BEAM * (1 - SWAGE), 0.0, u)


def hermite(a, b, da, db, t):
    return a + t * (da + t * (3 * (b - a) - 2 * da - db + t * (2 * (a - b) + da + db)))


def sweep(x):
    return 0.412 * smoother(1.08, NOSE, x) - 0.286 * smoother(-1.217, TAIL, x)


def wrap(x, t):
    cowl = 0.111 * exp(-(((x - COWL) / 0.51) ** 2)) - 0.052 * exp(-(((x - BACK) / 0.254) ** 2))
    return x + sweep(x) * (1 - t**4) + cowl * max(0.0, 1 - (t / CUT) ** 2) ** 3


def upper_sheet(x, t):
    """Untrimmed centre sheet. Match both derivatives of the outer
    section to the side below it, including where the bumpers wrap."""
    xx = wrap(x, t)
    w, dw = fair(x)
    # The transverse arc widens as the fender turns around the lights.
    # Reserve enough plan width between swage and side for the end tangent
    # to stay convex rather than reverse twice before the bumper.
    span = w * (BEAM - 0.061 * smoother(1.356, NOSE, x) - 0.046 * smoother(-1.429, TAIL, x))
    c = crown(x)
    xc = wrap(x, CUT)
    q = t / CUT
    d0 = deck(xc)
    gain = 0.237 * (c - d0) + 0.016
    if t <= CUT:
        y = deck(xx) - 0.027 * q * q + gain * q**6
        return xx, y, span * t
    if t < SWAGE:
        grade = spine(xc)[1] if xc < -1.53 or xc > 0.23 else (deck(xc + 0.0001) - deck(xc - 0.0001)) / 0.0002
        length = SWAGE - CUT
        slope = (-0.054 + 6 * gain) / CUT - 4 * sweep(x) * CUT**3 * grade
        y = hermite(d0 - 0.027 + gain, c, slope * length, 0.0, (t - CUT) / length)
        return xx, y, span * t
    # At the outer land dZ = W' dX + TILT * (h' dX - dY).
    # The same derivative is used by land_normal all the way down the door.
    r = 1 - SWAGE
    u = (t - SWAGE) / r
    h, dh = waist(x)
    edge = (h - c) * 1.71
    dy = hermite(c, h, 0.0, edge, u)
    end = -4 * sweep(x) * r
    dz = hermite(span * SWAGE, w, span * r, (dw + TILT * dh) * end - TILT * edge, u)
    return xx, dy, dz


def upper(x, t):
    return V(upper_sheet(x, t))


def upper_normal(x, t):
    # Differentiate the uncut parametric sheet in double precision. Taking
    # differences of mathutils positions would quantize the bonnet gradients.
    if t >= 0.999999:
        return land_normal(x, hip(x))
    du, dv = 0.00004, 0.000008
    a, b = upper_sheet(x - du, t), upper_sheet(x + du, t)
    c, d = upper_sheet(x, t - dv), upper_sheet(x, t + dv)
    tangent = V(tuple(j - i for i, j in zip(a, b)))
    across = V(tuple(j - i for i, j in zip(c, d)))
    return across.cross(tangent).normalized()


def rocker(x):
    return 0.217 - 0.009 * x + 0.011 * x * x


def tension(x):
    return 0.336 + 0.184 * exp(-(((x + 0.035) / 0.958) ** 2))


def flank(x, y):
    d = hip(x) - y
    return V((x, y, half_width(x) + d * (TILT - d * tension(x))))


def land_normal(x, y):
    h, dh = waist(x)
    d = h - y
    k = tension(x)
    dk = -2 * (x + 0.035) * (k - 0.336) / (0.958**2)
    slope = TILT - 2 * k * d
    return V((-(fair(x)[1] + slope * dh - dk * d * d), slope, 1.0)).normalized()


def skin_normal(fn):
    def at(u, v):
        p = fn(u, v)
        return land_normal(p.x, p.y)

    return at


def hem(part, line, direction, depth=0.018):
    # The outer sheet rolls towards the inside, leaving a dark reveal.
    a = [p + direction * 0.003 for p in line]
    b = [p + direction * depth for p in line]
    shut_lines.append(line)
    loft(part, 'Jamb', [line, a, b])
    tube(part, 'Seal', [p + direction * 0.0064 for p in line], 0.0041, 5)


def hood(part, lo, hi):
    front = lo > 0
    end = NOSE if front else TAIL
    sign = 1 if front else -1
    seam = end - sign * (0.072 if front else 0.063)
    origin = lo if front else hi
    us = seq(0, 1, 43 if front else 15)
    vs = seq(0, CUT - GAP / 0.975, 31)

    def line(t):
        return seam + sign * 0.025 * (t / CUT) ** 4

    def skin(s, t):
        return upper(mix(origin, line(t) - sign * GAP / 2, s), t)

    patch(part, 'Paint', skin, us, vs, front, lambda u, t: upper_normal(mix(origin, line(t) - sign * GAP / 2, u), t))
    hem(part, [skin(u, vs[-1]) for u in us], -Y)
    for u in [0, 1]:
        hem(part, [skin(u, t) for t in vs], -Y)

    def cap(s, t):
        return upper(mix(line(t) + sign * GAP / 2, end, s), t)

    patch(
        'Shell',
        'Paint',
        cap,
        seq(0, 1, 6),
        seq(0, CUT, 31),
        front,
        lambda u, t: upper_normal(mix(line(t) + sign * GAP / 2, end, u), t),
    )
    hem('Shell', [cap(0, t) for t in seq(0, CUT, 31)], -Y)
    shut_lines.append([upper(x, CUT) for x in seq(origin, line(CUT), 40)])
    tube('Shell', 'Seal', [upper(x, CUT) - Y * 0.006 - Z * 0.0019 for x in seq(origin, line(CUT), 40)], 0.0039, 5)
    tube('Shell', 'Seal', [upper(line(t), t) - Y * 0.0056 for t in vs], 0.0038, 5)

    # Dished inner pressing with continuous returns. Raised side ribs sit
    # below the skin, clear of the inlet and cam covers at zero separation.
    def inner(u, t):
        return skin(u, t) - Y * 0.018

    patch(part, 'Jamb', inner, seq(0, 1, 18 if front else 8), seq(0, vs[-1], 17), not front)

    def press(xs, centre, size):
        rows = [
            [inner(u, centre(u) + offset * size) - Y * h for u in xs]
            for offset, h in [
                (-1, -0.001),
                (-0.84, 0.002),
                (-0.58, 0.012),
                (-0.41, 0.014),
                (0.52, 0.014),
                (0.68, 0.011),
                (0.91, 0.002),
                (1, -0.001),
            ]
        ]
        loft(part, 'Jamb', rows)

    press(seq(0.03, 0.97, 17), lambda u: 0.659 - 0.049 * u, 0.045)
    if front:
        press(seq(0.07, 0.94, 19), lambda u: 0.506 - 0.462 * u, 0.052)
        for x in [0.065, 0.936]:
            cross = [inner(x, t) for t in seq(0, 0.663, 13)]
            beam(part, 'Jamb', cross, (0.039, 0.028), 0.009, n=2)
        base = inner(0.072, 0.626)
        box(part, 'Jamb', base - Y * 0.015, (0.164, 0.015, 0.046), 0.006, n=1)
        for i in (-0.043, 0.043):
            p = base - Y * 0.024 + X * i
            rod(part, 'Seal', p, p - Y * 0.006, 0.009, 6)


def side_door(t, front):
    if front:
        return 0.534 + 0.034 * sin(t * pi) - 0.006 * t**2 - 0.072 * t**20
    return -0.904 + 0.012 * t + 0.094 * t * t + 0.099 * t**13


def door_edge(v, front, panel):
    """Two lips straddle the same shut line, including above the waist."""
    direction = 1 if front else -1
    return side_door(v, front) + direction * (-GAP / 2 if panel else GAP / 2)


def shoulder_rows():
    return seq(CUT, SWAGE, 8) + seq(SWAGE, 1, 15)[1:]


def shoulder(part, a, b):
    if part == 'DoorR':
        xs = seq(a, b, 34)
    else:
        d = 1 if a > 0 else -1
        xs = seq(a if d > 0 else b, d * (AXLE - ARCH), 18)[:-1]
        xs.extend(d * (AXLE + ARCH * sin(v)) for v in seq(-pi / 2, pi / 2, 56)[:-1])
        xs.extend(seq(d * (AXLE + ARCH), b if d > 0 else a, 9))
        xs.sort()
    us = [(x - a) / (b - a) for x in xs]
    vs = shoulder_rows()

    def fn(u, t):
        x = mix(a, b, u)
        return upper(x, t)

    patch(part, 'Paint', fn, us, vs, True, lambda u, t: upper_normal(mix(a, b, u), t))


# Keep the same samples on both sides of a weld. The middle rows land
# exactly at the axle height where the quarter circle meets the jamb.
def belt_height(x, lo, v):
    return mix(hip(x), HUB, v / 0.60) if v <= 0.60 else mix(HUB, lo, (v - 0.60) / 0.40)


DOOR_ROWS = seq(0, 0.60, 15) + [0.60 + 0.40 * (1 - (1 - t) ** 1.74) for t in seq(0, 1, 10)[1:]]


def doors():
    us, vs = seq(0, 1, 34), DOOR_ROWS

    def door(u, v):
        x = mix(door_edge(v, False, True), door_edge(v, True, True), u)
        return flank(x, mix(hip(x), rocker(x) + GAP / 2, v))

    patch('DoorR', 'Paint', door, us, vs, True, skin_normal(door))
    for edge in [[door(u, 1) for u in us]] + [[door(u, v) for v in vs] for u in [0, 1]]:
        hem('DoorR', edge, -Z, 0.025)
    corners = [door_edge(0, front, True) for front in (False, True)]
    for x in corners:
        shut_lines.append([upper(x, t) for t in shoulder_rows()])
        tube('DoorR', 'Seal', [upper(x, t) + V((0, -0.003, -0.004)) for t in shoulder_rows()], 0.0045, 7)
    hem('DoorR', [upper(x, CUT) for x in seq(*corners, 34)], -Y, 0.022)
    # Sill return, set inboard to clear the lower hem of the moving door.
    bottom = [flank(x, rocker(x) - GAP / 2) for x in seq(-AXLE + ARCH, AXLE - ARCH, 52)]
    shut_lines.append(bottom)
    loft(
        'Shell',
        'Jamb',
        [
            bottom,
            [p - Z * 0.012 - Y * 0.004 for p in bottom],
            [p - Z * 0.074 - Y * 0.007 for p in bottom],
            [p - Z * 0.081 - Y * 0.063 for p in bottom],
        ],
    )
    tube('Shell', 'Seal', [p - Z * 0.014 for p in bottom], 0.005, 6)

    def sill(u, v):
        return flank(u, mix(rocker(u) - GAP / 2, BASE, v))

    patch('Shell', 'Paint', sill, seq(-AXLE + ARCH, AXLE - ARCH, 52), seq(0, 1, 7), True, skin_normal(sill))
    for direction in [1, -1]:
        fore = direction > 0

        def side(u, v):
            x = mix(door_edge(v, fore, False), direction * (AXLE - ARCH), u)
            lo = rocker(x)
            return flank(x, mix(mix(hip(x), lo, v), belt_height(x, lo, v), smooth(0.054, 1, u)))

        if fore:
            extractor(side, seq(0, 1, 18), vs)
        else:
            patch('Shell', 'Paint', side, seq(0, 1, 18), vs, fore, skin_normal(side))
        # Rolled aperture on the body side of the gap. Carry the section
        # around the crown of the wing, under the glass and down to the sill.
        shoulder = [upper(door_edge(0, fore, False), t) for t in shoulder_rows()]
        line = shoulder[:-1] + [side(0, v) for v in vs]
        shut_lines.append(line)

        def press(depth, dx):
            points = []
            for i, p in enumerate(line):
                angle = pi / 2 * smooth(4, 18, i)
                points.append(p + V((direction * dx, -depth * cos(angle), -depth * sin(angle))))
            return points

        loft(
            'Shell',
            'Jamb',
            [
                line,
                press(0.005, 0.001),
                press(0.017, 0.003),
                press(0.021, 0.011),
                press(0.055, 0.012),
                press(0.065, 0.019),
                press(0.078, 0.021),
            ],
            reverse=fore,
        )
        tube('Shell', 'Seal', press(0.022, 0.007), 0.006, 7)
        tube('Shell', 'Seal', press(0.068, 0.017), 0.004, 6)


def extractor(side, us, vs):
    # Pierced section behind each front wheel. All vane tips terminate
    # inside the turned rim of the opening.
    hole = ccw(
        chain(
            (0.113, 0.157),
            ((0.25, 0.124), (0.756, 0.091), (0.843, 0.114), 12),
            ((0.889, 0.121), (0.865, 0.247), (0.813, 0.25), 6),
            ((0.631, 0.25), (0.216, 0.193), (0.112, 0.18), 9),
            ((0.091, 0.174), (0.085, 0.162), (0.113, 0.157), 4),
        )[:-1]
    )
    border = (
        [(u, 0) for u in us] + [(1, v) for v in vs[1:-1]] + [(u, 1) for u in us[::-1]] + [(0, v) for v in vs[-2:0:-1]]
    )
    trimmed(
        'Shell', 'Paint', side, border, [hole], [(u, v) for u in us[1:-1] for v in vs[1:-1]], True, skin_normal(side)
    )

    def band(k, z):
        return [side(*p) + Z * z for p in offset(hole, k)]

    loft('Shell', 'Paint', [band(0, 0), band(-0.006, -0.001), band(-0.009, -0.004)], True)
    loft('Shell', 'Cavity', [band(-0.009, -0.004), band(-0.013, -0.012), band(-0.016, -0.065)], True)
    trimmed('Shell', 'Cavity', lambda a, b: side(a, b) - Z * 0.064, offset(hole, -0.016))
    line = [side(u, 0.173 - 0.058 * u) for u in seq(0.149, 0.833, 19)]
    loft(
        'Shell',
        'Rim',
        [
            [p + Z * z - Y * y for p in line]
            for z, y in [(-0.015, 0), (0.002, 0.002), (0.003, 0.008), (0.001, 0.011), (-0.016, 0.013)]
        ],
    )
    tube('Shell', 'Trim', [p + Z * 0.002 - Y * 0.004 for p in line], 0.002, 6)
    for i, t in enumerate(seq(0.459, 0.80, 4)):
        beam(
            'Shell',
            'Graphite',
            [side(t - 0.045, 0.215 + 0.004 * i) - Z * 0.014, side(t, 0.164) - Z * 0.011],
            (0.012, 0.018),
            0.003,
            up=Z,
            n=1,
        )


# End each return at the inner heel of the arch, on both sides of the
# opening. A closed section keeps the splitter from looking like a ribbon.
APERTURE = 0.411
BASE = 0.151
LIP = [
    (-0.026, 0.018, -0.023),
    (0.016, 0.005, 0.009),
    (0.026, 0.0, 0.014),
    (0.028, -0.008, 0.014),
    (0.023, -0.016, 0.009),
    (0.012, -0.019, -0.001),
    (-0.145, -0.019, -0.109),
    (-0.113, 0.009, -0.088),
]


def chin(part, sweep):
    loft(part, 'Carbon', [[p + V((0, y, z)) for p in sweep] for _, y, z in LIP], wrap=True)
    for row in (sweep[:1], sweep[-1:]):
        mesh(part, 'Carbon', [row[0] + V((0, y, z)) for _, y, z in LIP], [tuple(range(len(LIP)))])


def wheel_openings():
    for d in [-1, 1]:
        outside = NOSE if d > 0 else -TAIL

        def wing(a, v):
            x = d * (AXLE + ARCH * sin(a))
            y = HUB + ARCH * cos(a)
            return flank(x, mix(y, hip(x), v))

        angles = seq(-pi / 2, pi / 2, 56)

        # dX/d(angle) vanishes at both ends of the arch. Evaluate
        # the normal on the regular X,Y sheet even at those endpoints.
        def look(a, v):
            p = wing(a, v)
            return land_normal(p.x, p.y)

        patch('Shell', 'Paint', wing, angles, seq(0, 1, 15), d < 0, look)

        def lower(u):
            return mix(BASE, bottom(d, 1), smooth(AXLE + ARCH, outside, u))

        def end(u, v):
            x = d * u
            y = mix(lower(u), hip(x), v)
            return flank(x, mix(belt_height(x, lower(u), 1 - v), y, smooth(AXLE + ARCH, outside, u)))

        patch('Shell', 'Paint', end, seq(AXLE + ARCH, outside, 9), seq(0, 1, 25), d < 0, skin_normal(end))
        samples = seq(AXLE + APERTURE, outside, 13)
        chin('Shell', [flank(u * d, lower(u)) for u in samples])

        def lip(r, dz):
            # The first row is the actual edge of the wing. Nothing
            # overlaps the painted skin under the radius of the fold.
            line = [flank(d * (AXLE - r), y) for y in seq(BASE, HUB, 12)[:-1]]
            line.extend(flank(d * (AXLE + r * sin(a)), HUB + r * cos(a)) for a in angles)
            line.extend(flank(d * (AXLE + r), y) for y in seq(HUB, BASE, 12)[1:])
            return [p + Z * (dz if dz < 0 else dz * smooth(BASE, 0.242, p.y)) for p in line]

        profile = [
            (ARCH, 0),
            (0.428, 0.0005),
            (0.420, 0.0031),
            (0.415, 0.0037),
            (0.412, 0.0024),
            (APERTURE, -0.0004),
            (APERTURE, -0.010),
            (APERTURE, -0.023),
        ]
        rows = [lip(r, z) for r, z in profile]
        # Interpolate the rolled section explicitly. Neither end of this
        # pressing borrows a normal from a neighbouring body triangle.
        ns = []
        for i, row in enumerate(rows):
            for j, p in enumerate(row):
                if not i:
                    ns.append(land_normal(p.x, p.y))
                else:
                    tangent = row[min(j + 1, len(row) - 1)] - row[max(j - 1, 0)]
                    cross = rows[min(i + 1, len(rows) - 1)][j] - rows[i - 1][j]
                    ns.append(tangent.cross(cross).normalized() * -d)
        loft('Shell', 'Paint', rows[:6], reverse=d > 0, normals=ns[: 6 * len(rows[0])])
        loft('Shell', 'Jamb', rows[5:], reverse=d > 0)
        loft('Liners', 'Liner', [lip(APERTURE, k) for k in [-0.0228, -0.095, -0.235, -0.286]])
        loop = lip(APERTURE, -0.286)
        centre = V((d * AXLE, HUB, 0.67))
        loft('Liners', 'Liner', [loop, [p.lerp(centre, 0.18) for p in loop], [p.lerp(centre, 0.83) for p in loop]])
        mesh('Liners', 'Liner', [p.lerp(centre, 0.83) for p in loop], [tuple(range(len(loop)))])
        for z in [-0.105, -0.196]:
            tube('Liners', 'Graphite', lip(APERTURE + 0.002, z)[::2], 0.006, 6)
        for t in seq(-1.28, 1.28, 6):
            p = flank(d * (AXLE + APERTURE * sin(t)), HUB + APERTURE * cos(t)) - Z * 0.032
            v = V((d * sin(t), cos(t), 0))
            rod('Liners', 'Graphite', p - v * 0.006, p + v * 0.006, 0.009, 8)


def canopy(x, t):
    env = smooth(COWL, -0.14, x) * smooth(BACK, -0.93, x)
    bow = mix(0.016, 0.037, env)
    y = roofline(x) - bow * t * t - 0.016 * env * t**8
    for end in [BACK, COWL]:
        y += (upper(end, CUT).y + 0.016 - roofline(end)) * exp(-(((x - end) / 0.29) ** 2))
    z = rail(x)
    for end in [BACK, COWL]:
        z += (upper(end, CUT).z - rail(end)) * exp(-(((x - end) / 0.45) ** 2))
    z *= t
    return V((wrap(x, t * CUT), y, z))


def glazing():
    # The roof, the outer pillar and its rolled edge share the same
    # longitudinal knots. The radius fades out at the two cowl corners.
    spans = [('Glass', BACK, -0.987, 20), ('Paint', -0.987, -0.103, 16), ('Glass', -0.103, COWL, 20)]
    xs = [x for _, a, b, n in spans for x in seq(a, b, n)[:-1]] + [COWL]

    def roll(x):
        return smooth(BACK, BACK + 0.29, x) * smooth(COWL, COWL - 0.22, x)

    def land(x):
        return 1 - 0.013 * roll(x)

    def roof_panel(x, t):
        return canopy(x, land(x) * t)

    for name, lo, hi, n in spans:

        def pane(u, v):
            return canopy(u, v * glass_width(u))

        def pillar(u, v):
            return canopy(u, mix(glass_width(u), land(u), v))

        def glass_width(u):
            return 0.945 - 0.196 * smooth(-0.84, BACK, u)

        if name == 'Paint':
            patch('Canopy', name, roof_panel, seq(lo, hi, n), seq(0, 1, 18), True)
        else:
            patch('Windshield' if lo > -0.5 else 'Backlight', name, pane, seq(lo, hi, n), seq(0, 1, 19), True)
            patch('Pillars', 'Paint', pillar, seq(lo, hi, n), seq(0, 1, 7), True)
            tube('Canopy', 'Seal', [pane(x, 1) for x in seq(lo, hi, 24)], 0.006, 5)
            for x in [lo, hi]:
                tube('Canopy', 'Seal', [pane(x, v) for v in seq(0, 1, 19)], 0.006, 5)

    def surround(x, v):
        a, b = upper(x, CUT), canopy(x, 1)
        return a.lerp(b, v) + Z * (0.009 * sin(v * pi))

    def side(x, v):
        return surround(x, v - 0.024 * roll(x) * smooth(0.90, 1, v))

    # A true tangent return replaces the overlapping bead along the
    # A-pillar. Share surface normals at its edges, including the corners.
    def fillet(x, t):
        a, b, c = roof_panel(x, 1), canopy(x, 1), side(x, 1)
        return a.lerp(b, t).lerp(b.lerp(c, t), t)

    def roll_normal(x, t):
        return (-normal(roof_panel, x, 1)).lerp(normal(side, x, 1), t).normalized()

    patch('Canopy', 'Paint', fillet, xs, seq(0, 1, 5), True, roll_normal)

    # The windshield pillars and the rear quarters belong to the roof.
    # The main frameless pane is lifted with its own door.
    glass_loop = ccw(
        path(
            (-1.222, 0.524),
            (-1.151, 0.375),
            (-0.913, 0.206),
            (-0.49, 0.124),
            (0.12, 0.108),
            (0.351, 0.178),
            (0.414, 0.297),
            (0.367, 0.473),
            (0.159, 0.761),
            (-0.127, 0.866),
            (-0.501, 0.881),
            (-0.844, 0.842),
            (-1.086, 0.724),
            steps=6,
            cyclic=True,
        )
    )
    border = [(x, 0) for x in xs] + [(x, 1) for x in xs[::-1]]
    samples = [(x, t) for x in xs[1:-1] for t in seq(0, 1, 11)[1:-1]]
    trimmed('Canopy', 'Paint', side, border, [glass_loop], samples)
    # Blind return below the side glazing. The pillar and the door have
    # different subdivisions, so they meet over a dark continuous seat.
    seat = [upper(x, CUT) for x in xs]
    loft('Canopy', 'Seal', [seat, [p - Z * 0.007 - Y * 0.006 for p in seat], [p - Y * 0.02 - Z * 0.003 for p in seat]])

    def split(p):
        return p.x + 0.904 - 0.038 * p.y

    for main, id_ in [(True, 'DoorGlassR'), (False, 'QuarterGlass')]:
        loop = []
        for i, p in enumerate(glass_loop):
            q = glass_loop[i - 1]
            if (split(p) > 0) != (split(q) > 0):
                loop.append(q.lerp(p, split(q) / (split(q) - split(p))))
            if (split(p) > 0) == main:
                loop.append(p)
        trimmed(id_, 'Glass', side, loop, [], samples)
        tube(id_, 'Seal', [side(*p) for p in loop], 0.004, 5, True)
    tube('Canopy', 'Seal', [side(-0.904 + 0.038 * v, v) for v in seq(0.18, 0.835, 16)], 0.013, 6)
    tube('Canopy', 'Seal', [side(*p) for p in glass_loop], 0.010, 6, True)
    # Headliner and dark upholstered pillar trims mask the welds behind
    # the side glass. Their returns are visible with the canopy lifted.
    roof = [canopy(x, 1) for x in xs]
    loft(
        'Canopy',
        'Panel',
        [
            [p + V((0, dy, dz)) for p in roof]
            for dy, dz in [(-0.005, -0.003), (-0.039, -0.015), (-0.051, -0.065), (-0.018, -0.072)]
        ],
    )
    patch('Canopy', 'Panel', lambda x, t: canopy(x, t) - Y * 0.019, seq(-0.987, -0.103, 14), seq(0, 0.954, 9))
    tube('Canopy', 'Panel', [p - Y * 0.026 - Z * 0.035 for p in roof[50:]], 0.021, 6)
    for x in [-1.094, -0.94]:
        tube('Canopy', 'Panel', [side(x, v) - Z * 0.036 for v in seq(0.013, 0.999, 12)], 0.019, 7)
    sill = [upper(x, CUT) - Z * 0.009 for x in xs]
    loft('Canopy', 'Panel', [sill, [p - Y * 0.022 - Z * 0.012 for p in sill], [p - Y * 0.04 - Z * 0.032 for p in sill]])


def bottom(d, t):
    return BASE + (0.008 if d > 0 else 0.037) * smoother(0.12, 0.96, t)


def fascia_point(d, t, v):
    x = NOSE if d > 0 else TAIL
    top = upper(x, t)
    y = mix(bottom(d, t), top.y, v)
    protrusion = (
        (0.077 * sin(pi * v) + 0.094 * v**6 * (1 - v) * 4 - 0.005 * (1 - v) ** 5)
        if d > 0
        else (
            0.097 * sin(pi * v)
            - 0.064 * (1 - v) ** 3
            - 0.037 * exp(-(((v - 0.66) / 0.114) ** 2))
            + 0.061 * v**14 * (1 - v) * 14
        )
    )
    # A Hermite correction brings the derivative of the fender return at
    # t=1 to dz/dt = Wx*dx/dt + Wy*dy/dt on the untrimmed door surface.
    # It vanishes along the top and the centreline of each bumper.
    h, dh = waist(x)
    depth = (h - bottom(d, 1)) * (1 - v)
    k = tension(x)
    dk = -2 * (x + 0.035) * (k - 0.336) / (0.958**2)
    slope = TILT - 2 * k * depth
    dw = fair(x)[1]
    xt = -4 * sweep(x)
    yt = (h - crown(x)) * 1.71 / (1 - SWAGE)
    return_grade = (dw + slope * dh - dk * depth**2) * (xt - 5 * d * protrusion)
    at_top = (dw + TILT * dh) * xt - TILT * yt
    z = top.z + depth * (TILT - depth * k) * width_fraction(t)
    z += (t - 1) * t**7 * (return_grade - at_top - slope * v * yt)
    return V((top.x + d * protrusion * (1 - t**5), y, z))


@lru_cache(maxsize=1024)
def leading_radius(d, t):
    # Project the start tangent of the bumper onto the sloping end of
    # the bonnet. At the corner it already lies on the side land.
    n = upper_normal(NOSE if d > 0 else TAIL, t)
    tangent = (fascia_point(d, t, 0.9996) - fascia_point(d, t, 1.0)) / 0.0004
    return -n * n.dot(tangent) * smoother(1.0, 0.952, t)


def face(d, t, v):
    p = fascia_point(d, t, v)
    if v < 0.47:
        return p
    return p + leading_radius(d, t) * ((1 - v) * v**13)


def door_fittings():
    # Mirror foot, arm and two-part cap. Its glass faces the driver.
    mount = upper(0.376, 0.935)
    beam(
        'MirrorR',
        'Graphite',
        [mount - Y * 0.038, mount + V((0, 0.045, 0.021)), V((0.329, 0.979, 1.097))],
        [(0.126, 0.067), (0.068, 0.043), (0.045, 0.040)],
        0.016,
        up=Y,
    )

    rows = []
    for x, w, h, k in [
        (0.248, 0.217, 0.095, 0),
        (0.258, 0.262, 0.115, 0),
        (0.278, 0.277, 0.118, 0),
        (0.357, 0.25, 0.101, 0.004),
        (0.424, 0.19, 0.069, 0.009),
        (0.439, 0.099, 0.028, 0.014),
    ]:
        rows.append([V((x - 0.17 * p.x, 1.004 + k + p.y, 1.132 + p.x)) for p in round_rect(w, h, h * 0.44, 3)])
    subd('MirrorR', 'Paint', rows, 2)
    outline = [V((0.244 - 0.17 * p.x, 1.001 + p.y, 1.132 + p.x)) for p in round_rect(0.238, 0.10, 0.043, 5)]
    tube('MirrorR', 'Graphite', outline, 0.008, 8, True)
    mesh('MirrorR', 'Mirror', outline, [tuple(range(len(outline)))])
    # Black lower seam and an inset repeater in the mirror cap.
    arc = path(
        (0.273, 0.976, 1.023),
        (0.357, 0.982, 1.032),
        (0.405, 0.986, 1.082),
        (0.414, 0.985, 1.127),
        (0.388, 0.985, 1.19),
        (0.327, 0.98, 1.234),
        (0.254, 0.97, 1.24),
        steps=4,
    )
    tube('MirrorR', 'Graphite', arc, 0.008, 7)
    tube('MirrorR', 'Trim', [p + V((0.002, 0.004, 0.002)) for p in arc[8:22]], 0.0034, 6)
    # Flush pull and its recess follow the waist so they sit level at both
    # ends despite the change in panel curvature over the rear wheel.
    x, y = -0.715, 0.707
    outline = round_rect(0.178, 0.039, 0.017, 4)

    def ring(w, z):
        return [flank(x + p.x, y + p.y) + Z * z for p in offset(outline, w)]

    loft('DoorR', 'Seal', [ring(0.003, -0.004), ring(0, 0.003), ring(-0.004, 0.004)], True, caps=True)
    loft('DoorR', 'Paint', [ring(-0.005, 0.004), ring(-0.006, 0.009), ring(-0.009, 0.012)], True, caps=True)
    # Seat a curved beltline strip in the recess at the foot of the glass.
    a = [upper(x, CUT) for x in seq(-0.89, 0.384, 37)]
    tube('DoorR', 'Seal', [p + Y * 0.002 for p in a], 0.004, 7)
    loft(
        'DoorR',
        'Trim',
        [
            [p + Y * dy + Z * dz for p in a]
            for dy, dz in [
                (0.003, -0.002),
                (0.007, -0.002),
                (0.008, 0.001),
                (0.007, 0.004),
                (0.004, 0.005),
                (0.003, 0.003),
            ]
        ],
    )
    chin('Shell', [flank(x, BASE) for x in seq(-AXLE + APERTURE, AXLE - APERTURE, 54)])


def wipers():
    def point(x, t, h):
        return canopy(x, abs(t)) * V((1, 1, 1 if t >= 0 else -1)) + V((0.78 * h, h, 0))

    for t, z, u in [(-0.287, -0.861, 0.006), (0.611, -0.089, 0.749)]:
        part = 'WiperR' if t > 0 else 'WiperL'
        x = 0.515 if t > 0 else 0.479
        p = point(0.541, t, 0.002)
        rod(part, 'Graphite', p - Y * 0.008, p + Y * 0.017, 0.018, 12, 0.004)
        # The arm pivots in a short shoe clipped to the blade spine.
        mid = (z + u) * 0.5
        clip = point(x - 0.009 * mid**2, mid, 0.009)
        end = point(x, mid, 0.023)
        box(
            part,
            'Graphite',
            clip.lerp(end, 0.5),
            (0.054, (end - clip).length + 0.008, 0.022),
            0.004,
            n=1,
            axis=end - clip,
            side=point(x, mid + 0.02, 0.009) - point(x, mid - 0.02, 0.009),
        )
        beam(
            part,
            'Seal',
            [p + Y * 0.017, point(0.534, t - 0.054, 0.017), end],
            (0.021, 0.012),
            0.004,
            n=1,
        )
        beam(
            part,
            'Graphite',
            [point(x - 0.009 * k * k, k, 0.009) for k in seq(z, u, 12)],
            (0.012, 0.013),
            0.003,
            n=1,
        )
        beam(part, 'Seal', [point(x - 0.009 * k * k, k, 0.003) for k in seq(z, u, 12)], (0.009, 0.015), 0.002, n=1)


def body():
    hood('Hood', COWL + GAP / 2, NOSE)
    hood('Hatch', TAIL, BACK - GAP / 2)
    shoulder('Shell', TAIL, door_edge(0, False, False))
    shoulder('DoorR', door_edge(0, False, True), door_edge(0, True, True))
    shoulder('Shell', door_edge(0, True, False), NOSE)
    glazing()
    wheel_openings()
    doors()
    door_fittings()
    from cabin import door_trim

    door_trim()
    import fascia

    fascia.outer()
    for part in ['Shell', 'Hood', 'Hatch', 'Canopy', 'Pillars', 'Liners', 'Windshield', 'Backlight', 'QuarterGlass']:
        mirror(part)
    for part in ['Door', 'DoorGlass', 'Mirror', 'Headlamp', 'Taillamp']:
        mirror(part + 'R', part + 'L')
    fascia.middle()
    wipers()
    # High stop lamp hidden just behind the lower edge of the backlight.
    bar = [canopy(-1.541, k) for k in seq(-0.326, 0.326, 24)]
    loft(
        'Canopy',
        'Graphite',
        [
            [p + V((u, v, 0)) for p in bar]
            for u, v in [(0.072, -0.045), (0.005, -0.037), (-0.01, -0.011), (0.036, 0.001), (0.073, -0.008)]
        ],
    )
    tube('Canopy', 'RedLed', [p - X * 0.002 - Y * 0.008 for p in bar[1:-1]], 0.005, 6)

    # Single fuel flap, clear of the light, on the rear quarter.
    # Above the belt the circular recess follows the shoulder section.
    def filler(c, b):
        x, y = -1.303 + 0.084 * c, 0.885 + 0.068 * b
        if y <= hip(x):
            return flank(x, y)
        lo, hi = 0.881, 1
        for _ in range(16):
            t = (lo + hi) * 0.5
            if upper(x, t).y < y:
                hi = t
            else:
                lo = t
        return upper(x, (lo + hi) * 0.5)

    loop = [filler(c, b) for c, b in circle(52)]
    tube('Shell', 'Seal', [p - Z * 0.0006 for p in loop], 0.0028, 7, True)
