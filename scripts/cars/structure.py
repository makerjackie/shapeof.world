"""Welded safety cell. Stamped sections, closed sills, folded wheelhouses.

The steel skeleton, together with the installed cabin, is the middle layer.
The fender skins and doors are separate from it. All positions are in metres.
"""

from math import sin, cos, pi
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
    mirror,
    trimmed,
    ccw,
    offset,
    beam,
    tube,
    rod,
    box,
    lathe,
    circle,
)
from body import AXLE, HUB, COWL, BACK, canopy

PART = 'Cell'
STEEL = 'Zinc'
EDGE = 'Stamp'
DARK = 'Socket'


def press(part, mat, poly, fn, axis, depth, rim=0.008, holes=()):
    """A shallow draw with a folded lip, including the inside of the cut-outs."""
    poly = ccw(poly)

    def sheet(p, q):
        return fn(p, q) - axis * depth

    for i, ring in enumerate([poly, *holes]):
        k = -1 if i else 1
        rows = [
            [fn(*p) - axis * x for p in offset(ring, -k * inset)]
            for inset, x in [(0, depth), (0.001, depth * 0.2), (rim * 0.36, 0.001), (rim, 0)]
        ]
        loft(part, mat, rows, True, reverse=i > 0)
    trimmed(part, mat, fn, offset(poly, -rim), [offset(r, rim) for r in holes])
    trimmed(part, mat, sheet, poly, holes, flip=True)


def aperture(x, y, w, h):
    return ccw([(x + w * c, y + h * s) for c, s in circle(12)])


def spot(p, axis, r=0.012):
    lathe(PART, EDGE, p, axis, [(-0.003, r), (0.003, r * 0.89), (0.001, r * 0.47)], 8, caps=True)


def pillars():
    # Wide B/C-pillar stamping runs back into the rear wheelhouse.
    rail = path(
        (-0.987, 0.201),
        (-0.836, 0.215),
        (-0.815, 0.297),
        (-0.856, 0.612),
        (-0.877, 0.851),
        (-0.851, 1.137),
        (-0.805, 1.242),
        (-0.865, 1.279),
        (-1.08, 1.211),
        (-1.472, 0.978),
        (-1.691, 0.906),
        (-1.761, 0.778),
        (-1.398, 0.812),
        (-1.134, 0.746),
        (-1.021, 0.615),
        (-0.96, 0.436),
        steps=3,
        cyclic=True,
    )
    cut = ccw(
        path(
            (-0.977, 0.958),
            (-0.948, 1.138),
            (-0.994, 1.175),
            (-1.24, 1.014),
            (-1.284, 0.943),
            (-1.143, 0.921),
            (-1.002, 0.927),
            steps=3,
            cyclic=True,
        )
    )

    def outer(x, y):
        return V((x, y, 0.916 - 0.24 * smooth(0.772, 1.35, y)))

    press(PART, STEEL, rail, outer, Z, 0.083, 0.009, [cut, aperture(-0.903, 0.665, 0.027, 0.051)])
    for t in seq(0.316, 0.803, 5):
        spot(outer(-0.885, t), Z, 0.006)
    beam(
        PART,
        STEEL,
        [
            (-1.58, 0.889, 0.817),
            (-1.491, 0.927, 0.816),
            (-1.33, 1.027, 0.75),
            (-1.14, 1.129, 0.711),
            (-0.892, 1.259, 0.673),
        ],
        (0.102, 0.103),
        0.014,
        n=2,
    )
    beam(PART, STEEL, [(0.83, 0.247, 0.832), (0.921, 0.286, 0.823), (0.98, 0.368, 0.832)], (0.121, 0.093), 0.013, n=2)
    rail = path(
        (0.52, 0.242),
        (0.524, 0.532),
        (0.507, 0.769),
        (0.515, 0.826),
        (0.657, 0.84),
        (0.784, 0.727),
        (0.891, 0.496),
        (0.933, 0.215),
        (0.74, 0.181),
        steps=3,
        cyclic=True,
    )
    press(
        PART,
        STEEL,
        rail,
        outer,
        Z,
        0.089,
        0.009,
        [aperture(0.719, 0.593, 0.054, 0.084), aperture(0.758, 0.337, 0.041, 0.055)],
    )
    for y in [0.346, 0.664]:
        box(PART, EDGE, (0.553, y, 0.915), (0.082, 0.073, 0.021), 0.006, 1)
        rod(PART, EDGE, (0.506, y - 0.039, 0.921), (0.506, y + 0.039, 0.921), 0.011, 8, 0.002)
        for h in [-0.019, 0.019]:
            spot(V((0.561, y + h, 0.926)), Z, 0.009)
    # Roof side members. Contours inset from the actual roofskin, a
    # second tight fold around the door opening forms the weather flange.
    arc = [canopy(t, 1) - Z * 0.039 - Y * 0.055 for t in seq(BACK + 0.054, COWL - 0.021, 33)]
    beam(PART, STEEL, arc, [((0.109 if p.x < -0.95 else 0.066), 0.056) for p in arc], 0.015, n=2)
    tube(PART, EDGE, [p + Z * 0.027 - Y * 0.024 for p in arc], 0.009, 7)
    arc = path(
        (0.537, 0.759, 0.876),
        (0.56, 0.817, 0.821),
        (0.49, 0.858, 0.79),
        (0.283, 1.032, 0.745),
        (0.004, 1.246, 0.655),
        (-0.305, 1.342, 0.612),
        (-0.604, 1.351, 0.61),
        (-0.846, 1.322, 0.626),
        (-0.894, 1.251, 0.70),
        (-0.90, 0.918, 0.828),
        (-0.888, 0.737, 0.831),
        (-0.851, 0.459, 0.831),
        (-0.805, 0.303, 0.832),
        (-0.688, 0.25, 0.85),
        (0.396, 0.25, 0.848),
        (0.521, 0.312, 0.848),
        (0.537, 0.759, 0.876),
        steps=3,
    )
    tube(PART, EDGE, arc, 0.017, 8)
    tube(PART, STEEL, [p - Z * 0.018 - Y * 0.012 for p in arc], 0.024, 7)
    # Roll formed sill with a pinch weld along its underside.
    beam(
        PART,
        STEEL,
        [
            (-0.982, 0.228, 0.796),
            (-0.876, 0.203, 0.845),
            (-0.71, 0.197, 0.847),
            (0.51, 0.197, 0.855),
            (0.852, 0.21, 0.84),
            (0.98, 0.261, 0.738),
        ],
        (0.164, 0.127),
        0.023,
    )
    beam(
        PART,
        EDGE,
        [(-0.96, 0.152, 0.859), (-0.8, 0.139, 0.876), (0.758, 0.139, 0.879), (0.953, 0.173, 0.827)],
        (0.031, 0.049),
        0.007,
        n=2,
    )
    beam(
        PART,
        EDGE,
        [(-0.89, 0.211, 0.922), (-0.73, 0.208, 0.934), (0.57, 0.208, 0.939), (0.878, 0.218, 0.915)],
        (0.013, 0.057),
        0.004,
        n=2,
    )
    for x in seq(-0.86, 0.865, 13):
        spot(V((x, 0.154, 0.89)), Z, 0.007)


