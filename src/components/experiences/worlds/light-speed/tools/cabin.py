"""Builds the nose of the ship in Blender and works out its light.
Blender -b --factory-startup -P cabin.py -- <step> [folder]     steps: look, light, mesh
Page coordinates: x right, y up, z toward the viewer, in metres. The eye is at the origin and the ship flies along -z."""
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import *
args = sys.argv[sys.argv.index('--') + 1:]; step = args[0]; OUT = args[1] if len(args) > 1 else 'out'
os.makedirs(OUT, exist_ok=True)
SHELL = mat('shell', (.47, .49, .47), .55, wear=.55, bump=.05, scale=180)
RIB = mat('rib', (.70, .68, .62), .48, wear=.7, bump=.04, scale=160)
RING = mat('ring', (.085, .095, .11), .42, .25, wear=1., bare=(.62, .60, .56))
DARK = mat('dark', (.045, .048, .052), .55, wear=.8, bump=.12, scale=420)
TOP = mat('top', (.060, .062, .066), .68, bump=.35, scale=700, grime=.2)
RUBBER = mat('rubber', (.016, .016, .017), .75, grime=0)
BRASS = mat('brass', (.72, .47, .20), .30, 1, grime=.6)
ORANGE = mat('orange', (.85, .22, .035), .42, wear=.7)
BLUE = mat('blue', (.06, .16, .34), .42, wear=.6)
CLOTH = mat('cloth', (.60, .57, .51), .92, bump=.5, scale=500, grime=.6)
ENAMEL = mat('enamel', (.83, .82, .77), .16, grime=.3, coat=.4)
NAVY = mat('navy', (.018, .045, .16), .18, coat=.4)
SOIL = mat('soil', (.055, .032, .018), .95, bump=1., scale=320, grime=0)
DIAL = mat('dial', (.80, .80, .80), .6, grime=.25)
GLASS = mat('glass', (.012, .014, .015), .12, grime=0)
PRINT = mat('print', (.62, .60, .54), .6, grime=0)
PHOTO = mat('photo', (.80, .78, .72), .5, grime=0)
LAMP = mat('lamp', (.9, .8, .6), .5, grime=0, glow=((1., .66, .34), 16.))
STRIP = mat('strip', (.9, .85, .75), .5, grime=0, glow=((1., .74, .48), 1.5))
LEDA = mat('leda', (.9, .4, .1), .4, grime=0, glow=((1., .38, .06), 9.))
LEDG = mat('ledg', (.2, .8, .5), .4, grime=0, glow=((.18, 1., .5), 5.))

# ---------- the big window
CY = .03; W = (0, CY, 0)
lathe('window-ring', W, (0, 0, 1), [(.50, -1.36), (.50, -1.250), (.505, -1.240), (.522, -1.236), (.526, -1.232), (.526, -1.206), (.531, -1.200), (.606, -1.200), (.612, -1.206), (.612, -1.226), (.618, -1.232), (.712, -1.238), (.72, -1.246), (.72, -1.36)], RING, 128)
lathe('window-seal', W, (0, 0, 1), [(.494, -1.262), (.492, -1.254), (.497, -1.247), (.505, -1.245), (.512, -1.2355), (.505, -1.262)], RUBBER, 128)
for k in range(24):
    t = 2 * math.pi * (k + .5) / 24; bolt((.569 * math.cos(t), CY + .569 * math.sin(t), -1.2), (0, 0, 1), .0095, BRASS)
for k in range(72):
    t = 2 * math.pi * k / 72; big = k % 6 == 0; r = .541 if big else .537; box('mark', (r * math.cos(t), CY + r * math.sin(t), -1.1998), (.017 if big else .009, .0022, .0012), PRINT, 0, up=(-math.sin(t), math.cos(t), 0), web=False)

