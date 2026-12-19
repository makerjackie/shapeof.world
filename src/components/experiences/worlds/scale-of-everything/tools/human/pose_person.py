"""Pose the student: lying on the back on the grass, head to the east, an open book on his chest,
right knee up, right elbow out with the hand on the grass by his hip, head turned a little to his
right, the left hand flat on the grass with the back of the hand up (the HOME point).

World axes = the scale graph's person frame: x east, y north, z up, metres, ground at z = 0.
Lying with the head to the east puts his left side to the south, so the left hand lies on the
sunny side (the Sun is in the south-south-east) and the body's shadow falls away from it.

  Blender --background person_rest.blend --python pose_person.py -- out=person_posed.blend
"""
import math
import os
import sys

import bpy
from mathutils import Matrix, Quaternion, Vector

sys.path.insert(0, os.path.dirname(__file__))
from mpfb_env import args  # noqa: E402

A = args()
OUT = os.path.expanduser(A.get("out", "~/sow/tmp/soe-human/blend/person_posed.blend"))

rig = bpy.data.objects["body.rig"]
BONES = {b.name for b in rig.data.bones}


def dominant_bone(v, names):
    """The bone group with the largest weight on vertex v (ignores MakeHuman's helper/mask groups)."""
    best, w = None, 0.0
    for g in v.groups:
        n = names.get(g.group)
        if n in BONES and g.weight > w:
            best, w = n, g.weight
    return best
meshes = [o for o in bpy.data.objects if o.type == "MESH"]

# Keep each vertex's rest position (metres, standing frame) for texture authoring later.
for o in meshes:
    a = o.data.attributes.new("rest_pos", "FLOAT_VECTOR", "POINT")
    for i, v in enumerate(o.data.vertices):
        a.data[i].vector = o.matrix_world @ v.co

# Lie down first (object transform), then pose in world coordinates.
LIE = Matrix.Rotation(math.radians(-90), 4, "Z") @ Matrix.Rotation(math.radians(-90), 4, "X")
rig.matrix_world = LIE @ rig.matrix_world

bpy.context.view_layer.objects.active = rig
bpy.ops.object.mode_set(mode="POSE")
P = rig.pose.bones
W = rig.matrix_world
Wi = W.inverted()
W3 = W.to_3x3()
W3i = W3.inverted()


def upd():
    bpy.context.view_layer.update()


def V(*a):
    return Vector(a).normalized()


def head(n):
    return W @ P[n].head


def tail(n):
    return W @ P[n].tail


def rotate_world(n, axis, angle, pivot=None):
    """Rotate pose bone n (and its children) about a world axis through `pivot` (default: its head)."""
    pb = P[n]
    h = Wi @ (pivot if pivot is not None else head(n))
    ax = (W3i @ axis).normalized()
    R = Quaternion(ax, angle).to_matrix().to_4x4()
    pb.matrix = Matrix.Translation(h) @ R @ Matrix.Translation(-h) @ pb.matrix
    upd()


def aim(n, d, twist=0.0):
    c = (tail(n) - head(n)).normalized()
    d = d.normalized()
    ax = c.cross(d)
    if ax.length > 1e-9:
        rotate_world(n, ax, c.angle(d))
    if twist:
        rotate_world(n, d, twist)


def hand_frame(side):
    s = "." + side
    wrist = head("wrist" + s)
    k2 = head("finger2-1" + s)
    k5 = head("finger5-1" + s)
    f = ((k2 + k5) / 2 - wrist).normalized()
    t = (k2 - k5).normalized()
    t = (t - f * t.dot(f)).normalized()
    dorsal = t.cross(f) if side == "L" else f.cross(t)
    return f, t, dorsal.normalized()


def twist_to(n, side, want):
    ax = (tail(n) - head(n)).normalized()
    _, _, d = hand_frame(side)
    a = d - ax * d.dot(ax)
    b = want - ax * want.dot(ax)
    ang = a.angle(b)
    if a.cross(b).dot(ax) < 0:
        ang = -ang
    rotate_world(n, ax, ang)


def curl(side, fingers, angle):
    """Flex finger joints toward the palm by `angle` each (thumb excluded)."""
    for f in fingers:
        for j in (1, 2, 3):
            n = f"finger{f}-{j}.{side}"
            _, t, _ = hand_frame(side)
            # Flexion axis: across the knuckles; sign so that the tips move palmward.
            rotate_world(n, -t if side == "L" else t, angle)


