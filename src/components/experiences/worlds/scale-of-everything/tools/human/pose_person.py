"""Pose the student: lying on the back on the grass, head to the east, a book open face-down on the
chest, the right forearm across the forehead, the left hand flat on the grass with the back up.

World axes = the ground frame of the scale graph: x east, y north, z up, metres; the origin is
the HOME point (the skin patch on the back of the left hand) projected to the ground.

  Blender --background person_rest.blend --python pose_person.py -- out=person_posed.blend [preview=dir]
"""
import math
import os
import sys

import bpy
from mathutils import Matrix, Quaternion, Vector

sys.path.insert(0, os.path.dirname(__file__))
from mpfb_env import args  # noqa: E402
from sun import SUN_ENU  # noqa: E402

A = args()
OUT = os.path.expanduser(A.get("out", "~/sow/tmp/soe-human/blend/person_posed.blend"))
PREVIEW = A.get("preview")

rig = bpy.data.objects["body.rig"]
body = bpy.data.objects["body"]
bpy.context.view_layer.objects.active = rig
bpy.ops.object.mode_set(mode="POSE")
P = rig.pose.bones


def upd():
    bpy.context.view_layer.update()


def V(*a):
    return Vector(a).normalized()


def rotate_about(pb, axis, angle, pivot=None):
    """Rotate a pose bone (and so its children) about an armature-space axis through its head."""
    h = pivot if pivot is not None else pb.head.copy()
    R = Quaternion(axis.normalized(), angle).to_matrix().to_4x4()
    pb.matrix = Matrix.Translation(h) @ R @ Matrix.Translation(-h) @ pb.matrix
    upd()


def aim(name, d, twist=0.0):
    pb = P[name]
    c = (pb.tail - pb.head).normalized()
    d = d.normalized()
    q = c.rotation_difference(d)
    h = pb.head.copy()
    pb.matrix = Matrix.Translation(h) @ q.to_matrix().to_4x4() @ Matrix.Translation(-h) @ pb.matrix
    upd()
    if twist:
        rotate_about(pb, d, twist)


def hand_frame(side):
    """(fingers, thumbward, dorsal) of a hand in armature space from its bones."""
    s = "." + side
    wrist = P["wrist" + s].head
    k2 = P["finger2-1" + s].head
    k5 = P["finger5-1" + s].head
    f = ((k2 + k5) / 2 - wrist).normalized()
    t = (k2 - k5).normalized()
    t = (t - f * t.dot(f)).normalized()
    dorsal = t.cross(f) if side == "L" else f.cross(t)
    return f, t, dorsal.normalized()


def twist_to(bone, side, want_dorsal):
    """Twist `bone` about its own axis so the hand's back faces `want_dorsal` as closely as it can."""
    pb = P[bone]
    ax = (pb.tail - pb.head).normalized()
    _, _, n = hand_frame(side)
    a = n - ax * n.dot(ax)
    b = want_dorsal - ax * want_dorsal.dot(ax)
    ang = a.angle(b)
    if a.cross(b).dot(ax) < 0:
        ang = -ang
    rotate_about(pb, ax, ang)


# ---- the pose, in the standing armature frame: x = the boy's left, -y = his front, z = up ----
# After lying down (below), his front (-y) faces the sky and his back (+y) the grass.

# Left arm along the side, resting on the grass (+y is toward the ground once lying).
aim("upperarm01.L", V(0.20, 0.10, -1))
aim("upperarm02.L", V(0.20, 0.12, -1))
aim("lowerarm01.L", V(0.16, 0.16, -1))
aim("lowerarm02.L", V(0.16, 0.16, -1))
twist_to("lowerarm02.L", "L", V(0.0, -1.0, 0.0))  # back of the hand to the sky
aim("wrist.L", V(0.22, 0.10, -1))
twist_to("lowerarm02.L", "L", V(0.0, -1.0, 0.0))

# Right arm raised, forearm across the forehead (shading the eyes).
aim("upperarm01.R", V(-0.55, -0.30, 0.78))
aim("upperarm02.R", V(-0.55, -0.30, 0.78))
aim("lowerarm01.R", V(0.92, -0.38, 0.12))
aim("lowerarm02.R", V(0.92, -0.38, 0.12))
twist_to("lowerarm02.R", "R", V(-0.15, -0.9, 0.3))
aim("wrist.R", V(0.9, -0.2, 0.1))