# ---------- eight sides around it
ZI, ZO, RI, RO = -1.262, -.42, .650 / math.cos(rad(22.5)), 1.40 / math.cos(rad(22.5))
corner = lambda k, s: Vector(((RI + (RO - RI) * s) * math.cos(rad(22.5 + 45 * k)), CY + (RI + (RO - RI) * s) * math.sin(rad(22.5 + 45 * k)), ZI + (ZO - ZI) * s))
for k in range(8):
    a, b = corner(k - 1, 0), corner(k, 0); c, d = corner(k, 1), corner(k - 1, 1); mid = (a + b) / 2; far = (c + d) / 2; v = (far - mid).normalized(); u = (b - a).normalized(); n = u.cross(v)
    if n.dot(-mid) < 0: n = -n
    u = v.cross(n); mw = frame(mid, n, v); L = (far - mid).length; wa, wb = (b - a).length / 2, (c - d).length / 2
    outer = [(-wa, 0), (wa, 0), (wb, L), (-wb, L)]; w = lambda y: wa + (wb - wa) * y / L
    solid = k in (5, 6, 7)
    y0, y1, side = .070, L - .10, .078; hole = rounded([(-(w(y0) - side), y0), (w(y0) - side, y0), (w(y1) - side, y1), (-(w(y1) - side), y1)], .07, 7)
    plate('side', outer, [] if solid else [hole], mw, .05, SHELL, .006)
    at = lambda x, y, z=0: tuple((lambda q: (q.x, q.z, -q.y))(mw @ Vector((x, y, z))))
    if not solid:
        lip = [(x * .985, (y - L / 2) * .985 + L / 2) for x, y in hole]
        tube('side-seal', [at(x, y, -.004) for x, y in hole], .0085, RUBBER, True, res=2)
        out = rounded([(-(w(y0 - .03) - side + .03), y0 - .03), (w(y0 - .03) - side + .03, y0 - .03), (w(y1 + .03) - side + .03, y1 + .03), (-(w(y1 + .03) - side + .03), y1 + .03)], .09, 7)
        for x, y in along(out, .085): bolt(at(x, y), tuple(n), .0055)
    else:
        for i in range(3): box('seam', at(0, .2 + i * .22, .0005), (2 * w(.2 + i * .22) - .16, .003, .002), DARK, 0, z=tuple(n), up=tuple(v), web=False)
for k in range(8):
    a, b = corner(k, .015), corner(k, 1); v = (b - a).normalized(); mid = (a + b) / 2; n = Vector((-mid.x, -(mid.y - CY), 0)); n = (n - v * n.dot(v)).normalized(); L = (b - a).length
    box('rib', tuple(mid + n * .012), (.062, L, .052), RIB, .010, 3, tuple(n), tuple(v))
    s = v.cross(n)
    for i in range(9):
        q = a + v * (L * (i + .5) / 9) + n * .038
        for g in (-1, 1): screw(tuple(q + s * .019 * g), tuple(n), .0048)
# rails to hold on to, and cables along two ribs
for k, m in ((0, BLUE), (3, BLUE), (1, None), (2, None)):
    a, b = corner(k, .30), corner(k, .82); v = (b - a).normalized(); mid = (a + b) / 2; n = Vector((-mid.x, -(mid.y - CY), 0)); n = (n - v * n.dot(v)).normalized(); s = v.cross(n)
    if m:
        off = n * .085; tube('rail', [tuple(a + n * .035), tuple(a + n * .075), tuple(a + off + v * .03), tuple(mid + off), tuple(b + off - v * .03), tuple(b + n * .075), tuple(b + n * .035)], .0115, m, res=4)
        for q in (a, b): box('rail-foot', tuple(q + n * .041), (.036, .05, .012), STEEL, .004, 2, tuple(n), tuple(v))
    else:
        for j in range(3):
            g = s * (.012 * (j - 1)); tube('cable', [tuple(corner(k, .04 + .115 * i) + n * (.045 + .006 * j) + g + s * random.uniform(-.004, .004)) for i in range(9)], .0048, (RUBBER, ORANGE, RUBBER)[j], res=2, web=False)
        for i in range(5): q = corner(k, .12 + .19 * i) + n * .046; box('clip', tuple(q), (.052, .014, .016), STEEL, .003, 2, tuple(n), tuple(v), web=False)

