"""Recessed apertures on the front and rear sections of the body."""

from math import sqrt
from surface import (
    normal,
    X,
    Y,
    Z,
    V,
    loft,
    tube,
    lathe,
    rod,
    ccw,
    offset,
    seq,
    mix,
    path,
    chain,
    trimmed,
    smooth,
    round_rect,
)
from body import land_normal, LIP, shoulder_rows, HUB, bottom, face, CUT, TAIL, upper, flank, AXLE, ARCH

CENTRE = ccw(
    path(
        (-0.498, 0.515),
        (-0.451, 0.574),
        (-0.255, 0.587),
        (0, 0.592),
        (0.255, 0.587),
        (0.451, 0.574),
        (0.498, 0.515),
        (0.493, 0.435),
        (0.447, 0.201),
        (0.393, 0.158),
        (0, 0.151),
        (-0.393, 0.158),
        (-0.447, 0.201),
        (-0.493, 0.435),
        cyclic=True,
    )
)
DUCT = ccw(
    path(
        (0.555, 0.237),
        (0.612, 0.464),
        (0.663, 0.512),
        (0.842, 0.555),
        (0.874, 0.506),
        (0.876, 0.324),
        (0.843, 0.178),
        (0.796, 0.151),
        (0.572, 0.165),
        (0.552, 0.187),
        cyclic=True,
    )
)
HEAD = ccw(
    chain(
        (0.405, 0.826),
        ((0.547, 0.889), (0.74, 0.954), (0.906, 0.959), 20),
        ((0.956, 0.963), (0.956, 0.941), (0.928, 0.875), 7),
        ((0.87, 0.737), (0.791, 0.724), (0.614, 0.725), 14),
        ((0.533, 0.726), (0.459, 0.767), (0.403, 0.799), 9),
        ((0.391, 0.806), (0.389, 0.820), (0.405, 0.826), 4),
    )[:-1]
)
TAIL_LIGHT = ccw(
    path(
        (0.236, 0.823),
        (0.579, 0.833),
        (0.889, 0.868),
        (0.935, 0.824),
        (0.894, 0.755),
        (0.752, 0.665),
        (0.586, 0.678),
        (0.502, 0.716),
        (0.29, 0.742),
        (0.239, 0.76),
        cyclic=True,
    )
)
VALANCE = ccw(
    path(
        (-0.819, 0.14),
        (-0.762, 0.265),
        (-0.588, 0.333),
        (-0.43, 0.349),
        (0, 0.36),
        (0.43, 0.349),
        (0.588, 0.333),
        (0.762, 0.265),
        (0.819, 0.14),
        (0.759, 0.084),
        (0.474, 0.054),
        (0, 0.035),
        (-0.474, 0.054),
        (-0.759, 0.084),
        cyclic=True,
    )
)
REFLECTOR = ccw([(p.x + 0.671, 0.413 + p.y - 0.251 * p.x) for p in round_rect(0.21, 0.043, 0.019, 4)])
PLATE = ccw([p + V((0, 0.518)) for p in round_rect(0.53, 0.184, 0.032, 5)])


def surface(d):
    def fn(t, v):
        return face(d, abs(t), v) * V((1, 1, 1 if t >= 0 else -1))

    return fn


def recess(d, loop, *, lip=0.009, depth=0.093, finish='Graphite', lens=None, part='Shell'):
    fn = surface(d)

    def ring(amount, x):
        return [fn(*p) + X * (x * d) for p in offset(loop, amount)]

    profile = [(0, 0), (-lip * 0.32, -0.0009), (-lip * 0.69, -0.003), (-lip, -0.009)]
    loft(part, 'Paint', [ring(r, x) for r, x in profile], True, reverse=d < 0)
    loft(part, finish, [ring(*profile[-1]), ring(-lip * 1.72, -0.013), ring(-lip * 1.86, -0.02)], True, reverse=d < 0)
    bound = offset(loop, -lip * 1.86)
    loft(part, 'Cavity', [ring(-lip * 1.86, -0.02), ring(-lip * 1.8, -depth)], True, reverse=d < 0)
    samples = [
        (t, v)
        for t in seq(min(p.x for p in loop), max(p.x for p in loop), 16)
        for v in seq(min(p.y for p in loop), max(p.y for p in loop), 6)
    ]
    trimmed(part, 'Cavity', lambda u, v: fn(u, v) - X * (d * depth), bound, (), samples, d > 0)
    if lens:
        trimmed(part, lens, lambda u, v: fn(u, v) - X * (d * 0.006), offset(loop, -lip), (), samples, d > 0)


