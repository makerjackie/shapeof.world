"""The parked running gear for the wide view. Hardpoints are copied from
SUSPENSION_GEOMETRY in vehicle-spec.ts. Motion stays in the close-up rig.
"""

from math import sin, cos
from surface import V, X, Y, Z, TAU, seq, mix, clamp, path, mirror, lathe, beam, tube, rod, basis, circle
from body import HUB, AXLE
from wheels import TRACK

PART = 'Suspension'
CAST = 'Aluminium'
DARK = 'Iron'
BOLT = 'Bright'
SLEEVE = 'Rubber'
RED = 'Spring'


def pivot(p, axis=X, r=0.04):
    d = axis.normalized()
    k = r * 0.91
    lathe(
        PART,
        CAST,
        p,
        d,
        [(-k, 0.89 * r), (-k * 0.8, r), (k * 0.8, r), (k, r * 0.89), (k, r * 0.75), (-k, r * 0.75)],
        12,
        True,
    )
    rod(PART, SLEEVE, p - d * (k + 0.003), p + d * (k + 0.003), r * 0.78, 14)
    rod(PART, BOLT, p - d * (k + 0.008), p + d * (k + 0.008), r * 0.412, 10)
    rod(PART, DARK, p - d * (k + 0.012), p + d * (k + 0.012), r * 0.262, 6)


def coil(a, b):
    u, v, d = basis(b - a)

    # Closed and ground ends, with six active turns as in the close-up.
    def pt(t):
        h = t * t / 0.125 if t < 0.0625 else 0.9375 - (1 - t) ** 2 / 0.125 if t > 0.9375 else t - 0.03125
        return a.lerp(b, h / 0.9375) + (u * cos(t * TAU * 6) + v * sin(t * TAU * 6)) * 0.067

    tube(PART, RED, [pt(t) for t in seq(0, 1, 120)], 0.007, 7)
    for p, e in [(a, -d), (b, d)]:
        lathe(
            PART,
            DARK,
            p,
            e,
            [(-0.011, 0.077), (0.003, 0.08), (0.011, 0.079), (0.019, 0.049), (0.019, 0.029)],
            20,
            caps=True,
        )
        rod(PART, SLEEVE, p, p + e * 0.008, 0.072, 18)


def damper(a, b):
    d = (b - a).normalized()
    l = (b - a).length
    lathe(
        PART,
        'Damper',
        a,
        d,
        [
            (-0.017, 0.023),
            (0.014, 0.029),
            (0.046, 0.029),
            (0.049, 0.031),
            (0.062, 0.031),
            (0.064, 0.029),
            (0.54 * l, 0.029),
            (0.56 * l, 0.033),
            (0.59 * l, 0.031),
            (0.60 * l, 0.024),
        ],
        16,
        caps=True,
    )
    rod(PART, BOLT, a.lerp(b, 0.52), b, 0.014, 12)
    length = 0.154 if l < 0.5 else 0.19
    rings = [(mix(l - length, l - 0.033, i / 14), 0.029 if i % 2 else 0.022) for i in range(15)]
    lathe(PART, SLEEVE, a, d, rings, 12, caps=True)
    lathe(
        PART,
        DARK,
        b,
        d,
        [(-0.047, 0.028), (-0.022, 0.046), (-0.02, 0.058), (-0.003, 0.058), (0.002, 0.052)],
        18,
        caps=True,
    )
    rod(PART, BOLT, b - d * 0.012, b + d * 0.012, 0.014, 6)