def wheel_houses(d):
    # Rolled outer edge and an open centre. The spring pierces the tower.
    x = d * AXLE
    angles = seq(-pi * 0.585, pi * 0.585, 32)

    def arc(r, z):
        return [V((x + r * sin(a), HUB + r * cos(a), z)) for a in angles]

    loft(
        PART,
        STEEL,
        [
            arc(r, z)
            for r, z in [
                (0.433, 0.60),
                (0.437, 0.724),
                (0.430, 0.90),
                (0.424, 0.999),
                (0.43, 1.017),
                (0.455, 1.022),
                (0.457, 1.013),
                (0.444, 1.0),
                (0.447, 0.61),
            ]
        ],
        wrap=True,
    )
    loft(PART, EDGE, [arc(r, z) for r, z in [(0.434, 0.84), (0.449, 0.851), (0.45, 0.881), (0.436, 0.893)]])
    for a in angles[::3]:
        spot(V((x + 0.443 * sin(a), HUB + 0.443 * cos(a), 1.021)), Z, 0.0065)
    tower = V((x - 0.09 if d > 0 else x - 0.19, 0.816 if d > 0 else 0.881, 0.725 if d > 0 else 0.561))
    lathe(
        PART,
        STEEL,
        tower,
        Y,
        [
            (-0.249, 0.167),
            (-0.209, 0.158),
            (-0.09, 0.12),
            (-0.016, 0.113),
            (0.008, 0.101),
            (0.012, 0.074),
            (0.01, 0.06),
            (-0.002, 0.055),
            (-0.078, 0.055),
            (-0.244, 0.14),
        ],
        24,
        True,
    )
    for c, s in circle(3):
        spot(tower + V((c * 0.088, 0.011, s * 0.088)), Y, 0.01)
    # The inner wing and chassis rails arch up over the suspension.
    inner = [
        V((x + a * d, y))
        for a, y in [
            (-0.656, 0.30),
            (-0.627, 0.675),
            (-0.55, 0.745),
            (-0.395, 0.82),
            (-0.211, 0.791),
            (-0.116, 0.766),
            (0.15, 0.779),
            (0.355, 0.691),
            (0.476, 0.561),
            (0.489, 0.353),
        ]
    ]
    holes = [
        aperture(x + k * d, h, w, r)
        for k, h, w, r in [
            (-0.42, 0.61, 0.059, 0.086),
            (-0.166, 0.539, 0.086, 0.102),
            (0.165, 0.561, 0.083, 0.066),
            (0.329, 0.483, 0.032, 0.043),
        ]
    ]
    press(PART, STEEL, inner, lambda a, b: V((a, b, 0.59)), Z, 0.032, 0.008, holes)
    beam(
        PART,
        EDGE,
        [
            (x + d * k, y, 0.62)
            for k, y in [
                (-0.52, 0.654),
                (-0.37, 0.748),
                (-0.29, 0.779),
                (-0.13, 0.804),
                (0.125, 0.789),
                (0.259, 0.754),
                (0.404, 0.631),
                (0.49, 0.497),
            ]
        ],
        (0.106, 0.058),
        0.013,
        n=2,
    )
    for u in [-0.341, 0.295]:
        beam(
            PART,
            STEEL,
            [(x + d * u, 0.454, 0.5), (x + d * u, 0.506, 0.59), (x + d * u * 0.68, 0.756, 0.685)],
            (0.113, 0.066),
            0.009,
            up=Z,
            n=1,
        )
    if d < 0:
        beam(
            PART,
            STEEL,
            [
                (x + 0.318, 0.583, 0.666),
                (x + 0.094, 0.741, 0.688),
                (x - 0.19, 0.85, 0.584),
                (x - 0.309, 0.813, 0.553),
                (x - 0.456, 0.592, 0.56),
            ],
            (0.113, 0.086),
            0.02,
            n=2,
        )
    stations = [
        (-0.82, 0.208, 0.32),
        (-0.683, 0.232, 0.366),
        (-0.499, 0.328, 0.423),
        (-0.378, 0.375, 0.482),
        (0.277, 0.403, 0.492),
        (0.464, 0.394, 0.495),
        (0.573, 0.404, 0.497),
    ]
    beam(PART, STEEL, [(x + d * i, y, z) for i, y, z in stations], (0.121, 0.139), 0.019)
    beam(PART, EDGE, [(x + d * i, y - 0.014, z + 0.063) for i, y, z in stations], (0.014, 0.059), 0.005, n=1)
    # Short crush boxes terminate against the full-width impact member.
    end = 2.155 if d > 0 else 2.034
    for i in range(5):
        x1 = mix(1.97, end, (i + 0.12) / 5)
        x2 = mix(1.97, end, (i + 0.88) / 5)
        beam(PART, EDGE, [(d * x1, 0.407, 0.489), (d * x2, 0.407, 0.489)], (0.125, 0.109), 0.015, n=1)
    beam(PART, STEEL, [(d * i, 0.406, 0.489) for i in [1.922, end + 0.04]], (0.12, 0.10), 0.011, n=2)
    box(PART, STEEL, (d * end, 0.407, 0.489), (0.019, 0.157, 0.182), 0.006, 2)
    for w in [-1, 1]:
        spot(V((d * end, 0.405, 0.489 + w * 0.074)), X * d, 0.012)