def body_verts(groups, obj=None):
    """World positions of evaluated body vertices whose strongest group is one of `groups`."""
    obj = obj or bpy.data.objects["body"]
    dg = bpy.context.evaluated_depsgraph_get()
    ev = obj.evaluated_get(dg)
    me = ev.to_mesh()
    names = {g.index: g.name for g in obj.vertex_groups}
    out = []
    for v in me.vertices:
        if dominant_bone(v, names) in groups:
            out.append(ev.matrix_world @ v.co)
    ev.to_mesh_clear()
    return out


# ---- left arm: along the body toward the feet (-x), on the grass on his left (south, -y) ----
aim("upperarm01.L", V(-1, -0.20, -0.20))
aim("upperarm02.L", V(-1, -0.20, -0.20))
aim("lowerarm01.L", V(-1, -0.10, -0.06))
aim("lowerarm02.L", V(-1, -0.10, -0.06))
twist_to("lowerarm02.L", "L", Vector((0, 0, 1)))
aim("wrist.L", V(-1, -0.02, -0.02))
twist_to("lowerarm02.L", "L", Vector((0, 0, 1)))
# Fingers a little closer together (relaxed), slightly flexed.
f_, t_, d_ = hand_frame("L")
for f, ang in ((2, 3.0), (4, -2.5), (5, -5.0)):
    rotate_world(f"finger{f}-1.L", d_, math.radians(ang))  # + moves the tip away from the thumb
curl("L", (2, 3, 4, 5), math.radians(4))

def all_zmin():
    dg = bpy.context.evaluated_depsgraph_get()
    z = 1e9
    for o in meshes:
        ev = o.evaluated_get(dg)
        me = ev.to_mesh()
        z = min(z, min((ev.matrix_world @ v.co).z for v in me.vertices))
        ev.to_mesh_clear()
    return z

# ---- the open book on his chest (built now, while the right arm is still out to the side) ----
from book import make_book, top_of  # noqa: E402
spine = [p for p in body_verts([n for n in BONES if n.startswith("spine")])]
ztop = max(p.z for p in spine)
chest = [p for p in spine if p.z > ztop - 0.02]
C = sum(chest, Vector()) / len(chest)
print("CHEST TOP", tuple(round(x, 3) for x in C))
BOOK_XY = (C.x - 0.15, C.y + 0.01)  # on the sternum, below the collar
bpy.ops.object.mode_set(mode="OBJECT")
ARMS = ("upperarm", "lowerarm", "wrist", "metacarpal", "finger", "clavicle", "shoulder")
def on_arm(o, v):
    b = dominant_bone(v, {g.index: g.name for g in o.vertex_groups})
    return bool(b) and b.startswith(ARMS)
book = make_book(BOOK_XY, [o for o in meshes if o.name in ("body", "body.male_casualsuit02")], on_arm)
bpy.context.view_layer.objects.active = rig
bpy.ops.object.mode_set(mode="POSE")

# ---- right arm: elbow out on the grass, the hand back in beside his hip, palm down ----
aim("upperarm01.R", V(-0.35, 0.90, -0.20))
aim("upperarm02.R", V(-0.35, 0.90, -0.20))
aim("lowerarm01.R", V(-0.85, -0.45, -0.08))
aim("lowerarm02.R", V(-0.85, -0.45, -0.08))
twist_to("lowerarm02.R", "R", Vector((0, 0, 1)))
aim("wrist.R", V(-0.92, -0.30, -0.04))
twist_to("lowerarm02.R", "R", Vector((0, 0, 1)))
curl("R", (2, 3, 4, 5), math.radians(20))
print("RIGHT ELBOW", tuple(round(x, 3) for x in head("lowerarm01.R")), "WRIST", tuple(round(x, 3) for x in head("wrist.R")))