def knuckle(x, wheel, fore):
    z = 0.89 if fore else 0.696
    a = V((x, HUB, z))
    b = V((x, HUB, wheel))
    lathe(
        PART,
        DARK,
        b,
        Z,
        [
            (z - wheel - 0.036, 0.063),
            (z - wheel, 0.064),
            (-0.056, 0.054),
            (-0.049, 0.067),
            (-0.037, 0.069),
            (-0.032, 0.055),
            (-0.026, 0.021),
        ],
        20,
        caps=True,
    )
    lathe(PART, CAST, b, Z, [(-0.077, 0.069), (-0.055, 0.077), (-0.05, 0.067)], 20, caps=True)
    for c, s in circle(5):
        p = b + V((c * 0.051, s * 0.051, -0.076))
        rod(PART, BOLT, p + Z * 0.014, p - Z * 0.014, 0.007, 6)
    if fore:
        beam(
            PART,
            CAST,
            [a - Y * 0.069, a - Y * 0.028, a + Y * 0.048, a + Y * 0.118 - Z * 0.023],
            [(0.056, 0.064), (0.104, 0.08), (0.097, 0.069), (0.053, 0.051)],
            0.014,
            up=Z,
            n=2,
        )
        beam(
            PART, CAST, [a - X * 0.006, a - X * 0.075 - Z * 0.017, a - X * 0.151 - Z * 0.024], (0.06, 0.04), 0.009, n=1
        )
        rod(PART, SLEEVE, a - X * 0.151 - Z * 0.024 - Y * 0.044, a - X * 0.151 - Z * 0.024 + Y * 0.008, 0.017, 10)
    else:
        beam(
            PART,
            CAST,
            [a - Y * 0.126, a - Y * 0.058, a + Y * 0.055, a + Y * 0.095],
            [(0.22, 0.056), (0.152, 0.08), (0.162, 0.084), (0.167, 0.069)],
            0.019,
            up=Z,
            n=2,
        )
        beam(
            PART,
            CAST,
            [a + Z * 0.097, a + X * 0.094 + Z * 0.025 - Y * 0.071, a + X * 0.091 - Y * 0.126],
            (0.06, 0.049),
            0.011,
            up=X,
            n=2,
        )
    return a


def wishbone():
    x = AXLE
    roots = [V((x + i, 0.265, 0.34)) for i in [-0.21, 0.21]]
    ball = V((x, 0.33, 0.9))
    for i, p in enumerate(roots):
        pivot(p, r=0.049)
        sign = 2 * i - 1
        centres = [
            p,
            V((x + 0.126 * sign, 0.251, 0.56)),
            V((x + 0.07 * sign, 0.272, 0.71)),
            V((x + 0.029 * sign, 0.299, 0.838)),
            ball,
        ]
        beam(
            PART,
            CAST,
            centres,
            [(0.072, 0.056), (0.059, 0.044), (0.062, 0.039), (0.084, 0.044), (0.061, 0.061)],
            0.012,
            n=2,
        )
        for h in [-1, 1]:
            beam(PART, DARK, [q + Y * (0.024 * h) for q in centres[:-1]], (0.025, 0.007), 0.002, n=1)
        beam(
            PART,
            DARK,
            [p + X * (sign * 0.039), p + X * (sign * 0.049) - Z * 0.059, p - Z * 0.101],
            (0.061, 0.099),
            0.014,
            n=1,
        )
    beam(
        PART,
        CAST,
        [(x - 0.084, 0.268, 0.673), (x, 0.268, 0.663), (x + 0.084, 0.268, 0.673)],
        (0.066, 0.035),
        0.011,
        n=2,
    )
    lathe(
        PART,
        DARK,
        ball,
        Y,
        [(-0.051, 0.028), (-0.027, 0.042), (-0.013, 0.041), (0.005, 0.033), (0.021, 0.028)],
        14,
        caps=True,
    )
    a = V((x, 0.44, 0.89))
    b = V((x - 0.09, 0.83, 0.78))
    damper(a, b)
    coil(a.lerp(b, 0.4), a.lerp(b, 0.87))
    knuckle(x, TRACK[0] / 2, True)
    beam(
        PART,
        DARK,
        [(x - 0.367, 0.225, 0.289), (x - 0.16, 0.211, 0.319), (x + 0.19, 0.225, 0.318), (x + 0.361, 0.279, 0.295)],
        (0.099, 0.084),
        0.015,
        n=2,
    )
    # The bar runs back to the subframe in rubber D bushes.
    line = path(
        (x - 0.35, 0.246, 0),
        (x - 0.35, 0.235, 0.325),
        (x - 0.351, 0.249, 0.557),
        (x - 0.269, 0.277, 0.694),
        (x - 0.139, 0.279, 0.747),
        steps=5,
    )
    tube(PART, 'Damper', line, 0.017, 10)
    lathe(PART, SLEEVE, line[5], Z, [(-0.04, 0.029), (0.04, 0.029)], 14, caps=True)
    rod(PART, BOLT, line[-1], a - X * 0.048 - Z * 0.049 + Y * 0.074, 0.011, 9)
    beam(PART, DARK, [a + Y * 0.089 - Z * 0.021, a - X * 0.048 - Z * 0.049 + Y * 0.074], (0.032, 0.041), 0.006, n=1)


def check_clearance(line, axle):
    for a, b in zip(line, line[1:]):
        for t in seq(0, 1, 10):
            q = a.lerp(b, t) - axle
            z = mix(0.53, 0.47, clamp((q.y - 0.30) / 0.46))
            # Spring radius + wire + half the forging + clearance.
            assert (q.x - 0.13) ** 2 + (q.z - z) ** 2 > (0.067 + 0.007 + 0.031 + 0.004) ** 2


