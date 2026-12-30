"""Soft cabin surfaces follow their own section curves. The front seat pair
travels together on two pairs of fixed tracks. Dimensions in metres."""

from math import exp, pi, sin
from surface import (
    V,
    X,
    Y,
    Z,
    mix,
    smooth,
    seq,
    path,
    loft,
    patch,
    lathe,
    rod,
    tube,
    beam,
    box,
    mirror,
    round_rect,
    circle,
)
from sedan_sections import belt, end


def squircle(part, mat, stations, z, power=0.59, n=28):
    # A round section at the poles and a flatter centre where it contacts
    # the scalp. Four asymmetric corners avoid flat caps on the upholstery.
    def signed(t):
        return (1 if t > 0 else -1) * abs(t) ** power

    rows = []
    for y, x, a, b in stations:
        rows.append([V((x + a * signed(u), y, z - b * signed(v))) for u, v in circle(n)])
    loft(part, mat, rows, True, caps=True)


def bolster(part, back, rear):
    # For the seat pan, u runs from the waterfall edge to the backrest.
    # For the backrest it runs up the spine. v runs across the seat.
    ox = 0.749 if rear else -0.335
    oz = 0.468 if rear else 0.387
    height = 0.029 if rear else 0
    length = 0.562 if back else 0.443
    a = 0.234 if rear else 0.248

    def plane(u, v):
        if back:
            w = a * (1 - 0.072 * u - 0.191 * smooth(0.737, 1.0, u))
            y = 0.521 + height + (0.515 if rear else 0.575) * u
            x = ox + 0.169 + (0.115 if rear else 0.148) * u - 0.028 * exp(-(((u - 0.262) / 0.23) ** 2))
            p = V((x, y, oz + v * w))
            n = V((-0.981, 0.19, 0))
        else:
            w = a * (1 - 0.05 * (1 - u) ** 4 - 0.046 * u**6)
            p = V((ox - 0.239 + length * u, 0.551 + height + 0.027 * (1 - u) - 0.02 * sin(u * pi), oz + v * w))
            n = Y
        side = abs(v)
        wing = exp(-(((side - 0.78) / 0.182) ** 2))
        lip = (0.054 if back else 0.038) * (0.617 + 0.383 * sin(pi * u))
        # Separate shaped pads with eased piping grooves.
        pad = 0.009 * (1 - v * v) - 0.0082 * exp(-(((side - 0.557) / 0.036) ** 2))
        pad -= 0.044 * smooth(0.824, 1.0, side)
        if side <= 0.6:
            for w0 in (0.376, 0.738) if back else (0.311,):
                crease = u - w0 - 0.065 * v * v * (1 if back else -1)
                pad -= 0.0056 * exp(-((crease / 0.020) ** 2))
        # Round the ends at both corners, before the visible upholstery
        # folds around the back. Keep a positive thickness even at u=v=1.
        tip = (1 - u) ** 10 + u**12
        if back:
            p.y -= 0.019 * (2 * u - 1) * tip * side**3
        else:
            p.x -= 0.027 * (2 * u - 1) * tip * side**4
        p.z -= 0.024 * v * tip * side**4
        delta = lip * wing + pad - (0.023 if back else 0.027) * tip
        return p + n * delta

    us = sorted(
        set(
            [
                0,
                0.024,
                0.056,
                0.091,
                0.134,
                0.192,
                0.258,
                0.299,
                0.339,
                0.44,
                0.535,
                0.627,
                0.68,
                0.795,
                0.864,
                0.931,
                0.969,
                0.99,
                1,
            ]
            + [v + d for v in ((0.376, 0.738) if back else (0.311,)) for d in (-0.027, 0, 0.016, 0.046)]
        )
    )
    mid = [-0.557, -0.53, -0.497, -0.419, -0.328, -0.216, -0.107, 0, 0.107, 0.216, 0.328, 0.419, 0.497, 0.53, 0.557]
    rim = [0.557, 0.599, 0.65, 0.737, 0.79, 0.855, 0.922, 0.968, 1.0]
    patch(part, 'Vent', plane, us, mid, True)
    for s in (-1, 1):
        vs = rim if s > 0 else [-t for t in rim[::-1]]
        patch(part, 'Hide', plane, us, vs, True)
        tube(part, 'Welt', [plane(u, s * 0.588) for u in us], 0.00143, 5)
        tube(part, 'Stitch', [plane(u, s * 0.636) for u in us], 0.00093, 5)
    vs = [-t for t in rim[:0:-1]] + mid + rim[1:]
    course = (
        [(u, -1) for u in us[:-1]]
        + [(1, v) for v in vs[:-1]]
        + [(u, 1) for u in us[:0:-1]]
        + [(0, v) for v in vs[:0:-1]]
    )

    def pad_back(u, v, t):
        p = plane(u, v)
        edge = sin(t * pi)
        if back:
            c = ox + 0.169 + (0.115 if rear else 0.148) * u
            p.x = mix(p.x, c + 0.108 - 0.018 * (2 * u - 1) ** 6 - 0.019 * v**6, t)
            p.y += 0.017 * (2 * u - 1) * edge
        else:
            p.x += 0.014 * (2 * u - 1) * edge
            p.y = mix(p.y, 0.431 + height + 0.024 * (2 * u - 1) ** 6 + 0.008 * v**6, t)
        p.z += v * (0.012 * edge - 0.012 * t)
        return p

    rows = [[pad_back(u, v, t) for u, v in course] for t in (0, 0.17, 0.38, 0.634, 0.871, 1.0)]
    loft(part, 'Hide', rows[:4], True)
    loft(part, 'Back' if back and not rear else 'Leather', rows[3:], True)
    patch(part, 'Back' if back and not rear else 'Leather', lambda u, v: pad_back(u, v, 1.0), us, vs)
    tube(part, 'Welt', rows[2][::2], 0.00145, 4, True)
    if back and not rear:

        def pouch(u, v):
            p = pad_back(0.107 + 0.348 * u, v * 0.787, 1.0)
            return p + X * (0.006 + 0.024 * u * (1 - 0.68 * v * v))

        patch(part, 'Leather', pouch, seq(0, 1, 9), seq(-1, 1, 12))
        rim = [pouch(1, v) for v in seq(-1, 1, 19)]
        tube(part, 'Stitch', [p - Y * 0.004 for p in rim], 0.001, 5)
        tube(part, 'Panel', rim, 0.0036, 7)
        for v in (-1, 1):
            loft(
                part,
                'Leather',
                [
                    [pouch(u, v) for u in seq(0, 1, 7)],
                    [pad_back(0.107 + 0.348 * u, v * 0.787, 1.0) for u in seq(0, 1, 7)],
                ],
            )
        p = pad_back(0.726, 0, 1.0)
        box(part, 'Graphite', p, (0.021, 0.04, 0.112), 0.01, axis=X, side=Y)
        box(part, 'Trim', p + X * 0.008, (0.012, 0.012, 0.082), 0.005, axis=V((0.966, -0.258, 0)), side=Y)


