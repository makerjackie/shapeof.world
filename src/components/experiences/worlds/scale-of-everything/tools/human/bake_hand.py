"""The left hand (the inward entry point) as maps in the HAND NODE's frame, rendered straight down.

  Blender --background person_posed.blend --python bake_hand.py -- out=<dir> [mmpx=0.05]

Hand frame (engine contract): x toward the fingertips, y across with the thumb on -y, z up; origin
over the HOME point (middle of the back of the hand, x,y = 0 in the person frame) at height h0 so
that the back of the hand over the dead-cell patch centre is at z = +0.020 m (surface.ts plateau).

Renders (orthographic, emission only, so no lighting is baked) of the bare left arm's skin:
  albedo  the MakeHuman skin colour
  normal  object-space normal in the hand frame (0..1 encoded)
  height  z in the hand frame (metres, float EXR)
  nail    1 on the fingernails
Writes <dir>/hand_render_*.exr and <dir>/hand_frame.json (yaw, h0, rect, joints in the hand frame).
author_hand.py turns them into the shipped field table and textures.
"""
import json
import math
import os
import sys

import bpy
from mathutils import Matrix, Vector

sys.path.insert(0, os.path.dirname(__file__))
from mpfb_env import args  # noqa: E402

A = args()
OUT = os.path.expanduser(A.get("out", "~/sow/tmp/soe-human/hand"))
os.makedirs(OUT, exist_ok=True)
MMPX = float(A.get("mmpx", 0.05))
BLEND = bpy.data.filepath
meta = json.load(open(os.path.splitext(BLEND)[0] + ".json"))
J = {k: Vector(v) for k, v in meta["joints"].items()}

# ---- frame: x from the wrist to the middle knuckle, z up (yaw only) ----
fwd = J["finger3-1.L"] - J["wrist.L"]
yaw = math.atan2(fwd.y, fwd.x)
R = Matrix.Rotation(yaw, 4, "Z")  # hand -> person (rotation part)
Ri = R.inverted()
# dead-cell patch centre in the hand frame (surface.ts): skin offset (hand units 0.1 m) + corneo offset (skin units 1e-2 m)
SKIN_IN_HAND = (0.0123, -0.0456, 0.2)
CORNEO_IN_SKIN = (0.1234, 0.0567, 0.0)
corneo = Vector((SKIN_IN_HAND[0] * 0.1 + CORNEO_IN_SKIN[0] * 0.01, SKIN_IN_HAND[1] * 0.1 + CORNEO_IN_SKIN[1] * 0.01, 0.020))
print("YAW deg", round(math.degrees(yaw), 2), "corneo (hand)", tuple(round(x, 5) for x in corneo))

sc = bpy.context.scene
body = bpy.data.objects["body"]
# Smooth the low-poly MakeHuman hand (octagonal fingertips) before it is sampled.
sub = body.modifiers.new("smooth", "SUBSURF")
sub.levels = sub.render_levels = int(A.get("subdiv", 2))
sub.uv_smooth = "PRESERVE_BOUNDARIES"
for o in list(bpy.data.objects):
    if o.type == "MESH" and o is not body:
        o.hide_render = True
# Back of the hand height at the patch centre (person frame), by a ray straight down.
from mathutils.bvhtree import BVHTree  # noqa: E402

dg = bpy.context.evaluated_depsgraph_get()
bvh = BVHTree.FromObject(body, dg)
pc = R @ Vector((corneo.x, corneo.y, 0))
hit = bvh.ray_cast(Vector((pc.x, pc.y, 1.0)), Vector((0, 0, -1)))
h0 = hit[0].z - 0.020
print("DORSUM at patch", round(hit[0].z, 5), "h0", round(h0, 5))
M = Matrix.Translation((0, 0, h0)) @ R  # hand -> person
Mi = M.inverted()

# ---- rectangle: the hand verts (and the wrist under the cuff) in the hand frame ----
names = {g.index: g.name for g in body.vertex_groups}
HAND = {"wrist.L"} | {f"metacarpal{i}.L" for i in range(1, 5)} | {f"finger{f}-{j}.L" for f in range(1, 6) for j in (1, 2, 3)}


def dom(v):
    best, w = None, 0.0
    for g in v.groups:
        n = names.get(g.group)
        if n and n.endswith((".L", ".R")) and g.weight > w:
            best, w = n, g.weight
    return best


hv = [Mi @ v.co for v in body.data.vertices if dom(v) in HAND]
x0 = min(p.x for p in hv) - 0.004
x1 = max(p.x for p in hv) + 0.004
y0 = min(p.y for p in hv) - 0.004
y1 = max(p.y for p in hv) + 0.004
x0 = min(x0, -0.11)  # take in the wrist and the start of the forearm (under the sleeve)
# snap the rectangle to whole millimetres
x0, y0 = math.floor(x0 * 1000) / 1000, math.floor(y0 * 1000) / 1000
x1, y1 = math.ceil(x1 * 1000) / 1000, math.ceil(y1 * 1000) / 1000
W = int(round((x1 - x0) * 1000 / MMPX))
H = int(round((y1 - y0) * 1000 / MMPX))
print("RECT", x0, x1, y0, y1, "px", W, H)

