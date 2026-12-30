"""Both ends of the sedan. Cavities are holes in the parent pressing;
the reflector, emitters and the smooth outer cover have different depths.
"""

from surface import V, X, Y, Z, seq, offset, round_rect, loft, trimmed, ccw, chain, rod, lathe, tube, beam, box
from sedan_sections import end, end_normal, undercut, CUT, SILL
from sedan_body import hem


def at(d, u, v, depth=0):
    return end(d, u, v) - X * (depth * d)


def rect(t, v, w, h, r=0.023):
    return ccw([V((t, v)) + p for p in round_rect(w, h, r, 6)])


def reflect(loop):
    return ccw([(-p.x, p.y) for p in loop])


def recess(part, d, ring, lip=0.008, depth=0.061, cover=None):
    def border(k, h):
        return [at(d, *p, h) for p in offset(ring, k)]

    edges = [
        border(k, h)
        for k, h in (
            (0, 0),
            (-0.42 * lip, 0.0008),
            (-0.83 * lip, 0.003),
            (-lip, 0.006),
            (-lip * 1.35, 0.01),
            (-lip * 1.49, 0.016),
            (-lip * 1.53, depth),
        )
    ]
    loft(part, 'Paint', edges[:4], True, reverse=d < 0)
    loft(part, 'Seal', edges[3:6], True, reverse=d < 0)
    loft(part, 'Cavity', edges[5:], True, reverse=d < 0)
    samples = [
        (u, v)
        for u in seq(min(p.x for p in ring), max(p.x for p in ring), 19)
        for v in seq(min(p.y for p in ring), max(p.y for p in ring), 7)
    ]

    def inside(tag, k, h):
        trimmed(
            part,
            tag,
            lambda u, v: at(d, u, v, h),
            offset(ring, k),
            samples=samples,
            flip=d > 0,
            shading=lambda u, v: end_normal(d, u, v),
        )

    inside('Cavity', -lip * 1.53, depth)
    if cover:
        inside(cover, -lip, 0.004)


def press(part, d, outer, holes):
    ts = undercut()
    vs = seq(0, 0.876, 24) + [0.906, 0.937, 0.956, 0.974, 0.985, 0.994, 0.998]
    samples = [(u * s, v) for s in (1, -1) for u in ts[:-1] for v in vs]
    if d < 0:
        # Additional stations only on the tight roll above the projector.
        samples += [(s * t, v) for s in (-1, 1) for t in seq(CUT, 0.998, 46) for v in seq(0.891, 0.996, 14)]
    trimmed(
        part, 'Paint', lambda u, v: end(d, u, v), ccw(outer), holes, samples, d > 0, lambda u, v: end_normal(d, u, v)
    )


def blades(part, d, start, stop, count, y, h, depth, material='Grille'):
    for v in seq(y, y + h, count - 1):
        p = [at(d, u, v, depth) for u in seq(start, stop, 44)]
        beam(part, material, p, (0.018, 0.006), 0.002, n=1)


def spoiler(part, d, ts):
    rows = []
    for o, h in [
        (0, 0),
        (0.001, -0.003),
        (-0.004, -0.008),
        (-0.009, -0.023),
        (-0.013, -0.028),
        (-0.026, -0.033),
        (-0.072, -0.033),
        (-0.074, 0),
    ]:
        rows.append([at(d, t, 0, -o * (1 - t**4)) + Y * h + Z * (t**5 * o) for t in ts])
    loft(part, 'Carbon', rows, wrap=True, reverse=d < 0)
    tube(part, 'Trim', [p + Y * 0.001 for p in rows[2]], 0.0027, 6)


def lamp_height(t, v):
    # Grade the optical axes in actual metres, not in bumper UV. A raised
    # fender must not put a hump in the otherwise straight daytime light.
    base = 0.65 + 0.039 * (t - 0.308) + 0.041 * (t - 0.35) ** 2
    h = end(-1, t, 1).y - SILL
    u = (base + v - SILL) / h
    # Invert the actual fillet too. This keeps the upper edge of the lens
    # straight where the wing rolls over the outer tip.
    for _ in range(6):
        u += (base + v - end(-1, t, u).y) / h
    return u


