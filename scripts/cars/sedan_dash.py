"""Wraparound dashboard, steering wheel and centre bridge.
The cluster, centre display and pedals are live components in cabin.ts.
"""

from math import sin, cos, sqrt
from surface import V, X, Y, Z, seq, path, loft, lathe, box, rod, beam, tube, round_rect, ccw, trimmed, circle, subd


def instrument_panel():
    # Each row is a transverse feature line. The same z sweep governs
    # both vent banks, the speakers and the stitched leather eyebrow.
    def section(z, x, y):
        t = abs(z) / 0.81
        return V((x + 0.082 * t**3 - 0.018 * t * t, y - 0.025 * t * t + 0.008 * t**5, z))

    widths = seq(-0.803, 0.803, 54)
    profile = [
        (-1.138, 0.481),
        (-1.012, 0.489),
        (-0.968, 0.51),
        (-0.939, 0.538),
        (-0.922, 0.599),
        (-0.91, 0.641),
        (-0.89, 0.667),
        (-0.865, 0.686),
        (-0.859, 0.707),
        (-0.86, 0.738),
        (-0.884, 0.751),
        (-0.885, 0.786),
        (-0.866, 0.799),
        (-0.856, 0.816),
        (-0.857, 0.833),
        (-0.864, 0.847),
        (-0.882, 0.856),
        (-0.935, 0.865),
        (-1.059, 0.892),
        (-1.204, 0.891),
        (-1.227, 0.867),
        (-1.194, 0.774),
        (-1.134, 0.53),
        (-1.138, 0.481),
    ]
    rows = [[section(z, x, y) for z in widths] for x, y in profile]
    for material, a, b in [
        ('Panel', 0, 6),
        ('Walnut', 6, 10),
        ('Cavity', 10, 12),
        ('Leather', 12, 17),
        ('Panel', 17, len(rows) - 1),
    ]:
        loft('Instruments', material, rows[a : b + 1], reverse=True)
    for i in (0, -1):
        p = [row[i] for row in rows]
        loft('Instruments', 'Panel', [p, [V((-1.092, 0.624, p[0].z))] * len(p)], True)
    for y in (0.755, 0.764, 0.773, 0.782):
        beam('Instruments', 'Graphite', [section(z, -0.868, y) for z in widths], (0.02, 0.003), 0.001, n=1)
    for x, y, mat, h in (
        (-0.862, 0.746, 'Trim', 0.005),
        (-0.862, 0.798, 'Signal', 0.003),
        (-0.856, 0.813, 'Leather', 0.004),
        (-0.865, 0.85, 'Stitch', 0.0018),
    ):
        tube('Instruments', mat, [section(z, x, y) for z in widths], h * 0.62, 6)
    for s in (-1, 1):
        for u in (0.27, 0.646):
            p = section(u * s, -0.855, 0.766)
            box('Instruments', 'Trim', p, (0.033, 0.009, 0.081), 0.004, axis=X)
            box('Instruments', 'Graphite', p + X * 0.005, (0.02, 0.008, 0.045), 0.003, axis=X)

        # Flush mount the speaker on the same sloping panel as the cowl.
        # Keep its inboard rim outside the driver's visor at full width.
        def speaker(x, h, z):
            return section(0.688 * s + z, -1.118 + x, 0.8916 + x / 145 + h)

        rings = [
            [speaker(r * c, h, -r * a) for c, a in circle(40)]
            for h, r in [(-0.008, 0.055), (0.001, 0.055), (0.003, 0.054), (0.004, 0.052), (0.003, 0.051)]
        ]
        loft('Instruments', 'Panel', rings[:2], True)
        loft('Instruments', 'Trim', rings[1:], True)
        loft('Instruments', 'Graphite', [rings[-1], [speaker(0, 0.002, 0)] * 40], True)
        for k in range(-10, 11):
            a = sqrt(0.05**2 - (k * 0.0048) ** 2)
            tube('Instruments', 'Panel', [speaker(x, 0.003, k * 0.0048) for x in (-a, a)], 0.001, 5)
    beam(
        'Instruments', 'Trim', [section(z, -0.912, 0.632) for z in seq(-0.603, -0.341, 17)], (0.014, 0.005), 0.002, n=2
    )
    binnacle()
    rod('Instruments', 'Graphite', (-0.964, 0.784, 0), (-0.837, 0.841, 0), 0.038, 18)
    # Angled stalks and two thumb rollers are fixed on the column.
    rod('Instruments', 'Panel', (-0.969, 0.707, 0.387), (-0.695, 0.77, 0.387), 0.055, 28)
    for s in (-1, 1):
        start = V((-0.833, 0.771, 0.387 + 0.041 * s))
        tip = start + V((-0.022, 0.028, 0.149 * s))
        beam('Instruments', 'Panel', [start, tip], [(0.019, 0.018), (0.023, 0.031)], 0.007, n=2)
        rod('Instruments', 'Trim', tip, tip + Z * s * 0.006, 0.016, 14)


