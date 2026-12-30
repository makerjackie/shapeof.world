"""Rolled wheel openings, four returned doors, flush pulls and charging point."""

from math import pi, cos, sin
from surface import (
    V,
    X,
    Y,
    Z,
    mix,
    smooth,
    seq,
    chain,
    trimmed,
    patch,
    loft,
    ccw,
    circle,
    offset,
    round_rect,
    beam,
    tube,
    lathe,
    rod,
    shut_lines,
)
from sedan_sections import (
    FRONT,
    REAR,
    AXLE,
    HUB,
    ARCH,
    OPEN,
    SILL,
    GAP,
    PORT,
    side,
    side_normal,
    belt,
    skin,
    EDGE,
    panel_normal,
)


def back(p):
    return V((p.x, p.y, -p.z))


def hem(part, line, inward, closed=False):
    """Return the pressed edge onto an actual dark backing inside the aperture."""
    shut_lines.append(line)
    loft(part, 'Jamb', [[p + inward * h for p in line] for h in (0, 0.002, 0.013)], loop=closed)
    under = [p + inward * 0.006 for p in line]
    tube(part, 'Seal', under[::2] + ([] if closed or len(under) % 2 else under[-1:]), 0.0034, 4, closed)


def arch_loop(d, r):
    x = d * AXLE
    return (
        [(x - r, y) for y in seq(SILL, HUB, 11)[:-1]]
        + [(x + r * sin(a), HUB + r * cos(a)) for a in seq(-pi / 2, pi / 2, 56)]
        + [(x + r, y) for y in seq(HUB, SILL, 11)[1:]]
    )


def openings():
    for d in (-1, 1):

        def lip(r, h):
            line = []
            for x, y in arch_loop(d, r):
                p = side(x, y)
                # Roll the return inwards within the specified overall
                # width rather than adding a ridge outside the fender.
                p.z += h if h < 0 else h * smooth(SILL, SILL + 0.046, y) * smooth(0.960, 0.94, p.z)
                line.append(p)
            return line

        rows = [
            lip(r, h)
            for r, h in [
                (ARCH, 0),
                (0.405, 0.0006),
                (0.399, 0.0026),
                (0.394, 0.0036),
                (0.39, 0.0022),
                (OPEN, -0.0004),
                (OPEN, -0.008),
                (OPEN, -0.022),
            ]
        ]
        normals = []
        for i, row in enumerate(rows[:6]):
            for j, p in enumerate(row):
                if i == 0:
                    normals.append(side_normal(p.x, p.y))
                else:
                    tangent = row[min(j + 1, len(row) - 1)] - row[max(j - 1, 0)]
                    normals.append((rows[i + 1][j] - rows[i - 1][j]).cross(tangent).normalized())
        loft('Body', 'Paint', rows[:6], reverse=True, normals=normals)
        loft('Body', 'Jamb', rows[5:], reverse=True)
        shell = [lip(OPEN, k) for k in (-0.0217, -0.072, -0.218, -0.256)]
        loft('Body', 'Liner', shell)
        hub = V((d * AXLE, SILL, 0.633))
        edge = shell[-1]
        loft(
            'Body',
            'Liner',
            [edge, [p.lerp(hub, 0.35) for p in edge], [V((mix(p.x, hub.x, 0.35), SILL, 0.612)) for p in edge]],
        )
        beam('Body', 'Liner', [V((p.x, p.y, 0.644)) for p in edge[::3]], (0.024, 0.014), 0.004, Z, 1)

    for a, b in [(FRONT, -AXLE - OPEN), (-AXLE + OPEN, AXLE - OPEN), (AXLE + OPEN, REAR)]:
        points = [side(x, SILL) for x in seq(a, b, 40 if a < 0 < b else 9)]
        rocker = [
            (0, 0),
            (0.001, -0.003),
            (-0.004, -0.008),
            (-0.009, -0.023),
            (-0.013, -0.028),
            (-0.026, -0.033),
            (-0.072, -0.033),
            (-0.074, 0),
        ]
        loft('Body', 'Carbon', [[p + Z * z + Y * y for p in points] for z, y in rocker], wrap=True)
        if a < 0 < b:
            beam('Body', 'Trim', [p - Z * 0.003 - Y * 0.008 for p in points], (0.006, 0.006), 0.002, n=2)


TOP = (-1.018, 0.111, 1.334)


