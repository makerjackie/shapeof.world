"""Continuous fastback, bonded roof, four side panes, moving backlight and mirrors."""

from math import cos, sin, pi
from surface import V, X, Y, Z, seq, mix, tube, patch, loft, trimmed, beam, rod, chain, ccw, offset
from sedan_body import hem
from sedan_sections import (
    COWL,
    LID,
    HINGE,
    CUT,
    EDGE,
    FRONT,
    REAR,
    roof_strip,
    roof,
    side_window,
    window,
    skin,
    panel_normal,
    belt,
    perpendicular,
)


def panels():
    for x0, x1, hood in ((FRONT, COWL, True), (LID, REAR, False)):
        n = 39 if hood else 14
        xs = seq(x0, x1, n)
        patch('Body', 'Paint', skin, xs, seq(CUT + 0.0021, EDGE, 12) + seq(EDGE, 1, 14)[1:], True, panel_normal)
        cut = FRONT + 0.061
        if hood:
            patch('Body', 'Paint', skin, seq(FRONT, cut - 0.002, 5), seq(0, CUT + 0.0021, 32), True, panel_normal)
            xs = seq(cut + 0.002, x1 - 0.002, n)
            for u in (cut - 0.002, cut + 0.002, x1 - 0.002):
                hem('Body', [skin(u, v) for v in seq(0, CUT, 32)], -Y)
        part = 'Body' if hood else 'Gate'
        patch(part, 'Paint', skin, xs, seq(0, CUT - 0.0021, 32), True, panel_normal)
        hem(part, [skin(x, CUT - 0.0021) for x in xs], -Z)
        hem('Body', [skin(x, CUT + 0.0021) for x in xs], -Y)
        loft(
            part,
            'Liner',
            [
                [skin(x, t) - Y * h for t in seq(0, CUT - 0.002, 24)]
                for x, h in [(x0, 0), (x0 + 0.018, 0.023), (x1 - 0.018, 0.02), (x1, 0.002)]
            ],
        )


def side_lights():
    # The C-pillar surrounds a separate quarter light. The dark B post
    # belongs to the opening, never to a painted line on the side glass.
    ring = ccw(
        chain(
            (-1.058, 0.259),
            ((-0.946, 0.78), (-0.553, 0.951), (-0.302, 0.954), 33),
            ((0.134, 0.958), (0.759, 0.965), (1.067, 0.896), 39),
            ((1.259, 0.852), (1.481, 0.658), (1.598, 0.363), 21),
            ((1.64, 0.258), (1.611, 0.189), (1.543, 0.156), 12),
            ((1.202, 0.009), (0.383, 0.035), (-0.315, 0.038), 45),
            ((-0.782, 0.039), (-1.036, 0.058), (-1.065, 0.136), 26),
            ((-1.077, 0.168), (-1.076, 0.213), (-1.058, 0.259), 6),
        )[:-1]
    )

    def shade(x, u):
        return perpendicular(window, x, u)

    def at(x, u, h=0):
        return side_window(x, u) + Z * h

    outer = (
        [(x, 0) for x in seq(COWL, LID, 134)]
        + [(LID, v) for v in seq(0, 1, 18)[1:-1]]
        + [(x, 1) for x in seq(LID, COWL, 134)]
        + [(COWL, v) for v in seq(1, 0, 18)[1:-1]]
    )
    samples = [(x, u) for x in seq(COWL, LID, 91) for u in seq(0, 1, 17)]
    trimmed('Body', 'Paint', at, outer, [ring], samples, shading=shade)
    rows = [
        [at(*p, h) for p in offset(ring, b)]
        for b, h in [(0, 0), (-0.004, 0.001), (-0.012, -0.001), (-0.017, -0.004), (-0.025, -0.008), (-0.037, -0.009)]
    ]
    loft('Body', 'Trim', rows[:4], True)
    loft('Body', 'Seal', rows[3:], True)
    trimmed('Windows', 'Glass', lambda x, u: at(x, u, -0.009), offset(ring, -0.037), samples=samples, shading=shade)
    # Textured window rubbers sit proud of the glass, inside the thin
    # quarter-round of the metal surround.
    for x, w, k in [(0.094, 0.092, -0.076), (1.283, 0.038, -0.136)]:
        ys = seq(0.068, 0.926, 23) if x < 1 else seq(0.143, 0.824, 20)

        def post(t, v):
            return at(x + k * v + t * w, v, -0.002 - 0.008 * t * t)

        patch('Body', 'Projector', post, seq(-0.5, 0.5, 5), ys)
        for t in (-0.493, 0, 0.493):
            tube('Body', 'Seal', [post(t, v) for v in ys], 0.0029, 6)
        beam('Body', 'Panel', [at(x + k * v, v, -0.024) for v in ys], (0.039, w + 0.018), 0.009, X, 2)
    tube('Body', 'Chrome', [at(*p, 0.001) for p in ring[1:-1]], 0.0026, 6)

    # Inboard upper edge of the roof and windscreen surround. The B pillar
    # carries a seatbelt slot and a small polished buckle.
    for t in (0.99, 0.017):
        beam('Body', 'Panel', [at(x, t, -0.031) - Y * 0.023 for x in seq(COWL, LID, 49)], (0.024, 0.024), 0.01, n=2)
    tube('Body', 'Panel', [at(x, 0.913, -0.026) - Y * 0.016 for x in seq(COWL, -0.348, 24)], 0.018, 8)


