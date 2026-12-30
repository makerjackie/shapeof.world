"""Staggered four-place cabin, side trim, inner door skins and instrument hood."""

from math import cos, sin, pi
from surface import V, X, Y, Z, mix, seq, patch, loft, mesh, beam, tube, rod, box, lathe, round_rect, subd
from body import DOOR_ROWS, side_door, rocker, flank, hip, upper, canopy, CUT, shoulder_rows

PART = 'Cabin'


def seat(x, z, y, scale):
    # Upholstery is lofted around a shaped bolster. The head restraint,
    # inset and twin welts share the rake of the back, not the floor.
    def at(a, b, c):
        return V((x + a * scale, y + b * scale, z + c * scale))

    for sign in [-1, 1]:
        beam(
            'Seats', 'Iron', [at(-0.186, -0.076, 0.159 * sign), at(0.21, -0.076, 0.159 * sign)], (0.034, 0.032), 0.005, n=1
        )
    rows = [
        [at(a + p.x, b, p.y) for p in round_rect(l, w, 0.084, 2)]
        for a, b, w, l in [
            (0.016, -0.067, 0.329, 0.39),
            (0.01, -0.044, 0.453, 0.451),
            (0.022, 0.003, 0.47, 0.483),
            (0.026, 0.075, 0.48, 0.493),
            (0.019, 0.107, 0.395, 0.447),
        ]
    ]
    subd('Seats', 'Leather', rows, 1)
    rows = [
        [at(a, b + p.x, p.y) for p in round_rect(d, w, 0.027, 1)]
        for a, b, w, d in [
            (-0.168, 0.077, 0.308, 0.043),
            (-0.088, 0.094, 0.32, 0.047),
            (0.146, 0.114, 0.324, 0.043),
            (0.213, 0.107, 0.321, 0.067),
            (0.239, 0.089, 0.303, 0.022),
        ]
    ]
    subd('Seats', 'Hide', rows, 1)
    profiles = [
        (0.028, -0.153, 0.371, 0.102),
        (0.071, -0.163, 0.428, 0.136),
        (0.193, -0.188, 0.446, 0.155),
        (0.32, -0.221, 0.475, 0.131),
        (0.449, -0.242, 0.508, 0.122),
        (0.532, -0.262, 0.47, 0.123),
        (0.604, -0.28, 0.312, 0.106),
        (0.65, -0.296, 0.243, 0.094),
    ]
    rows = [[at(a + p.y, b, p.x) for p in round_rect(w, d, 0.051, 1)] for b, a, w, d in profiles]
    subd('Seats', 'Leather', rows, 1)
    for side in [-1, 1]:
        rows = [
            [at(a + p.y, b, side * (q + p.x)) for p in round_rect(w, d, 0.038, 1)]
            for b, a, q, w, d in [
                (0.028, -0.104, 0.18, 0.076, 0.09),
                (0.123, -0.091, 0.182, 0.099, 0.18),
                (0.239, -0.119, 0.192, 0.098, 0.196),
                (0.333, -0.148, 0.197, 0.089, 0.177),
                (0.466, -0.179, 0.209, 0.087, 0.128),
                (0.539, -0.216, 0.188, 0.069, 0.086),
                (0.603, -0.258, 0.121, 0.044, 0.069),
            ]
        ]
        subd('Seats', 'Leather', rows, 1)
        tube(
            'Seats',
            'Piping',
            [
                at(a, b, q * side)
                for a, b, q in [
                    (-0.014, 0.111, 0.166),
                    (-0.028, 0.205, 0.172),
                    (-0.051, 0.294, 0.183),
                    (-0.076, 0.347, 0.187),
                    (-0.128, 0.465, 0.192),
                    (-0.19, 0.536, 0.165),
                ]
            ],
            0.003,
            5,
        )
    rows = [
        [at(a + p.y, b, p.x) for p in round_rect(w, 0.053, 0.024, 1)]
        for b, a, w in [
            (0.091, -0.099, 0.314),
            (0.163, -0.111, 0.329),
            (0.318, -0.149, 0.326),
            (0.435, -0.181, 0.356),
            (0.529, -0.217, 0.348),
            (0.577, -0.229, 0.264),
        ]
    ]
    subd('Seats', 'Hide', rows, 1)
    for k in range(6):
        t = k / 5
        tube(
            'Seats',
            'Leather',
            [
                at(-0.085 - 0.1 * t - 0.022 * t * t + 0.009 * c * c, 0.16 + t * 0.36 - 0.014 * c * c, 0.148 * c)
                for c in seq(-1, 1, 5)
            ],
            0.0034,
            4,
        )
    for sign in [-1, 1]:
        rod('Seats', 'Trim', at(-0.284, 0.546, 0.068 * sign), at(-0.309, 0.691, 0.068 * sign), 0.009, 8)
    rows = [
        [at(a + p.y, b, p.x) for p in round_rect(w, d, 0.05, 2)]
        for b, a, w, d in [
            (0.645, -0.293, 0.202, 0.102),
            (0.668, -0.294, 0.237, 0.117),
            (0.75, -0.314, 0.245, 0.13),
            (0.808, -0.33, 0.211, 0.115),
            (0.831, -0.337, 0.164, 0.089),
        ]
    ]
    subd('Seats', 'Leather', rows, 1)
    tube(
        'Seats',
        'Piping',
        [at(-0.26 - 0.023 * (p.y / 0.1), 0.728 + p.y, p.x) for p in round_rect(0.205, 0.15, 0.05, 3)],
        0.0028,
        5,
        True,
    )


