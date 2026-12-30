"""Exact centre-section polygons and small test gauges for the interactive sedan.

Use the unquantised Blender meshes and the same section plane as the tour.
Only substantial closed profiles need cut faces. Do not store a second car.
"""

from math import sin, cos
from collections import defaultdict
from surface import parts, V


def contours(part, z):
    links = defaultdict(set)
    for mat, (points, faces, _) in parts[part].items():
        for f in faces:
            section = []
            for i, j in zip(f, f[1:] + f[:1]):
                a, b = points[i], points[j]
                if (a.z < z) == (b.z < z):
                    continue
                t = (z - a.z) / (b.z - a.z)
                section.append(tuple(round(a[k] + t * (b[k] - a[k]), 5) for k in (0, 1)))
            if len(section) != 2:
                continue
            a, b = section
            if a == b:
                continue
            links[a].add(b)
            links[b].add(a)
    loops = []
    while links:
        start = next(iter(links))
        route = [start]
        while route[-1] in links:
            a = route[-1]
            b = sorted(links[a])[0]
            route.append(b)
            for p, q in ((a, b), (b, a)):
                links[p].remove(q)
                if not links[p]:
                    del links[p]
            if b == start:
                break
        if route[-1] != route[0]:
            continue
        area = abs(sum(p[0] * q[1] - q[0] * p[1] for p, q in zip(route[:-1], route[1:])) * 0.5)
        if area > 0.0011:
            # A tenth of the hem thickness is below even the closest view.
            loop = route[:-1]
            while len(loop) > 3:
                for i, p in enumerate(loop):
                    a, b = V(loop[i - 1]), V(loop[(i + 1) % len(loop)])
                    if abs((V(p) - a).cross((b - a).normalized())) < 0.00055:
                        loop.pop(i)
                        break
                else:
                    break
            loops.append((area, loop))
    return sorted(loops, reverse=True)


def profiles(section):
    for part in ('Room', 'Instruments'):
        for area, loop in contours(part, section):
            left, bottom = map(min, zip(*loop))
            right, top = map(max, zip(*loop))
            # Group by the inserts crossed, leaving the substrate behind
            # each upholstery pad, vent and cross tube visible at the cut.
            finish = 'shell'
            if part == 'Room':
                if bottom > 0.43 and right < 1.11:
                    finish = 'pad'
            elif left > -0.36 and bottom > 0.55 and right > 0.015 and area > 0.02:
                finish = 'pad'
            elif left < -1.13 and right < -1.1 and area < 0.005:
                finish = 'tube'
            elif bottom > 0.665 and top > 0.79 or area < 0.035:
                finish = 'trim'
            yield [finish, [[round(x, 4), round(y, 4)] for x, y in loop]]


def vertices(name, material=None):
    # A constrained triangulation can leave unused samples in the holes.
    # Only include points that really occur in the exported index buffer.
    return [
        vs[i]
        for label, (vs, fs, _) in parts[name].items()
        if not material or material == label
        for i in sorted({i for f in fs for i in f})
    ]


def write_gauge(target, pivot):
    from json import dumps

    def xyz(p):
        return tuple(round(q, 6) for q in p)

    def extreme(points, axes):
        return sorted({xyz(max(points, key=V(a).dot)) for a in axes})

    axes = [(1, 0, 0), (-1, 0, 0), (0, 0, 1), (0, 0, -1)]
    body = extreme(vertices('Body', 'Paint'), axes) + extreme(vertices('Windows'), [(0, 1, 0)])
    gate = vertices('Gate')
    # Support directions for the open hatch in rear elevation and both
    # three-quarter views. Measure extents with the actual moving frame.
    height = V((sin(1.23), cos(1.23), 0))
    heights = [pivot[1] + height.dot(p - V(pivot)) for p in gate]
    assert min(heights) > 1.4 and max(heights) < 2.64
    lid = extreme(
        gate,
        [
            height,
            -height,
            *axes,
            *((1, b, c) for b in (-0.6, -0.25, 0, 0.25, 0.5, 0.85) for c in (-0.35, -0.12, 0, 0.12, 0.35)),
        ],
    )
    encoded = dumps({'body': body, 'lid': lid}, separators=(',', ':'))
    target.write_text(
        '// Support points from scripts/cars/sedan.py for offline projection tests.\n'
        + 'export const gauge = '
        + encoded
        + ' as const\n'
    )