def seat(rear):
    name = 'Room' if rear else 'Sliders'
    ox = 0.749 if rear else -0.335
    oz = 0.468 if rear else 0.387
    bolster(name, True, rear)
    bolster(name, False, rear)
    # The rods, bushings and adjustable pad share the inclination of the back.
    shift = 0.036 if rear else 0
    x0 = ox + (0.334 if rear else 0.366)
    for s in (-1, 1):
        z = oz + s * 0.064
        rod(name, 'Trim', (x0 - 0.006, 1.06 - shift, z), (x0 + 0.009, 1.169 - shift, z), 0.0066, 12)
        rod(name, 'Back', (x0 - 0.004, 1.093 - shift, z), (x0 - 0.002, 1.113 - shift, z), 0.016, 14, 0.003)
    rows = [
        (1.123, 0.024, 0.019, 0.044),
        (1.126, 0.02, 0.046, 0.087),
        (1.139, 0.019, 0.065, 0.113),
        (1.167, 0.013, 0.078, 0.129),
        (1.197, 0.008, 0.082, 0.131),
        (1.234, 0.011, 0.08, 0.13),
        (1.269, 0.024, 0.073, 0.126),
        (1.291, 0.033, 0.064, 0.119),
        (1.305, 0.036, 0.052, 0.091),
        (1.311, 0.039, 0.023, 0.043),
    ]
    squircle(name, 'Hide', [(y - shift, x0 + x, a, b) for y, x, a, b in rows], oz, 0.641, 32)
    # Two blind seams wrap the cushion of the head restraint.
    for y, x, a, b in (rows[3], rows[7]):
        ring = [
            V(
                (
                    x0 + x + (a + 0.0008) * (1 if c >= 0 else -1) * abs(c) ** 0.641,
                    y - shift,
                    oz + (b + 0.0008) * (1 if t >= 0 else -1) * abs(t) ** 0.641,
                )
            )
            for c, t in circle(32)
        ]
        tube(name, 'Welt', ring, 0.001, 4, True)
    # Belt receptacles and their sprung red release keys, at the inboard hip.
    buckle = V((ox + 0.101, 0.54 + (0.022 if rear else 0), oz - 0.254))
    rod(name, 'Back', buckle - Y * 0.101, buckle, 0.014, 8)
    box(name, 'Panel', buckle, (0.052, 0.071, 0.033), 0.007, axis=V((-0.294, 0.956, 0)))
    box(name, 'Tail', buckle - Y * -0.035 - X * 0.012, (0.038, 0.012, 0.024), 0.004, axis=V((-0.294, 0.956, 0)))
    if rear:
        return
    box(name, 'Back', (ox, 0.444, 0.387), (0.415, 0.07, 0.441), 0.025)
    for s in (-1, 1):
        z = oz + s * 0.182
        box(name, 'Panel', (ox, 0.413, z), (0.397, 0.056, 0.036), 0.009, n=2)
        box(name, 'Trim', (ox + 0.175, 0.42, z), (0.061, 0.034, 0.045), 0.007, n=2)
        box(name, 'Signal', (ox + 0.226, 0.416, z), (0.005, 0.005, 0.036), 0.0015, n=1)
        lathe(
            name,
            'Graphite',
            (ox + 0.155, 0.481, oz + s * 0.239),
            Z * s,
            [(-0.021, 0.049), (0.008, 0.054), (0.017, 0.046), (0.019, 0.035)],
            20,
            caps=True,
        )
        lathe(
            name,
            'Trim',
            (ox + 0.155, 0.481, oz + s * 0.239),
            Z * s,
            [(0.019, 0.036), (0.021, 0.032), (0.019, 0.03)],
            20,
        )
        box('Room', 'Graphite', (-0.286, 0.382, z), (0.686, 0.032, 0.045), 0.007, n=2)
        box('Room', 'Trim', (-0.295, 0.4, z), (0.653, 0.006, 0.027), 0.002, n=2)
        for i in range(-10, 11):
            p = V((ox + 0.226 + i * 0.01, 0.4037, z))
            w = 0.012 if i % 5 == 0 else 0.006
            # The fixed ruler remains on the floor as the seats slide.
            loft('Room', 'Panel', [[p + X * dx + Z * dz for dx in (-0.00095, 0.00095)] for dz in (-w, w)])
    box(name, 'Graphite', (ox - 0.073, 0.466, 0.629), (0.12, 0.041, 0.021), 0.009, axis=Z)
    box(name, 'Aluminium', (ox - 0.073, 0.467, 0.642), (0.079, 0.013, 0.014), 0.006, axis=Z)