def headlight(s):
    def f(t, v, h):
        return at(-1, t * s, lamp_height(t, v), h)

    for i, u in enumerate((0.457, 0.581, 0.705)):
        v = -0.008 + i * 0.002
        axis = (end_normal(-1, u * s, lamp_height(u, v)) - X * 1.47).normalized()
        p = f(u, v, 0.031)
        # Machined carriers, deep chrome wells, three convex condensers.
        for mat, h, w, t, r in [
            ('Graphite', -0.019, 0.086, 0.044, 0.011),
            ('Trim', -0.002, 0.075, 0.042, 0.012),
            ('Cavity', 0.001, 0.069, 0.038, 0.011),
            ('Projector', 0.0045, 0.055, 0.033, 0.009),
        ]:
            box('Nose', mat, p + axis * h, (t, 0.008 if h > -0.01 else 0.033, w), r, 3, axis=axis, side=Y)
        lathe(
            'Nose', 'Projector', p, axis, [(0.008, 0.016), (0.013, 0.014), (0.016, 0.01), (0.017, 0.001)], 24, caps=True
        )
        lathe('Nose', 'Led', p, axis, [(0.015, 0.009), (0.016, 0.008), (0.016, 0.005)], 18)
        for direction in (-1, 1):
            t = u + direction * 0.029
            tube('Nose', 'Chrome', [f(t, v + q, 0.021) for q in (-0.015, 0.013)], 0.0014, 6)
    path1 = chain(
        (0.332, 0.022),
        ((0.498, 0.025), (0.737, 0.03), (0.883, 0.029), 42),
        ((0.909, 0.028), (0.916, 0.017), (0.883, 0.009), 9),
        ((0.86, 0.002), (0.831, -0.004), (0.797, -0.01), 10),
    )
    for radius, h, tag in [(0.0066, 0.019, 'Chrome'), (0.0042, 0.012, 'Led')]:
        tube('Nose', tag, [f(*p, h) for p in path1], radius, 8)
    tube(
        'Nose', 'Trim', [f(t, -0.033 + 0.009 * ((t - 0.426) / 0.367), 0.019) for t in seq(0.426, 0.794, 22)], 0.0022, 6
    )
    for t in seq(0.801, 0.864, 6):
        v = -0.0001 + 0.20 * (t - 0.80)
        tube('Nose', 'Trim', [f(t, v, 0.023), f(t + 0.009, v + 0.009, 0.024)], 0.0017, 5)