# ---- legs: the left one straight and rolled outward (toes out), the right knee up, foot flat ----
aim("upperleg01.L", V(-1, -0.04, 0.0))
aim("upperleg02.L", V(-1, -0.06, 0.0))
aim("lowerleg01.L", V(-1, -0.05, -0.02))
aim("lowerleg02.L", V(-1, -0.05, -0.02))
rotate_world("upperleg01.L", Vector((1, 0, 0)), math.radians(32))  # + turns the toes south (out)
rotate_world("foot.L", Vector((1, 0, 0)), math.radians(6))
aim("upperleg01.R", V(-0.62, 0.10, 0.78))
aim("upperleg02.R", V(-0.62, 0.10, 0.78))
aim("lowerleg01.R", V(-0.60, 0.02, -0.80))
aim("lowerleg02.R", V(-0.60, 0.02, -0.80))
aim("foot.R", V(-1, 0.06, -0.04))
SHOES = next(o for o in meshes if "shoe" in o.name.lower())
FOOT_R = {n for n in BONES if n.endswith(".R") and (n.startswith("foot") or n.startswith("toe"))}
# Head: turned a little to his right (north), chin slightly up.
rotate_world("neck02", Vector((1, 0, 0)), math.radians(-14))
rotate_world("head", Vector((0, 1, 0)), math.radians(5))

# ---- settle: rest the left arm and hand on the grass ----
def drop(bone, groups, target=0.006, iters=4):
    for _ in range(iters):
        pts = body_verts(groups)
        if not pts:
            return
        zmin = min(p.z for p in pts)
        far = max(pts, key=lambda p: (p - head(bone)).length)
        arm = far - head(bone)
        ax = arm.cross(Vector((0, 0, 1)))
        if ax.length < 1e-6 or arm.length < 1e-6:
            return
        rotate_world(bone, ax.normalized(), -math.asin(max(-0.5, min(0.5, (zmin - target) / arm.length))))
    print("DROP", bone, "zmin-target before last step", round(zmin - target, 4), "after", round(min(p.z for p in body_verts(groups)) - target, 4))

LOWER = ["lowerarm01.L", "lowerarm02.L"]
HAND = ["wrist.L", "metacarpal1.L", "metacarpal2.L", "metacarpal3.L", "metacarpal4.L"] + [f"finger{f}-{j}.L" for f in range(1, 6) for j in (1, 2, 3)]
bpy.ops.object.mode_set(mode="OBJECT")
upd()
# Ground level for now: the lowest point of the whole body (the back of the head/shoulders/heels).
zg = all_zmin()
print("GROUND (lowest body z)", round(zg, 4))
LOWER_R = ["lowerarm01.R", "lowerarm02.R"]
HAND_R = [n.replace(".L", ".R") for n in ["wrist.L", "metacarpal1.L", "metacarpal2.L", "metacarpal3.L", "metacarpal4.L"] + [f"finger{f}-{j}.L" for f in range(1, 6) for j in (1, 2, 3)]]
bpy.context.view_layer.objects.active = rig
bpy.ops.object.mode_set(mode="POSE")
drop("upperarm01.L", LOWER, zg + 0.012)
drop("upperarm01.R", LOWER_R, zg + 0.012)
drop("lowerarm01.R", HAND_R, zg + 0.006)
drop("lowerarm01.L", HAND, zg + 0.004)
# Right sole flat on the grass: raise or lower the knee (the whole leg about the hip) until it touches.

# Flatten the hand: the finger pads, the knuckle line, the heel of the palm and the thumb all on the
# grass. Newton steps on each angle with a numerical derivative (no sign conventions to get wrong).
def zmin_of(groups):
    pts = body_verts(groups)
    return min(p.z for p in pts) if pts else 0.0


def zero(bone, axis, fn, step=0.08, iters=8, tol=0.0008):
    for _ in range(iters):
        v0 = fn()
        if abs(v0) < tol:
            break
        rotate_world(bone, axis, step)
        d = (fn() - v0) / step
        rotate_world(bone, axis, -step)
        if abs(d) < 1e-5:
            break
        ang = max(-0.35, min(0.35, -v0 / d))
        rotate_world(bone, axis, ang)
        step = max(0.01, abs(ang) / 2)
    return fn()


r0 = zero("upperleg01.R", Vector((0, 1, 0)), lambda: min(p.z for p in body_verts(FOOT_R, SHOES)) - (zg + 0.002))
print("KNEE solve residual", round(r0, 4), "knee", tuple(round(x, 3) for x in head("lowerleg01.R")))
TIPS = [f"finger{f}-3.L" for f in (2, 3, 4, 5)]
PALM = ["metacarpal2.L", "metacarpal3.L", "metacarpal4.L"]
for _ in range(3):
    f_, t_, _ = hand_frame("L")
    tip_mean = lambda: sum(zmin_of([g]) for g in TIPS) / len(TIPS)
    r1 = zero("wrist.L", t_, lambda: tip_mean() - zmin_of(PALM))
    f_, t_, _ = hand_frame("L")
    r2 = zero("wrist.L", f_, lambda: zmin_of(["metacarpal1.L", "metacarpal2.L"]) - zmin_of(["metacarpal4.L"]))
    f_, t_, d_ = hand_frame("L")
    r3 = zero("finger1-1.L", f_, lambda: zmin_of(["finger1-3.L"]) - zmin_of(PALM))
    drop("lowerarm01.L", HAND, zg + 0.003)
    print("FLATTEN residuals", round(r1, 4), round(r2, 4), round(r3, 4))
