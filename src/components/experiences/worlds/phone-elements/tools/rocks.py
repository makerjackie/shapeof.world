"""Crushed rock: eight shapes, one heap for a whole phone, and the same stones sorted by the metal they were dug for.
Blender -b --factory-startup -P rocks.py -- <folder>      one Blender unit is 10 cm"""
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import *
from mathutils import noise, Quaternion
from mathutils.bvhtree import BVHTree
OUT = sys.argv[sys.argv.index('--') + 1:][0]; os.makedirs(OUT, exist_ok=True); rng = np.random.default_rng(5); random.seed(5)
# kilograms of rock for each metal, from numbers.ts; `rest` is everything else together
KG = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'rock-kg.json')))
def stone(seed, tris):
    """A lump split from a bigger lump: flat broken faces, sharp corners a little worn, a rough skin."""
    random.seed(seed); bm = bmesh.new(); stretch = Vector((random.uniform(.85, 1.25), random.uniform(.75, 1.05), random.uniform(.6, .9)))
    for _ in range(random.randint(13, 20)): d = Vector((random.gauss(0, 1), random.gauss(0, 1), random.gauss(0, 1))).normalized() * random.uniform(.82, 1.); bm.verts.new(Vector((d.x * stretch.x, d.y * stretch.y, d.z * stretch.z)))
    bmesh.ops.convex_hull(bm, input=bm.verts); bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context='VERTS'); bmesh.ops.dissolve_limit(bm, angle_limit=.2, verts=bm.verts, edges=bm.edges)
    bmesh.ops.bevel(bm, geom=bm.edges[:], offset=.035, segments=1, affect='EDGES'); bmesh.ops.triangulate(bm, faces=bm.faces)
    for _ in range(4): bmesh.ops.subdivide_edges(bm, edges=[e for e in bm.edges if e.calc_length() > .16], cuts=1); bmesh.ops.triangulate(bm, faces=bm.faces)
    bm.normal_update(); o = Vector((seed * 7.1, 0, 0))
    for v in bm.verts: n = noise.fractal(v.co * 1.7 + o, 1., 2., 4) * .085 + noise.fractal(v.co * 5. + o, 1., 2., 3) * .028; v.co += v.normal * n
    me = mesh(bm, fix=False); ob = bpy.data.objects.new('s', me); S.collection.objects.link(ob); mod = ob.modifiers.new('d', 'DECIMATE'); mod.ratio = min(1, tris / len(me.polygons))
    out = bpy.data.meshes.new_from_object(ob.evaluated_get(bpy.context.evaluated_depsgraph_get())); bpy.data.objects.remove(ob)
    bm = bmesh.new(); bm.from_mesh(out); vol = bm.calc_volume(signed=False); c = sum((v.co for v in bm.verts), Vector()) / len(bm.verts); k = (4 / 3 * math.pi / vol) ** (1 / 3)
    for v in bm.verts: v.co = (v.co - c) * k
    bm.to_mesh(out); bm.free(); return out          # as heavy as a ball of radius 1
FINE = [stone(s, 620) for s in range(1, 9)]; PLAIN = [stone(s, 130) for s in range(1, 9)]
# ---------- how many stones, how big, and for what
rho = 2.7; total = sum(KG.values()); mass = lambda r: rho * 4 / 3 * math.pi * r ** 3   # kg, r in dm
stones = []
for name, kg in KG.items():
    left = kg
    while left > .006:
        r = min(random.choices((.42, .32, .24, .17, .115), (1.1, 3.4, 9, 12, 12))[0] * random.uniform(.88, 1.14), (left / rho * 3 / 4 / math.pi) ** (1 / 3) * (.75 if left > .3 else 1)); r = max(r, .07); stones.append([name, r]); left -= mass(r)