def floor():
    # The high centre of the pressing leaves room for the prop shaft.
    profile = [
        (0, 0.483),
        (0.11, 0.477),
        (0.15, 0.46),
        (0.185, 0.382),
        (0.222, 0.27),
        (0.278, 0.218),
        (0.681, 0.218),
        (0.821, 0.229),
        (0.86, 0.205),
        (0.84, 0.172),
        (0.314, 0.171),
        (0.222, 0.194),
        (0.183, 0.238),
        (0.121, 0.371),
        (0.096, 0.397),
        (0, 0.405),
    ]
    xs = [
        (-1.78, 0.535, 0.65),
        (-1.529, 0.542, 0.69),
        (-1.113, 0.532, 0.718),
        (-0.957, 0.346, 0.907),
        (-0.792, 0.22, 0.95),
        (0.414, 0.218, 0.978),
        (0.647, 0.236, 0.927),
        (0.723, 0.342, 0.78),
    ]
    loft(
        'Underpan',
        STEEL,
        [
            [
                V((x, y + 0.002, z * k))
                if h < 0.226
                else V((x, h + (y - 0.218) * mix(0.26, 1, smooth(0.49, 0.227, h)), z * k))
                for z, y in profile
            ]
            for x, h, k in xs
        ],
    )
    for x in [-0.625, -0.197, 0.292]:
        beam(PART, STEEL, [(x, 0.225, z) for z in [0.216, 0.832]], (0.092, 0.081), 0.009, up=Y, n=2)
    for z in [0.298, 0.512, 0.697]:
        beam(
            PART,
            EDGE,
            [(-0.919, 0.219, z), (-0.743, 0.174, z), (0.493, 0.174, z), (0.641, 0.223, z)],
            (0.063, 0.032),
            0.009,
            n=2,
        )
    beam(
        PART,
        STEEL,
        [
            (-1.924, 0.467, 0.39),
            (-1.703, 0.51, 0.419),
            (-0.962, 0.298, 0.53),
            (-0.71, 0.216, 0.433),
            (0.492, 0.217, 0.409),
            (0.92, 0.337, 0.477),
        ],
        (0.118, 0.094),
        0.017,
        n=2,
    )