def roof_panels():
    # Bonded windscreens and panoramic glass. The last pane is bolted
    # into the moving frame. Its inner trim moves about the same hinge.
    panes = [
        (COWL, -0.343, 'Windows', 'Body', 35),
        (-0.343, HINGE - 0.002, 'Windows', 'Body', 38),
        (HINGE + 0.002, LID, 'BackGlass', 'Gate', 38),
    ]

    def shade(x, t):
        return perpendicular(roof, x, t, True)

    for a, b, glass, frame, n in panes:
        strip = 0.037 if glass == 'BackGlass' else 0.025
        u = 0.933 if glass == 'BackGlass' else 0.958
        patch(glass, 'Glass', roof_strip, seq(a + strip, b - strip, n), seq(0, u, 36), True, shade)
        patch(frame, 'Seal', roof_strip, seq(a, b, n), seq(u, 1.0, 4), True, shade)
        for x1, x2 in ((a, a + strip), (b - strip, b)):
            patch(frame, 'Seal', roof_strip, seq(x1, x2, 3), seq(0, u, 36), True, shade)
            centre = (x1 + x2) * 0.5
            beam(frame, 'Panel', [roof_strip(centre, t) - Y * 0.016 for t in seq(0, 1, 21)], (0.054, 0.033), 0.011, n=2)
        beam(frame, 'Seal', [roof_strip(x, 1.0) - Y * 0.004 for x in seq(a, b, n)], (0.012, 0.009), 0.004, n=2)
        if glass == 'BackGlass':
            beam(frame, 'Panel', [roof_strip(x, 0.975) - Y * 0.033 for x in seq(a, b, n)], (0.031, 0.036), 0.012, n=2)
            for i in range(1, 11):
                x = mix(a + 0.039, b - 0.048, i / 11)
                tube(frame, 'Graphite', [roof_strip(x, t) - Y * 0.002 for t in seq(0, 0.937, 12)], 0.00046, 4)
            tube(frame, 'RedLed', [roof_strip(a + 0.028, t) + Y * 0.003 for t in seq(0, 0.237, 12)], 0.0055, 7)
            # Shoulder of the luggage opening, beneath the moving frame.
            edge = [roof_strip(x, 1) for x in seq(a, b, n)]
            hem('Body', edge, -Y)
            beam('Body', 'Liner', [p - Y * 0.04 - Z * 0.003 for p in edge], (0.027, 0.035), 0.009, n=2)
    # A pair of parked tandem wipers. Both pivot on the black scuttle
    # and reach across the pane in the same direction. Build them once,
    # outside the mirrored half of the body.
    for u0, u1 in ((0.897, 0.031), (-0.004, -0.906)):

        def point(x, u, h):
            return roof_strip(x, u) + h * shade(x, u)

        def blade(t, h):
            x = COWL + 0.039 + 0.009 * t + 0.004 * sin(pi * t)
            return point(x, mix(u0, u1, t), h)

        # A rubber lip rests on the compound curvature, with a spring
        # spine and a short saddle straddling the middle of the blade.
        up = shade(COWL + 0.045, mix(u0, u1, 0.5))
        ts = seq(0, 1, 27)
        beam('Wiper', 'Seal', [blade(t, 0.003) for t in ts], (0.005, 0.006), 0.001, up, 1)
        beam('Wiper', 'Graphite', [blade(t, 0.009) for t in ts], (0.014, 0.007), 0.003, up, 2)
        beam('Wiper', 'Seal', [blade(t, 0.015) for t in (0.451, 0.5, 0.549)], (0.016, 0.011), 0.003, up, 2)
        base = COWL + 0.012
        pivot = mix(u0, u1, 0.036)
        rod('Wiper', 'Seal', point(base, pivot, -0.003), point(base, pivot, 0.022), 0.013, 16, 0.002)
        rod('Wiper', 'Graphite', point(base, pivot, 0.021), point(base, pivot, 0.026), 0.009, 10, 0.001)
        arm = [point(mix(base, COWL + 0.047, t * t), mix(pivot, mix(u0, u1, 0.5), t), 0.019)
               for t in seq(0, 1, 13)]
        beam('Wiper', 'Graphite', arm, (0.011, 0.007), 0.002, up, 2)


