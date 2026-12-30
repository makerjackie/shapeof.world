"""Externally visible transmission, steering, loom, and engine mountings.

All pieces are stationary at this scale. Moving internal gears, crank and
valvetrain still come from the original page. Coordinates in metres.
"""

from math import pi, sin, cos
from surface import V, X, Y, Z, basis, seq, loft, beam, path, box, rod, circle, lathe, tube, round_rect
from body import AXLE, HUB

CASE = 'Aluminium'
IRON = 'Iron'
RUBBER = 'Rubber'
BOLT = 'Bright'
P = 'Transmission'


def bolt_ring(part, centre, axis, r, n):
    u, v, d = basis(axis)
    for c, s in circle(n):
        p = centre + (u * c + v * s) * r
        rod(part, BOLT, p - d * 0.006, p + d * 0.011, 0.009, 6)


def transmission():
    # Bellhousing with flange, tapered ribs and a separate oil pan.
    origin = V((0, 0.305, 0))

    def xbody(mat, rings, n=28):
        lathe(P, mat, origin, X, rings, n, caps=True)

    xbody(
        CASE,
        [
            (0.469, 0.052),
            (0.533, 0.061),
            (0.67, 0.091),
            (0.73, 0.12),
            (0.91, 0.122),
            (0.962, 0.127),
            (1.036, 0.14),
            (1.181, 0.175),
            (1.224, 0.179),
            (1.24, 0.188),
            (1.263, 0.188),
            (1.266, 0.164),
            (1.25, 0.145),
            (1.178, 0.121),
        ],
    )
    xbody(IRON, [(1.171, 0.119), (1.193, 0.131), (1.203, 0.12)], 24)
    xbody(BOLT, [(1.192, 0.079), (1.263, 0.079), (1.263, 0.02), (1.309, 0.018)], 20)
    bolt_ring(P, origin + X * 1.266, X, 0.172, 12)
    for x, r in [(0.531, 0.064), (0.733, 0.13), (0.94, 0.138), (1, 0.15), (1.181, 0.18)]:
        xbody(CASE, [(x - 0.013, r - 0.007), (x - 0.01, r), (x + 0.01, r), (x + 0.014, r - 0.006)])
    for c, s in circle(14):
        a = Z * c + Y * s
        beam(
            P,
            CASE,
            [
                origin + X * x + a * r
                for x, r in [(0.511, 0.057), (0.674, 0.092), (0.728, 0.122), (0.966, 0.131), (1.226, 0.179)]
            ],
            (0.009, 0.026),
            0.002,
            up=a,
            n=1,
        )
    box(P, IRON, (0.846, 0.196, 0), (0.386, 0.079, 0.221), 0.028, 2)
    for z in seq(-0.079, 0.079, 6):
        beam(P, CASE, [(0.703, 0.155, z), (0.969, 0.155, z)], (0.009, 0.011), 0.003, n=1)
    box(P, IRON, (0.731, 0.43, 0), (0.235, 0.047, 0.099), 0.015, 2)
    rod(P, BOLT, (0.577, 0.447, 0), (0.81, 0.447, 0), 0.018, 12)
    # Two sections of prop shaft and their yokes.
    a = V((0.49, 0.305, 0))
    b = V((-1.3, HUB, 0))
    d = (b - a).normalized()
    rod(P, 'Shaft', a, b, 0.045, 24)
    for s in [0, 0.09, 0.374, 0.436, 0.931, 1]:
        p = a.lerp(b, s)
        lathe(P, CASE, p, d, [(-0.013, 0.044), (-0.01, 0.049), (0.005, 0.049), (0.012, 0.044)], 20, caps=True)
    for t in [0.061, 0.406, 0.937]:
        p = a.lerp(b, t)
        lathe(
            P,
            IRON,
            p,
            d,
            [
                (-0.053, 0.046),
                (-0.044, 0.065),
                (-0.027, 0.066),
                (-0.02, 0.037),
                (0.02, 0.037),
                (0.027, 0.066),
                (0.044, 0.066),
                (0.053, 0.046),
            ],
            18,
            caps=True,
        )
        for u in [Y, Z]:
            rod(P, CASE, p - u * 0.052, p + u * 0.052, 0.022, 10)
    # Rear differential carrier, radial cover ribs, half shafts and boots.
    p = V((-AXLE, HUB, 0))
    lathe(
        P,
        IRON,
        p,
        X,
        [
            (-0.165, 0.079),
            (-0.126, 0.133),
            (-0.106, 0.147),
            (-0.078, 0.148),
            (0.025, 0.126),
            (0.108, 0.079),
            (0.134, 0.073),
        ],
        30,
        caps=True,
    )
    lathe(P, CASE, p, X, [(-0.178, 0.052), (-0.162, 0.103), (-0.122, 0.147), (-0.114, 0.149)], 24, caps=True)
    bolt_ring(P, p - X * 0.134, -X, 0.131, 10)
    for sign in [-1, 1]:
        for v in [-0.053, -0.017, 0.017, 0.053]:
            beam(
                P,
                CASE,
                [p + V((x, v, z * sign)) for x, z in [(-0.171, 0), (-0.15, 0.082), (-0.11, 0.127)]],
                (0.013, 0.008),
                0.003,
                n=1,
            )
        axis = Z * sign
        rod(P, 'Shaft', p, p + axis * 0.739, 0.029, 16)
        lathe(
            P,
            CASE,
            p,
            axis,
            [(0.068, 0.093), (0.128, 0.079), (0.144, 0.073), (0.17, 0.073), (0.194, 0.053)],
            17,
            caps=True,
        )
        for v in [0.208, 0.596]:
            q = p + axis * v
            lathe(P, IRON, q, axis, [(-0.043, 0.051), (-0.04, 0.056), (0.02, 0.056), (0.026, 0.051)], 16, caps=True)
            rings = [(0.021 + 0.01 * k, 0.045 - 0.001 * k + (0.009 if k % 2 else 0)) for k in range(10)]
            lathe(P, RUBBER, q, axis, rings, 14, caps=True)
            rod(P, BOLT, q + axis * 0.103, q + axis * 0.117, 0.037, 16)