# ---------- the sill with the things on it
SILL = -.36
front = [(x / 10, -.655 + .085 * (x / 10) ** 2) for x in range(10, -11, -2)]
edge = [(-.66, -1.185), (.66, -1.185), (1.06, -.80)] + front + [(-1.06, -.80)]
flat = Matrix.Translation(P(0, SILL, 0)) @ Matrix(((1, 0, 0, 0), (0, 1, 0, 0), (0, 0, 1, 0), (0, 0, 0, 1)))
plate('sill', [(x, -z) for x, z in edge], [], flat, .034, TOP, .008)
tube('sill-edge', [(x, SILL - .017, z + .003) for x, z in [(1.0, -.59)] + front[1:-1] + [(-1.0, -.59)]], .0165, RUBBER, res=4)
tube('sill-rail', [(x * .97, SILL - .012, -.585 + .085 * x * x) for x in [i / 10 for i in range(-10, 11, 2)]], .0125, ORANGE, res=4)
for x in (-.78, -.26, .26, .78): box('rail-arm', (x, SILL - .016, -.62 + .085 * x * x), (.022, .016, .075), STEEL, .004)
for x, z in [(-.8, -.72), (.8, -.72), (-.5, -1.13), (.5, -1.13), (-.24, -.70), (.24, -.70), (0, -1.15)]: screw((x, SILL, z), (0, 1, 0), .0065)
# the slope under it, with switches
back = Vector((0, .55, .84)).normalized(); up = Vector((0, .84, -.55)).normalized()
slope = lambda x, y, z=0: tuple(Vector((x, SILL - .03, -.665)) + up * (y - .30) + back * z)
plate('slope', [(-1.0, 0), (1.0, 0), (1.0, .32), (-1.0, .32)], [], frame(slope(0, 0), tuple(back), tuple(up)), .03, SHELL, .005)
for i in range(21):
    x = -.8 + i * .08; box('switch-base', slope(x, .235, .002), (.030, .044, .006), DARK, .002, 1, tuple(back), tuple(up), web=False)
    s = random.choice((-1, 1)); tip = Vector(back) + up * (.5 * s); lathe('switch', slope(x, .235, .005), tuple(tip.normalized()), [(.0055, 0), (.0048, .004), (.0030, .006), (.0036, .022), (.0048, .026), (.003, .029), (0, .029)], STEEL, 12, False)
    lathe('led', slope(x, .280, .001), tuple(back), [(.0045, 0), (.0045, .002), (.003, .0036), (0, .004)], random.choice((LEDA, LEDG, LEDG, RUBBER, RUBBER)), 12, False)
for x in (-.62, -.36, .36, .62): lathe('knob', slope(x, .13, 0), tuple(back), [(.032, 0), (.032, .004), (.026, .006), (.024, .024), (.020, .028), (0, .028)], DARK, 48, False, ((3, 4), .0012, 24))

# ---------- two clocks
def clock(x, z, body, tilt, name):
    axis = Vector((0, math.sin(rad(tilt)), math.cos(rad(tilt)))); at = Vector((x, SILL + .113, z)); up = (0, math.cos(rad(tilt)), -math.sin(rad(tilt)))
    lathe(name + '-body', tuple(at), tuple(axis), [(0, -.055), (.062, -.055), (.070, -.047), (.0725, -.030), (.0725, -.006), (.078, -.004), (.0845, .001), (.0860, .006), (.0860, .014), (.0845, .019), (.080, .0225), (.0755, .0225), (.0735, .020), (.0715, .006), (.0715, .002)], body, 180, True, ((7, 8), .0011, 60), up=up)
    lathe(name + '-dial', tuple(at), tuple(axis), [(.0716, .002), (.035, .002), (0, .002)], DIAL, 64, True, up=up, smooth=0)
    side = Vector((1, 0, 0)); lathe(name + '-crown', tuple(at + Vector(up) * .085), up, [(.006, 0), (.006, .006), (.0115, .007), (.0115, .017), (.009, .019), (0, .019)], body, 40, True, ((2, 3), .0009, 20))
    box(name + '-foot', (x, SILL + .010, z - .012), (.120, .020, .075), DARK, .005); box(name + '-neck', (x, SILL + .032, z - .018), (.074, .040, .046), DARK, .006)
    for g in (-1, 1): screw((x + g * .049, SILL + .020, z + .012), (0, 1, 0), .005)
    tube(name + '-wire', [tuple(at - axis * .05 + side * .02), (x + .03, SILL + .05, z - .11), (x + .05, SILL + .008, z - .15), (x + .14, SILL + .006, z - .19), (x + .2, SILL + .006, z - .30)], .0035, RUBBER, web=False)