# ---- camera straight down, image x = hand x, image y = hand y ----
cam_d = bpy.data.cameras.new("handcam")
cam_d.type = "ORTHO"
cam_d.ortho_scale = max(x1 - x0, y1 - y0)
cam_d.clip_start = 0.01
cam_d.clip_end = 2.0
cam = bpy.data.objects.new("handcam", cam_d)
sc.collection.objects.link(cam)
c = M @ Vector(((x0 + x1) / 2, (y0 + y1) / 2, 1.0))
cam.matrix_world = Matrix.Translation(c) @ R
sc.camera = cam
sc.render.engine = "CYCLES"
sc.cycles.device = "GPU"
prefs = bpy.context.preferences.addons["cycles"].preferences
prefs.compute_device_type = "METAL"
prefs.get_devices()
for d in prefs.devices:
    d.use = True
sc.cycles.samples = int(A.get("samples", 16))
sc.cycles.pixel_filter_type = "BOX"
sc.cycles.filter_width = 1.0
sc.cycles.use_denoising = False
sc.cycles.max_bounces = 0
sc.render.resolution_x, sc.render.resolution_y = W, H
sc.render.resolution_percentage = 100
sc.render.film_transparent = True
sc.view_settings.view_transform = "Standard"
sc.render.image_settings.file_format = "OPEN_EXR"
sc.render.image_settings.color_depth = "32"
sc.render.image_settings.color_mode = "RGBA"
world = bpy.data.worlds.new("black")
sc.world = world
world.use_nodes = True
world.node_tree.nodes["Background"].inputs["Strength"].default_value = 0.0


def find_diffuse(mat):
    seen = set()

    def walk(tree):
        if tree is None or tree.name in seen:
            return None
        seen.add(tree.name)
        for n in tree.nodes:
            if n.type == "TEX_IMAGE" and n.image and "normal" not in n.image.name.lower():
                return n.image
            if n.type == "GROUP":
                r = walk(n.node_tree)
                if r:
                    return r
        return None

    return walk(mat.node_tree) if mat and mat.node_tree else None


src_imgs = [find_diffuse(m) for m in body.data.materials]
uvname = body.data.uv_layers.active.name


def pass_material(kind, slot):
    m = bpy.data.materials.new(f"pass_{kind}_{slot}")
    m.use_nodes = True
    nt = m.node_tree
    for n in list(nt.nodes):
        nt.nodes.remove(n)
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    em = nt.nodes.new("ShaderNodeEmission")
    nt.links.new(em.outputs["Emission"], out.inputs["Surface"])
    if kind == "albedo":
        img = src_imgs[slot]
        if img:
            t = nt.nodes.new("ShaderNodeTexImage")
            t.image = img
            uv = nt.nodes.new("ShaderNodeUVMap")
            uv.uv_map = uvname
            nt.links.new(uv.outputs["UV"], t.inputs["Vector"])
            nt.links.new(t.outputs["Color"], em.inputs["Color"])
    elif kind == "normal":
        geo = nt.nodes.new("ShaderNodeNewGeometry")
        rot = nt.nodes.new("ShaderNodeVectorRotate")
        rot.rotation_type = "Z_AXIS"
        rot.inputs["Angle"].default_value = -yaw
        nt.links.new(geo.outputs["Normal"], rot.inputs["Vector"])
        mad = nt.nodes.new("ShaderNodeVectorMath")
        mad.operation = "MULTIPLY_ADD"
        mad.inputs[1].default_value = (0.5, 0.5, 0.5)
        mad.inputs[2].default_value = (0.5, 0.5, 0.5)
        nt.links.new(rot.outputs["Vector"], mad.inputs[0])
        nt.links.new(mad.outputs["Vector"], em.inputs["Color"])
    elif kind == "height":
        geo = nt.nodes.new("ShaderNodeNewGeometry")
        sep = nt.nodes.new("ShaderNodeSeparateXYZ")
        nt.links.new(geo.outputs["Position"], sep.inputs["Vector"])
        sub = nt.nodes.new("ShaderNodeMath")
        sub.operation = "SUBTRACT"
        sub.inputs[1].default_value = h0
        nt.links.new(sep.outputs["Z"], sub.inputs[0])
        nt.links.new(sub.outputs["Value"], em.inputs["Color"])
    elif kind == "nail":
        v = 1.0 if "fingernail" in body.data.materials[slot].name else 0.0
        em.inputs["Color"].default_value = (v, v, v, 1)
    return m


orig = list(body.data.materials)
for kind in ("albedo", "normal", "height", "nail"):
    for i in range(len(orig)):
        body.data.materials[i] = pass_material(kind, i)
    sc.render.filepath = os.path.join(OUT, f"hand_render_{kind}.exr")
    bpy.ops.render.render(write_still=True)
    print("RENDERED", kind)
for i, m in enumerate(orig):
    body.data.materials[i] = m

joints = {k: list(Mi @ v) for k, v in J.items()}
json.dump({
    "yaw": yaw, "h0": h0, "rect": [x0, x1, y0, y1], "px": [W, H], "mmpx": MMPX,
    "corneo": list(corneo), "joints": joints,
}, open(os.path.join(OUT, "hand_frame.json"), "w"), indent=1)
print("DONE")
