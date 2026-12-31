"""The EV's three fairing lines. X runs from the nose to the cargo sill.

Coordinates are in the existing 4.8 by 1.92 m rig. Every outer panel,
including the hatch and charging flap, is cut out of these same sheets.
Evaluate the derivatives before trimming and before float32 quantisation.
"""

from functools import lru_cache
from math import exp, pi, sin
from surface import V, mix, spline, seq

FRONT, REAR = -2.015, 2.033
COWL, HINGE, LID = -1.128, 0.952, 1.856
TRACK, AXLE, HUB, ARCH, OPEN = 0.812, 1.45, 0.36, 0.409, 0.388
GAP = 0.004
SILL = 0.191
EDGE, CUT = 0.853, 0.707
PORT = (1.82, 0.85)


def fair(a, b, x):
    t = min(1.0, max(0.0, (x - a) / (b - a)))
    return t * t * t * (10 + t * (-15 + 6 * t))


def hermite(a, b, da, db, t):
    return a + t * (da + t * (3 * (b - a) - 2 * da - db + t * (2 * (a - b) + da + db)))


def derivative(fn, x):
    return (fn(x + 0.00002) - fn(x - 0.00002)) / 0.00004


def perpendicular(fn, x, t, flip=False):
    step = 0.00002
    a, b = fn(x - step, t), fn(x + step, t)
    c, d = fn(x, t - step), fn(x, t + step)
    u = V(tuple(j - i for i, j in zip(a, b)))
    v = V(tuple(j - i for i, j in zip(c, d)))
    return (v.cross(u) if flip else u.cross(v)).normalized()


def flare(x):
    return max(0.0, (-x - 1.346) / (-FRONT - 1.346)) ** 3, max(0.0, (x - 1.453) / (REAR - 1.453)) ** 3


@lru_cache(maxsize=8192)
def belt(x):
    f, r = flare(x)
    return (
        0.816
        + 0.034 * x
        + 0.065 * exp(-(((x + 1.414) / 0.683) ** 2))
        + 0.055 * exp(-(((x - 1.486) / 0.763) ** 2))
        - 0.029 * f
        - 0.018 * r
    )


@lru_cache(maxsize=8192)
def width(x):
    f, r = flare(x)
    return (
        0.9119
        + 0.0334 * exp(-(((x + 1.463) / 0.791) ** 2))
        + 0.0345 * exp(-(((x - 1.465) / 0.753) ** 2))
        - 0.029 * f
        - 0.023 * r
    )


TILT = 0.15


def land(x, y):
    d = belt(x) - y
    # A rolled shoulder, a low scallop between the wheel openings and a
    # gently accelerated turn under the sill. The rear quarter is fuller.
    k = 0.389 + 0.107 * exp(-(((x + 0.09) / 1.011) ** 2))
    # Keep the vertical curvature of the recess (2A/r²) below 2k.
    # Inverting it draws a second horizon near the rear door heel.
    low = 0.0077 * exp(-(((y - 0.283 - 0.031 * x) / 0.154) ** 2)) * exp(-((x / 1.113) ** 4))
    return width(x) + d * (TILT - k * d) - low


def side(x, y):
    return V((x, y, land(x, y)))


def side_normal(x, y):
    return V((-derivative(lambda u: land(u, y), x), -derivative(lambda v: land(x, v), y), 1.0)).normalized()


def turn(x):
    return -0.30823 * fair(-1.165, FRONT, x) + 0.2723 * fair(1.137, REAR, x)


@lru_cache(maxsize=8192)
def span(x):
    return width(x) + 0.074 - 0.051 * fair(-1.426, FRONT, x) - 0.043 * fair(1.432, REAR, x)


def wrap(x, t):
    bow = -0.131 * exp(-(((x - COWL) / 0.408) ** 2)) + 0.057 * exp(-(((x - LID) / 0.252) ** 2))
    return x + turn(x) * (1 - t**4) + bow * max(0.0, 1 - (t / CUT) ** 2) ** 3


def deck(x):
    if x <= -0.65:
        d = x + 1.265
        return 0.952 + 0.094 * d - 0.049 * d * d - 0.044 * max(-d - 0.35, 0) ** 3
    if x >= 1.46:
        d = x - 2.0
        return 1.035 - 0.107 * d - 0.097 * d * d
    return hermite(deck(-0.65), deck(1.46), 2.11 * 0.03373, 2.11 * -0.00224, (x + 0.65) / 2.11)


def shoulder(x):
    # The rear deck turns into a short upturned trailing edge.
    return belt(x) + 0.093 + 0.022 * exp(-(((x + 0.321) / 0.862) ** 2)) + 0.018 * exp(-(((x - 1.802) / 0.387) ** 2))


def deck_y(x, t):
    q = t / CUT
    gain = 0.012 + 0.129 * (shoulder(x) - deck(wrap(x, CUT)))
    return deck(wrap(x, t)) - 0.023 * q * q + gain * q**6