def mirrors():
    # Tapered stalk and a two-piece cap around the optical surface.
    p = V((-0.853, belt(-0.853) + 0.068, 0.846))
    beam(
        'Body',
        'Seal',
        [p + V((0, -0.045, -0.029)), p + V((0.012, 0.023, 0.024)), p + V((0.079, 0.07, 0.112))],
        [(0.046, 0.12), (0.044, 0.094), (0.023, 0.051)],
        0.009,
        Y,
        3,
    )
    centre = V((-0.767, 1.014, 0.982))

    angles = seq(0, 2 * pi, 56)[:-1]

    def shape(t, angle, height=1, width=1):
        a, b = cos(angle) * width, sin(angle) * height
        return centre + V((0.070 * t - 0.031 * a, 0.055 * b + 0.009 * a - 0.01 * a * a, 0.104 * a))

    def rim(t, h, k):
        return [shape(t, a, h, k) for a in angles]

    # The whole cap is one sheared ellipsoid. Transform its normals by
    # the inverse transpose, including the tilt of the lower edge.
    cap, normals = [], []
    for t in seq(0.00001, pi / 2, 15):
        cap.append(rim(-0.18 - 0.946 * cos(t), sin(t), sin(t)))
        for angle in angles:
            a = cos(angle) * sin(t)
            x, y = -cos(t) / (0.07 * 0.946), sin(t) * sin(angle) / 0.055
            z = (a + 0.031 * x - (0.009 - 0.02 * a) * y) / 0.104
            normals.append(V((x, y, z)).normalized())
    loft('Body', 'Cap', cap, True, reverse=True, normals=normals)
    seal = [
        cap[-1],
        rim(0.23, 1, 1),
        rim(0.399, 0.977, 0.976),
        rim(0.469, 0.924, 0.924),
        rim(0.45, 0.868, 0.875),
        rim(0.436, 0.864, 0.868),
    ]
    loft('Body', 'Seal', seal, True, reverse=True)
    loft('Body', 'Mirror', [seal[-1], rim(0.471, 0.55, 0.55), rim(0.492, 0.0001, 0.0001)], True, reverse=True)
    tube('Body', 'Led', [shape(-0.16, a) + V((-0.003, 0, 0.0007)) for a in seq(-0.52, 0.343, 19)], 0.0021, 6)
