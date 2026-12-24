"""Builds the whole ship and one road mark in Blender and pictures them from the side, one picture for each kind of light.
Blender -b --factory-startup -P ship.py -- <ship|mark> <folder> <pixels per metre> <samples> [look]
x is forward, y up, z toward the viewer, in metres. The ship is 100 m long; the light clock is 16 m from mirror to mirror."""
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import *
args = sys.argv[sys.argv.index('--') + 1:]; what, OUT, PPM, SPP = args[0], args[1], float(args[2]), int(args[3]); look = 'look' in args; os.makedirs(OUT, exist_ok=True)
U = 30.
WHITE = mat('white', (.62, .61, .57), .5, wear=.5, unit=U, bump=.05, scale=160); GREY = mat('grey', (.24, .26, .27), .5, wear=.6, unit=U); DARK = mat('dark', (.035, .038, .043), .5, wear=.5, unit=U)
STEEL = mat('steel', (.45, .45, .44), .34, 1, unit=U); FOIL = mat('foil', (.70, .44, .14), .34, 1, unit=U, bump=1., scale=55, grime=.2); ORANGE = mat('orange', (.80, .20, .03), .45, wear=.5, unit=U)
MIRROR = mat('mirror', (.86, .88, .90), .06, 1, grime=0, unit=U); PRINT = mat('print', (.05, .055, .06), .6, grime=0, unit=U)
ROOM = mat('room', (.5, .4, .3), .5, grime=0, glow=((1., .62, .30), 2.6)); PORT = mat('port', (.9, .8, .6), .5, grime=0, glow=((1., .70, .40), 5.)); NAVG = mat('navg', (.2, .8, .5), .4, grime=0, glow=((.15, 1., .45), 14.)); NAVR = mat('navr', (.8, .2, .1), .4, grime=0, glow=((1., .10, .04), 14.)); FIRE = mat('fire', (.4, .6, .9), .5, grime=0, glow=((.36, .62, 1.), 7.)); HEAD = mat('head', (.9, .9, .9), .3, grime=0, glow=((.85, .93, 1.), 9.))
X = (1, 0, 0)
turned = lambda name, prof, m, seg=96, **k: lathe(name, (0, 0, 0), X, prof, m, seg, **k)
def bar(a, b, r, m, seg=10):
    a, b = Vector(a), Vector(b); return lathe('bar', tuple(a), tuple((b - a).normalized()), [(0, 0), (r, 0), (r, (b - a).length), (0, (b - a).length)], m, seg)
def ball(at, r, m, name='ball'):
    return lathe(name, at, (0, 1, 0), [(r * math.sin(math.pi * i / 24), -r * math.cos(math.pi * i / 24)) for i in range(25)], m, 48, smooth=80)