def door_loop(rear):
    a, b = TOP[1:] if rear else TOP[:2]
    heel = 0.247
    A, B = V((a, belt(a) - 0.00015)), V((b, belt(b) - 0.00015))
    if rear:
        outline = chain(
            A,
            ((0.107, 0.671), (0.08, 0.448), (0.096, 0.304), 20),
            ((0.095, 0.253), (0.098, heel), (0.137, heel), 9),
            ((0.407, heel), (0.765, heel), (0.955, heel), 24),
            ((1.006, heel), (1.02, 0.257), (1.021, 0.313), 9),
            ((1.024, 0.538), (1.082, 0.672), (1.258, 0.76), 24),
            ((1.325, 0.794), (1.334, 0.835), B, 11),
        )
    else:
        outline = chain(
            A,
            ((-1.041, 0.64), (-1.036, 0.466), (-1.012, 0.343), 20),
            ((-1.001, 0.278), (-0.961, heel), (-0.906, heel), 11),
            ((-0.583, heel), (-0.298, heel), (0.029, heel), 32),
            ((0.087, heel), (0.092, 0.248), (0.096, 0.304), 9),
            ((0.08, 0.448), (0.107, 0.671), B, 20),
        )
    return outline


def cap_line(outline):
    return [(x, belt(x) - 0.00015) for x in seq(outline[-1].x, outline[0].x, 37)[1:-1]]


def handle(part, x, y):
    ring = ccw([p + V((x, y)) for p in round_rect(0.178, 0.032, 0.0154, 7)])
    rows = [
        [side(*p) + Z * r for p in offset(ring, a)]
        for a, r in [(0, 0), (-0.002, -0.0007), (-0.0035, -0.003), (-0.0045, -0.008)]
    ]
    loft(part, 'Paint', rows, True)
    loft(part, 'Cavity', [rows[-1], [side(x, y) - Z * 0.016 for p in ring]], True)
    rows = [
        [side(*p) + Z * r for p in offset(ring, a)]
        for a, r in [(-0.006, -0.006), (-0.006, 0.0005), (-0.007, 0.0018), (-0.008, 0.0025)]
    ]
    loft(part, 'Trim', rows, True)
    trimmed(
        part,
        'Machined',
        lambda x, y: side(x, y) + Z * 0.0025,
        offset(ring, -0.008),
        samples=[(x + u, y + v) for u in seq(-0.072, 0.072, 9) for v in (-0.004, 0.004)],
        shading=side_normal,
    )
    return ring


def socket_rim():
    return ccw([V(PORT) + V((a * 0.077, b * 0.059)) for a, b in circle(56)])


def flank():
    # All the panel boundaries, including the two edges of the B-post,
    # cut the very same smooth side. A 0.15 mm bridge at the swage line
    # keeps the lower door loops closed in the triangulator.
    border = []
    for rear in (False, True):
        route = door_loop(rear)

        def rail(pinch):
            a = offset(ccw(route + cap_line(route)), pinch)[: len(route)]
            for p in (a[0], a[-1]):
                p.y = belt(p.x) - 0.00015
            return a

        # Each panel supplies half the clearance to the next one.
        edge = rail(-GAP * 0.5)
        void = rail(GAP * 0.5)
        edge[0].x, edge[-1].x = route[0].x + 0.002, route[-1].x - 0.002
        for p in (edge[0], edge[-1]):
            p.y = belt(p.x) - 0.00015
        # Follow both radii into the small painted gusset below the
        # B-post. Stop where the two 2 mm offsets meet, before they cross.
        frame = void[23:] if rear else void[:-23]
        if rear:
            frame[-1].x = route[-1].x + 0.002
        else:
            frame[0].x = route[0].x - 0.002
        border.extend(frame)
        panel = ccw([*edge, *cap_line(edge)])
        pull_x = 1.082 if rear else -0.066
        aperture = handle('Body', pull_x, 0.763 + 0.031 * pull_x)
        samples = [(x, y) for x in seq(route[0].x, route[-1].x, 32) for y in seq(0.249, 0.931, 27)]
        trimmed('Body', 'Paint', side, panel, [aperture], samples, shading=side_normal)
        hem('Body', [side(*p) for p in edge], -Z)
        # Close the narrow crescent where the two door radii turn apart.
        if not rear:
            trimmed(
                'Body',
                'Jamb',
                lambda x, y: side(x, y) - Z * 0.009,
                [(0, 0.224), (0.21, 0.224), (0.225, 0.354), (0, 0.354)],
            )
    hem('Body', [side(*p) for p in border], -Z)
    loops = [ccw([*border, *cap_line(border)])]
    # A single B post reveal is shared between the two doors.
    outline = (
        [(x, SILL) for x in seq(FRONT, -AXLE - ARCH, 7)[:-1]]
        + arch_loop(-1, ARCH)
        + [(x, SILL) for x in seq(-AXLE + ARCH, AXLE - ARCH, 38)[1:-1]]
        + arch_loop(1, ARCH)
        + [(x, SILL) for x in seq(AXLE + ARCH, REAR, 7)[1:]]
        + [(REAR, y) for y in seq(SILL, belt(REAR), 27)[1:-1]]
        + [(x, belt(x)) for x in seq(REAR, FRONT, 159)]
        + [(FRONT, y) for y in seq(belt(FRONT), SILL, 27)[1:-1]]
    )
    samples = [
        (x, mix(SILL, belt(x), v))
        for x in seq(FRONT, REAR, 146)[1:-1]
        for v in seq(0, 1, 29)[1:-1]
        if abs(x) > 0.977 or v < 0.092
    ]
    samples.extend((x, belt(x) - 0.0027) for x in seq(FRONT, REAR, 135)[1:-1])
    for d in (-1, 1):
        axis = V((1, 1, d))
        trimmed(
            'Flanks',
            'Paint',
            lambda x, y: side(x, y) * axis,
            outline,
            [*loops, *([socket_rim()] if d == 1 else [])],
            samples,
            d < 0,
            lambda x, y: side_normal(x, y) * axis,
        )
    for x in TOP:

        def edge(t, v):
            return skin(x + v, t)

        strips = [[edge(t, v) for t in seq(EDGE, 1, 16)] for v in (-0.002, 0.002)]
        # The shoulder strip is cut by shoulder_blanks below.
        for line in strips:
            normals = [panel_normal(x, t) for t in seq(EDGE, 1, 16)]
            shut_lines.append(line)
            loft('Body', 'Jamb', [line, [p - n * 0.008 for p, n in zip(line, normals)]])
            tube('Body', 'Seal', [p - n * 0.006 for p, n in zip(line, normals)], 0.0028, 5)


