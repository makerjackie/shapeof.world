"""A single turned wheel and fixed disc assembly shared by all four corners."""

from math import sin, cos, pi
from surface import V, X, Y, Z, ZERO, TAU, seq, lathe, rod, circle, loft, tube, round_rect
from body import AXLE, HUB

TRACK = (1.952168, 1.964218)
RIM = 'Wheel'
BRAKE = 'Disc'


def radial(a):
    return X * cos(a) + Y * sin(a)


def tyre():
    # The bead is captured inside the rim flange. The return on the inside
    # shoulder preserves the silhouette when looking into an exploded wheel.
    stations = [
        (-0.125, 0.273),
        (-0.137, 0.286),
        (-0.143, 0.312),
        (-0.142, 0.338),
        (-0.137, 0.358),
        (-0.127, 0.374),
        (-0.118, 0.38),
        (-0.10, 0.383),
    ]
    lathe(RIM, 'Tyre', ZERO, Z, stations, 80)
    lathe(RIM, 'Tyre', ZERO, Z, [(-d, r) for d, r in reversed(stations)], 80)
    top = [(-0.10, 0.383)]
    for z in [-0.078, -0.027, 0.027, 0.078]:
        top.extend([(z - 0.0075, HUB), (z - 0.0058, HUB - 0.008), (z + 0.0058, HUB - 0.008), (z + 0.0075, HUB)])
    lathe(RIM, 'Tread', ZERO, Z, top + [(0.10, 0.383)], 80)
    for z, r, s in [(0.142, 0.307, 0.0016), (0.14, 0.347, 0.0014)]:
        tube(RIM, 'Tyre', [V((c * r, b * r, z)) for c, b in circle(80)], s, 4, True)


def wheel():
    tyre()
    lathe(
        RIM,
        'Rim',
        ZERO,
        Z,
        [
            (-0.137, 0.266),
            (-0.134, 0.273),
            (-0.126, 0.277),
            (-0.09, 0.268),
            (0.105, 0.268),
            (0.121, 0.276),
            (0.132, 0.276),
            (0.136, 0.272),
            (0.136, 0.266),
            (0.128, 0.26),
            (0.104, 0.257),
            (0.092, 0.247),
            (-0.07, 0.247),
            (-0.099, 0.257),
            (-0.127, 0.257),
            (-0.136, 0.261),
        ],
        72,
        True,
    )
    lathe(RIM, 'Machined', ZERO, Z, [(0.135, 0.273), (0.1375, 0.271), (0.1375, 0.265), (0.134, 0.264)], 88)
    lathe(
        RIM,
        'Rim',
        ZERO,
        Z,
        [
            (-0.012, 0.064),
            (0.033, 0.087),
            (0.062, 0.088),
            (0.077, 0.083),
            (0.084, 0.066),
            (0.085, 0.046),
            (0.08, 0.036),
            (0.032, 0.020),
            (-0.012, 0.02),
        ],
        32,
        True,
    )
    lathe(RIM, 'Machined', ZERO, Z, [(0.079, 0.037), (0.086, 0.036), (0.087, 0.033), (0.086, 0.031)], 32)
    rod(RIM, 'Graphite', Z * 0.079, Z * 0.086, 0.032, 32, 0.003)
    rod(RIM, 'Rim', Z * 0.086, Z * 0.0867, 0.024, 28)
    for i in range(5):
        a = i * TAU / 5 + 0.25
        # A pair of curved, forged ribs opens out from either side of each
        # fastener. The machined lands are on the spoke, not across the void.
        for sign in [-1, 1]:
            tang = radial(a + pi / 2) * sign
            ax = radial(a)
            profiles = [
                (0.061, 0.016, 0.083, 0.032),
                (0.078, 0.019, 0.089, 0.031),
                (0.104, 0.022, 0.105, 0.024),
                (0.14, 0.032, 0.126, 0.021),
                (0.187, 0.055, 0.136, 0.021),
                (0.216, 0.075, 0.137, 0.023),
                (0.239, 0.093, 0.133, 0.027),
                (0.252, 0.104, 0.128, 0.031),
            ]
            rows = []
            for r, c, h, w in profiles:
                w *= 1.21
                centre = ax * r + tang * c
                rows.append(
                    [
                        centre + tang * (w * u) + Z * (h - v)
                        for u, v in [
                            (-0.70, 0.048),
                            (-0.66, 0.019),
                            (-0.45, 0.004),
                            (-0.36, 0),
                            (0.32, 0),
                            (0.49, 0.003),
                            (0.61, 0.015),
                            (0.66, 0.039),
                            (0.56, 0.048),
                            (-0.52, 0.052),
                        ]
                    ]
                )
            loft(RIM, 'Rim', rows, True, reverse=sign < 0, caps=True)
            rows = [
                [ax * r + tang * (c + w * u) + Z * (h + 0.0004) for u in [-0.40, 0.38]] for r, c, h, w in profiles[1:-1]
            ]
            loft(RIM, 'Machined', rows, reverse=sign > 0)
        stud = radial(a + pi / 5) * 0.055
        lathe(RIM, 'Rubber', stud, Z, [(0.079, 0.016), (0.087, 0.0155), (0.088, 0.014), (0.085, 0.011)], 14)
        rod(RIM, 'Machined', stud + Z * 0.078, stud + Z * 0.091, 0.0105, 6, 0.0013)
    stem = radial(-1.03)
    rod(RIM, 'Rubber', stem * 0.258 + Z * 0.099, stem * 0.236 + Z * 0.11, 0.004, 8)
    rod(RIM, 'Rim', stem * 0.242 + Z * 0.107, stem * 0.234 + Z * 0.111, 0.005, 8)