if what == 'ship':
    # nose: the round window and the eight panes around it
    turned('ring', [(2.15, 49.3), (2.2, 50.0), (2.9, 50.0), (3.05, 49.8), (3.05, 49.4), (2.15, 49.3)], DARK); turned('glow', [(0, 49.25), (2.2, 49.25)], ROOM, smooth=0)
    for k in range(8):
        a0, a1 = rad(45 * k - 22.5), rad(45 * k + 22.5); r0, r1, x0, x1 = 3.0 / math.cos(rad(22.5)), 5.25 / math.cos(rad(22.5)), 49.4, 45.4; pt = lambda x, r, a: Vector((x, r * math.sin(a), r * math.cos(a)))
        A, B, C, D = pt(x0, r0, a0), pt(x0, r0, a1), pt(x1, r1, a1), pt(x1, r1, a0); mid, far = (A + B) / 2, (C + D) / 2; v = (far - mid).normalized(); u = (B - A).normalized(); n = u.cross(v); n = n if n.dot(Vector((0, mid.y, mid.z))) > 0 else -n; u = v.cross(n); mw = frame(mid, n, v); L = (far - mid).length; wa, wb = (B - A).length / 2, (C - D).length / 2
        plate('side', [(-wa, 0), (wa, 0), (wb, L), (-wb, L)], [rounded([(-wa + .32, .4), (wa - .32, .4), (wb - .42, L - .6), (-wb + .42, L - .6)], .3)] if k != 6 else [], mw, .3, WHITE, .05); bar(tuple(A), tuple(D), .16, GREY)
    turned('inside', [(0, 45.6), (4.9, 45.6), (2.6, 49.0)], ROOM, smooth=0)
    # crew cylinder
    turned('crew', [(5.0, 46.0), (5.5, 45.7), (5.5, 45.0), (5.3, 44.9), (5.3, 38.5), (5.42, 38.4), (5.42, 37.9), (5.3, 37.8), (5.3, 32.2), (5.45, 32.1), (5.45, 31.4), (4.9, 30.9), (3.3, 30.0), (3.3, 28.6)], WHITE, 128)
    for x in (43.4, 41.2, 36.4, 34.2): turned('seam', [(5.30, x - .05), (5.325, x - .05), (5.325, x + .05), (5.30, x + .05)], GREY)
    for i in range(16):
        a = 2 * math.pi * i / 16; bar((44.8, 5.32 * math.sin(a), 5.32 * math.cos(a)), (38.6, 5.32 * math.sin(a), 5.32 * math.cos(a)), .045, GREY, 6)
    for x in (43.0, 40.6, 36.0, 33.8):
        y = .75; z = math.sqrt(5.3 ** 2 - y * y); n = (0, y / 5.3, z / 5.3); lathe('port', (x, y, z), n, [(.62, -.2), (.62, .10), (.50, .16), (.44, .10), (.44, -.02)], STEEL, 40); lathe('pane', (x, y, z), n, [(.46, .02), (0, .03)], PORT, 32, smooth=0)
    plate('hatch', rounded([(-1.1, -1.5), (1.1, -1.5), (1.1, 1.5), (-1.1, 1.5)], .5), [], frame((38.2, -2.2, 4.95), (0, -.40, .92), (0, 1, 0)), .3, GREY, .06)
    tube('rail', [(44.6, 3.3, 4.45), (44.2, 3.5, 4.62), (33.2, 3.5, 4.62), (32.8, 3.3, 4.45)], .07, ORANGE, smooth=False)
    plate('band', [(-4.6, -.22), (4.6, -.22), (4.6, .22), (-4.6, .22)], [], frame((39.0, -3.95, 3.58), (0, -.74, .67), (0, 1, 0)), .06, ORANGE, .01)
    for y in (4.6, -4.6): box('thruster', (32.6, y * 1.14, 1.6), (1.6, .9, 1.2), GREY, .15); lathe('jet', (32.6, y * 1.27, 1.6), (0, 1 if y > 0 else -1, 0), [(.16, 0), (.34, .6)], DARK, 20)
    lathe('dish', (30.2, 6.6, 2.2), (.35, .75, .55), [(0, 0), (.7, .08), (1.4, .32), (1.9, .62), (1.95, .60), (1.4, .26), (0, -.08)], WHITE, 48); bar((30.2, 3.0, 1.6), (30.2, 6.6, 2.2), .12, STEEL)
    # headlamp under the nose, lamps
    lathe('head', (46.2, -5.7, 1.6), X, [(0, -1.4), (.55, -1.2), (.7, -.2), (.7, .1), (.6, .12)], GREY, 32); lathe('headlamp', (46.2, -5.7, 1.6), X, [(.62, .02), (0, .10)], HEAD, 32, smooth=0)
    ball((31.7, 5.65, 0), .16, NAVG); ball((31.7, -5.65, 0), .16, NAVR); ball((-27.2, 6.4, 0), .18, NAVG); ball((-27.2, -6.4, 0), .18, NAVR)
    # the light clock: a tall open gate with a mirror at each end
    for x in (28.3, 15.7):
        for z in (-2.2, 2.2): bar((x, -9.4, z), (x, 9.4, z), .22, GREY, 14)
        for i in range(8):
            y = -9.4 + i * 18.8 / 7; bar((x, y, -2.2), (x, y, 2.2), .10, GREY, 8)
    for y in (-1, 1):
        for z in (-2.2, 2.2): bar((28.3, y * 9.3, z), (15.7, y * 9.3, z), .22, GREY, 14)
        box('mirror-back', (22, y * 8.75, 0), (6.4, .7, 5.0), GREY, .12); box('mirror', (22, y * 8.2, 0), (5.6, .4, 4.4), MIRROR, .06)
        for x in (19.4, 24.6): bar((x, y * 9.0, 0), (x + (2.6 if x > 22 else -2.6), y * 9.3, 0), .14, STEEL, 10)
        plate('gate-plate', rounded([(-2.2, -.9), (2.2, -.9), (2.2, .9), (-2.2, .9)], .2), [], frame((22, y * 9.55, 2.5), (0, 0, 1), (0, 1, 0)), .2, WHITE, .05)
    for z in (-3.4,): bar((28.6, 0, z), (15.4, 0, z), .55, GREY, 20); bar((28.6, 3.2, z), (15.4, 3.2, z), .22, STEEL, 14); bar((28.6, -3.2, z), (15.4, -3.2, z), .22, STEEL, 14)
    # backbone with tanks
    turned('collar', [(0, 15.8), (4.2, 15.8), (4.4, 15.6), (4.4, 14.9), (4.0, 14.6), (0, 14.6)], WHITE)
    for y in (-1.7, 1.7):
        for z in (-1.7, 1.7): bar((15, y, z), (-29, y, z), .17, STEEL, 12)
    for i in range(14):
        x = 14.6 - i * 3.1
        for z in (-1.7, 1.7): bar((x, -1.7, z), (x - 3.1, 1.7, z), .09, STEEL, 8); bar((x, 1.7, z), (x - 3.1, -1.7, z), .09, STEEL, 8); bar((x, -1.7, z), (x, 1.7, z), .10, STEEL, 8)
    for x in (9.6, .6, -8.4):
        for y in (-3.9, 3.9): ball((x, y * 1.0, 1.4), 3.65, FOIL if x < 5 else WHITE, 'tank'); lathe('belt', (x, y, 1.4), X, [(3.66, -.18), (3.74, -.18), (3.74, .18), (3.66, .18)], GREY, 64)
        bar((x, -7.8, 1.4), (x, 7.8, 1.4), .16, STEEL, 10)
    # radiators
    for y in (-1, 1):
        for i in range(5):
            x = -14.4 - i * 2.9; box('fin', (x, y * 5.4, 0), (2.6, 6.6, .16), DARK, .04)
            for j in range(5): box('pipe', (x, y * (2.7 + j * 1.32), .12), (2.5, .09, .10), GREY, .02, 1)
        bar((-12.8, y * 2.0, 0), (-28, y * 2.0, 0), .20, STEEL, 12)
    # shield, reactor, nozzle
    turned('shield', [(0, -28.9), (5.6, -28.9), (6.1, -29.3), (6.1, -30.2), (5.2, -30.8), (0, -30.8)], WHITE, 96); turned('reactor', [(3.5, -30.6), (3.7, -31.2), (3.7, -36.5), (3.2, -37.4), (2.2, -38.4)], GREY, 96)
    for x in (-32.2, -33.6, -35.0): turned('coil', [(3.7, x - .3), (4.05, x - .25), (4.05, x + .25), (3.7, x + .3)], ORANGE if x == -33.6 else STEEL, 96)
    turned('bell', [(2.0, -38.2), (2.3, -39.2), (3.6, -42.4), (4.9, -45.8), (6.0, -49.8), (6.1, -50.0), (5.9, -50.0), (4.7, -45.8), (3.4, -42.4), (2.0, -39.4)], DARK, 128)
    for x, r in ((-41.2, 3.12), (-43.6, 4.06), (-46.0, 4.96), (-48.3, 5.60)): turned('hoop', [(r, x - .12), (r + .16, x - .1), (r + .16, x + .1), (r, x + .12)], STEEL, 96)
    turned('fire', [(0, -41.0), (2.6, -41.0)], FIRE, smooth=0)
    size = (104, 24)