print('stones', len(stones), 'kg', sum(mass(r) for _, r in stones), {k: sum(1 for n, _ in stones if n == k) for k in KG})
def pile(drop):
    """Lets the stones fall and tells where they come to rest. drop: (index) -> where it starts."""
    for o in list(S.collection.objects): bpy.data.objects.remove(o)
    if S.rigidbody_world: bpy.ops.rigidbody.world_remove()
    bpy.ops.rigidbody.world_add(); S.rigidbody_world.collection = bpy.data.collections.new('rb'); S.gravity = (0, 0, -30); S.rigidbody_world.substeps_per_frame = 12; S.rigidbody_world.solver_iterations = 24; S.frame_start = 1; S.frame_end = 520; S.rigidbody_world.point_cache.frame_end = 520
    floor = bpy.data.objects.new('floor', bpy.data.meshes.new('floor')); bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1); bm.to_mesh(floor.data); bm.free(); floor.data.transform(Matrix.Diagonal((80, 80, 1, 1))); floor.location = (0, 0, -.5); S.collection.objects.link(floor); obs = []
    for i, (name, r) in enumerate(stones): o = bpy.data.objects.new(f'r{i}', PLAIN[i % 8]); S.collection.objects.link(o); o.scale = (r, r, r); o.location = drop(i); o.rotation_mode = 'QUATERNION'; o.rotation_quaternion = Quaternion(rng.normal(size=4)).normalized(); obs.append(o)
    for o in [floor, *obs]:
        S.rigidbody_world.collection.objects.link(o); b = o.rigid_body; b.type = 'PASSIVE' if o is floor else 'ACTIVE'; b.collision_shape = 'BOX' if o is floor else 'CONVEX_HULL'; b.friction = 1.; b.restitution = 0; b.linear_damping = .985; b.angular_damping = .985; b.use_margin = True; b.collision_margin = .002
        if o is not floor: b.mass = mass(stones[int(o.name[1:])][1]) * 10
    for f in range(1, 521): S.frame_set(f)
    dg = bpy.context.evaluated_depsgraph_get(); out = []
    for o in obs: m = o.evaluated_get(dg).matrix_world; q = m.to_quaternion(); out.append((*m.translation, q.x, q.y, q.z, q.w))
    a = np.array(out, 'f4'); print('spread', a[:, :3].min(0), a[:, :3].max(0)); return a