def flared_panel(x, t):
    """Uncut hood, boot and upper fenders down to the swage line."""
    xx = wrap(x, t)
    a = span(x)
    if t <= CUT:
        return xx, deck_y(x, t), t * a
    h = shoulder(x)
    if t <= EDGE:
        u = (t - CUT) / (EDGE - CUT)
        tangent = derivative(lambda p: deck_y(x, p), CUT)
        return xx, hermite(deck_y(x, CUT), h, (EDGE - CUT) * tangent, 0, u), t * a
    # Impose the side derivative at the end of the transverse roll.
    span_t = 1 - EDGE
    u = (t - EDGE) / span_t
    y = belt(x)
    dy = (y - h) * 1.62
    dx = -4 * turn(x) * span_t
    dz = derivative(lambda q: land(q, y), x) * dx - TILT * dy
    return xx, hermite(h, y, 0, dy, u), hermite(a * EDGE, width(x), a * span_t, dz, u)


# A raised wing at the axle winds down to one continuous transverse
# section across the header. Match its outboard tangent to the side and
# borrow that tangent again when rolling the front bumper down.
def nose_mix(x):
    return fair(-1.248, FRONT, x)


def brow(x):
    return deck(x) - belt(x) - 0.021


BROW_POWER = 16


def brow_slope(x):
    grade = derivative(deck, x)
    return grade * (-4 * turn(x)) - 0.042 - BROW_POWER * brow(x)


def panel(x, t):
    xx, y, z = flared_panel(x, t)
    k = nose_mix(x)
    if k == 0:
        return xx, y, z
    a = span(x)
    drop = width(x) - a
    tangent = -4 * turn(x) * derivative(lambda q: land(q, belt(x)), x) - TILT * brow_slope(x)
    front_y = deck(xx) - 0.021 * t**2 - brow(x) * t**BROW_POWER
    front_z = a * t + drop * t**9 + (tangent - a - 9 * drop) * (t - 1) * t**11
    return xx, mix(y, front_y, k), mix(z, front_z, k)


def skin(x, t):
    return V(panel(x, t))


def panel_normal(x, t):
    if t >= 0.999999:
        return side_normal(x, belt(x))
    return perpendicular(panel, x, t, True)


def rolled_end(d, t, v):
    """Front valance and rear bumper. The central bumper bulge uses the
    real fore and aft overhang available in the 4.8 m envelope."""
    x = FRONT if d < 0 else REAR
    xx, h, z = panel(x, t)
    y = mix(SILL, h, v)
    push = (
        0.074 * sin(pi * v) + 0.018 * v**5 * (1 - v) * 5 + 0.016 * (1 - v) ** 7
        if d < 0
        else 0.074 * sin(pi * v)
        - 0.041 * (1 - v) ** 2
        - 0.017 * (exp(-(((v - 0.677) / 0.147) ** 2)) - v**10 * exp(-((0.323 / 0.147) ** 2)))
        + 0.036 * v**12 * (1 - v) * 12
    )
    # The end return borrows both longitudinal and vertical derivatives
    # from the untrimmed fender. The correction vanishes at the crest.
    top = belt(x)
    height = mix(SILL, top, v)
    dt = -4 * turn(x)
    dy = mix((top - shoulder(x)) * 1.62 / (1 - EDGE), brow_slope(x), nose_mix(x))
    grade = derivative(lambda u: land(u, height), x) * (dt - 5 * d * push)
    grade += derivative(lambda q: land(x, q), height) * v * dy
    start = derivative(lambda u: land(u, top), x) * dt - TILT * dy
    z += (land(x, height) - width(x)) * t * (2 - t)
    z += (t - 1) * t**7 * (grade - start)
    return xx + d * push * (1 - t**5), y, z


@lru_cache(maxsize=4096)
def chamfer(d, t):
    n = panel_normal(FRONT if d < 0 else REAR, t)
    a, b = rolled_end(d, t, 0.9997), rolled_end(d, t, 1)
    return -n.dot(V(tuple((x - y) / 0.0003 for x, y in zip(a, b)))) * n


def end_point(d, t, v):
    p = rolled_end(d, t, v)
    if v < 0.49:
        return p
    n = chamfer(d, t)
    # A rational corner patch preserves the longitudinal tangent at
    # v=1 and the flank tangent at t=1, even as both returns converge.
    # Give the corner a longer run than the central leading edge.
    strip = fair(0.564, 0.992, t)
    q = 1 - v
    # Let the front return fold back gradually across the wider radius.
    corner = 0.74 if d < 0 else 0.14
    factor = (1 - t) / (1 - t + corner * q) if t < 1.0 else 0.0
    correction = q * v ** (18.0 - 5.0 * strip) * (1.0 + q * (9.0 - 1.5 * strip)) * factor
    return tuple(a + b * correction for a, b in zip(p, n))


def end(d, t, v):
    x, y, z = end_point(d, abs(t), v)
    return V((x, y, z if t >= 0 else -z))