# Legs: the left straight, the right crossed over it at the ankle.
aim("upperleg01.L", V(0.03, 0.0, -1))
aim("upperleg02.L", V(0.04, 0.0, -1))
aim("lowerleg01.L", V(0.03, 0.03, -1))
aim("lowerleg02.L", V(0.03, 0.03, -1))
aim("upperleg01.R", V(0.10, -0.05, -1))
aim("upperleg02.R", V(0.12, -0.06, -1))
aim("lowerleg01.R", V(0.14, -0.03, -1))
aim("lowerleg02.R", V(0.14, -0.03, -1))
# Relaxed feet fall outward a little.
rotate_about(P["foot.L"], Vector((0, 0, 1)), math.radians(-18))
rotate_about(P["foot.R"], Vector((0, 0, 1)), math.radians(14))
# Head turned a little toward the raised arm, chin slightly up.
rotate_about(P["neck02"], Vector((0, 0, 1)), math.radians(-8))
rotate_about(P["head"], Vector((1, 0, 0)), math.radians(-6))

bpy.ops.object.mode_set(mode="OBJECT")

# ---- apply the pose to every mesh (keep the result, drop the rig) ----
meshes = [o for o in bpy.data.objects if o.type == "MESH"]
for o in meshes:
    bpy.context.view_layer.objects.active = o
    if o.data.shape_keys:
        o.shape_key_add(name="posed_mix", from_mix=True)
        keys = o.data.shape_keys.key_blocks
        for k in list(keys)[:-1]:
            o.shape_key_remove(k)
        o.shape_key_remove(o.data.shape_keys.key_blocks[0])
    for m in list(o.modifiers):
        print("APPLY", o.name, m.type, m.name)
        bpy.ops.object.modifier_apply(modifier=m.name)
    mw = o.matrix_world.copy()
    o.parent = None
    o.matrix_world = mw
bpy.data.objects.remove(rig, do_unlink=True)

# ---- lie down: face to the sky, head to the east ----
lie = Matrix.Rotation(math.radians(-90), 4, "Z") @ Matrix.Rotation(math.radians(-90), 4, "X")
for o in meshes:
    o.matrix_world = lie @ o.matrix_world
upd()
for o in meshes:
    bpy.context.view_layer.objects.active = o
    o.select_set(True)
bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)

def world_verts(o):
    return [o.matrix_world @ v.co for v in o.data.vertices]

# Rest on the grass: the lowest point 4 mm into the turf.
zmin = min(min(v.z for v in world_verts(o)) for o in meshes)
for o in meshes:
    o.location.z -= zmin + 0.004
upd()
for o in meshes:
    bpy.context.view_layer.objects.active = o
bpy.ops.object.transform_apply(location=True)

# HOME: the back of the left hand (centre of the dorsum between the 2nd-4th metacarpal heads and the wrist).
def vgroup_centroid(o, names):
    idx = {o.vertex_groups[n].index for n in names if n in o.vertex_groups}
    pts = [o.matrix_world @ v.co for v in o.data.vertices if any(g.group in idx and g.weight > 0.5 for g in v.groups)]
    return sum(pts, Vector()) / len(pts), pts

c, pts = vgroup_centroid(body, ["metacarpal1.L", "metacarpal2.L", "metacarpal3.L"])
top = max(p.z for p in pts)
print("HAND DORSUM CENTROID", tuple(round(x, 4) for x in c), "top z", round(top, 4))
shift = Vector((-c.x, -c.y, 0))
for o in meshes:
    o.location += shift
upd()
bpy.ops.object.select_all(action="SELECT")
bpy.ops.object.transform_apply(location=True)
bb = [min(min(v.co[i] for v in o.data.vertices) for o in meshes) for i in range(3)], [max(max(v.co[i] for v in o.data.vertices) for o in meshes) for i in range(3)]
print("BBOX", [round(x, 3) for x in bb[0]], [round(x, 3) for x in bb[1]])

bpy.ops.wm.save_as_mainfile(filepath=OUT)
print("SAVED", OUT)