def shade(places, name, half):
    """Daylight that reaches each stone from six sides, and the ground around the heap."""
    V, F = [], []
    for i, (x, y, z, a, b, c, d) in enumerate(places):
        me, r = PLAIN[i % 8], stones[i][1]; m = Matrix.Translation((x, y, z)) @ Quaternion((d, a, b, c)).to_matrix().to_4x4() @ Matrix.Diagonal((r, r, r, 1)); base = len(V); V += [m @ v.co for v in me.vertices]; F += [[base + k for k in p.vertices] for p in me.polygons]
    tree = BVHTree.FromPolygons(V, F); out = np.zeros((len(places), 6), 'f4'); rays = [Vector(v).normalized() for v in rng.normal(size=(26, 3))]
    for i, p in enumerate(places):
        c = Vector(p[:3]); r = stones[i][1]
        for k in range(6):
            n = Vector([(1 if k % 2 == 0 else -1) if j == k // 2 else 0 for j in range(3)]); s = w = 0
            for d in rays:
                d = (n + d * .98).normalized(); o = c + d * r * 1.32; w += 1
                if d.z < -.05: s += .22 if tree.ray_cast(o, d, 1.5)[0] is None else 0; continue
                s += tree.ray_cast(o, d, 6.)[0] is None
            out[i, k] = s / w
    N = 128 if half < 8 else 224; g = np.zeros((N, N), 'f4'); up = [Vector((math.cos(t) * math.sqrt(u), math.sin(t) * math.sqrt(u), math.sqrt(1 - u))) for t, u in rng.random((40, 2)) * (2 * math.pi, .97)]
    for j in range(N):
        for i in range(N): o = Vector(((i + .5) / N * 2 - 1, (j + .5) / N * 2 - 1, 0)) * half; o.z = .012; g[j, i] = sum(tree.ray_cast(o, d, 8.)[0] is None for d in up) / 40
    k = np.array([1, 4, 6, 4, 1], 'f4') / 16
    for ax in (0, 1): g = sum(w * np.roll(g, s, ax) for w, s in zip(k, range(-2, 3)))
    open(f'{OUT}/ground-{name}.pgm', 'wb').write(f'P5\n{N} {N}\n255\n'.encode() + (np.clip(g[::-1], 0, 1) * 255).astype('u1').tobytes()); return out
order = rng.permutation(len(stones)); rank = np.argsort(order)
A = pile(lambda i: (rng.normal() * .40, rng.normal() * .40, .8 + rank[i] * .17))
# sorted: a row of heaps, the heaviest first; metres apart as far as their feet need
names = list(KG); reach = {n: (KG[n] / rho * 1.75 / .789) ** (1 / 3) for n in names}; at, x = {}, 0
for n in names: x += reach[n] * 1.12; at[n] = x; x += reach[n] * 1.12 + .12
at = {n: v - x / 2 for n, v in at.items()}; seen = {n: 0 for n in names}; starts = []
for i in order: n = stones[i][0]; starts.append((i, seen[n])); seen[n] += 1
start = dict(starts); B = pile(lambda i: (at[stones[i][0]] + rng.normal() * .13 * reach[stones[i][0]], rng.normal() * .13 * reach[stones[i][0]], .6 + start[i] * .30))
SA, SB = shade(A, 'one', 6.4), shade(B, 'row', 13.)
q16 = lambda a, lo, hi: np.clip(np.round((a - lo) / (hi - lo) * 65535), 0, 65535).astype('<u2')
rows = np.concatenate([q16(A[:, :3], -16, 16), q16(A[:, 3:], -1, 1), q16(B[:, :3], -16, 16), q16(B[:, 3:], -1, 1), q16(np.array([[r] for _, r in stones]), 0, 1), np.array([[names.index(n)] for n, _ in stones], '<u2')], 1)
light = (np.clip(np.concatenate([SA, SB], 1), 0, 1) * 255).astype('u1')
def shape(me):
    me.calc_loop_triangles(); v = np.array([c for w in me.vertices for c in w.co], 'f4').reshape(-1, 3); t = np.array([list(t.vertices) for t in me.loop_triangles], '<u2'); return q16(v, -2.2, 2.2), t
blob, head = b'', []
for me in (*FINE, *PLAIN): v, t = shape(me); head.append([len(v), len(t)]); blob += v.T.tobytes() + t.tobytes()
json.dump({'names': names, 'at': [round(at[n], 3) for n in names], 'reach': [round(reach[n], 3) for n in names], 'count': len(stones), 'shapes': head, 'half': [6.4, 13]}, open(f'{OUT}/rocks.json', 'w')); open(f'{OUT}/rocks.bin', 'wb').write(rows.T.tobytes() + light.T.tobytes() + blob); print(head, len(blob))
# ---------- the skin of the rock: one repeating tile. red: height, green: lightness, blue: grain; the page works out the bumps
N = 512; fy, fx = np.meshgrid(np.fft.fftfreq(N) * N, np.fft.fftfreq(N) * N, indexing='ij'); f = np.hypot(fx, fy); f[0, 0] = 1
def cloud(power, lo=1, hi=256): s = np.fft.fft2(rng.normal(size=(N, N))) / f ** power; s[(f < lo) | (f > hi)] = 0; a = np.real(np.fft.ifft2(s)); return (a - a.mean()) / a.std()
def cells(n, second=False):
    p = rng.random((n, 2)) * N; yy, xx = np.mgrid[0:N, 0:N]; d1 = np.full((N, N), 1e9); d2 = d1.copy()
    for px, py in p: dx = np.abs(xx - px); dy = np.abs(yy - py); d = np.hypot(np.minimum(dx, N - dx), np.minimum(dy, N - dy)); n1 = np.minimum(d1, d); d2 = np.where(d < d1, d1, np.minimum(d2, d)); d1 = n1
    return d2 - d1 if second else d1
soft = lambda a, lo, hi: np.clip((a - lo) / (hi - lo), 0, 1); warp = cloud(2.2, 1, 12) * 9; yy, xx = np.mgrid[0:N, 0:N]
roll = lambda a: a[(yy + warp.astype(int)) % N, (xx + np.roll(warp, 77, 0).astype(int)) % N]
crack = roll(cells(26, True)); chips = roll(cells(420, True)); height = cloud(1.75, 2) * .20 + cloud(1.2, 14) * .10 - np.exp(-crack / 2.2) * .8 - np.exp(-chips / 1.2) * .16
light_ = cloud(1.7, 1, 90) * .16 + cloud(.7, 20) * .10 - np.exp(-crack / 3.) * .35; grain = np.where(roll(cells(1500)) < 2.6 + cloud(1.5, 2, 40) * .8, 1., 0.) * (cloud(1.6, 1, 16) > .2) + cloud(.3, 60) * .06
im = np.stack([np.clip(.62 + height * .30, 0, 1), np.clip(.56 + light_, 0, 1), np.clip(.15 + grain * .75, 0, 1)], -1); open(f'{OUT}/rock.ppm', 'wb').write(f'P6\n{N} {N}\n255\n'.encode() + (im * 255).astype('u1').tobytes())