def binnacle():
    # The screen leans back 0.152 radians. Carry its upper rim through
    # the return of the visor, then tuck the whole pod into the dash.
    crown = path(
        (0, 0.846, -0.216),
        (0, 0.881, -0.215),
        (0, 0.954, -0.207),
        (0, 0.992, -0.200),
        (0, 1.006, -0.186),
        (0, 1.011, -0.148),
        (0, 1.016, 0),
        (0, 1.011, 0.148),
        (0, 1.006, 0.186),
        (0, 0.992, 0.200),
        (0, 0.954, 0.207),
        (0, 0.881, 0.215),
        (0, 0.846, 0.216),
        steps=4,
    )

    def hoop(x, height, width):
        return [
            V((x - 0.15 * (p.y - 0.93) * height, 0.846 + height * (p.y - 0.846), 0.387 + p.z * width)) for p in crown
        ]

    cover = [
        hoop(-1.171, 0.164, 0.76),
        hoop(-1.141, 0.338, 0.802),
        hoop(-1.099, 0.608, 0.865),
        hoop(-1.051, 0.872, 0.943),
        hoop(-1.022, 0.967, 0.982),
        hoop(-0.992, 0.998, 1),
        hoop(-0.938, 1, 1),
        hoop(-0.934, 0.994, 0.993),
        hoop(-0.932, 0.976, 0.981),
        hoop(-0.934, 0.95, 0.958),
    ]
    loft('Instruments', 'Panel', cover)
    throat = [cover[-1], hoop(-0.941, 0.945, 0.955), hoop(-0.986, 0.937, 0.941)]
    loft('Instruments', 'Graphite', throat)
    back = [V((-0.973, 0.849, p.z)) for p in throat[-1]]
    loft('Instruments', 'Cavity', [throat[-1], back])
    box('Instruments', 'Graphite', (-0.97, 0.868, 0.387), (0.04, 0.034, 0.345), 0.007)