def steering():
    part = 'Steering'
    origin = V((1.3, 0.28, 0))
    rod(part, CASE, origin - Z * 0.518, origin + Z * 0.518, 0.027, 16)
    for sign in [-1, 1]:
        z = Z * sign
        lathe(part, IRON, origin, z, [(0.24, 0.028), (0.244, 0.037), (0.301, 0.037), (0.308, 0.028)], 14, caps=True)
        lathe(
            part, RUBBER, origin, z, [(0.348 + i * 0.008, 0.036 if i % 2 else 0.027) for i in range(21)], 12, caps=True
        )
        joint = origin + z * 0.496
        hub = V((AXLE - 0.151, HUB - 0.03, 0.866 * sign))
        rod(part, BOLT, joint, hub, 0.012, 12)
        rod(part, IRON, joint.lerp(hub, 0.53), joint.lerp(hub, 0.8), 0.019, 10)
        rod(part, IRON, hub - Y * 0.023, hub + Y * 0.022, 0.023, 12)
        rod(part, BOLT, hub - Y * 0.03, hub + Y * 0.038, 0.009, 6)
    # A canted two-joint shaft connects the centre wheel to a pinion
    # offset to the left of the engine.
    hub = V((0.067, 0.807, 0))
    u = V((-0.966, 0.259, 0))
    v = V((0.259, 0.966, 0))
    column = [hub, hub - u * 0.28, V((0.813, 0.464, -0.337)), V((1.30, 0.281, -0.37))]
    for start, end in zip(column, column[1:]):
        rod(part, BOLT, start, end, 0.018, 12)
        rod(part, IRON, start.lerp(end, 0.18), start.lerp(end, 0.59), 0.024, 12)
    for p in column[1:]:
        rod(part, IRON, p - Z * 0.032, p + Z * 0.032, 0.031, 12)
        rod(part, BOLT, p - Z * 0.041, p + Z * 0.041, 0.014, 8)
    part = 'Handwheel'
    tube(part, 'Leather', [hub + (Z * c + v * max(-0.917, s)) * 0.185 for c, s in circle(60)], 0.016, 10, True)
    for angle in [0, pi, -pi * 0.5]:
        a = Z * cos(angle) + v * sin(angle)
        beam(
            part,
            'Panel',
            [hub + a * 0.032, hub + a * 0.082, hub + a * 0.168],
            [(0.066, 0.036), (0.048, 0.032), (0.042, 0.024)],
            0.009,
            up=u,
            n=2,
        )
        beam(part, 'Trim', [hub + a * 0.061 + u * 0.017, hub + a * 0.144 + u * 0.013], (0.018, 0.006), 0.002, up=u, n=1)
    lathe(
        part,
        'Panel',
        hub,
        u,
        [(-0.063, 0.047), (-0.024, 0.057), (0.013, 0.069), (0.027, 0.06), (0.031, 0.042)],
        23,
        caps=True,
    )


