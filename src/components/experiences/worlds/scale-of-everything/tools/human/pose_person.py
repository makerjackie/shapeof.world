"""Pose the student: lying on the back on the grass, head to the east, the right forearm across the
forehead, the left hand flat on the grass with the back of the hand up (the HOME point).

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

# ---- right arm: raised, forearm across the forehead ----
# Targets from the head itself: the wrist just above the forehead's left half, the elbow beside the
# crown on his right (+y), a little lower than the forearm.
H, T = head("head"), tail("head")
head_pts = body_verts(["head"])
crown_side = [p for p in head_pts if (p - H).dot((T - H).normalized()) > 0.72 * (T - H).length]
fore = max(crown_side, key=lambda p: p.z)
print("FOREHEAD", tuple(round(x, 3) for x in fore))
WRIST = fore + Vector((-0.055, -0.055, 0.06))
ELBOW = Vector((T.x - 0.01, fore.y + 0.19, fore.z - 0.05))
# Raising the arm overhead lifts the shoulder girdle toward the head.
rotate_world("clavicle.R", Vector((0, 0, 1)), math.radians(-22))
rotate_world("shoulder01.R", Vector((0, 0, 1)), math.radians(-12))
aim("upperarm01.R", ELBOW - head("upperarm01.R"))
aim("upperarm02.R", ELBOW - head("upperarm02.R"))
aim("lowerarm01.R", WRIST - head("lowerarm01.R"))
aim("lowerarm02.R", WRIST - head("lowerarm02.R"))
aim("wrist.R", V(-0.25, -0.85, -0.25))
curl("R", (2, 3, 4, 5), math.radians(28))
print("RIGHT ELBOW", tuple(round(x, 3) for x in head("lowerarm01.R")), "WRIST", tuple(round(x, 3) for x in head("wrist.R")))

# ---- legs: straight, a little apart, feet falling outward ----
aim("upperleg01.L", V(-1, -0.03, 0.0))
aim("upperleg02.L", V(-1, -0.05, 0.0))
aim("lowerleg01.L", V(-1, -0.04, -0.02))
aim("lowerleg02.L", V(-1, -0.04, -0.02))
aim("upperleg01.R", V(-1, 0.04, 0.0))
aim("upperleg02.R", V(-1, 0.06, 0.0))
aim("lowerleg01.R", V(-1, 0.03, 0.0))
aim("lowerleg02.R", V(-1, 0.03, 0.0))
rotate_world("foot.L", Vector((1, 0, 0)), math.radians(22))
rotate_world("foot.R", Vector((1, 0, 0)), math.radians(-16))
# Head: a little to his right (toward the raised arm), chin slightly up.
rotate_world("neck02", Vector((1, 0, 0)), math.radians(-7))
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

LOWER = ["lowerarm01.L", "lowerarm02.L"]
HAND = ["wrist.L", "metacarpal1.L", "metacarpal2.L", "metacarpal3.L", "metacarpal4.L"] + [f"finger{f}-{j}.L" for f in range(1, 6) for j in (1, 2, 3)]
bpy.ops.object.mode_set(mode="OBJECT")
upd()
# Ground level for now: the lowest point of the whole body (the back of the head/shoulders/heels).
zg = min(p.z for p in body_verts(BONES))
print("GROUND (lowest body z)", round(zg, 4))
bpy.context.view_layer.objects.active = rig
bpy.ops.object.mode_set(mode="POSE")
drop("upperarm01.L", LOWER, zg + 0.012)
drop("lowerarm01.L", HAND, zg + 0.004)
# Flatten the hand: pitch the wrist so the fingertips and the heel of the palm touch alike.
for _ in range(3):
    tips = body_verts([f"finger{f}-3.L" for f in (2, 3, 4, 5)])
    heel = body_verts(["wrist.L"])
    if tips and heel:
        dz = min(p.z for p in tips) - min(p.z for p in heel)
        f_, t_, _ = hand_frame("L")
        rotate_world("wrist.L", t_, -math.atan2(dz, 0.15))
bpy.ops.object.mode_set(mode="OBJECT")

# ---- apply the pose to every mesh, drop the rig ----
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
for o in meshes:
    o.select_set(True)
bpy.context.view_layer.objects.active = meshes[0]
bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)

# Rest on the grass: the lowest point 4 mm into the turf.
zmin = min(min(v.co.z for v in o.data.vertices) for o in meshes)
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
for o in meshes:
    for v in o.data.vertices:
        v.co.x -= c.x
        v.co.y -= c.y
    o.data.update()
bb0 = [min(min(v.co[i] for v in o.data.vertices) for o in meshes) for i in range(3)]
bb1 = [max(max(v.co[i] for v in o.data.vertices) for o in meshes) for i in range(3)]
print("BBOX", [round(x, 3) for x in bb0], [round(x, 3) for x in bb1])
bpy.ops.wm.save_as_mainfile(filepath=OUT)
print("SAVED", OUT)