clock(-.118, -.86, STEEL, 15, 'ship'); clock(.092, -.86, BRASS, 15, 'earth')

# ---------- a seedling's enamel mug, held by a strap
MX, MZ = .325, -.92
lathe('mug', (MX, SILL, MZ), (0, 1, 0), [(0, .003), (.036, .003), (.0395, .006), (.0425, .072), (.0445, .0745), (.0445, .0765), (.0425, .077), (.0408, .074), (.0400, .058)], ENAMEL, 64)
lathe('mug-rim', (MX, SILL, MZ), (0, 1, 0), [(.0428, .0725), (.0450, .0742), (.0452, .0768), (.0430, .0780), (.0405, .0745)], NAVY, 64)
lathe('mug-soil', (MX, SILL, MZ), (0, 1, 0), [(.0404, .064), (.028, .066), (.012, .069), (0, .070)], SOIL, 40)
tube('mug-ear', [(MX + .040, SILL + .062, MZ + .010), (MX + .062, SILL + .064, MZ + .016), (MX + .074, SILL + .045, MZ + .020), (MX + .062, SILL + .022, MZ + .017), (MX + .039, SILL + .020, MZ + .010)], .0048, NAVY, res=3)
lathe('mug-strap', (MX, SILL, MZ), (0, 1, 0), [(.0412, .028), (.0432, .028), (.0436, .042), (.0416, .042)], RUBBER, 64)
box('mug-clip', (MX - .062, SILL + .005, MZ + .012), (.050, .010, .030), STEEL, .003); box('mug-clip2', (MX - .046, SILL + .020, MZ + .011), (.008, .038, .018), STEEL, .002)
lathe('mug-mark', (MX, SILL, MZ), (0, 1, 0), [(.03955, .008), (.03972, .0112)], NAVY, 64)

# ---------- the screen that looks back
sx, sz = -.50, -.93; look = Vector((-sx, .22, -sz)).normalized(); sup = Vector((0, 1, 0)) - look * look.y; sup.normalize(); sr = sup.cross(look); mid = Vector((sx, SILL + .118, sz))
sc = lambda x, y, z=0: tuple(mid + sr * x + sup * y + look * z)
box('screen-body', sc(0, 0, -.055), (.262, .196, .11), SHELL, .018, 4, tuple(look), tuple(sup)); fr = frame(sc(0, 0, .008), tuple(look), tuple(sup))
plate('screen-frame', rounded([(-.128, -.095), (.128, -.095), (.128, .095), (-.128, .095)], .02), [rounded([(-.108, -.068), (.108, -.068), (.108, .080), (-.108, .080)], .016)], fr, .014, DARK, .004)
plate('screen-glass', rounded([(-.112, -.072), (.112, -.072), (.112, .084), (-.112, .084)], .018), [], frame(sc(0, 0, .001), tuple(look), tuple(sup)), .003, GLASS, .0005)
box('screen-hood', sc(0, .100, .022), (.264, .010, .070), DARK, .004, 2, tuple(look), tuple(sup))
for x in (.092, .068): lathe('screen-knob', sc(x, -.082, .008), tuple(look), [(.0085, 0), (.008, .010), (.006, .012), (0, .012)], STEEL, 24, False)
lathe('screen-led', sc(-.098, -.082, .008), tuple(look), [(.0035, 0), (.003, .002), (0, .003)], LEDG, 12, False)
box('screen-foot', (sx, SILL + .012, sz - .03), (.13, .024, .10), DARK, .006, 2, (look.x, 0, look.z))