def brakes(front):
    """Parked version of brake-render-geometry.ts, in the wheel frame.

    The front faces are separated by radial vents. The thinner rear
    friction ring is solid. Only the inboard side has a hydraulic piston.
    """
    part = BRAKE + ('Front' if front else 'Rear')
    r, thickness, piston = (0.160, 0.028, 0.057) if front else (0.15, 0.012, 0.038)
    o = -Z * 0.031
    h = thickness / 2
    lathe(
        part,
        'Iron',
        ZERO,
        Z,
        [
            (-0.055, 0.079),
            (-0.051, 0.083),
            (-0.017, 0.083),
            (-0.012, 0.079),
            (-0.012, 0.029),
            (-0.014, 0.027),
            (-0.055, 0.027),
        ],
        40,
        True,
    )

    def face(a, b):
        lathe(
            part,
            'Rotor',
            o,
            Z,
            [(a, 0.078), (a, r - 0.001), (a + 0.001, r), (b - 0.001, r), (b, r - 0.001), (b, 0.078)],
            72,
            True,
        )

    if front:
        face(-h, -h + 0.006)
        face(h - 0.006, h)
        for i in range(36):
            a = TAU * i / 36
            u, v = radial(a), radial(a + pi / 2)
            rows = [
                [
                    o + u * radius + v * side + Z * depth
                    for side, depth in [(-0.0015, -0.008), (0.0015, -0.008), (0.0015, 0.008), (-0.0015, 0.008)]
                ]
                for radius in [0.082, r - 0.001]
            ]
            loft(part, 'Iron', rows, True, caps=True)
    else:
        face(-h, h)
    # The five wheel studs line up with the drilled hub in the split rim.
    for i in range(5):
        p = radial(TAU * i / 5 + 0.25 + pi / 5) * 0.055
        rod(part, 'Machined', p - Z * 0.016, p + Z * 0.018, 0.007, 10, 0.0013)
    lathe(part, 'Machined', ZERO, Z, [(-0.015, 0.037), (-0.011, 0.036), (-0.01, 0.029), (-0.017, 0.027)], 24, True)

    half = pi * 34 / 180
    outer = h + 0.0001 + 0.010
    back = -outer - 0.048

    def arc(mat, angle, span, lo, hi, a, b, count):
        # Rounded circumferential extrusion for the floating C casting.
        rows = []
        for t in seq(angle - span, angle + span, count):
            v = radial(pi + t)
            rows.append(
                [
                    o + v * ((lo + hi) * 0.5 + x) + Z * ((a + b) * 0.5 + y)
                    for x, y in round_rect(hi - lo, b - a, 0.002, 1)
                ]
            )
        loft(part, mat, rows, True, caps=True)

    arc('Caliper', 0, half, r + 0.004, r + 0.023, back, outer + 0.004, 13)
    arc('Caliper', 0, half, r * 0.56, r + 0.017, back - 0.007, back + 0.005, 12)
    for sign in [-1, 1]:
        pad = (h + 0.0001, outer) if sign > 0 else (-outer, -h - 0.0001)
        arc('Graphite', 0, 0.36, 0.105, r - 0.006, *pad, 8)
        angle = half * sign * 0.57
        arc('Caliper', angle, half * 0.255, r * 0.625, r + 0.018, outer, outer + 0.014, 6)
        arc('Caliper', angle, half * 0.122, r * 0.708, r + 0.013, outer + 0.011, outer + 0.018, 4)
        p = o - X * (r + 0.0134) + Y * (0.045 * sign)
        rod(part, 'Iron', p + Z * (back - 0.009), p + Z * (back + 0.021), 0.0136, 10, 0.002)
        rod(part, 'Machined', p + Z * (back - 0.013), p + Z * (back + 0.026), 0.007, 6)
        rod(part, 'Iron', p + Z * (back + 0.021), p + Z * outer, 0.0045, 8)
    # Single cylinder cast into the inboard saddle. The outboard side
    # carries the two reaction fingers and a steel anti-rattle spring.
    p = o - X * 0.126
    rod(part, 'Caliper', p + Z * (back - 0.011), p - Z * outer, piston * 0.5 + 0.007, 18, 0.002)
    rod(part, 'Machined', p - Z * (outer + 0.005), p - Z * outer, piston * 0.5, 18)
    rod(part, 'Iron', p + Z * (back - 0.021), p + Z * (back - 0.009), 0.007, 6)
    line = [
        o + V((-x, y, outer + z))
        for x, y, z in [
            (r + 0.011, -0.066, 0.003),
            (r + 0.012, -0.061, 0.019),
            (r - 0.015, -0.048, 0.021),
            (r - 0.017, -0.029, 0.021),
            (r + 0.003, -0.017, 0.016),
            (r + 0.003, 0.017, 0.016),
            (r - 0.017, 0.029, 0.021),
            (r - 0.015, 0.048, 0.021),
            (r + 0.012, 0.061, 0.019),
            (r + 0.011, 0.066, 0.003),
        ]
    ]
    tube(part, 'Machined', line, 0.0028, 6)


def running_gear():
    from surface import instances

    wheel()
    brakes(True)
    brakes(False)
    for name in [RIM, BRAKE + 'Front', BRAKE + 'Rear']:
        instances[name] = [
            (name + (end if name == RIM else '') + letter, (x, HUB, track * 0.5 * sign), sign)
            for x, track, end in [(AXLE, TRACK[0], 'Front'), (-AXLE, TRACK[1], 'Rear')]
            for sign, letter in [(1, 'R'), (-1, 'L')]
            if name == RIM or name.endswith(end)
        ]