def door_trim():
    part = 'DoorR'
    # The full return on all four sides remains visible when the door is out.
    vs = DOOR_ROWS

    def card(u, v):
        x = mix(side_door(v, False) + 0.002, side_door(v, True) - 0.002, u)
        y = mix(hip(x), rocker(x) + 0.002, v)
        p = flank(x, y)
        return V((x, y, min(p.z - 0.079, 0.844 - 0.038 * sin(v * pi))))

    patch(part, 'Panel', card, seq(0, 1, 18), vs, False)
    for side in [0, 1, 2]:

        def edge(t):
            return card(t, 1) if side == 2 else card(side, t)

        line = [edge(t) for t in (vs if side != 2 else seq(0, 1, 34))]
        rows = [
            [V((p.x, p.y, mix(p.z, flank(p.x, p.y).z - 0.025, k))) for p in line]
            for k in [0, 0.09, 0.23, 0.282, 0.476, 0.584, 1]
        ]
        axis = [X, -X, Y][side]
        for j, h in enumerate([0, 0, 0.003, 0.009, 0.009, 0.004, 0]):
            rows[j] = [v + axis * h for v in rows[j]]
        loft(part, 'Jamb', rows)
        tube(part, 'Seal', [p + Z * 0.018 for p in line], 0.007, 6)
        if side != 2:
            # Cap the curved shoulder, then roll the reveal onto the trim.
            p = line[0]
            border = [upper(p.x, t) for t in shoulder_rows()]
            rim = [p] + [row[0] for row in rows[1:]] + border[::-1]
            rim.extend([border[0] - Y * 0.022, p + Y * 0.028])
            middle = sum(rim, V((0, 0, 0))) / len(rim) + axis * 0.002
            # The triangle fan winds opposite the outside face. Match its
            # normal to that winding even on the mirrored door.
            ns = [(axis - Y * (0.17 if side else -0.04)).normalized()] * (len(rim) + 1)
            mesh(
                part,
                'Jamb',
                [middle] + rim,
                [(0, i + 1, (i + 1) % len(rim) + 1) for i in range(len(rim))],
                ns,
                side == 0,
            )
            roll = [q + (middle - q) * 0.068 for q in border]
            tube(part, 'Seal', roll, 0.004, 6)
            weather = [p + Z * 0.018, p + Z * 0.022 + Y * 0.047, p + Z * 0.052 + Y * 0.078, roll[5]]
            tube(part, 'Seal', weather, 0.006, 6)
            # Hinge pads and a pair of fasteners at the leading edge.
            if side == 1:
                for h in [0.389, 0.622]:
                    r = min(line, key=lambda v: abs(v.y - h))
                    q = r + Z * 0.081
                    box(part, 'Iron', q, (0.012, 0.081, 0.076), 0.005, 1)
                    # Both halves of a lifted hinge: a formed ear, a pin
                    # and its cap, recessed into the leading jamb.
                    foot = q + Z * 0.026
                    beam(
                        part,
                        'Iron',
                        [foot, foot + X * 0.015 - Z * 0.003, foot + X * 0.026 - Z * 0.018],
                        (0.028, 0.043),
                        0.007,
                        n=1,
                    )
                    a = foot + X * 0.026 - Z * 0.016
                    rod(part, 'Iron', a - Y * 0.026, a + Y * 0.026, 0.013, 12, 0.002)
                    rod(part, 'Bright', a - Y * 0.029, a + Y * 0.031, 0.008, 10, 0.001)
                    for k in [-1, 1]:
                        a = q + Y * (k * 0.022) - Z * 0.019
                        rod(part, 'Bright', a, a + X * 0.011, 0.006, 6)
    line = [card(u, 0) for u in seq(0, 1, 34)]
    loft(part, 'Panel', [line, [p + Y * 0.028 for p in line], [upper(p.x, CUT) - Y * 0.022 for p in line]])

    def band(v):
        return [card(u, v) - Z * 0.006 for u in seq(0.041, 0.955, 22)]

    loft(part, 'Hide', [band(t) for t in [0.102, 0.115, 0.189, 0.311, 0.38, 0.386]])
    tube(part, 'Trim', band(0.102), 0.005, 7)
    beam(
        part,
        'Leather',
        [
            (-0.73, 0.492, 0.827),
            (-0.58, 0.467, 0.794),
            (-0.062, 0.448, 0.77),
            (0.131, 0.462, 0.765),
            (0.302, 0.539, 0.789),
            (0.382, 0.578, 0.823),
        ],
        (0.115, 0.061),
        0.019,
        n=2,
    )
    beam(
        part,
        'Trim',
        [(0.12, 0.624, 0.841), (0.134, 0.616, 0.788), (0.217, 0.616, 0.78), (0.246, 0.643, 0.83)],
        (0.031, 0.018),
        0.007,
        n=2,
    )
    lathe(
        part,
        'Seal',
        (0.271, 0.376, 0.824),
        -Z,
        [(0, 0.084), (0.026, 0.086), (0.037, 0.081), (0.038, 0.071)],
        22,
        caps=True,
    )
    box(part, 'Iron', (-0.884, 0.621, 0.922), (0.047, 0.064, 0.035), 0.006, n=1)
    for y in [0.607, 0.635]:
        rod(part, 'Trim', (-0.90, y, 0.921), (-0.912, y, 0.921), 0.006, 7)
    # The transparent main pane has a belt seal at the door and a dark
    # exposed edge that remains attached to the moving glass.
    tube(part, 'Seal', [upper(x, CUT) + Y * 0.007 + Z * 0.003 for x in seq(-0.905, 0.413, 30)], 0.0075, 8)