# ---------- a small photograph, clipped upright
ph = Vector((.32, .20, 1)).normalized(); pu = Vector((0, 1, 0)) - ph * ph.y; pu.normalize(); pc = Vector((-.305, SILL + .066, -.985)); pr_ = pu.cross(ph)
box('photo', tuple(pc), (.092, .110, .0012), PHOTO, 0, 1, tuple(ph), tuple(pu)); box('photo-clip', tuple(pc - pu * .053 + ph * .002), (.030, .016, .014), STEEL, .003, 2, tuple(ph), tuple(pu)); box('photo-foot', (pc.x, SILL + .005, pc.z - .012), (.05, .010, .045), DARK, .003)

# ---------- throttle: the lever itself is drawn by the page
TX, TZ = .565, -.80
box('throttle-base', (TX, SILL + .026, TZ), (.135, .052, .235), DARK, .012, 3)
box('throttle-top', (TX, SILL + .053, TZ), (.112, .006, .212), STEEL, .002)
box('throttle-slot', (TX + .008, SILL + .0565, TZ), (.018, .002, .176), RUBBER, .0005, 1)
for i in range(6): box('throttle-mark', (TX - .026, SILL + .0565, TZ + .08 - i * .032), (.022 if i in (0, 5) else .013, .0012, .0026), PRINT, 0, web=False)
for g in (-1, 1):
    for h in (-1, 1): screw((TX + g * .048, SILL + .056, TZ + h * .096), (0, 1, 0), .0045)

# ---------- lamp on a bent neck, right side
tube('lamp-neck', [(.80, SILL, -1.02), (.815, SILL + .12, -1.03), (.80, SILL + .28, -1.04), (.74, SILL + .37, -1.02), (.665, SILL + .385, -.985)], .0075, STEEL, res=4)
lathe('lamp-foot', (.80, SILL, -1.02), (0, 1, 0), [(.040, 0), (.040, .008), (.034, .013), (.012, .016), (.010, .03), (0, .03)], BRASS, 48)
lax = Vector((-.62, -.72, .06)).normalized(); lat = Vector((.66, SILL + .385, -.985))
lathe('lamp-shade', tuple(lat), tuple(lax), [(0, -.022), (.016, -.020), (.022, -.004), (.024, .012), (.052, .062), (.0535, .066), (.0515, .066), (.021, .014), (0, .010)], BRASS, 64)
lathe('lamp-bulb', tuple(lat), tuple(lax), [(.013, .014), (.017, .030), (.013, .044), (0, .049)], LAMP, 24, False)

# ---------- the room behind the eye
for k in range(8):
    a = 45 * k; n = Vector((-math.cos(rad(a)), -math.sin(rad(a)), 0)); t = Vector((math.sin(rad(a)), -math.cos(rad(a)), 0)); r = 1.40; w = 2 * r * math.tan(rad(22.5)); c = Vector((r * math.cos(rad(a)), CY + r * math.sin(rad(a)), 0))
    box('wall', tuple(c - n * .03 + Vector((0, 0, .64))), (w + .02, 2.12, .03), SHELL, 0, 1, tuple(n), (0, 0, 1))
    for i in range(3):
        for j in (-1, 1): box('pad', tuple(c + t * (j * w * .235) + n * .012 + Vector((0, 0, -.12 + i * .66))), (w * .44, .60, .05), CLOTH, .022, 4, tuple(n), (0, 0, 1))
    q = Vector((1.505 * math.cos(rad(a + 22.5)), CY + 1.505 * math.sin(rad(a + 22.5)), .62)); m = Vector((-math.cos(rad(a + 22.5)), -math.sin(rad(a + 22.5)), 0))
    box('post', tuple(q), (.09, 2.1, .05), RIB, .008, 2, tuple(m), (0, 0, 1)); box('strip', tuple(q + m * .028), (.016, 1.5, .008), STRIP, 0, 1, tuple(m), (0, 0, 1), web=False)