def handlebar():
    axis = V((cos(0.324), sin(0.324), 0))
    high = V((-axis.y, axis.x, 0))
    origin = V((-0.703, 0.767, 0.387))

    def p(h, z, d=0):
        return origin + high * h + Z * z + axis * d

    rim = []
    for c, s in circle(88):
        h = 0.172 * c + 0.024 * max(0, -c) ** 8
        rim.append(p(h, 0.171 * s, 0.009 * s**4))
    tube('Instruments', 'WheelHide', rim, [0.0188 + 0.0038 * abs(s) ** 9 for c, s in circle(88)], 14, True)
    tube('Instruments', 'Stitch', [x + axis * 0.012 + (origin - x).normalized() * 0.014 for x in rim], 0.00119, 5, True)
    # Split lower spokes and satin aluminium inlays around both switch packs.
    for s in (-1, 1):
        lower = path(p(-0.036, 0.053 * s), p(-0.072, 0.041 * s), p(-0.122, 0.025 * s), p(-0.154, 0.017 * s), steps=4)
        beam('Instruments', 'Panel', lower, [(0.023 + 0.013 * (i / 12) ** 3, 0.021) for i in range(13)], 0.008, axis, 2)
        beam('Instruments', 'Trim', [v + axis * 0.009 for v in lower], (0.009, 0.004), 0.002, axis, 2)
        strip = path(p(-0.017, 0.042 * s), p(-0.009, 0.1 * s), p(0.004, 0.155 * s), p(0.016, 0.166 * s), steps=5)
        beam('Instruments', 'Panel', strip, (0.044, 0.034), 0.013, axis, 3)
        beam('Instruments', 'Trim', [q - high * 0.019 + axis * 0.016 for q in strip], (0.005, 0.005), 0.002, axis, 2)
        centre = p(0.0, 0.108 * s, 0.018)
        box('Instruments', 'Graphite', centre, (0.036, 0.012, 0.068), 0.005, axis=axis, side=high)
        lathe('Instruments', 'Trim', centre, axis, [(0.004, 0.014), (0.01, 0.0135), (0.011, 0.012), (0.01, 0.01)], 22)
        lathe('Instruments', 'Panel', centre, axis, [(0.005, 0.011), (0.011, 0.01), (0.012, 0.004)], 22, caps=True)
        for k in (-1, 1):
            box(
                'Instruments',
                'Signal',
                centre + Z * (k * 0.024) + axis * 0.006,
                (0.0014, 0.002, 0.006),
                0.0006,
                n=1,
                axis=axis,
                side=high,
            )
        for k in range(-2, 3):
            tube(
                'Instruments',
                'Trim',
                [centre + high * k * 0.0024 + Z * m * 0.007 + axis * 0.012 for m in (-1, 1)],
                0.0005,
                4,
            )
    spin = [
        (-0.035, 0.072, 0.091),
        (-0.011, 0.067, 0.088),
        (0.02, 0.06, 0.082),
        (0.036, 0.053, 0.074),
        (0.044, 0.039, 0.061),
        (0.046, 0.02, 0.039),
    ]
    loft('Instruments', 'Panel', [[p(h * c, z * s, d) for c, s in circle(32)] for d, h, z in spin], True, caps=True)
    tube('Instruments', 'Graphite', [p(0.056 * c, 0.077 * s, 0.031) for c, s in circle(36)], 0.002, 6, True)
    box('Instruments', 'Trim', p(0.003, 0, 0.046), (0.005, 0.003, 0.037), 0.0015, axis=axis, side=high)