def opening(d, contours, cutouts):
    fn = surface(d)
    loops = [*contours]
    for loop in cutouts:
        loops.extend((loop, ccw([(-p.x, p.y) for p in loop])))
    half = seq(0, CUT, 31) + shoulder_rows()[1:]
    ts = [-t for t in half[:0:-1]] + half
    vs = seq(0, 1, 25)
    boundary = (
        [(t, 0) for t in ts] + [(1, v) for v in vs[1:-1]] + [(t, 1) for t in ts[::-1]] + [(-1, v) for v in vs[-2:0:-1]]
    )

    def shade(t, v):
        if abs(t) > 0.999999:
            p = fn(t, v)
            return land_normal(p.x, p.y) * V((1, 1, t))
        return normal(fn, t, v, 0.0007) * -d

    samples = [(t, v) for t in ts[1:-1] for v in vs[1:-1]]
    # A tight radius under the leading edge. Add support only near this
    # return rather than multiplying the cost of the grilles.
    samples.extend((t, v) for t in ts[1:-1] if abs(t) > 0.58 for v in [0.8958, 0.9375, 0.973, 0.986])
    trimmed('Shell', 'Paint', fn, boundary, loops, samples, d > 0, shade)
    rows = [
        [fn(t, 0) + Y * dy + X * (d * dx * (1 - abs(t) ** 4)) + Z * (t * abs(t) ** 4 * dz) for t in ts]
        for dx, dy, dz in LIP
    ]
    loft('Shell', 'Carbon', rows, wrap=True, reverse=d < 0)


def grille(loop, d):
    recess(d, loop, depth=0.112)
    fn = surface(d)
    # Bordered blades are clipped to the actual curved aperture.
    inset = offset(loop, -0.023)
    for v in seq(0.216, 0.471, 3):
        cuts = []
        for i, a in enumerate(inset):
            b = inset[i - 1]
            if min(a.y, b.y) < v <= max(a.y, b.y):
                cuts.append(mix(a.x, b.x, (v - a.y) / (b.y - a.y)))
        if len(cuts) < 2:
            continue
        row = [fn(u, v) for u in seq(min(cuts), max(cuts), 14)]
        loft(
            'Shell',
            'Grille',
            [
                [p - X * (k * d) + Y * y for p in row]
                for k, y in [
                    (0.082, 0.013),
                    (0.031, 0.012),
                    (0.026, 0.009),
                    (0.027, 0.002),
                    (0.037, -0.002),
                    (0.081, -0.019),
                ]
            ],
        )
        if min(cuts) > 0:
            tube('Shell', 'Rim', [p - X * (0.026 * d) + Y * 0.007 for p in row], 0.0026, 5)


def intake():
    recess(1, CENTRE, lip=0.013, depth=0.124)
    fn = surface(1)
    inset = offset(CENTRE, -0.024)
    # Two interlocking banks of bevelled diagonals cut to the outline.
    for slope in [-1.08, 1.08]:
        for k in range(-21, 22):
            b = k * 0.062
            cuts = []
            for j, q in enumerate(inset):
                p = inset[j - 1]
                e = p.x - p.y * slope - b
                f = q.x - q.y * slope - b
                if (e > 0) != (f > 0):
                    cuts.append(p.lerp(q, e / (e - f)))
            if len(cuts) != 2:
                continue
            n = max(2, round((cuts[1] - cuts[0]).length * 14))
            line = [p.lerp(cuts[1], t) for p in cuts[:1] for t in seq(0, 1, n)]
            z = -0.043 if slope > 0 else -0.048
            loft(
                'Shell',
                'Grille',
                [
                    [fn(*p) + X * (z + dx) + Y * dy for p in line]
                    for dx, dy in [
                        (-0.019, 0.0036),
                        (-0.002, 0.0037),
                        (0, 0.0022),
                        (0, -0.002),
                        (-0.005, -0.0034),
                        (-0.019, -0.0035),
                    ]
                ],
            )
    tube('Shell', 'Rim', [fn(*p) - X * 0.009 for p in offset(CENTRE, -0.013)], 0.003, 6, True)