def door_cards():
    part = 'Body'
    # A swept beltline and a concave arm pad hide the steel returns from
    # the occupants. Each side of the B post has a separate grab handle.
    for rear in (False, True):
        a, b = (0.117, 1.047) if rear else (-1.039, 0.096)

        def rail(u, v, y, z):
            x = mix(a, b, u) + (0.236 * smooth(0.454, 0.85, y) * u**5 if rear else 0)
            return V((x, y + v * (belt(x) - 0.824), 0.783 + z + 0.018 * (2 * u - 1) ** 2))

        us = seq(0, 1, 22)
        profile = [
            (0.315, 0.046),
            (0.315, -0.007),
            (0.326, -0.031),
            (0.361, -0.042),
            (0.422, -0.039),
            (0.469, -0.004),
            (0.542, -0.015),
            (0.563, -0.06),
            (0.579, -0.081),
            (0.604, -0.083),
            (0.616, -0.067),
            (0.648, -0.033),
            (0.728, -0.002),
            (0.749, 0.007),
            (0.775, -0.006),
            (0.787, -0.008),
            (0.809, 0.002),
            (0.836, 0.031),
            (0.862, 0.041),
            (0.891, 0.047),
            (0.907, 0.055),
            (0.916, 0.069),
            (0.91, 0.085),
            (0.85, 0.103),
            (0.451, 0.061),
        ]
        rows = [[rail(u, smooth(0.445, 0.87, y), y, z) for u in us] for y, z in profile]
        for tag, j, k in [
            ('Panel', 0, 7),
            ('Leather', 7, 11),
            ('Hide', 11, 12),
            ('Walnut', 12, 14),
            ('Panel', 14, 19),
            ('Leather', 19, 23),
            ('Panel', 23, 24),
        ]:
            loft(part, tag, rows[j : k + 1], reverse=True)
        for i in (0, -1):
            p = [row[i] for row in rows]
            loft(part, 'Panel', [p, [V((p[0].x, 0.549, 0.818))] * len(p)], True)
        beam(part, 'Trim', [p - Z * 0.004 for p in rows[14]], (0.012, 0.008), 0.003, n=2)
        tube(part, 'Signal', [p - Y * 0.011 - Z * 0.008 for p in rows[14]], 0.0025, 6)
        tube(part, 'Welt', [p + Y * 0.003 for p in rows[10]], 0.0018, 5)
        ha = mix(a, b, 0.204)
        centre = V((ha + 0.07, 0.726, 0.749))
        box(part, 'Panel', centre, (0.21, 0.071, 0.049), 0.022, axis=Z)
        beam(
            part,
            'Trim',
            [centre + V((x, y, -0.025)) for x, y in ((-0.07, -0.012), (-0.06, 0.002), (0.061, 0.014), (0.079, 0.022))],
            (0.013, 0.015),
            0.005,
            n=2,
        )
        pull = path((ha + 0.023, 0.704, 0.747), (ha + 0.094, 0.626, 0.71), (ha + 0.22, 0.603, 0.708), steps=6)
        beam(part, 'Leather', pull, (0.041, 0.024), 0.009, n=2)
        beam(part, 'Trim', [p - Z * 0.02 for p in pull], (0.006, 0.008), 0.002, n=2)
        box(part, 'Panel', (ha + 0.264, 0.616, 0.729), (0.11, 0.023, 0.043), 0.01, n=2)
        box(part, 'Trim', (ha + 0.269, 0.627, 0.728), (0.045, 0.006, 0.021), 0.002, n=2)
        p = V((ha - 0.048, 0.462, 0.729))
        lathe(part, 'Panel', p, -Z, [(-0.019, 0.076), (0.001, 0.073), (0.004, 0.068)], 28, caps=True)
        lathe(part, 'Trim', p, -Z, [(0, 0.072), (0.004, 0.071), (0.004, 0.068)], 28)
    strap = path(
        (0.017, 1.282, 0.68),
        (0.082, 1.158, 0.737),
        (0.083, 0.913, 0.756),
        (0.084, 0.641, 0.716),
        (0.076, 0.41, 0.673),
        steps=5,
    )
    beam(part, 'Panel', strap, (0.004, 0.048), 0.001, X, 1)
    beam(part, 'Trim', [(0.042, 1.174, 0.725), (0.079, 1.179, 0.72), (0.119, 1.174, 0.725)], (0.021, 0.015), 0.004, n=2)