def bridge():
    # A continuous arch rises from the floor and returns down the rear
    # vent panel. Leave the space below it open as an actual storage tray.
    stations = [
        (-0.909, 0.486, 0.137, 0.146),
        (-0.816, 0.594, 0.172, 0.138),
        (-0.78, 0.633, 0.101, 0.129),
        (-0.613, 0.61, 0.052, 0.121),
        (-0.482, 0.576, 0.04, 0.116),
        (-0.299, 0.571, 0.042, 0.116),
        (-0.133, 0.553, 0.063, 0.114),
        (-0.057, 0.525, 0.092, 0.121),
        (0.003, 0.466, 0.09, 0.11),
        (0.015, 0.392, 0.027, 0.089),
    ]
    rows = []
    for x, y, h, w in stations:
        rows.append([V((x, y + q.x, q.y)) for q in round_rect(h * 2, w * 2, 0.029, 3)])
    subd('Instruments', 'Panel', rows, 1)
    base = [V((x, 0.398, z)) for x, z in ((-0.927, 0), (-0.88, 0), (-0.627, 0), (-0.397, 0), (-0.219, 0), (-0.096, 0))]
    beam('Instruments', 'Graphite', base, (0.225, 0.085), 0.028, n=2)
    box('Instruments', 'Panel', (-0.165, 0.48, 0), (0.271, 0.221, 0.209), 0.031)
    for s in (-1, 1):
        arc = path(
            (-0.837, 0.685, 0.134 * s),
            (-0.761, 0.648, 0.122 * s),
            (-0.589, 0.586, 0.116 * s),
            (-0.334, 0.576, 0.116 * s),
            (-0.138, 0.566, 0.116 * s),
            (-0.039, 0.552, 0.117 * s),
            (0.008, 0.531, 0.114 * s),
            steps=5,
        )
        beam('Instruments', 'Trim', arc, (0.007, 0.012), 0.003, n=2)
        beam('Instruments', 'Signal', [p - Y * 0.009 for p in arc], (0.005, 0.0025), 0.001, n=1)
    # Suede pad and rubber ribs under the screens.
    slope = V((0.29, 0.957, 0))
    box('Instruments', 'Graphite', (-0.698, 0.676, 0), (0.22, 0.032, 0.212), 0.014, axis=slope)
    for i in range(-7, 8):
        box('Instruments', 'Panel', (-0.698, 0.692, i * 0.011), (0.165, 0.008, 0.006), 0.002, n=1, axis=slope)
    beam('Instruments', 'Trim', [(-0.602, 0.667, -0.092), (-0.602, 0.667, 0.092)], (0.012, 0.012), 0.005, n=2)
    # Machined two-level rings. The apertures are open through the top.
    outline = ccw([V((-0.457, 0)) + q for q in round_rect(0.237, 0.218, 0.029, 6)])
    cups = []
    for z in (-0.047, 0.047):
        centre = V((-0.468, 0.634, z))
        cups.append(ccw([V((-0.468 + 0.043 * c, z + 0.043 * s)) for c, s in circle(32)]))
        lathe(
            'Instruments',
            'Trim',
            centre,
            Y,
            [(-0.006, 0.044), (0, 0.044), (0.002, 0.042), (0.001, 0.04), (-0.003, 0.039)],
            32,
        )
        lathe(
            'Instruments',
            'Cavity',
            centre,
            Y,
            [(-0.004, 0.04), (-0.018, 0.038), (-0.02, 0.034), (-0.02, 0.002)],
            32,
            caps=False,
        )
    trimmed('Instruments', 'Graphite', lambda x, z: V((x, 0.634, z)), outline, cups, flip=True)
    loft('Instruments', 'Panel', [[V((x, h, z)) for x, z in outline] for h in (0.602, 0.632, 0.634)], True)
    # Rounded lid with an undercut and stitched perimeter.
    rows = [
        [V((-0.161 + q.x, y, q.y)) for q in round_rect(w, d, 0.041, 4)]
        for w, d, y in [
            (0.332, 0.214, 0.56),
            (0.361, 0.229, 0.585),
            (0.369, 0.233, 0.637),
            (0.346, 0.224, 0.68),
            (0.281, 0.179, 0.689),
            (0.151, 0.122, 0.691),
        ]
    ]
    subd('Instruments', 'Hide', rows, 2)
    tube(
        'Instruments',
        'Stitch',
        [V((-0.161 + q.x, 0.666, q.y)) for q in round_rect(0.325, 0.199, 0.038, 8)],
        0.00135,
        6,
        True,
    )
    # A single rear bezel wraps the two vents and their thumb controls.
    for mat, x, y, h, w, r in [
        ('Panel', 0.008, 0.484, 0.231, 0.226, 0.03),
        ('Trim', 0.022, 0.551, 0.092, 0.207, 0.01),
        ('Cavity', 0.028, 0.551, 0.085, 0.201, 0.009),
    ]:
        box('Instruments', mat, (x, y, 0), (h, 0.024, w), r, axis=X, side=Y)
    for s in (-1, 1):
        for k in range(-2, 3):
            box(
                'Instruments',
                'Graphite',
                (0.041, 0.551 + 0.012 * k, s * 0.05),
                (0.004, 0.009, 0.078),
                0.001,
                n=1,
                axis=X,
                side=Y,
            )
        box('Instruments', 'Trim', (0.047, 0.55, s * 0.052), (0.009, 0.008, 0.029), 0.003, axis=X, side=Y)
        for mat, h, w, x in [('Trim', 0.011, 0.029, 0.022), ('Cavity', 0.007, 0.026, 0.0235)]:
            box('Instruments', mat, (x, 0.436, s * 0.032), (h, 0.009, w), 0.003, axis=X, side=Y)
    box('Instruments', 'Signal', (0.022, 0.483, 0), (0.005, 0.004, 0.146), 0.002, axis=X, side=Y)
    lathe('Instruments', 'Trim', (0.04, 0.555, 0), Z, [(-0.004, 0.014), (0.004, 0.014)], 20, caps=True)