def front_lamp():
    fn = surface(1)
    recess(1, HEAD, lip=0.006, depth=0.127, lens='Cover', part='HeadlampR')
    for t, v, r in [(0.609, 0.796, 0.030), (0.744, 0.82, 0.037)]:
        p = fn(t, v) - X * 0.062
        a = (X + Z * (t - 0.38) + Y * 0.035).normalized()
        lathe(
            'HeadlampR',
            'Graphite',
            p,
            a,
            [
                (-0.049, r),
                (-0.002, r * 1.02),
                (0.013, r),
                (0.018, r * 0.91),
                (0.018, r * 0.86),
                (0.012, r * 0.82),
                (-0.034, r * 0.82),
            ],
            28,
        )
        lathe(
            'HeadlampR',
            'Chrome',
            p,
            a,
            [(0.012, r * 0.995), (0.018, r * 0.92), (0.019, r * 0.79), (0.012, r * 0.74), (-0.024, r * 0.62)],
            36,
        )
        lathe(
            'HeadlampR',
            'Projector',
            p,
            a,
            [
                (-0.017, r * 0.735),
                (0.008, r * 0.735),
                (0.016, r * 0.64),
                (0.022, r * 0.47),
                (0.027, r * 0.23),
                (0.028, 0.001),
            ],
            28,
            caps=True,
        )
        # Multiple nested reflector rings surround the convex optic.
        lathe('HeadlampR', 'Trim', p, a, [(0.0195, r * 0.723), (0.022, r * 0.69), (0.021, r * 0.648)], 28)
        lathe('HeadlampR', 'Cavity', p, a, [(0.022, r * 0.65), (0.024, r * 0.625), (0.023, r * 0.607)], 28)
        lathe('HeadlampR', 'Chrome', p, a, [(0.025, r * 0.496), (0.026, r * 0.475), (0.025, r * 0.45)], 28)
    line = chain((0.424, 0.816), ((0.576, 0.88), (0.762, 0.923), (0.895, 0.928), 36))
    strip = [fn(*p) for p in line]
    loft(
        'HeadlampR',
        'Chrome',
        [
            [p + V((x, y, 0)) for p in strip]
            for x, y in [
                (-0.061, -0.013),
                (-0.028, -0.012),
                (-0.018, -0.007),
                (-0.018, 0.008),
                (-0.025, 0.012),
                (-0.057, 0.012),
            ]
        ],
    )
    # The two legs are a single bent optical guide. Its outboard corner
    # clears both the bevel of the cover and the last reflector.
    turn = chain(
        (0.895, 0.928),
        ((0.914, 0.929), (0.924, 0.922), (0.901, 0.89), 8),
        ((0.879, 0.858), (0.837, 0.795), (0.793, 0.774), 15),
    )
    guide = strip + [fn(*p) for p in turn[1:]]
    tube('HeadlampR', 'Led', [p - X * 0.015 for p in guide], 0.005, 8)
    line = chain(
        (0.54, 0.754),
        ((0.677, 0.74), (0.784, 0.741), (0.832, 0.803), 18),
        ((0.842, 0.835), (0.877, 0.858), (0.917, 0.923), 10),
    )
    tube('HeadlampR', 'Rim', [fn(*p) - X * 0.022 for p in line], 0.0043, 8)
    # Faceted corner reflector set between the two guides.
    for t in seq(0.804, 0.865, 5):
        p = fn(t, 0.858 + (t - 0.814) * 0.44)
        loft(
            'HeadlampR',
            'Chrome',
            [
                [p + X * x + Y * y + Z * z for x, z in [(-0.056, -0.014), (-0.029, 0.001), (-0.061, 0.008)]]
                for y in [-0.018, 0, 0.018]
            ],
        )
        tube('HeadlampR', 'Projector', [p - X * 0.03 - Y * 0.014, p - X * 0.039 + Y * 0.018], 0.0034, 5)
    for i in range(5):
        lo = 0.553 - i * 0.016
        a, b = fn(lo, 0.822 - i * 0.001), fn(lo - 0.013, 0.761 + i * 0.009)
        tube('HeadlampR', 'Chrome', [a - X * 0.04, b - X * 0.026], 0.0042, 6)