bpy.ops.object.mode_set(mode="OBJECT")

# Joint positions of the left hand (for the hand node's frame), before the shift below.
JOINTS = {n: head(n).copy() for n in ["wrist.L", "lowerarm02.L"] + [f"metacarpal{i}.L" for i in range(1, 5)] + [f"finger{f}-{j}.L" for f in range(1, 6) for j in (1, 2, 3)]}
JOINTS.update({n + ":tail": tail(n).copy() for n in [f"finger{f}-3.L" for f in range(1, 6)]})

# ---- apply the pose to every mesh, drop the rig (the book has no rig: it just moves along) ----
for o in meshes:
    bpy.context.view_layer.objects.active = o
    if o.data.shape_keys:
        o.shape_key_add(name="posed_mix", from_mix=True)
        for k in list(o.data.shape_keys.key_blocks)[:-1]:
            o.shape_key_remove(k)
        o.shape_key_remove(o.data.shape_keys.key_blocks[0])
    for m in list(o.modifiers):
        bpy.ops.object.modifier_apply(modifier=m.name)
    mw = o.matrix_world.copy()
    o.parent = None
    o.matrix_world = mw
bpy.data.objects.remove(rig, do_unlink=True)
meshes.append(book)
for o in meshes:
    o.select_set(True)
bpy.context.view_layer.objects.active = meshes[0]
bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)

# Rest on the grass: the palm of the left hand 3 mm into the turf (whatever else is lower sinks into it).
low = sorted(((min(v.co.z for v in o.data.vertices), o.name) for o in meshes))
print("LOWEST", [(n, round(z, 4)) for z, n in low[:4]])
body0 = bpy.data.objects["body"]
nm0 = {g.index: g.name for g in body0.vertex_groups}
zmin = min(v.co.z for v in body0.data.vertices if dominant_bone(v, nm0) in set(HAND)) - 0.001
for o in meshes:
    for v in o.data.vertices:
        v.co.z -= zmin + 0.004

# HOME: middle of the back of the hand, over the 3rd metacarpal (the skin patch of the inward route).
body = bpy.data.objects["body"]
names = {g.index: g.name for g in body.vertex_groups}
def grp(n):
    return [v.co.copy() for v in body.data.vertices if dominant_bone(v, names) == n]
mc = grp("metacarpal2.L") + grp("metacarpal3.L")
c = sum(mc, Vector()) / len(mc)
print("HAND METACARPAL CENTROID", tuple(round(x, 4) for x in c))
hz = [v.co.z for v in body.data.vertices if dominant_bone(v, names) in set(HAND)]
print("HAND Z min/max", round(min(hz), 4), round(max(hz), 4), "of", len(hz))
for o in meshes:
    for v in o.data.vertices:
        v.co.x -= c.x
        v.co.y -= c.y
    o.data.update()
rp = book.data.attributes.new("rest_pos", "FLOAT_VECTOR", "POINT")
for i, v in enumerate(book.data.vertices):
    rp.data[i].vector = v.co
bb0 = [min(min(v.co[i] for v in o.data.vertices) for o in meshes) for i in range(3)]
bb1 = [max(max(v.co[i] for v in o.data.vertices) for o in meshes) for i in range(3)]
print("BBOX", [round(x, 3) for x in bb0], [round(x, 3) for x in bb1])
import json  # noqa: E402
shift = Vector((c.x, c.y, zmin + 0.004))
meta = {n: list(p - shift) for n, p in JOINTS.items()}
with open(os.path.splitext(OUT)[0] + ".json", "w") as fh:
    json.dump({"joints": meta}, fh, indent=1)
print("JOINTS", {n: [round(x, 4) for x in v] for n, v in meta.items()})
bpy.ops.wm.save_as_mainfile(filepath=OUT)
print("SAVED", OUT)