def structure():
    pillars()
    for direction in [-1, 1]:
        wheel_houses(direction)
    floor()
    mirror(PART)
    mirror('Underpan')
    for d, end in [(1, 2.155), (-1, 2.034)]:
        line = [V((d * (end + 0.049 - 0.131 * z**4), 0.408 + 0.013 * z * z, z)) for z in seq(-0.875, 0.875, 18)]
        beam(PART, STEEL, line, (0.09, 0.125), 0.018, n=2)
        for h in [-0.026, 0.026]:
            beam(PART, EDGE, [p + X * (d * 0.045) + Y * h for p in line], (0.009, 0.019), 0.003, n=1)
        for z in [-0.731, -0.557, -0.408, -0.185, 0.185, 0.408, 0.557, 0.731]:
            spot(V((d * (end + 0.094 - 0.131 * z**4), 0.408 + 0.013 * z * z, z)), X * d, 0.016)
        beam(
            PART,
            STEEL,
            [
                (d * x, y, z)
                for x, y, z in [
                    (1.907, 0.549, -0.587),
                    (1.972, 0.653, -0.528),
                    (2.003, 0.682, 0),
                    (1.972, 0.653, 0.528),
                    (1.907, 0.549, 0.587),
                ]
            ],
            (0.082, 0.06),
            0.014,
            n=2,
        )
    # Cowl, bulkhead, rear parcel shelf and the roof bows stitch both sides.
    coords = [
        (-0.82, 0.298),
        (-0.74, 0.694),
        (-0.593, 0.773),
        (0.593, 0.773),
        (0.74, 0.694),
        (0.82, 0.298),
        (0.31, 0.253),
        (0.228, 0.271),
        (0.19, 0.434),
        (0.115, 0.505),
        (-0.115, 0.505),
        (-0.19, 0.434),
        (-0.228, 0.271),
        (-0.31, 0.253),
    ]
    press(
        PART,
        STEEL,
        coords,
        lambda z, y: V((0.805 - 0.195 * y, y, z)),
        X,
        0.051,
        0.012,
        [aperture(z, 0.613, 0.069, 0.058) for z in [-0.464, 0.464]],
    )
    beam(
        PART,
        STEEL,
        [(0.57 + 0.076 * (1 - z * z), 0.79 - 0.028 * z * z, z) for z in seq(-0.843, 0.843, 16)],
        (0.114, 0.086),
        0.015,
        n=2,
    )
    for x in [-1.518, -0.988, -0.48, -0.109]:
        beam(
            PART,
            STEEL,
            [canopy(x, abs(t)) * V((1, 1, 1 if t >= 0 else -1)) - Y * 0.047 for t in seq(-1, 1, 20)],
            (0.095, 0.047),
            0.012,
            n=2,
        )
    beam(PART, STEEL, [(-1.548, 0.841 - 0.054 * z * z, z) for z in seq(-0.839, 0.839, 16)], (0.13, 0.093), 0.019, n=2)
    box(PART, STEEL, (-1.705, 0.598, 0), (0.44, 0.055, 1.125), 0.019, 2)
    for z in seq(-0.483, 0.483, 7):
        beam(PART, EDGE, [(-1.891, 0.621, z), (-1.588, 0.621, z)], (0.063, 0.023), 0.009, n=1)