def electrical():
    part = 'Electrical'
    p = V((1.75, 0.48, 0.55))
    box(part, 'Panel', p, (0.24, 0.18, 0.18), 0.014, 2)
    box(part, RUBBER, p + Y * 0.081, (0.252, 0.036, 0.188), 0.009, 2)
    box(part, IRON, p - Y * 0.093, (0.285, 0.019, 0.211), 0.004, 1)
    for t in seq(-0.1, 0.1, 7):
        beam(part, 'Graphite', [p + V((t, -0.071, 0.09)), p + V((t, 0.067, 0.09))], (0.006, 0.007), 0.002, up=Z, n=1)
    for sign in [-1, 1]:
        q = p + V((0.072 * sign, 0.091, 0.026))
        rod(part, BOLT, q, q + Y * 0.031, 0.014, 12)
        box(part, 'Caliper' if sign > 0 else RUBBER, q + Y * 0.023, (0.055, 0.03, 0.052), 0.006, 1)
        tube(
            part,
            'Braid',
            path(
                q + Y * 0.022,
                q + V((0.047 * sign, 0.029, 0.023)),
                q + V((0.062 * sign, 0.012, 0.051)),
                p + V((0.161 * sign, -0.006, 0.117)),
                p + V((0.173 * sign, -0.041, 0.077)),
                steps=4,
            ),
            0.011,
            8,
        )
    board = V((0.70, 0.68, 0.52))
    box(part, CASE, board, (0.18, 0.035, 0.15), 0.007, 2)
    for x in seq(-0.076, 0.076, 9):
        beam(part, IRON, [board + V((x, 0.019, -0.057)), board + V((x, 0.019, 0.057))], (0.009, 0.014), 0.002, n=1)
    box(part, 'Panel', board + Z * 0.083, (0.136, 0.04, 0.045), 0.007, 1)
    fuse = V((1.55, 0.59, -0.55))
    box(part, 'Panel', fuse, (0.18, 0.10, 0.12), 0.011, 2)
    box(part, RUBBER, fuse + Y * 0.042, (0.192, 0.029, 0.133), 0.007, 2)
    for sign in [-1, 1]:
        route = path(
            (-1.968, 0.666, 0.702 * sign),
            (-1.83, 0.662, 0.563 * sign),
            (-1.118, 0.604, 0.493 * sign),
            (-0.889, 0.32, 0.665 * sign),
            (-0.629, 0.269, 0.741 * sign),
            (0.425, 0.263, 0.741 * sign),
            (0.631, 0.611, 0.648 * sign),
            (0.694, 0.669, 0.599 * sign),
            (0.952, 0.58, 0.535 * sign),
            (1.47, 0.558, 0.519 * sign),
            (1.639, 0.44, 0.651 * sign),
            (1.931, 0.44, 0.627 * sign),
            (2.029, 0.534, 0.44 * sign),
            steps=4,
        )
        tube(part, 'Braid', route, 0.015, 8)
        for i in range(2, len(route) - 1, 5):
            u = (route[i + 1] - route[i - 1]).normalized()
            rod(part, 'Iron', route[i] - u * 0.014, route[i] + u * 0.014, 0.019, 10)
        tube(part, 'Copper', [p + Y * 0.014 for p in route], 0.003, 5)
    # Captive branch leads to the distribution box and its opposite fuse.
    for k in [-1, 1]:
        tube(
            part,
            'Braid',
            path(
                (1.448, 0.548, k * 0.519),
                (1.47, 0.595, k * 0.56),
                (1.515, 0.602, k * 0.565),
                (1.531, 0.582, k * 0.558),
                steps=3,
            ),
            0.011,
            7,
        )
        tube(
            part,
            'Braid',
            path(
                (1.75 + 0.173 * k, 0.439, 0.627),
                (1.76 + 0.157 * k, 0.452, 0.647),
                (1.75 + 0.121 * k, 0.503, 0.612),
                steps=3,
            ),
            0.012,
            7,
        )
    for x, y, z in [(2.029, 0.534, 0.44), (-1.968, 0.666, 0.702)]:
        line = path(
            (x, y, -z),
            (x - 0.021, y + 0.027, -z * 0.66),
            (x - 0.039, y + 0.038, 0),
            (x - 0.021, y + 0.027, z * 0.66),
            (x, y, z),
            steps=4,
        )
        tube(part, 'Braid', line, 0.013, 8)
        for q in [line[0], line[-1]]:
            box(part, IRON, q, (0.06, 0.043, 0.064), 0.008, 1)