def multilink():
    x = -AXLE
    shift = V((x, 0, 0))
    links = [
        (0.23, 0.57, 0.37, 0.07, 0.45, 0.69),
        (-0.22, 0.55, 0.38, -0.07, 0.45, 0.69),
        (0.25, 0.25, 0.34, 0.09, 0.26, 0.7),
        (-0.24, 0.23, 0.34, -0.09, 0.26, 0.7),
        (0.3, 0.36, 0.33, 0.02, 0.35, 0.69),
    ]
    for i, link in enumerate(links):
        a = shift + V(link[:3])
        b = shift + V(link[3:])
        pivot(a, r=0.04 if i < 4 else 0.036)
        pivot(b, r=0.032)
        # The hardpoints stay where they are in the kinematic model.
        # Bow the forgings around the spring instead of passing through it.
        if i in (0, 4):
            path_ = (
                [a]
                + [
                    shift + V((u, mix(a.y, b.y, t), v))
                    for u, v, t in [
                        (0.277, 0.438, 0.26),
                        (0.278, 0.54, 0.47),
                        (0.235, 0.613, 0.67),
                        (0.141, 0.659, 0.87),
                    ]
                ]
                + [b]
            )
            check_clearance(path_, shift)
            if i == 4:
                tube(PART, DARK, path_, 0.019, 10)
                rod(PART, BOLT, path_[1], path_[2], 0.024, 8)
                continue
        else:
            path_ = [a, a.lerp(b, 0.56) + Y * (0.023 if i < 2 else -0.024), b]
        size = 0.097 if i == 2 else 0.061
        beam(PART, CAST, path_, [(0.051, 0.043)] + [(size, 0.039)] * (len(path_) - 2) + [(0.042, 0.044)], 0.011, n=2)
        beam(PART, DARK, [p + Y * 0.021 for p in path_], (0.022, 0.007), 0.003, n=1)
    knuckle(x, TRACK[1] / 2, False)
    low, high = shift + V((-0.12, 0.36, 0.69)), shift + V((-0.19, 0.9, 0.56))
    pivot(low, r=0.03)
    damper(low, high)
    beam(PART, CAST, [low, low + X * 0.066], (0.064, 0.052), 0.009, n=1)
    coil(shift + V((0.13, 0.3, 0.53)), shift + V((0.13, 0.76, 0.47)))
    rod(PART, DARK, shift + V((0.13, 0.238, 0.53)), shift + V((0.13, 0.299, 0.53)), 0.052, 12)
    beam(
        PART,
        DARK,
        [
            shift + V(q)
            for q in [
                (-0.304, 0.281, 0.327),
                (-0.227, 0.218, 0.328),
                (0.243, 0.228, 0.324),
                (0.308, 0.387, 0.314),
                (0.224, 0.55, 0.328),
                (-0.223, 0.536, 0.333),
                (-0.304, 0.281, 0.327),
            ]
        ],
        (0.084, 0.077),
        0.014,
        n=2,
    )
    for sign in [-1, 1]:
        c = shift + V((sign * 0.241, 0.344, 0.332))
        beam(PART, 'Damper', [c - Y * 0.095, c + Y * 0.181], (0.066, 0.046), 0.012, up=Z, n=2)


def suspension():
    wishbone()
    multilink()
    # A pair of stamped underfloor longitudinals locates the two cradles.
    beam(
        PART,
        DARK,
        [
            (-1.103, 0.382, 0.32),
            (-0.97, 0.234, 0.36),
            (-0.842, 0.172, 0.388),
            (0.651, 0.172, 0.381),
            (0.915, 0.197, 0.359),
            (1.086, 0.216, 0.314),
        ],
        (0.082, 0.093),
        0.012,
        n=2,
    )
    mirror(PART)
    for x, y in [(1.736, 0.236), (1.062, 0.206), (-1.17, 0.243), (-1.651, 0.239)]:
        beam(
            PART,
            DARK,
            [(x, y, 0.33), (x, y - 0.026, 0.196), (x, y - 0.03, -0.196), (x, y, -0.33)],
            (0.083, 0.073),
            0.014,
            n=2,
        )
    for a in [-1, 1]:
        beam(
            PART,
            'Damper',
            [(-0.709, 0.149 + a * 0.012, a * 0.361), (0.236, 0.149 + a * 0.012, -a * 0.369)],
            (0.046, 0.023),
            0.006,
            n=1,
        )