def instrument_panel():
    # One curved instrument deck sweeps around the centre seat.
    rows = []
    for z in seq(-0.811, 0.811, 24):
        q = z * z
        rows.append(
            [
                V((0.433 - 0.108 * q + p.x, 0.681 - 0.064 * q + p.y, z))
                for p in round_rect(0.359 - 0.076 * q, 0.228 - 0.094 * q, 0.056, 3)
            ]
        )
    loft('Dashboard', 'Panel', rows, True, caps=True)
    for y, mat in [(0.708, 'Hide'), (0.664, 'Trim')]:
        beam(
            'Dashboard',
            mat,
            [(0.251 - 0.071 * z * z, y - 0.048 * z * z, z) for z in seq(-0.783, 0.783, 18)],
            (0.021, 0.033 if mat == 'Hide' else 0.011),
            0.004,
            n=1,
        )
    for side in [-1, 1]:
        for z in [0.394, 0.689]:
            origin = V((0.252 - 0.071 * z * z, 0.691 - 0.048 * z * z, z * side))
            lathe('Dashboard', 'Trim', origin, -X, [(0, 0.054), (0.012, 0.053), (0.019, 0.049), (0.017, 0.044)], 19, caps=True)
            rod('Dashboard', 'Cavity', origin - X * 0.01, origin - X * 0.019, 0.042, 18)
            for k in [-1, 0, 1]:
                tube('Dashboard', 'Panel', [origin - X * 0.022 + Z * j + Y * (k * 0.016) for j in [-0.039, 0.039]], 0.003, 5)
    rows = [
        [V((x, y + p.y, p.x)) for p in round_rect(w, h, 0.033, 2)]
        for x, y, w, h in [
            (0.147, 0.781, 0.471, 0.091),
            (0.18, 0.793, 0.482, 0.112),
            (0.318, 0.761, 0.514, 0.155),
            (0.446, 0.718, 0.483, 0.11),
        ]
    ]
    subd('Dashboard', 'Leather', rows, 1)
    for z in [-0.094, 0.094]:
        p = V((0.162, 0.788, z))
        lathe('Dashboard', 'Trim', p, -X, [(-0.004, 0.067), (0.021, 0.069), (0.023, 0.065), (0.015, 0.057)], 24)
        rod('Dashboard', 'Cavity', p - X * 0.008, p - X * 0.016, 0.061, 24)
        beam('Dashboard', 'Caliper', [p - X * 0.017, p - X * 0.017 + Y * 0.037 - Z * 0.022], (0.003, 0.006), 0.001, up=X, n=1)
        # Radial ticks and needle pivots are stationary on this display.
        for i in range(25):
            angle = -2.35 + 4.7*i/24
            q = Y*cos(angle)+Z*sin(angle)
            a = p-X*.017
            beam('Dashboard','Trim',[a + q*(.042 if i%3==0 else .048), a+q*.053],(.002,.002),.0006,n=1,up=X)
        rod('Dashboard','Trim',p-X*.016,p-X*.019,.006,12)
    # Bellows, column shroud and the two short control stalks.
    axis=V((-.966,.259,0))
    hub=V((.067,.807,0))
    lathe('Dashboard','Graphite', hub, axis, [(-.196,.055),(-.136,.066),(-.081,.047),(-.065,.043),(-.055,.04),(-.024,.04)],24)
    lathe('Dashboard','Trim', hub, axis, [(-.072,.046),(-.066,.046),(-.063,.042)],24)
    for side in [-1,1]:
        a = hub-axis*.106+Z*(side*.046)-Y*.012
        b = a + Z*(side*.149)+Y*.011
        rod('Dashboard','Iron', a,b,.007,9)
        lathe('Dashboard','Panel', b, side*Z,[(-.059,.009),(-.051,.015),(-.004,.016),(.005,.014),(.01,.008)],12,caps=True)
    # The automatic has two suspended pedals. The brake pad is 160 mm
    # wide in the finished car. Both clear the high central shaft tunnel.
    for part,z,w,h in [('BrakePedal',-.081,.1914,.068),('Accelerator',.118,.066,.099)]:
        pivot = V((.513,.608,z))
        base = V((.417,.558,z))
        rod(part,'Bright',pivot-Z*.021,pivot+Z*.021,.01,10)
        beam(part,'Iron',[pivot,pivot-X*.058-Y*.011,base],(.028,.012),.004,n=1)
        box(part, 'Bright', base, (.019,h,w), .007, 2)
        box(part, 'Rubber', base-X*.009, (.012,h*.91,w*.956), .005,2)
        for y in seq(-h*.345,h*.345,5):
            tube(part,'Panel',[base-X*.015+Y*y+Z*dz for dz in [-w*.415,w*.415]],.0019,5)
    for z in [-0.61, 0.61]:
        beam('Dashboard', 'Panel', [(0.347, 0.653, z), (0.503, 0.603, z), (0.634, 0.62, z)], (0.147, 0.103), 0.024, n=1)
    p = canopy(-0.087, 0)
    rod('Canopy', 'Graphite', p - Y * 0.082, p - Y * 0.014, 0.012, 8)
    box('Canopy', 'Panel', p - Y * 0.081, (0.041, 0.071, 0.218), 0.015, 2)
    box('Canopy', 'Mirror', p - Y * 0.081 - X * 0.021, (0.004, 0.053, 0.196), 0.002, 1)


