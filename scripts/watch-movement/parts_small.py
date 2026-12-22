"""Small standard parts: gears, screws, jewels, arbors."""
import math
from solid import *

def gear_outline(z, m, pinion=False):
    """Watch-style teeth: straight radial flanks, pointed-arch tips. Thin enough to run free in the mating gap."""
    r = z * m / 2; half = (math.pi / z) * (.33 if pinion else .46)
    root = r - m * (1.75 if pinion else 1.45); add = m * (.62 if pinion else 1.18); pts = []
    for i in range(z):
        a = 2 * math.pi * i / z
        def P(rr, da): pts.append((rr * math.cos(a + da), rr * math.sin(a + da)))
        foot = half * r / max(root, 1e-6) * (.8 if pinion else .96)
        gap = math.pi / z
        if not pinion: P(root - m * .12, -gap)
        P(root, -min(foot, gap * .8)); P(r, -half)
        steps = 4
        for k in range(1, steps * 2):
            t = k / steps - 1; P(r + add * (1 - abs(t) ** 1.9), half * t)
        P(r, half); P(root, min(foot, gap * .8))
    return Polygon(pts).buffer(0)

def crossings(r_in, r_out, arms, width, corner, start=0):
    g = ring_poly(0, 0, r_in, r_out)
    for i in range(arms):
        a = start + 2 * math.pi * i / arms
        g = g.difference(LineString([(0, 0), (r_out * 1.2 * math.cos(a), r_out * 1.2 * math.sin(a))]).buffer(width / 2, cap_style='flat'))
    return g.buffer(-corner, quad_segs=10).buffer(corner, quad_segs=10)

def train_wheel(mesh, z, m, z0, z1, arms=5, mat='brass', edge='brassPolish', hub=.62, phase=0):
    r = z * m / 2; body = gear_outline(z, m)
    holes = crossings(hub + .28, r - m * 1.6 - .5, arms, .34, .16, phase) if arms else Polygon()
    mesh.prism(body.difference(holes).difference(circle(0, 0, .12)), z0, z1, mat, edge, edge, b=.028, under=.02)
    mesh.lathe([(hub, z1), (hub, z1 + .05), (hub - .04, z1 + .09), (.2, z1 + .09)], edge, 48)
    return mesh

def pinion(mesh, z, m, z0, z1, phase=0):
    g = affinity.rotate(gear_outline(z, m, True), phase, origin=(0, 0), use_radians=True)
    return mesh.prism(g, z0, z1, 'steelPolish', 'steelPolish', b=min(.03, m * .3), under=min(.03, m * .3))

def arbor(mesh, z0, z1, r=.13, pivot=.06, end=.22):
    return mesh.lathe([(0, z0 - end), (pivot * .7, z0 - end), (pivot, z0 - end + .03), (pivot, z0), (r * .8, z0), (r, z0 + .03), (r, z1 - .03), (r * .8, z1), (pivot, z1), (pivot, z1 + end - .03), (pivot * .7, z1 + end), (0, z1 + end)], 'steelPolish', 24)

def jewel(mesh, x, y, z, r=.42, chaton=.2, hole=.075):
    """Ruby with an oil cup, pressed into a polished gold chaton; its rim stands a hair above the surface at z."""
    R = r + chaton
    if chaton:
        mesh.lathe([(R, z - .03), (R, z + .015), (R - .035, z + .05), (r + .05, z + .05), (r, z + .02), (r, z - .2)], 'gold', 56, (x, y))
    mesh.lathe([(r, z - .16), (r, z - .02), (r * .93, z + .012), (r * .62, z + .012), (r * .5, z - .012), (r * .36, z - .06), (hole * 1.6, z - .1), (hole, z - .11), (hole, z - .3)], 'ruby', 48, (x, y), 50)
    return mesh

def screw(mesh, x, y, z, r=.5, turn=0, h=.2, mat='blue', washer=True):
    """Flat blued head with a mirror chamfer and a clean slot, sitting in a polished sink."""
    head = circle(0, 0, r, 56); slot = box(-r * 1.2, -r * .13, r * 1.2, r * .13); s = Mesh()
    s.prism(head.difference(slot), z, z + h, mat, mat, mat + 'Edge', b=r * .13, drop=r * .1)
    s.cap(slot.intersection(head), z + h * .28, mat + 'Dark')
    mesh.merge(affine(s, turn), (x, y, 0)); return mesh

def affine(mesh, turn): return Mesh().merge(mesh, turn=turn)

def sink(mesh, x, y, z, r, depth, mat='bevel', floor='bevel'):
    """Polished countersink wall seen around a screw or jewel."""
    mesh.lathe([(r - depth * .35, z - depth), (r, z)][::-1], mat, 56, (x, y))
    mesh.cap(circle(x, y, r - depth * .35, 56), z - depth, floor)
    return mesh