def front():
    d = -1
    ts = undercut()
    ts = [-t for t in ts[:0:-1]] + ts
    vs = seq(0, 1, 27)
    outline = (
        [(t, 0) for t in ts] + [(1, v) for v in vs[1:-1]] + [(t, 1) for t in ts[::-1]] + [(-1, v) for v in vs[-2:0:-1]]
    )
    lens = ccw(
        [
            (p.x, lamp_height(p.x, p.y))
            for p in chain(
                (0.295, 0.021),
                ((0.322, -0.013), (0.367, -0.051), (0.428, -0.051), 18),
                ((0.631, -0.051), (0.838, -0.035), (0.947, 0.009), 46),
                ((0.972, 0.019), (0.956, 0.043), (0.901, 0.043), 12),
                ((0.746, 0.043), (0.533, 0.043), (0.339, 0.039), 41),
                ((0.297, 0.039), (0.287, 0.032), (0.295, 0.021), 7),
            )[:-1]
        ]
    )
    air = ccw(
        chain(
            (-0.682, 0.096),
            ((-0.665, 0.141), (-0.593, 0.265), (-0.49, 0.268), 18),
            ((-0.189, 0.273), (0.189, 0.273), (0.49, 0.268), 33),
            ((0.593, 0.265), (0.665, 0.141), (0.682, 0.096), 18),
            ((0.707, 0.036), (0.61, 0.041), (0.545, 0.042), 10),
            ((0.18, 0.046), (-0.18, 0.046), (-0.545, 0.042), 34),
            ((-0.61, 0.041), (-0.707, 0.036), (-0.682, 0.096), 10),
        )[:-1]
    )
    duct = ccw(
        chain(
            (0.716, 0.104),
            ((0.758, 0.225), (0.792, 0.345), (0.819, 0.452), 14),
            ((0.829, 0.497), (0.85, 0.531), (0.908, 0.526), 12),
            ((0.926, 0.522), (0.935, 0.507), (0.93, 0.48), 9),
            ((0.918, 0.393), (0.901, 0.268), (0.878, 0.151), 14),
            ((0.857, 0.073), (0.839, 0.054), (0.803, 0.052), 9),
            ((0.76, 0.05), (0.702, 0.061), (0.716, 0.104), 9),
        )[:-1]
    )
    rings = [air, lens, reflect(lens), duct, reflect(duct)]
    press('Nose', d, outline, rings)
    recess('Nose', d, air, 0.013, 0.064)
    for j in range(5):
        u = 0.599 - 0.024 * j
        blades('Nose', d, -u, u, 2, 0.081 + j * 0.034, 0.012, 0.036)
    for t in seq(-0.505, 0.505, 20):
        beam('Nose', 'Grille', [at(-1, t, u, 0.044) for u in (0.066, 0.237)], (0.004, 0.015), 0.001, Z, 1)
    for s, i in ((1, 1), (-1, 2)):
        recess('Nose', d, rings[i], 0.009, 0.079, 'Cover')
        recess('Nose', d, rings[i + 2], 0.011, 0.072)
        headlight(s)
        for k in range(5):
            v = 0.13 + k * 0.068
            a = 0.763 + 0.018 * k
            beam(
                'Nose',
                'Carbon',
                [at(-1, s * t, v, 0.036) for t in seq(a, 0.852 + 0.01 * k, 6)],
                (0.011, 0.007),
                0.002,
                n=2,
            )
        p = [at(-1, s * (0.767 + 0.106 * v - 0.023 * v * v), 0.121 + v * 0.312, 0.022) for v in seq(0, 1, 25)]
        beam('Nose', 'Carbon', p, (0.021, 0.01), 0.004, Z, 2)
        tube('Nose', 'Trim', p, 0.0026, 6)
        for u in (0.588, 0.855):
            normal = end_normal(-1, u * s, 0.581)
            center = end(-1, u * s, 0.581)
            lathe('Nose', 'Grille', center, normal, [(0.0004, 0.011), (0.001, 0.01), (0.001, 0.0088)], 24)
            lathe('Nose', 'Paint', center, normal, [(0.0006, 0.0088), (0.0006, 0.0001)], 24)
    # A smoked central lightguide. Its silver lower facet runs into the
    # two housings instead of drawing a continuous line over the paint.
    arc = [at(-1, t, (0.676 - SILL) / (end(-1, t, 1).y - SILL), -0.0018) for t in seq(-0.301, 0.301, 57)]
    beam('Nose', 'Graphite', arc, (0.006, 0.011), 0.002, n=3)
    tube('Nose', 'Trim', [p - Y * 0.001 - X * 0.002 for p in arc], 0.0037, 6)
    tube('Nose', 'Led', [p + Y * 0.002 - X * 0.004 for p in arc], 0.0023, 7)
    spoiler('Nose', d, ts)


def stoplights():
    # Two independent housings remain fixed when the centre section lifts.
    for s in (1, -1):

        def tail(u, v, h):
            return at(1, u * s, v, h)

        for u in seq(0.746, 0.914, 14):
            t = (u - 0.746) / 0.168
            beam(
                'Tail',
                'Tail',
                [tail(u, 0.717 + 0.113 * t, 0.023), tail(u + 0.021, 0.809 + 0.047 * t, 0.023)],
                (0.015, 0.007),
                0.002,
                Z,
                1,
            )
        points = chain(
            (0.732, 0.852),
            ((0.827, 0.873), (0.902, 0.917), (0.943, 0.893), 19),
            ((0.963, 0.866), (0.83, 0.766), (0.738, 0.732), 18),
        )
        tube('Tail', 'RedLed', [tail(*p, 0.012) for p in points], 0.0056, 7)
        tube('Tail', 'Trim', [tail(t, 0.678 + (t - 0.736) * 0.444, 0.022) for t in seq(0.736, 0.86, 14)], 0.003, 6)
    for y, mat, r in [(0.824, 'RedLed', 0.0058), (0.798, 'Tail', 0.004)]:
        tube('Gate', mat, [at(1, t, y + 0.027 * (t / 0.674) ** 2, 0.012) for t in seq(-0.673, 0.673, 90)], r, 8)
    for s in (-1, 1):
        tube(
            'Gate',
            'RedLed',
            [at(1, s * t, 0.722 + 0.01 * (t / 0.67) ** 2, 0.012) for t in seq(0.412, 0.664, 25)],
            0.0042,
            7,
        )


