"""Someone in a pressure suit, back to us, head a little up. Built from rounded shapes and cut into triangles. figure.py out.npz"""
import sys, numpy as np
from skimage.measure import marching_cubes
import fast_simplification as fs
S = .009
X, Y, Z = np.meshgrid(np.arange(-.62, .62, S), np.arange(-.03, 1.98, S), np.arange(-.46, .46, S), indexing='ij')   # x right, y up, z towards the viewer (the back)
P = np.stack([X, Y, Z], -1).astype('f4')
v = lambda *a: np.array(a, 'f4')
def limb(a, b, r0, r1, folds=0., n=0, sag=0.):
    d = b - a; q = P - a; h = np.clip((q @ d) / (d @ d), 0, 1); r = r0 + (r1 - r0) * h
    if folds: r = r + folds * np.sin(h * n * 2 * np.pi + 1.7 * np.sin(np.arctan2(q[..., 2], q[..., 0]) + h * 3)) * np.sin(np.pi * np.clip(h, .02, .98))
    return np.linalg.norm(q - h[..., None] * d, axis=-1) - r
def box(c, half, r, turn=0.):
    q = P - c
    if turn: co, si = np.cos(turn), np.sin(turn); q = np.stack([q[..., 0], q[..., 1] * co - q[..., 2] * si, q[..., 1] * si + q[..., 2] * co], -1)
    q = abs(q) - (half - r); return np.linalg.norm(np.maximum(q, 0), axis=-1) + np.minimum(q.max(-1), 0) - r
def ball(c, r): return np.sqrt((((P - c) / r) ** 2).sum(-1)) * np.min(r) - np.min(r)
def join(a, b, k): h = np.clip(.5 + .5 * (b - a) / k, 0, 1); return b * (1 - h) + a * h - k * h * (1 - h)
wrinkle = .004 * np.sin(38 * Y + 6 * np.sin(9 * X) + 5 * Z) + .003 * np.sin(61 * Y - 21 * X + 13 * Z)
hips = join(limb(v(-.085, .95, 0), v(.085, .95, 0), .155, .155), limb(v(0, 1.02, 0), v(0, 1.2, 0), .175, .185), .06)
torso = join(hips, join(box(v(0, 1.3, -.02), v(.225, .19, .155), .13), limb(v(-.17, 1.43, 0), v(.17, 1.43, 0), .1, .1), .08), .08) + wrinkle * .8
# Weight on the right leg, the left one a little out to the side.
legR = join(limb(v(.1, .93, 0), v(.115, .5, .005), .128, .103, .008, 4), limb(v(.115, .5, .005), v(.125, .14, .03), .1, .088, .009, 4), .05)
legL = join(limb(v(-.1, .93, 0), v(-.165, .5, -.05), .128, .103, .008, 4), limb(v(-.165, .5, -.05), v(-.2, .14, -.01), .1, .088, .009, 4), .05)
boot = lambda x, z, t: join(limb(v(x, .16, z), v(x, .07, z), .092, .085), join(limb(v(x, .055, z + .035), v(x + t, .05, z - .15), .068, .06), box(v(x + t * .4, .012, z - .05), v(.068, .022, .16), .02), .02), .03)
armR = join(limb(v(.235, 1.43, .0), v(.335, 1.17, .02), .098, .08, .008, 3), limb(v(.335, 1.17, .02), v(.365, .93, -.05), .078, .064, .007, 3), .04)
armL = join(limb(v(-.235, 1.43, .0), v(-.325, 1.17, .03), .098, .08, .008, 3), limb(v(-.325, 1.17, .03), v(-.335, .93, -.06), .078, .064, .007, 3), .04)
hand = lambda s, x: join(ball(v(x, .845, -.075), v(.048, .075, .058)), limb(v(x - s * .02, .86, -.11), v(x - s * .035, .8, -.125), .022, .018), .03)
cuff = lambda x, z: box(v(x, .915, z), v(.07, .02, .07), .02)
suit = join(join(torso, join(legR, legL, .03), .05), join(armR, armL, .01), .06)
gloves = np.minimum(np.minimum(hand(1, .37), hand(-1, -.338)), np.minimum(cuff(.366, -.052), cuff(-.335, -.062)))
boots = np.minimum(boot(.125, .03, .02), boot(-.2, -.01, -.04))
pack = np.minimum(box(v(0, 1.29, .235), v(.2, .31, .105), .045), box(v(0, 1.62, .2), v(.145, .035, .075), .03)); pack = np.minimum(pack, np.minimum(box(v(0, 1.2, .335), v(.12, .13, .018), .012), limb(v(.13, 1.5, .33), v(.16, 1.1, .33), .016, .016)))
# The back half of the helmet is white shell, the front a dark window.
helmet = ball(v(0, 1.665, -.035), v(.158, .165, .168)); ring = box(v(0, 1.51, -.01), v(.135, .025, .13), .025)
parts = [suit, gloves, boots, pack, np.minimum(helmet, ring)]
field = suit
for q in (boots, gloves): field = join(field, q, .012)
for q in (pack, parts[4]): field = join(field, q, .008)
vert, face, norm, _ = marching_cubes(field, 0, spacing=(S,) * 3); vert += v(X[0, 0, 0], Y[0, 0, 0], Z[0, 0, 0])
low, tri = fs.simplify(vert.astype('f4'), face.astype('i4'), target_count=int(sys.argv[2]) if len(sys.argv) > 2 else 9000)
from scipy.interpolate import RegularGridInterpolator as RGI
ax = (X[:, 0, 0], Y[0, :, 0], Z[0, 0, :]); at = lambda f, p: RGI(ax, f, bounds_error=False, fill_value=None)(p)
e = .012; n = np.stack([at(field, low + v(*d)) - at(field, low - v(*d)) for d in np.eye(3) * e], -1); n /= np.linalg.norm(n, axis=1)[:, None]
near = np.argmin(np.stack([at(q, low) for q in parts], -1), 1)
window = (near == 4) & (low[:, 1] > 1.55) & (low[:, 2] < -.07) & (abs(low[:, 1] - 1.665) < .12); near[window] = 5
if (np.cross(low[tri[:, 1]] - low[tri[:, 0]], low[tri[:, 2]] - low[tri[:, 0]]) * n[tri[:, 0]]).sum(1).mean() < 0: tri = tri[:, ::-1]
np.savez(sys.argv[1], pos=low, nor=n, mat=near, tri=tri); print('figure', len(low), len(tri))