def footwell():
    for x, w in ((-0.713, 0.655), (0.274, 0.473)):
        centre = V((x, 0.366, 0.416))
        box('Room', 'Carpet', centre, (w, 0.009, 0.564), 0.004, n=2)
        tube(
            'Room',
            'Panel',
            [centre + V((q.x, 0.0051, q.y)) for q in round_rect(w - 0.052, 0.53, 0.045, 6)],
            0.0026,
            5,
            True,
        )
    for i in range(7):
        box('Room', 'Panel', (-0.857 + i * 0.04, 0.373, 0.412), (0.009, 0.004, 0.331), 0.001, n=1)
    box('Room', 'Panel', (0.006, 0.388, 0.758), (2.131, 0.131, 0.071), 0.024, n=2)
    box('Room', 'Trim', (-0.13, 0.455, 0.759), (1.751, 0.006, 0.035), 0.003, n=2)
    # Ribs on the boot liner point along the insertion path of the bags.
    for i in range(1, 11):
        beam('Room', 'Panel', [(1.186, 0.561, 0.055 * i), (2.129, 0.561, 0.055 * i)], (0.013, 0.009), 0.003, n=1)
    beam(
        'Room',
        'Panel',
        [(1.099, 0.637, 0.671), (1.227, 0.633, 0.66), (1.842, 0.647, 0.656), (2.185, 0.621, 0.662)],
        [(0.126, 0.206), (0.111, 0.247), (0.131, 0.226), (0.145, 0.165)],
        0.033,
        n=3,
    )
    beam(
        'Room', 'Trim', [(1.162, 0.754, 0.61), (1.263, 0.754, 0.604), (1.871, 0.733, 0.604)], (0.011, 0.008), 0.004, n=2
    )
    for x in (1.248, 2.043):
        centre = V((x, 0.591, 0.598))
        tube('Room', 'Trim', [centre + V((p.x, p.y, 0)) for p in round_rect(0.057, 0.026, 0.009, 3)], 0.0037, 6, True)
    # Moulded returns behind the luggage trim cover the inner wheel
    # house. They leave room for the full travel of the side stays.
    tops = [
        V((x, 0.884 + 0.053 * sin(pi * t), 0.815))
        for t, x in zip(seq(0, 1, 5), (1.218, 1.274, 1.541, 1.816, 2.011, 2.089))
    ]
    loft(
        'Body',
        'Panel',
        [
            tops,
            [p + V((0, -0.021, -0.045)) for p in tops],
            [p + V((0, -0.078, -0.086)) for p in tops],
            [V((p.x, 0.736, 0.695)) for p in tops],
            [V((p.x, 0.649, 0.67)) for p in tops],
        ],
    )
    # The lower gas spring pin sits on the wheel tub, not the window.
    foot = V((1.754, 0.845, 0.667))
    beam(
        'Body',
        'Panel',
        [foot - Y * 0.134, foot, foot + V((0.048, 0.135, 0.115))],
        [(0.106, 0.125), (0.048, 0.089), (0.083, 0.117)],
        0.016,
        n=3,
    )
    rod('Body', 'Graphite', foot - Z * 0.016, foot + Z * 0.069, 0.024, 14, 0.003)
    # Sill and outer reveal of the liftgate stay with the body.
    line = [end(1, 0.707, v) for v in seq(0.521, 1, 21)]
    loft('Body', 'Liner', [line, [p - X * 0.043 - Z * 0.04 for p in line], [V((2.148, p.y, 0.616)) for p in line]])
    beam('Body', 'Seal', [p - X * 0.013 - Z * 0.019 for p in line], (0.021, 0.023), 0.009, n=2)
    border = [end(1, t, 0.513) for t in seq(0, 0.707, 23)]
    loft(
        'Body', 'Panel', [border, [p - X * 0.024 - Y * 0.004 for p in border], [V((2.192, 0.588, p.z)) for p in border]]
    )
    loft(
        'Body',
        'Panel',
        [
            [V((2.212, 0.574, p.z)) for p in border],
            [V((2.212, 0.491, p.z)) for p in border],
            [p - X * 0.023 - Y * 0.108 for p in border],
        ],
    )
    # The inner tailgate trim covers the backs of the lamp housings and
    # travels with them; the cargo mat and the latch never lift.
    loft(
        'Gate',
        'Panel',
        [
            [end(1, t, v) - X * (0.031 + 0.062 * sin(pi * trim_depth(t, v))) for t in seq(0, 0.692, 28)]
            for v in seq(0.531, 0.984, 15)
        ],
    )
    beam('Gate', 'Seal', [end(1, t, 0.529) - X * 0.03 for t in seq(0, 0.695, 28)], (0.052, 0.029), 0.011, n=2)