def rear_lamp():
    fn = surface(-1)
    recess(-1, TAIL_LIGHT, lip=0.006, depth=0.072, lens='Smoke', part='TaillampR')
    for v in [0, 0.031]:
        line = chain(
            (0.265, 0.783 + v * 0.28), ((0.56, 0.782 + v * 0.32), (0.79, 0.784 + v), (0.921, 0.826 + v * 0.25), 23)
        )
        tube('TaillampR', 'RedLed', [fn(*p) + X * 0.024 for p in line], 0.007, 7)
    line = chain((0.46, 0.784), ((0.661, 0.648), (0.765, 0.687), (0.917, 0.810), 26))
    tube('TaillampR', 'RedLed', [fn(*p) + X * 0.022 for p in line], 0.008, 8)
    for t in seq(0.615, 0.824, 12):
        tube(
            'TaillampR',
            'Tail',
            [fn(t, 0.717 + (t - 0.66) * 0.22) + X * 0.035, fn(t + 0.013, 0.8) + X * 0.035],
            0.005,
            5,
        )


def outer():
    grille(DUCT, 1)
    front_lamp()
    rear_lamp()
    fn = surface(-1)
    recess(-1, REFLECTOR, lip=0.0039, depth=0.035)

    def bar(y, z):
        return [fn(t, 0.413 - 0.251 * (t - 0.671) + y) + X * z for t in seq(0.59, 0.752, 12)]

    loft('Shell', 'Tail', [bar(y, z) for y, z in [(-0.014, 0.021), (-0.01, 0.011), (0.007, 0.011), (0.012, 0.021)]])
    tube('Shell', 'RedLed', bar(0.001, 0.01), [0.0016] + [0.003] * 11 + [0.0016], 6)


def middle():
    opening(1, [CENTRE], [HEAD, DUCT])
    intake()
    opening(-1, [VALANCE, PLATE], [TAIL_LIGHT, REFLECTOR])
    recess(-1, VALANCE, lip=0.012, depth=0.119)
    recess(-1, PLATE, lip=0.012, depth=0.058, finish='Paint')
    fn = surface(-1)

    # Lay out the bumper joint by height, independently of the uneven
    # upper edge of the rear panel. Continue onto the quarter at the same
    # height and end the groove *under* the rolled lip of the wheel arch.
    def joint(t):
        h = 0.686 - 0.036 * smooth(0.39, 0.755, t) - 0.019 * smooth(0.823, 1, t)
        low = bottom(-1, t)
        return fn(t, (h - low) / (upper(TAIL, t).y - low))

    section = [joint(t) - X * (0.0005 * (1 - t**6)) for t in seq(0, 0.76, 24) + seq(0.77, 1, 28)]
    for side in [-1, 1]:
        arch_x = -AXLE - sqrt(ARCH**2 - (section[-1].y - HUB) ** 2)
        line = section + [flank(x, section[-1].y) for x in seq(TAIL, arch_x - 0.001, 19)[1:]]
        tube('Shell', 'Seal', [p * V((1, 1, side)) for p in line], 0.0021, 7)
        p = fn(0.64 * side, 0.191)
        for t in [0.138, 0.296, 0.421]:
            # Underbody diffuser fins embedded in the lower return.
            stations = [(0, -0.015), (0.042, -0.071), (0.11, -0.089), (0.276, -0.070)]
            loft(
                'Shell',
                'Carbon',
                [
                    [
                        fn(side * t, 0.107) + V((x, k, z))
                        for z, k in [(-0.009, 0.024), (-0.007, y), (0.007, y), (0.009, 0.024)]
                    ]
                    for x, y in stations
                ],
                True,
                caps=True,
            )
        lathe(
            'Shell', 'Graphite', p, -X, [(-0.145, 0.092), (-0.037, 0.081), (-0.036, 0.069), (-0.079, 0.068)], 28, True
        )
        lathe(
            'Shell',
            'Chrome',
            p,
            -X,
            [(-0.148, 0.064), (0.002, 0.064), (0.008, 0.06), (0.004, 0.057), (-0.032, 0.056)],
            36,
        )
        rod('Shell', 'Cavity', p + X * 0.128, p + X * 0.114, 0.055, 32)
        lathe('Shell', 'Cavity', p, -X, [(-0.154, 0.052), (0.009, 0.056)], 36)