ring8 = [(1.50 / math.cos(rad(22.5)) * math.cos(rad(22.5 + 45 * k)), CY + 1.50 / math.cos(rad(22.5)) * math.sin(rad(22.5 + 45 * k))) for k in range(8)]
round_ = lambda r, n=64: [(r * math.cos(2 * math.pi * i / n), CY + r * math.sin(2 * math.pi * i / n)) for i in range(n)]
plate('bulkhead', ring8, [], frame((0, 0, 1.62), (0, 0, -1), (0, 1, 0)), .06, SHELL, .005)
lathe('hatch', (0, CY, 1.58), (0, 0, -1), [(.62, -.02), (.62, .03), (.60, .04), (.52, .04), (.50, .02), (.46, .02), (.44, .035), (.05, .055), (0, .055)], RIB, 96)
lathe('hatch-seal', (0, CY, 1.58), (0, 0, -1), [(.512, .036), (.505, .044), (.497, .036)], RUBBER, 96)
for k in range(3): t = rad(90 + 120 * k); tube('hatch-spoke', [(0, CY, 1.49), (.14 * math.cos(t), CY + .14 * math.sin(t), 1.49)], .010, STEEL)
lathe('hatch-wheel', (0, CY, 1.49), (0, 0, -1), [(.150, 0), (.160, .010), (.150, .020), (.140, .010), (.150, 0)], ORANGE, 64)

# ---------- light
def lamps():
    l = bpy.data.lights.new('spot', 'SPOT'); l.energy = 5.2; l.color = (1, .66, .36); l.spot_size = rad(104); l.spot_blend = .55; l.shadow_soft_size = .016; o = bpy.data.objects.new('spot', l); S.collection.objects.link(o); at = lat + lax * .055; o.location = P(*at); o.rotation_mode = 'QUATERNION'; o.rotation_quaternion = Vector((0, 0, -1)).rotation_difference(P(*lax))
    l = bpy.data.lights.new('fill', 'AREA'); l.energy = 1.5; l.color = (1, .72, .46); l.size = .5; o = bpy.data.objects.new('fill', l); S.collection.objects.link(o); o.location = P(-.5, 1.05, .55); o.rotation_mode = 'QUATERNION'; o.rotation_quaternion = Vector((0, 0, -1)).rotation_difference(P(.3, -1, -1).normalized())
cam = bpy.data.cameras.new('eye'); eye = bpy.data.objects.new('eye', cam); S.collection.objects.link(eye); S.camera = eye; eye.matrix_world = frame((0, 0, 0), (0, 0, 1)); cam.clip_start = .02
print('faces web', sum(len(o.data.polygons) for o in WEB.objects), 'fine', sum(len(o.data.polygons) for o in FINE.objects))

if step == 'look':
    world((.004, .006, .010)); sun((2.6, 3.5, 5.5), (0, 0, 1)); lamps()
    S.render.resolution_x, S.render.resolution_y = 1440, 900; S.cycles.samples = 90; cam.angle = 2 * math.atan(math.tan(rad(30)) * 1.6); cam.sensor_fit = 'HORIZONTAL'; cam.shift_y = -.12 * 900 / 1440
    S.view_settings.view_transform = 'AgX'; S.view_settings.exposure = 1.0
    if len(args) > 2: eye.matrix_world = frame((0, 0, 0), tuple(float(v) for v in args[2].split(','))); cam.shift_y = 0
    if len(args) > 3: cam.angle = rad(float(args[3])); cam.shift_y = 0
    S.render.image_settings.file_format = 'PNG'; S.render.image_settings.color_mode = 'RGBA'; S.render.filepath = OUT + '/look' + (args[4] if len(args) > 4 else '') + '.png'; bpy.ops.render.render(write_still=True)