def cabin():
    # Placement follows the four positions of the existing part list.
    seat(-0.168, 0, 0.477, 1)
    seat(-0.50, 0.517, 0.336, 0.957)
    seat(-0.50, -0.517, 0.336, 0.957)
    seat(-1.033, 0, 0.56, 0.707)
    for side in [-1, 1]:
        # The sliders sit on the tunnel or on a pair of floor crosspieces.
        for z in [0.365, 0.669]:
            beam(PART, 'Iron', [(x, 0.258, z * side) for x in [-0.723, -0.292]], (0.042, 0.034), 0.007, n=1)
            for x in [-0.682, -0.331]:
                box(PART, 'Iron', (x, 0.248, z * side), (0.068, 0.051, 0.067), 0.005, n=1)
        beam('FloorMats', 'Panel', [(x, 0.246, side * 0.496) for x in [-0.876, 0.49]], (0.58, 0.032), 0.012, n=2)
        beam(PART, 'Panel', [(x, 0.318, side * 0.801) for x in [-0.918, 0.57]], (0.099, 0.127), 0.024, n=2)
    beam(
        PART,
        'Panel',
        [(-1.184, 0.57, 0), (-0.903, 0.455, 0), (-0.307, 0.429, 0), (0.303, 0.418, 0), (0.482, 0.55, 0)],
        (0.366, 0.116),
        0.038,
        n=2,
    )
    beam(
        PART, 'Panel', [(-1.323, 0.602, -0.605), (-1.323, 0.643, 0), (-1.323, 0.602, 0.605)], (0.109, 0.326), 0.036, n=2
    )
    beam(PART, 'Leather', [(-1.37, 0.77, -0.614), (-1.401, 0.829, 0), (-1.37, 0.77, 0.614)], (0.277, 0.13), 0.037, n=2)
    # The trimmed bulkhead joins the side footwells and covers the
    # forward ends of the carpet. Keep the pedal carrier on this panel
    # so it still has a mounting point in the footwell inspection.
    for side in [-1,1]:
        rows = [[V((x,y,side*z)) for z in [.155,.45,.729,.831]]
                for x,y in [(.31,.256),(.51,.261),(.556,.332),(.567,.516),(.567,.621),(.514,.654)]]
        loft(PART,'Leather',rows)
        beam(PART,'Panel',[(.472,.264,side*.778),(.485,.471,side*.775),(.436,.589,side*.778)],(.093,.101),.014,n=2)
        for j in range(6):
            tube('FloorMats','Panel',[(.369+j*.017,.265,z*side) for z in [.283,.694]],.0028,5)
    box(PART,'Panel',(.56,.561,0),(.069,.214,.478),.025,2)
    beam(PART,'Iron',[(.538,.611,z) for z in [-.16,.17]],(.065,.04),.007,n=2)
    instrument_panel()