else:
    # A road mark: the same light clock on a post, at rest with the Earth.
    for y in (-1, 1): box('mirror-back', (0, y * 8.72, 0), (2.6, .64, 2.6), GREY, .10); box('mirror', (0, y * 8.2, 0), (2.2, .4, 2.2), MIRROR, .05); lathe('cap', (0, y * 9.0, 0), (0, y, 0), [(1.1, 0), (1.0, .35), (.4, .8), (0, .9)], WHITE, 40)
    for x in (-1.45, 1.45): bar((x, -8.9, 0), (x, 8.9, 0), .13, WHITE, 14); 
    for i in range(1, 8):
        y = -8.9 + i * 17.8 / 8
        for x in (-1.45, 1.45): lathe('collar', (x, y, 0), (0, 1, 0), [(.13, -.12), (.22, -.10), (.22, .10), (.13, .12)], STEEL, 20)
    for y in (-1, 1): box('arm', (0, y * 8.95, 0), (3.3, .22, .5), STEEL, .05)
    ball((0, 10.15, 0), .26, NAVR); size = (8, 24)

cam = bpy.data.cameras.new('eye'); eye = bpy.data.objects.new('eye', cam); S.collection.objects.link(eye); S.camera = eye; eye.matrix_world = frame((0, 0, 60), (0, 0, 1)); cam.type = 'ORTHO'; cam.ortho_scale = max(size); cam.clip_end = 200; cam.sensor_fit = 'AUTO'
S.render.resolution_x, S.render.resolution_y = round(size[0] * PPM), round(size[1] * PPM); S.cycles.samples = SPP
def lights(name):
    for o in [o for o in S.objects if o.type == 'LIGHT']: bpy.data.objects.remove(o)
    world((0, 0, 0)); glowing(name in ('own', 'all'))
    if name in ('front', 'all'): sun((3., 3., 3.) if name == 'front' else (1.6, 2.2, 3.4), (-1, -.05, -.12), 16)
    if name in ('sky', 'all'): world((.35, .35, .35) if name == 'sky' else (.05, .06, .08)); sun((2.2, 2.2, 2.2) if name == 'sky' else (1.2, 1.1, 1.), (.45, -.62, -.62), 25)
if look:
    lights('all'); S.view_settings.view_transform = 'AgX'; S.view_settings.exposure = .6; S.render.image_settings.file_format = 'PNG'; S.render.image_settings.color_mode = 'RGBA'; S.render.filepath = f'{OUT}/look-{what}.png'; bpy.ops.render.render(write_still=True)
else:
    S.render.image_settings.file_format = 'OPEN_EXR'; S.render.image_settings.color_mode = 'RGBA'; S.render.image_settings.color_depth = '16'
    for name in ('front', 'sky', 'own'): lights(name); S.render.filepath = f'{OUT}/{what}-{name}.exr'; bpy.ops.render.render(write_still=True); print('done', name, flush=True)