def mounting():
    # The CAD sump, head, manifolds, coils and belt are drawn by the
    # original engine. Only its supports and air duct are added here.
    part = 'Mounts'
    for sign in [-1, 1]:
        z = Z * sign
        beam(
            part,
            IRON,
            [
                (1.258, 0.205, 0.155 * sign),
                (1.325, 0.143, 0.184 * sign),
                (1.773, 0.143, 0.184 * sign),
                (1.89, 0.213, 0.16 * sign),
            ],
            (0.072, 0.052),
            0.012,
            n=2,
        )
        for x in [1.379, 1.741]:
            p = V((x, 0.182, 0.173 * sign))
            beam(
                part,
                CASE,
                [p - z * 0.058, p, p + z * 0.088 + Y * 0.056, p + z * 0.124 + Y * 0.057],
                (0.074, 0.048),
                0.009,
                n=2,
            )
            rod(part, RUBBER, p + z * 0.12, p + z * 0.12 + Y * 0.047, 0.036, 16)
            rod(part, BOLT, p + z * 0.12 + Y * 0.074, p + z * 0.12 + Y * 0.094, 0.014, 6)
            for a in [-0.024, 0.024]:
                q = V((x + a, 0.179, 0.212 * sign))
                rod(part, BOLT, q - Y * 0.021, q + Y * 0.014, 0.008, 6)
    # Flanged front cradle joining the two longitudinal supports.
    beam(
        part,
        IRON,
        [
            (1.873, 0.196, -0.165),
            (1.883, 0.162, -0.119),
            (1.884, 0.145, 0),
            (1.883, 0.162, 0.119),
            (1.873, 0.196, 0.165),
        ],
        (0.042, 0.041),
        0.01,
        n=2,
    )
    for sign in [-1, 1]:
        for x in [1.379, 1.741]:
            p = V((x, 0.182, 0.293 * sign))
            lathe(part, IRON, p, Y, [(-0.01, 0.036), (-0.006, 0.04), (0.006, 0.04), (0.008, 0.034)], 14, caps=True)
            rod(part, BOLT, p - Y * 0.016, p - Y * 0.007, 0.016, 6)
    # The CC0 casting has its throttle neck towards the rear, not at
    # the capped front end of the plenum. Clamp the hose over that neck.
    duct = path(
        (1.336, 0.655, -0.233),
        (1.289, 0.655, -0.233),
        (1.218, 0.636, -0.275),
        (1.204, 0.609, -0.363),
        (1.238, 0.582, -0.411),
        (1.37, 0.574, -0.415),
        steps=4,
    )
    tube(part, RUBBER, duct, 0.037, 14)
    for i in [1, 3, 6, 8, 10, 12, 14, 16, 19]:
        u = (duct[i + 1] - duct[i - 1]).normalized()
        rod(part, CASE if i in [1, 19] else 'Graphite', duct[i] - u * 0.004, duct[i] + u * 0.004, 0.041, 14)
    box(part, 'Panel', (1.493, 0.551, -0.413), (0.288, 0.171, 0.154), 0.019, 2)
    box(part, IRON, (1.493, 0.588, -0.413), (0.297, 0.018, 0.164), 0.008, 1)
    for i in seq(1.384, 1.59, 7):
        beam(part, IRON, [(i, 0.637, -0.471), (i, 0.637, -0.354)], (0.014, 0.012), 0.004, n=1)
    for i in [1.374, 1.595]:
        beam(part, IRON, [(i, 0.467, -0.46), (i, 0.447, -0.378), (i, 0.463, -0.135)], (0.043, 0.046), 0.006, n=1)
    # Flared snorkel. The open mouth rolls back into a dark, recessed throat.
    rings = [
        (1.617, 0.53, -0.407, 0.089, 0.069),
        (1.722, 0.542, -0.385, 0.095, 0.074),
        (1.803, 0.57, -0.348, 0.118, 0.083),
        (1.813, 0.573, -0.344, 0.122, 0.085),
        (1.817, 0.574, -0.344, 0.119, 0.081),
        (1.818, 0.574, -0.344, 0.107, 0.069),
        (1.813, 0.573, -0.344, 0.103, 0.065),
        (1.746, 0.551, -0.373, 0.077, 0.055),
    ]
    rows = [[V((x, y + v, z + u)) for u, v in round_rect(w, h, 0.023, 3)] for x, y, z, w, h in rings]
    loft(part, RUBBER, rows, True)
    rod(part, 'Cavity', (1.734, 0.55, -0.375), (1.74, 0.55, -0.375), 0.051, 16)
    for i in [-0.029, 0, 0.029]:
        rod(part, 'Graphite', (1.796, 0.527, -0.35 + i), (1.796, 0.615, -0.35 + i), 0.0038, 7)


def systems():
    transmission()
    steering()
    electrical()
    mounting()