def end_normal(d, t, v):
    if abs(t) > 0.999999:
        x = FRONT if d < 0 else REAR
        return side_normal(x, mix(SILL, belt(x), v)) * V((1, 1, t))
    if v > 0.999999:
        return panel_normal(FRONT if d < 0 else REAR, abs(t)) * V((1, 1, 1 if t >= 0 else -1))
    p = perpendicular(lambda a, b: end_point(d, a, b), abs(t), v, d > 0)
    return p * V((1, 1, 1 if t >= 0 else -1))


# The glass roof is a continuous arc. The hood and the rear deck end
# at the first and last knots. Both are separate real closure panels.
roofline = spline(
    (COWL, panel(COWL, 0)[1], 0.873),
    (-0.812, 1.196, 0.653),
    (-0.474, 1.383, 0.453),
    (-0.179, 1.486, 0.228),
    (0.315, 1.54, 0),
    (0.713, 1.512, -0.142),
    (HINGE, 1.468, -0.232),
    (1.254, 1.376, -0.38),
    (1.577, 1.227, -0.517),
    (LID, panel(LID, 0)[1], -0.57),
)
rail_z = spline(
    (COWL, CUT * span(COWL), -0.153),
    (-0.3, 0.648, -0.033),
    (0.367, 0.643, 0.017),
    (1.17, 0.676, 0.048),
    (LID, CUT * span(LID), 0.032),
)


def roof(x, u):
    t = u * CUT
    rise = roofline(x) - panel(x, 0)[1]
    f = fair(COWL, -0.49, x) * fair(LID, 1.312, x)
    y = deck_y(x, t) + rise - (0.037 * u * u + 0.013 * u**6) * f
    xx = mix(wrap(x, t), x, 0.83 * f)
    return xx, y, u * rail_z(x)


def window(x, u):
    """Shoulder to rail, before trimming the four door openings."""
    # Dissolve into the wing profile at both ends of the daylight opening.
    f = fair(COWL, -0.828, x) * fair(LID, 1.544, x)
    xx, b, z = panel(x, EDGE)
    q, y, w = roof(x, 1.0)
    origin = panel(x, mix(EDGE, CUT, u))
    return tuple(
        mix(a, b, f)
        for a, b in zip(
            (origin[0], origin[1] + u * (y - panel(x, CUT)[1]), origin[2] + u * (w - CUT * span(x))),
            (mix(xx, q, u), mix(b, y, u) + 0.043 * u * (1 - u), mix(z, w, u * (0.702 + 0.298 * u))),
        )
    )


def roof_strip(x, t):
    return V(roof(x, t))


def side_window(x, v):
    return V(window(x, v))


def undercut():
    return seq(0, CUT, 32) + seq(CUT, EDGE, 12)[1:] + seq(EDGE, 1, 14)[1:]


def write_profile(target):
    """Store short XY polylines from the same surfaces for the interactive
    section. No second, lower resolution car is needed in the browser."""
    from json import dumps
    from sedan_cut import profiles, write_gauge

    def pair(p):
        return [round(c, 5) for c in p[:2]]

    def encode(values):
        return dumps(values, separators=(',', ':'))

    z = abs(1.24 - 1.86 * 0.683)
    sections = []
    for a, b, count in [(FRONT, COWL, 20), (COWL, -0.343, 21), (-0.343, HINGE, 21), (HINGE, LID, 20), (LID, REAR, 9)]:
        fn = roof if COWL <= a and b <= LID else panel
        sections.append(
            [
                pair(fn(x, z / fn(x, 1.0 if fn == roof else CUT)[2] * (1.0 if fn == roof else CUT)))
                for x in seq(a, b, count)
            ]
        )
    for d in (-1, 1):
        pts = []
        for v in seq(0, 1, 24)[:-1] + [0.978, 0.989, 0.996, 1]:
            t = z
            for _ in range(3):
                t *= z / end_point(d, t, v)[2]
            pts.append(pair(end_point(d, t, v)))
        sections.append(pts)
    pivot = [round(q, 6) for q in roof(HINGE, 0)]
    hinge = side(PORT[0] - 0.076, PORT[1])
    hinge.z += 0.002
    mount = [pair(roof(x, 0)) for x in seq(-0.659, -0.418, 8)]
    write_gauge(target.parent / 'tools' / 'gauge.ts', pivot)
    target.write_text(
        '// Generated from the uncut sedan surfaces by scripts/cars/sedan.py. Metres, Y up.\n'
        + 'export const gatePivot = '
        + encode(pivot)
        + ' as const\n'
        + 'export const flapPivot = '
        + encode([round(c, 6) for c in hinge])
        + ' as const\n'
        + 'export const mirrorFoot = '
        + encode(mount)
        + ' as const\n'
        + 'export const sectionProfile = [\n'
        + ''.join('\t' + encode(line) + ',\n' for line in sections)
        + '] as const\n'
        + 'export const centreCuts = [\n'
        + ''.join('\t' + encode(item) + ',\n' for item in profiles(-z))
        + '] as const\n'
    )