def rear():
    d = 1
    ts = undercut()
    ts = [-t for t in ts[:0:-1]] + ts
    line = CUT + 0.0021
    edge = 0.513
    gap = 0.0049
    right = (
        [(1, v) for v in seq(0, 1, 27)[1:]]
        + [(t, 1) for t in ts[-2::-1] if t >= line]
        + [(line, v) for v in seq(1, edge, 20)]
    )
    bounds = (
        [(t, 0) for t in ts]
        + right
        + [(t, edge) for t in seq(line, -line, 62)[1:-1]]
        + [(-t, v) for t, v in right[::-1]]
    )
    corner = ccw(
        chain(
            (0.712, 0.66),
            ((0.714, 0.63), (0.765, 0.647), (0.851, 0.716), 14),
            ((0.932, 0.779), (0.982, 0.832), (0.974, 0.903), 16),
            ((0.966, 0.965), (0.835, 0.889), (0.712, 0.881), 18),
            ((0.708, 0.806), (0.709, 0.69), (0.712, 0.66), 7),
        )[:-1]
    )
    # Leave enough material for the wraparound lens return.
    corner = ccw([(0.72 + (p.x - 0.709) * 0.962, p.y) for p in corner])
    vent = rect(0, 0.128, 1.29, 0.173, 0.062)
    press('Tail', 1, bounds, [corner, reflect(corner), vent])
    for ring in (corner, reflect(corner)):
        recess('Tail', d, ring, 0.008, 0.049, 'Smoke')
    recess('Tail', d, vent, 0.011, 0.051)
    blades('Tail', 1, -0.602, 0.602, 3, 0.086, 0.081, 0.026, 'Carbon')
    for t in seq(-0.521, 0.521, 8):
        beam('Tail', 'Carbon', [at(1, t, v, 0.012) for v in (0.062, 0.191)], (0.013, 0.045), 0.003, Z, 2)
    spoiler('Tail', 1, ts)
    k = CUT - 0.0021

    def join(t):
        return [(t, v) for v in seq(1, edge + (gap if t < line else 0), 20)]

    inner = join(k) + [(t, edge + gap) for t in seq(k, -k, 62)[1:-1]] + [(-t, v) for t, v in join(k)[::-1]]
    plate = rect(0, 0.632, 0.562, 0.147, 0.052)
    bridge = ccw(
        chain(
            (-0.689, 0.877),
            ((-0.31, 0.839), (0.31, 0.839), (0.689, 0.877), 64),
            ((0.694, 0.808), (0.693, 0.76), (0.689, 0.694), 9),
            ((0.53, 0.681), (0.461, 0.679), (0.397, 0.716), 18),
            ((0.314, 0.765), (-0.314, 0.765), (-0.397, 0.716), 34),
            ((-0.461, 0.679), (-0.53, 0.681), (-0.689, 0.694), 18),
            ((-0.693, 0.76), (-0.694, 0.808), (-0.689, 0.877), 9),
        )[:-1]
    )
    press('Gate', 1, [*inner, *[(t, 1) for t in seq(-k, k, 64)[1:-1]]], [plate, bridge])
    recess('Gate', d, bridge, 0.007, 0.052, 'Smoke')
    recess('Gate', d, plate, 0.012, 0.052)
    stoplights()
    for a in (k, line):
        v = edge + (gap if a < line else 0)
        seam = (
            [at(1, t, w) for t, w in join(a)]
            + [at(1, t, v) for t in seq(a, -a, 50)[1:-1]]
            + [at(1, -t, w) for t, w in join(a)[::-1]]
        )
        hem('Gate' if a < line else 'Tail', seam, -X)
    # Recessed plate carrier with two small fasteners and camera lens.
    box('Gate', 'Graphite', (2.313, 0.69, 0), (0.012, 0.075, 0.414), 0.005)
    for s in (-1, 1):
        rod('Gate', 'Trim', (2.319, 0.69, s * 0.184), (2.324, 0.69, s * 0.184), 0.005, 10)
    lathe('Gate', 'Projector', (2.323, 0.766, 0), X, [(-0.021, 0.013), (0.003, 0.013), (0.006, 0.01)], 20, caps=True)
