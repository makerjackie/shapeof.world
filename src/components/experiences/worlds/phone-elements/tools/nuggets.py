"""Heaps of little nuggets, one for every tenth of a gram. Only the number in a heap matters, so all are worked out at one size.
Blender -b --factory-startup -P nuggets.py -- <folder>"""
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import *
from mathutils import noise, Quaternion
from mathutils.bvhtree import BVHTree
OUT = sys.argv[sys.argv.index('--') + 1:][0]; rng = np.random.default_rng(11); R = .3
COUNTS = [350, 318, 250, 140, 96, 81, 75, 29, 21, 11, 11, 9, 6, 6, 5]     # glass, aluminium, plastic, copper, cobalt, iron, graphite, zinc, nickel, lithium, chromium, silicon, tin, magnesium, rare earths
def lump(seed):
    bm = bmesh.new(); bmesh.ops.create_icosphere(bm, subdivisions=2, radius=1)
    for v in bm.verts: v.co *= 1 + noise.noise(v.co * 1.1 + Vector((seed * 5.3, 0, 0))) * .42
    me = bpy.data.meshes.new('n'); bm.to_mesh(me); bm.free(); return me
SHAPES = [lump(s) for s in range(4)]; at, x = [], 0
for n in COUNTS: w = 2.2 * R * n ** (1 / 3) + 1.5; x += w; at.append(x); x += w
bpy.ops.rigidbody.world_add(); W = S.rigidbody_world; W.collection = bpy.data.collections.new('rb'); S.gravity = (0, 0, -30); W.substeps_per_frame = 10; W.solver_iterations = 20; S.frame_end = 420; W.point_cache.frame_end = 420
floor = bpy.data.objects.new('floor', bpy.data.meshes.new('floor')); bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1); bm.to_mesh(floor.data); bm.free(); floor.data.transform(Matrix.Diagonal((400, 60, 1, 1))); floor.location = (x / 2, 0, -.5); S.collection.objects.link(floor); obs, home = [], []
for h, n in enumerate(COUNTS):
    for i in range(n):
        o = bpy.data.objects.new(f'n{len(obs)}', SHAPES[len(obs) % 4]); S.collection.objects.link(o); s = .13 * R * n ** (1 / 3) * 2.2; o.scale = (R, R, R); o.location = (at[h] + rng.normal() * s, rng.normal() * s, .5 + i * .115 * (1 + 40 / (n + 20))); o.rotation_mode = 'QUATERNION'; o.rotation_quaternion = Quaternion(rng.normal(size=4)).normalized(); obs.append(o); home.append(h)
for o in [floor, *obs]:
    W.collection.objects.link(o); b = o.rigid_body; b.type = 'PASSIVE' if o is floor else 'ACTIVE'; b.collision_shape = 'BOX' if o is floor else 'CONVEX_HULL'; b.friction = 1.; b.restitution = 0; b.linear_damping = .97; b.angular_damping = .97; b.use_margin = True; b.collision_margin = .002
for f in range(1, 421): S.frame_set(f)
dg = bpy.context.evaluated_depsgraph_get(); rows, V, F = [], [], []
for i, o in enumerate(obs):
    m = o.evaluated_get(dg).matrix_world; q = m.to_quaternion(); t = m.translation; rows.append([(t.x - at[home[i]]) / R, t.y / R, t.z / R, q.x, q.y, q.z, q.w]); base = len(V); V += [m @ v.co for v in SHAPES[i % 4].vertices]; F += [[base + k for k in p.vertices] for p in SHAPES[i % 4].polygons]
tree = BVHTree.FromPolygons(V, F); a = np.array(rows, 'f4'); rays = [Vector((d[0], d[1], abs(d[2]) * .8 + .15)).normalized() for d in rng.normal(size=(40, 3))]
open_ = [sum(tree.ray_cast(o.evaluated_get(dg).matrix_world.translation + d * R * 1.45, d, 5.)[0] is None for d in rays) / 40 for o in obs]
for h, n in enumerate(COUNTS): k = np.array(home) == h; r = np.hypot(a[k, 0], a[k, 1]); print('heap', n, 'reach', round(float(np.percentile(r, 97)), 2), round(float(r.max()), 2), 'top', round(float(a[k, 2].max()), 2))
q16 = lambda v, lo, hi: np.clip(np.round((v - lo) / (hi - lo) * 65535), 0, 65535).astype('<u2')
open(f'{OUT}/nuggets.bin', 'wb').write(np.concatenate([q16(a[:, :3], -24, 24), q16(a[:, 3:], -1, 1)], 1).T.tobytes() + (np.array(open_) * 255).astype('u1').tobytes())