def trim_depth(t, v):
    return (1 - t**4) * smooth(0.504, 0.917, v)


def furniture():
    seat(False)
    seat(True)
    footwell()
    door_cards()
    mirror('Sliders')
    mirror('Room')
    # Five seats. The middle perch has a pull-down pad and lower headrest.
    squircle(
        'Room',
        'Hide',
        [
            (0.446, 0.771, 0.152, 0.184),
            (0.477, 0.766, 0.216, 0.235),
            (0.533, 0.749, 0.242, 0.254),
            (0.577, 0.746, 0.229, 0.247),
            (0.595, 0.742, 0.209, 0.218),
            (0.602, 0.741, 0.178, 0.175),
        ],
        0,
    )
    squircle(
        'Room',
        'Hide',
        [
            (0.531, 0.885, 0.06, 0.215),
            (0.596, 0.897, 0.082, 0.251),
            (0.773, 0.935, 0.085, 0.245),
            (0.994, 0.983, 0.079, 0.235),
            (1.058, 0.999, 0.068, 0.224),
            (1.085, 1.011, 0.044, 0.206),
        ],
        0,
    )
    for z in (-0.052, 0.052):
        rod('Room', 'Trim', (1.001, 1.065, z), (1.022, 1.148, z), 0.0055, 10)
    squircle(
        'Room',
        'Hide',
        [
            (1.088, 1.01, 0.046, 0.075),
            (1.098, 1.013, 0.065, 0.099),
            (1.149, 1.019, 0.074, 0.109),
            (1.205, 1.027, 0.057, 0.099),
            (1.213, 1.036, 0.036, 0.078),
        ],
        0,
    )
    box('Room', 'Hide', (0.849, 0.832, 0), (0.056, 0.331, 0.323), 0.023, axis=V((0.215, 0.977, 0)))
    box('Room', 'Trim', (0.84, 0.962, 0), (0.015, 0.013, 0.073), 0.006)
    box('Room', 'Carpet', (0.02, 0.341, 0), (2.405, 0.042, 1.561), 0.018)
    box('Room', 'Panel', (0.793, 0.426, 0), (0.634, 0.156, 1.422), 0.052)
    # The folded kick-up beneath the seat carries the cargo floor.
    # Both ribs also bridge the break to the rear shock towers.
    raised = [
        (1.015, 0.352),
        (1.087, 0.351),
        (1.159, 0.369),
        (1.219, 0.496),
        (1.281, 0.522),
        (1.086, 0.53),
        (1.026, 0.514),
    ]
    loft('Room', 'Panel', [[V((x, y, z)) for x, y in raised] for z in (-0.608, 0.608)], True, caps=True)
    for s in (-1, 1):
        beam(
            'Room',
            'Graphite',
            [
                V((x, y, 0.562 * s))
                for x, y in [(0.857, 0.369), (1.112, 0.401), (1.198, 0.496), (1.38, 0.501), (2.171, 0.501)]
            ],
            (0.067, 0.038),
            0.009,
            n=2,
        )
    box('Room', 'Carpet', (1.675, 0.54, 0), (1.12, 0.039, 1.236), 0.015)
    box('Room', 'Panel', (2.2, 0.573, 0), (0.072, 0.052, 1.262), 0.01)
    box('Room', 'Trim', (2.198, 0.606, 0), (0.048, 0.006, 1.123), 0.003)
    rod('Room', 'Graphite', (2.19, 0.604, -0.058), (2.19, 0.604, 0.058), 0.011, 10)