def shoulder_blanks():
    from sedan_sections import COWL, LID

    for a, b in zip((COWL, *[x + 0.002 for x in TOP]), (*[x - 0.002 for x in TOP], LID)):
        patch('Body', 'Paint', skin, seq(a, b, max(5, round(39 * (b - a)))), seq(EDGE, 1, 14), True, panel_normal)


def charge_port():
    x, y = PORT
    ring = socket_rim()

    def rim(change, z):
        return [side(*p) + Z * z for p in offset(ring, change)]

    # Two sides of the aperture, an inner stamping with a turned lip,
    # a separate lid and insulated terminals aligned with the existing gun.
    loft('BodySocket', 'Jamb', [rim(0, 0), rim(-0.001, -0.002), rim(-0.001, -0.041)], True)
    loft('BodySocket', 'Cavity', [rim(-0.001, -0.041), [V((x, y, 0.88)) for p in ring]], True)
    hem('BodySocket', rim(0, 0), -Z, True)
    lid = offset(ring, -0.004)
    inset = rim(-0.004, 0)
    trimmed(
        'Flap',
        'Paint',
        side,
        lid,
        samples=[(x + a, y + b) for a in seq(-0.065, 0.065, 9) for b in seq(-0.051, 0.051, 8)],
        shading=side_normal,
    )
    loft('Flap', 'Carbon', [inset, rim(-0.005, -0.004), rim(-0.008, -0.008), [V((x, y, 0.913)) for p in ring]], True)
    rod('Flap', 'Seal', (x - 0.074, y, 0.914), (x - 0.05, y, 0.918), 0.006)
    a = V((x, y, 0.95))
    lathe(
        'Socket',
        'Rubber',
        a,
        Z,
        [(-0.071, 0.053), (-0.009, 0.059), (-0.005, 0.058), (-0.003, 0.053), (-0.005, 0.049), (-0.017, 0.047)],
        48,
        caps=True,
    )
    lathe('Socket', 'Trim', a, Z, [(-0.006, 0.052), (-0.002, 0.051), (-0.003, 0.05)], 48)
    lathe('Socket', 'Signal', a, Z, [(-0.003, 0.056), (-0.002, 0.055), (-0.002, 0.053)], 48)
    for dx, dy, r in [
        (0, 0.033, 0.006),
        (-0.021, 0.016, 0.009),
        (0.021, 0.016, 0.009),
        (-0.017, -0.017, 0.013),
        (0.017, -0.017, 0.013),
    ]:
        p = a + X * dx + Y * dy
        lathe(
            'Socket',
            'Aluminium',
            p,
            Z,
            [(-0.018, r), (-0.007, r), (-0.006, r - 0.001), (-0.006, r - 0.003), (-0.014, r - 0.003)],
            16,
        )
        rod('Socket', 'Cavity', p - Z * 0.016, p - Z * 0.012, r - 0.003, 16)