if step == 'light':
    # Three kinds of light, each on its own: sharp for 62 degrees around the direction of flight, coarse for the rest. args: size, samples, which
    size, spp = int(args[2]), int(args[3]); only = args[4].split(',') if len(args) > 4 else ('knot', 'sky', 'lamps', 'glass'); cam.type = 'PANO'; pano = cam.cycles if hasattr(cam, 'cycles') else cam; pano.panorama_type = 'FISHEYE_EQUIDISTANT'
    S.render.image_settings.file_format = 'OPEN_EXR'; S.render.image_settings.color_mode = 'RGBA'; S.render.image_settings.color_depth = '16'
    for name in only:
        for o in [o for o in S.objects if o.type == 'LIGHT']: bpy.data.objects.remove(o)
        world((0, 0, 0)); glowing(name in ('lamps', 'glass'))
        if name == 'knot': sun((3., 3., 3.), (0, 0, 1))
        elif name == 'sky': world((1., 1., 1.))
        else: lamps()
        if name == 'glass':
            m = bpy.data.materials.new('mirror'); m.use_nodes = True; g = m.node_tree.nodes.new('ShaderNodeBsdfGlossy'); g.inputs['Roughness'].default_value = .02; m.node_tree.links.new(g.outputs[0], m.node_tree.nodes['Material Output'].inputs[0])
            for o in list(WEB.objects) + list(FINE.objects): o.is_holdout = True
            lathe('pane', W, (0, 0, 1), [(.52, -1.27), (0, -1.27)], m, 64)
            for k in range(5):
                a, b, c, d = corner(k - 1, 0), corner(k, 0), corner(k, 1), corner(k - 1, 1); me = bpy.data.meshes.new('pane'); n = (b - a).cross(d - a).normalized(); n = n if n.dot(a) > 0 else -n; me.from_pydata([P(*(q + n * .02)) for q in (a, b, c, d)], [], [(0, 1, 2, 3)]); add('pane', me, m, smooth=0)
        for tag, fov, k, q in (('front', 124, size, spp), ('rest', 220, size * 2 // 5, spp)):
            if name == 'glass': k = size // 3 if tag == 'front' else 256
            pano.fisheye_fov = rad(fov); S.render.resolution_x = S.render.resolution_y = k; S.cycles.samples = q
            S.render.filepath = f'{OUT}/{name}-{tag}.exr'; bpy.ops.render.render(write_still=True); print('done', name, tag, flush=True)

if step == 'mesh':
    import numpy as np
    pos, idx, base = [], [], 0; dg = bpy.context.evaluated_depsgraph_get(); parts = {}
    for o in WEB.objects:
        if any(k in o.name for k in ('-dial', 'photo', 'screen-glass', 'strip')) and 'photo-' not in o.name: continue
        me = o.data; me.calc_loop_triangles(); v = np.zeros(len(me.vertices) * 3, 'f'); me.vertices.foreach_get('co', v); v = v.reshape(-1, 3); mw = np.array(o.matrix_world); v = v @ mw[:3, :3].T + mw[:3, 3]; v = np.stack([v[:, 0], v[:, 2], -v[:, 1]], 1)
        t = np.zeros(len(me.loop_triangles) * 3, 'i'); me.loop_triangles.foreach_get('vertices', t); pos.append(v); idx.append(t + base); parts[o.name] = parts.get(o.name, 0) + len(t) // 3; base += len(v)
    pos, idx = np.concatenate(pos).astype('<f4'), np.concatenate(idx).astype('<u4'); pos.tofile(OUT + '/cabin.f32'); idx.tofile(OUT + '/cabin.u32'); print('verts', len(pos), 'tris', len(idx) // 3); print(sorted(parts.items(), key=lambda a: -a[1])[:16])