def dashboard():
    instrument_panel()
    bridge()
    handlebar()
    plenum()


def plenum():
    # Forward view in the exploded stack: exposed transverse carrier,
    # moulded climate chest, fan motor and the two flexible defroster ducts.
    part = 'Instruments'
    rod(part, 'Aluminium', (-1.187, 0.674, -0.734), (-1.187, 0.674, 0.734), 0.031, 22, 0.004)
    rod(part, 'Graphite', (-1.161, 0.493, -0.702), (-1.161, 0.493, 0.702), 0.021, 18, 0.003)
    for s in (-1, 1):
        for u in (0.342, 0.68):
            z = u * s
            beam(
                part,
                'Aluminium',
                [(-1.056, 0.365, z), (-1.177, 0.496, z), (-1.188, 0.674, z), (-1.118, 0.823, z)],
                [(0.056, 0.024), (0.04, 0.02), (0.041, 0.022), (0.029, 0.021)],
                0.006,
                n=2,
            )
            for x, y in [(-1.186, 0.496), (-1.213, 0.674)]:
                lathe(part, 'Graphite', (x, y, z), -X, [(0, 0.016), (0.009, 0.015), (0.011, 0.012)], 8, caps=True)
        tube(
            part,
            'Panel',
            path(
                (-1.182, 0.601, 0.123 * s),
                (-1.227, 0.727, 0.211 * s),
                (-1.206, 0.733, 0.397 * s),
                (-1.202, 0.803, 0.546 * s),
                steps=6,
            ),
            0.036,
            12,
        )
        tube(
            part,
            'Graphite',
            path(
                (-1.264, 0.586, 0.061 * s),
                (-1.232, 0.563, 0.322 * s),
                (-1.212, 0.677, 0.54 * s),
                (-1.162, 0.717, 0.697 * s),
                steps=5,
            ),
            0.009,
            8,
        )
    rows = [
        [V((x + q.x, y, q.y)) for q in round_rect(d, w, 0.052, 3)]
        for x, y, d, w in [
            (-1.052, 0.363, 0.202, 0.253),
            (-1.073, 0.409, 0.246, 0.305),
            (-1.127, 0.516, 0.254, 0.397),
            (-1.116, 0.662, 0.238, 0.427),
            (-1.115, 0.701, 0.163, 0.397),
        ]
    ]
    subd(part, 'Panel', rows, 1)
    lathe(
        part,
        'Graphite',
        (-1.221, 0.563, 0.022),
        -X,
        [(-0.095, 0.126), (0.019, 0.127), (0.033, 0.113), (0.038, 0.101), (0.039, 0.044), (0.05, 0.04)],
        30,
        caps=True,
    )
    lathe(part, 'Trim', (-1.221, 0.563, 0.022), -X, [(0.039, 0.076), (0.04, 0.074), (0.039, 0.069)], 28)
    for a, b in circle(16):
        beam(
            part,
            'Panel',
            [(-1.259, 0.563 + 0.045 * a, 0.022 + 0.045 * b), (-1.252, 0.563 + 0.113 * a, 0.022 + 0.113 * b)],
            (0.008, 0.017),
            0.003,
            X,
            1,
        )
