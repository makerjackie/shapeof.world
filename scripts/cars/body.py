"""Master sections of an original front-engined GT, in the page coordinate system."""

from math import sin, cos, pi, sqrt, exp
from surface import (
    V,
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
ARCH = 0.411
NOSE, TAIL = 1.955, -1.935
COWL, BACK = 0.545, -1.62
CUT = 0.745
GAP = 0.004

# Elevation, plan and transverse sections. The two end stations turn into
# the bumper returns. Only the X coordinate advances around the corners.
half_width = spline(
    (-1.935, 1.061, 0.32),
    (-1.49, 1.125, 0),
    (-1.1, 1.107),
    (-0.49, 1.068),
    (0.23, 1.048, 0),
    (0.85, 1.079),
    (1.42, 1.114, 0),
    (1.955, 1.04, -0.33),
)
crown = spline(
    (-1.935, 0.971, 0.22),
    (-1.47, 1.021, 0),
    (-0.93, 0.953),
    (-0.16, 0.903),
    (0.62, 0.895, 0.02),
    (1.31, 0.908, 0),
    (1.74, 0.85),
    (1.955, 0.744, -0.78),
)
hip = spline(
    (-1.935, 0.752, 0.42),
    (-1.46, 0.872, 0.0),
    (-0.80, 0.796),
    (0.09, 0.755, -0.025),
    (0.68, 0.765, 0.04),
    (1.375, 0.83, 0),
    (1.7, 0.77),
    (1.955, 0.603, -0.91),
)
deck = spline(
    (-1.935, 1.003, -0.28),
    (-1.82, 0.976, 0.05),
    (-1.64, 0.998, 0.12),
    (-1.12, 0.952),
    (-0.45, 0.90),
    (0.32, 0.866, -0.031),
    (0.73, 0.856, 0.004),
    (1.30, 0.857),
    (1.76, 0.80),
    (1.955, 0.701, -0.73),
)
width_fraction = spline((0, 0, 1.08), (0.8, 0.864, 1.08), (0.91, 0.971, 0.69), (0.97, 0.997, 0.205), (1, 1, 0))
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


def wrap(x, t):
    return (
        x
        + 0.412 * smooth(1.13, NOSE, x) * (1 - abs(t) ** 4.5)
        - 0.286 * smooth(-1.21, TAIL, x) * (1 - t**5.0)
        + 0.111 * exp(-(((x - COWL) / 0.54) ** 2)) * (1 - min(1, t / CUT) ** 2)
        - 0.052 * exp(-(((x - BACK) / 0.23) ** 2)) * (1 - min(1, t / CUT) ** 2)
    )


def upper(x, t):
    """Single sheet across the bonnet, crest of the wing and shoulder."""
    c, d, h = crown(x), deck(x), hip(x)
    q = t / CUT
    if t < CUT:
        bulge = (
            (0.016 * exp(-(((q - 0.62) / 0.107) ** 2)) - 0.007 * exp(-(((q - 0.73) / 0.083) ** 2)))
            * smooth(0.6, 1, x)
            * smooth(1.95, 1.7, x)
        )
        y = d - 0.016 * q * q + bulge + 0.20 * (c - d + 0.016) * q**6
    else:
        a = d - 0.016 + 0.20 * (c - d + 0.016)
        y = spline(
            (CUT, a, (-0.032 + 1.2 * (c - d + 0.016)) / CUT),
            (0.881, c, 0),
            (0.975, mix(h, c, 0.60), (h - c) * 10),
            (1, h, (h - c) * 21),
        )(t)
    # Same end curve on the bumper skin and the wing. The tangent
    # follows the longitudinal taper as the surface wraps around.
    roll = 0.55 * smooth(1.48, NOSE, x) + 0.39 * smooth(-1.49, TAIL, x)
    z = half_width(x) * width_fraction(t) - roll * (1 - t) * smooth(0.801, 1, t)
    return V((wrap(x, t), y, z))


def rocker(x):
    return 0.222 + 0.012 * exp(-(((x + 0.86) / 0.32) ** 2))


def flank(x, y):
    s = hip(x)
    d = (s - y) / (s - 0.16)
    waist = smooth(1.145, 0.52, abs(x))
    scoop = waist * (0.041 + 0.034 * smooth(0.45, -0.83, x)) * exp(-(((d - 0.70) / 0.32) ** 2))
    plinth = 0.008 * exp(-(((y - 0.19) / 0.04) ** 2))
    indent = (0.051 + 0.017 * waist) * d * d * (2 - d) + scoop + plinth
    indent *= 1 - 0.8 * smooth(0.53, 0.406, sqrt((abs(x) - AXLE) ** 2 + max(0, y - HUB) ** 2))
    # A wheel-to-wheel shoulder catches a sliver of reflected sky.
    crease = 0.715 - 0.075 * x + 0.002 * x * x
    fold = smooth(1.146, 0.755, abs(x)) * smooth(0, 0.031, s - y)
    indent += fold * (
        0.022 * exp(-(((y - crease + 0.067) / 0.085) ** 2)) - 0.0045 * exp(-(((y - crease) / 0.021) ** 2))
    )
    # A shorter, rising return takes the light from the front wing down to
    # the recessed lower door and disappears into the rear haunch.
    wave = 0.50 + 0.116 * x + 0.044 * x * x
    indent += 0.019 * exp(-(((y - wave) / 0.072) ** 2)) * smooth(1.05, 0.57, x) * smooth(-0.631, 0.127, x)
    return V((x, y, half_width(x) - indent * smooth(0, 0.038, s - y)))


def hem(part, line, direction, depth=0.018):
    # The outer sheet rolls towards the inside, leaving a dark reveal.
    a = [p + direction * 0.003 for p in line]
    b = [p + direction * depth for p in line]
    loft(part, 'Paint', [line, a, b])
    tube(part, 'Seal', [p + direction * 0.0046 for p in line], 0.0041, 5)


def hood(part, lo, hi):
    front = lo > 0
    end = NOSE if front else TAIL
    sign = 1 if front else -1
    seam = end - sign * (0.072 if front else 0.063)
    origin = lo if front else hi
    us = seq(0, 1, 34 if front else 10)
    vs = seq(0, CUT - GAP / 1.23, 27)

    def line(t):
        return seam + sign * 0.025 * (t / CUT) ** 4

    def skin(s, t):
        return upper(mix(origin, line(t) - sign * GAP / 2, s), t)

    patch(part, 'Paint', skin, us, vs, front)
    hem(part, [skin(u, vs[-1]) for u in us], -Y)
    for u in [0, 1]:
        hem(part, [skin(u, t) for t in vs], -Y)

    def cap(s, t):
        return upper(mix(line(t) + sign * GAP / 2, end, s), t)

    patch('Shell', 'Paint', cap, seq(0, 1, 6), seq(0, CUT, 28), front)
    hem('Shell', [cap(0, t) for t in seq(0, CUT, 28)], -Y)
    tube('Shell', 'Seal', [upper(x, CUT) - Y * 0.0043 - Z * 0.0016 for x in seq(origin, line(CUT), 40)], 0.0039, 5)
    tube('Shell', 'Seal', [upper(line(t), t) - Y * 0.004 for t in vs], 0.0038, 5)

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


def shoulder(part, a, b):
    if part == 'DoorR':
        xs = seq(a, b, 34)
    else:
        d = 1 if a > 0 else -1
        xs = seq(a if d > 0 else b, d * (AXLE - ARCH), 18)[:-1]
        xs.extend(d * (AXLE + ARCH * sin(v)) for v in seq(-pi / 2, pi / 2, 46)[:-1])
        xs.extend(seq(d * (AXLE + ARCH), b if d > 0 else a, 9))
        xs.sort()
    us = [(x - a) / (b - a) for x in xs]
    vs = seq(CUT, 1, 18)

    def fn(u, t):
        x = mix(a, b, u)
        return upper(x, t)

    patch(part, 'Paint', fn, us, vs, True)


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

    patch('DoorR', 'Paint', door, us, vs, True)
    for edge in [[door(u, 1) for u in us]] + [[door(u, v) for v in vs] for u in [0, 1]]:
        hem('DoorR', edge, -Z, 0.025)
    corners = [door_edge(0, front, True) for front in (False, True)]
    for x in corners:
        tube('DoorR', 'Seal', [upper(x, t) + V((0, -0.003, -0.004)) for t in seq(CUT, 1, 18)], 0.0045, 7)
    hem('DoorR', [upper(x, CUT) for x in seq(*corners, 34)], -Y, 0.022)
    # Sill return, set inboard to clear the lower hem of the moving door.
    bottom = [flank(x, rocker(x) - GAP / 2) for x in seq(-AXLE + ARCH, AXLE - ARCH, 52)]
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
        return flank(u, mix(rocker(u) - GAP / 2, 0.147, v))

    patch('Shell', 'Paint', sill, seq(-AXLE + ARCH, AXLE - ARCH, 52), seq(0, 1, 7), True)
    for direction in [1, -1]:
        fore = direction > 0

        def side(u, v):
            x = mix(door_edge(v, fore, False), direction * (AXLE - ARCH), u)
            lo = rocker(x)
            return flank(x, mix(mix(hip(x), lo, v), belt_height(x, lo, v), smooth(0.054, 1, u)))

        if fore:
            extractor(side, seq(0, 1, 18), vs)
        else:
            patch('Shell', 'Paint', side, seq(0, 1, 18), vs, fore)
        # Rolled aperture on the body side of the gap. Carry the section
        # around the crown of the wing, under the glass and down to the sill.
        shoulder = [upper(door_edge(0, fore, False), t) for t in seq(CUT, 1, 18)]
        line = shoulder[:-1] + [side(0, v) for v in vs]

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
    trimmed('Shell', 'Paint', side, border, [hole], [(u, v) for u in us[1:-1] for v in vs[1:-1]], True)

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


def wheel_openings():
    for d in [-1, 1]:
        outside = NOSE if d > 0 else -TAIL

        def wing(a, v):
            x = d * (AXLE + ARCH * sin(a))
            y = HUB + ARCH * cos(a)
            return flank(x, mix(y, hip(x), v))

        angles = seq(-pi / 2, pi / 2, 46)

        # dX/d(angle) vanishes at both ends of the arch. Evaluate
        # the normal on the regular X,Y sheet even at those endpoints.
        def look(a, v):
            p = wing(a, v)
            return normal(flank, p.x, p.y)

        patch('Shell', 'Paint', wing, angles, seq(0, 1, 15), d < 0, look)

        def lower(u):
            return mix(0.147, bottom(d, 1), smooth(AXLE + ARCH, outside, u))

        def end(u, v):
            x = d * u
            y = mix(lower(u), hip(x), v)
            return flank(x, mix(belt_height(x, lower(u), 1 - v), y, smooth(AXLE + ARCH, outside, u)))

        patch('Shell', 'Paint', end, seq(AXLE + ARCH, outside, 9), seq(0, 1, 25), d < 0)
        samples = seq(AXLE + ARCH, outside, 14)
        loft(
            'Shell',
            'Carbon',
            [
                [flank(u * d, lower(u)) + Z * dz + Y * dy for u in samples]
                for dz, dy in [(-0.016, 0.016), (0.013, 0.002), (0.017, -0.014), (0, -0.024), (-0.14, -0.024)]
            ],
        )

        def lip(r, dz):
            line = [flank(d * (AXLE - r), y) for y in seq(0.147, HUB, 5)[:-1]]
            line.extend(flank(d * (AXLE + r * sin(a)), HUB + r * cos(a)) for a in angles)
            line.extend(flank(d * (AXLE + r), y) for y in seq(HUB, 0.147, 5)[1:])
            return [p + Z * dz for p in line]

        loft(
            'Shell',
            'Paint',
            [
                lip(r, dz)
                for r, dz in [
                    (ARCH + 0.023, -0.001),
                    (ARCH + 0.018, 0.002),
                    (ARCH + 0.005, 0.005),
                    (ARCH + 0.001, 0.003),
                    (ARCH, -0.002),
                    (ARCH, -0.021),
                ]
            ],
            reverse=d < 0,
        )
        loft('Liners', 'Liner', [lip(ARCH - 0.002, k) for k in [-0.018, -0.095, -0.235, -0.286]])
        loop = lip(ARCH - 0.002, -0.286)
        centre = V((d * AXLE, HUB, 0.67))
        loft('Liners', 'Liner', [loop, [p.lerp(centre, 0.18) for p in loop], [p.lerp(centre, 0.83) for p in loop]])
        mesh('Liners', 'Liner', [p.lerp(centre, 0.83) for p in loop], [tuple(range(len(loop)))])
        for z in [-0.105, -0.196]:
            tube('Liners', 'Graphite', lip(ARCH - 0.003, z)[::2], 0.006, 6)
        for t in seq(-1.28, 1.28, 6):
            p = flank(d * (AXLE + ARCH * sin(t)), HUB + ARCH * cos(t)) - Z * 0.032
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
            patch('Canopy', name, pane, seq(lo, hi, n), seq(0, 1, 19), True)
            patch('Canopy', 'Paint', pillar, seq(lo, hi, n), seq(0, 1, 7), True)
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

    def split(p):
        return p.x + 0.904 - 0.038 * p.y

    for main, id_ in [(True, 'DoorR'), (False, 'Canopy')]:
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
    return 0.147 + (0.015 if d > 0 else 0.060) * smooth(0.4, 1, t)


def face(d, t, v):
    x = NOSE if d > 0 else TAIL
    top = upper(x, t)
    y = mix(bottom(d, t), top.y, v)
    side = flank(x, y)
    protrusion = (
        (0.105 * sin(pi * v) + 0.094 * v**6 * (1 - v) * 4 - 0.005 * (1 - v) ** 5)
        if d > 0
        else (
            0.097 * sin(pi * v)
            - 0.064 * (1 - v) ** 3
            - 0.037 * exp(-(((v - 0.66) / 0.114) ** 2))
            + 0.061 * v**14 * (1 - v) * 14
        )
    )
    z = top.z + (side.z - half_width(x)) * width_fraction(t) * (1 - v**5 * (1 - t**8))
    return V((top.x + d * protrusion * (1 - t**5), y, z))


def door_fittings():
    # Mirror foot, arm and two-part cap. Its glass faces the driver.
    mount = upper(0.376, 0.935)
    beam(
        'DoorR',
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
    subd('DoorR', 'Paint', rows, 2)
    outline = [V((0.244 - 0.17 * p.x, 1.001 + p.y, 1.132 + p.x)) for p in round_rect(0.238, 0.10, 0.043, 5)]
    tube('DoorR', 'Graphite', outline, 0.008, 8, True)
    mesh('DoorR', 'Mirror', outline, [tuple(range(len(outline)))])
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
    tube('DoorR', 'Graphite', arc, 0.008, 7)
    tube('DoorR', 'Trim', [p + V((0.002, 0.004, 0.002)) for p in arc[8:22]], 0.0034, 6)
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
    # Rocker and lower return.
    rows = []
    for dy, dz in [(0.032, -0.016), (0.019, 0.012), (0.005, 0.021), (-0.006, 0.028), (-0.015, 0.024), (-0.016, -0.12)]:
        rows.append(
            [flank(x, 0.147) + V((0, dy, dz + 0.008 * (abs(x) ** 5))) for x in seq(-AXLE + ARCH, AXLE - ARCH, 36)]
        )
    loft('Shell', 'Carbon', rows)


def wipers():
    def point(x, t, h):
        return canopy(x, abs(t)) * V((1, 1, 1 if t >= 0 else -1)) + V((0.78 * h, h, 0))

    for t, z, u in [(-0.287, -0.861, 0.006), (0.611, -0.089, 0.749)]:
        x = 0.515 if t > 0 else 0.479
        p = point(0.541, t, 0.002)
        rod('Canopy', 'Graphite', p - Y * 0.008, p + Y * 0.017, 0.018, 12, 0.004)
        # The arm pivots in a short shoe clipped to the blade spine.
        mid = (z + u) * 0.5
        clip = point(x - 0.009 * mid**2, mid, 0.009)
        end = point(x, mid, 0.023)
        box(
            'Canopy',
            'Graphite',
            clip.lerp(end, 0.5),
            (0.054, (end - clip).length + 0.008, 0.022),
            0.004,
            n=1,
            axis=end - clip,
            side=point(x, mid + 0.02, 0.009) - point(x, mid - 0.02, 0.009),
        )
        beam(
            'Canopy',
            'Seal',
            [p + Y * 0.017, point(0.534, t - 0.054, 0.017), end],
            (0.021, 0.012),
            0.004,
            n=1,
        )
        beam(
            'Canopy',
            'Graphite',
            [point(x - 0.009 * k * k, k, 0.009) for k in seq(z, u, 12)],
            (0.012, 0.013),
            0.003,
            n=1,
        )
        beam('Canopy', 'Seal', [point(x - 0.009 * k * k, k, 0.003) for k in seq(z, u, 12)], (0.009, 0.015), 0.002, n=1)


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
    for part in ['Shell', 'Hood', 'Hatch', 'Canopy', 'Liners']:
        mirror(part)
    mirror('DoorR', 'DoorL')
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
