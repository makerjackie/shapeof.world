"""Bake the posed student into web assets (run on the M4, Cycles on Metal).

  Blender --background person_posed.blend --python bake_person.py -- out=<dir> [res=4096] [samples=96]

Writes into <dir> (all in the person node's frame: x east, y north, z up, metres, origin on the
ground under the HOME point on the back of the left hand):
  person.blend           the split, atlased, baked scene (for inspection)
  maps/*.exr|png         raw bakes: albedo (source colours), rest position, object-space normal,
                         sun visibility, ambient occlusion, material id
  hand_piece.blend       the left hand cut off at the wrist (under the cuff), for bake_hand.py
  ground.exr             sun visibility + AO on the grass under and around him
Texture authoring (tracksuit colours, the book cover) and the final webp/glb export are done by
author_person.py from these maps, so a colour change never needs a re-bake.
"""
import math
import os
import sys

import bmesh
import bpy
from mathutils import Vector

sys.path.insert(0, os.path.dirname(__file__))
from mpfb_env import args  # noqa: E402
from sun import SUN_ENU  # noqa: E402

A = args()
OUT = os.path.expanduser(A.get("out", "~/sow/tmp/soe-human/bake"))
MAPS = os.path.join(OUT, "maps")
os.makedirs(MAPS, exist_ok=True)
RES = int(A.get("res", 4096))
SAMPLES = int(A.get("samples", 96))

sc = bpy.context.scene
sc.render.engine = "CYCLES"
sc.cycles.device = "GPU"
prefs = bpy.context.preferences.addons["cycles"].preferences
prefs.compute_device_type = "METAL"
prefs.get_devices()
for d in prefs.devices:
    d.use = True
sc.cycles.samples = SAMPLES
sc.render.bake.margin = 8
sc.view_settings.view_transform = "Standard"

HAND_BONES = {"wrist.L"} | {f"metacarpal{i}.L" for i in range(1, 5)} | {f"finger{f}-{j}.L" for f in range(1, 6) for j in (1, 2, 3)}


def dominant(o, v, names, bones):
    best, w = None, 0.0
    for g in v.groups:
        n = names.get(g.group)
        if n in bones and g.weight > w:
            best, w = n, g.weight
    return best


body = bpy.data.objects["body"]
# Smooth the low-poly MakeHuman meshes once (silhouettes are seen at up to ~2000 px).
for o in list(bpy.data.objects):
    if o.type == "MESH" and o.name in ("body", "body.male_casualsuit02", "body.shoes05", "body.short02"):
        bpy.context.view_layer.objects.active = o
        m = o.modifiers.new("smooth", "SUBSURF")
        m.levels = m.render_levels = 1
        m.uv_smooth = "PRESERVE_BOUNDARIES"
        bpy.ops.object.modifier_apply(modifier=m.name)
ALL_BONES = {g.name for g in body.vertex_groups if "." in g.name or g.name.startswith(("spine", "neck", "head", "root", "jaw"))}

# ---------------------------------------------------------------- split off the left hand
names = {g.index: g.name for g in body.vertex_groups}
hand_v = {v.index for v in body.data.vertices if dominant(body, v, names, ALL_BONES) in HAND_BONES}
bpy.context.view_layer.objects.active = body
bpy.ops.object.select_all(action="DESELECT")
body.select_set(True)
bpy.ops.object.mode_set(mode="EDIT")
bm = bmesh.from_edit_mesh(body.data)
bm.faces.ensure_lookup_table()
for f in bm.faces:
    f.select_set(all(v.index in hand_v for v in f.verts))
bmesh.update_edit_mesh(body.data)
# Duplicate the hand faces into their own object (the person keeps none of them: delete after).
bpy.ops.mesh.duplicate()
bpy.ops.mesh.separate(type="SELECTED")
bpy.ops.object.mode_set(mode="OBJECT")
hand = [o for o in bpy.context.selected_objects if o is not body][0]
hand.name = "hand_piece"
bpy.context.view_layer.objects.active = body
bpy.ops.object.mode_set(mode="EDIT")
bm = bmesh.from_edit_mesh(body.data)
bm.faces.ensure_lookup_table()
for f in bm.faces:
    f.select_set(all(v.index in hand_v for v in f.verts))
bmesh.update_edit_mesh(body.data)
bpy.ops.mesh.delete(type="FACE")
bpy.ops.object.mode_set(mode="OBJECT")
print("HAND PIECE", len(hand.data.vertices), "verts")

# Save the hand piece alone for bake_hand.py.
keep = {hand.name}
hand_path = os.path.join(OUT, "hand_piece.blend")
bpy.data.libraries.write(hand_path, {hand} | {m for m in hand.data.materials if m}, fake_user=True)
print("SAVED", hand_path)
# The hand stays in the scene as a shadow caster and occluder (it is not joined into the person).

# ---------------------------------------------------------------- the wrist: where the hand node takes over
# The hand node (bake_hand.py) draws the skin over its whole table: from the fingertips back to
# X_CUT along the forearm (under the sleeve). The person keeps the sleeve whole and drops its own
# skin there, so the two never overlap where they can be seen.
import json  # noqa: E402

hf = json.load(open(os.path.expanduser(A.get("hand", "~/sow/tmp/soe-human/hand/hand_frame.json"))))
O = Vector((0.0, 0.0, hf["h0"]))
cy, sy = math.cos(-hf["yaw"]), math.sin(-hf["yaw"])
hx0, hx1, hy0, hy1 = hf["rect"]
X_CUT = hx0 + 0.005


def in_hand_frame(co):
    d = co - O
    return Vector((cy * d.x - sy * d.y, sy * d.x + cy * d.y, d.z))


suit = bpy.data.objects["body.male_casualsuit02"]
cuff = min((v.co - O).length for v in suit.data.vertices)
bpy.context.view_layer.objects.active = body
bpy.ops.object.mode_set(mode="EDIT")
bm = bmesh.from_edit_mesh(body.data)


def owned_by_hand(v):
    p = in_hand_frame(v.co)
    return p.x > X_CUT and hy0 - 0.01 < p.y < hy1 + 0.01 and p.z < 0.06


for f in bm.faces:
    f.select_set(any(owned_by_hand(v) for v in f.verts))
bmesh.update_edit_mesh(body.data)
bpy.ops.mesh.delete(type="FACE")
bpy.ops.object.mode_set(mode="OBJECT")
R_WRIST = -X_CUT
print("CUFF", round(cuff, 4), "X_CUT", round(X_CUT, 4))

# ---------------------------------------------------------------- the person: drop what is never seen
for n in ("body.eyelashes01", "body.high-poly"):
    if n in bpy.data.objects:
        bpy.data.objects.remove(bpy.data.objects[n], do_unlink=True)
meshes = [o for o in bpy.data.objects if o.type == "MESH" and o is not hand]


def find_images(mat):
    """(diffuse image, normal image) used by an MPFB material, searching node groups too."""
    diff = norm = None
    seen = set()

    def walk(tree):
        nonlocal diff, norm
        if tree is None or tree.name in seen:
            return
        seen.add(tree.name)
        for n in tree.nodes:
            if n.type == "TEX_IMAGE" and n.image:
                nm = n.image.name.lower()
                if "normal" in nm or "nmap" in nm or "norm" in nm:
                    norm = norm or n.image
                elif "ao" in nm.split(".")[0].split("_")[-1:] or nm.endswith("_ao.png"):
                    pass
                else:
                    diff = diff or n.image
            if n.type == "GROUP":
                walk(n.node_tree)

    if mat and mat.node_tree:
        walk(mat.node_tree)
    return diff, norm


# Per-object source info before joining: material -> (diffuse, normal, object kind id).
KINDS = {"body": 1, "body.male_casualsuit02": 2, "body.shoes05": 3, "body.short02": 4, "body.eyebrow001": 5, "book": 6}
src = {}
for o in meshes:
    o.data.uv_layers.active.name = "src"
    for i, m in enumerate(o.data.materials):
        d, nrm = find_images(m)
        src[m.name] = (d, nrm, KINDS.get(o.name, 9))
        print("MAT", o.name, m.name, d.name if d else None, nrm.name if nrm else None)
    # A per-vertex kind attribute survives the join (material slots are kept too).
    a = o.data.attributes.new("kind", "FLOAT", "POINT")
    for i in range(len(o.data.vertices)):
        a.data[i].value = KINDS.get(o.name, 9) / 10.0

bpy.ops.object.select_all(action="DESELECT")
for o in meshes:
    o.select_set(True)
bpy.context.view_layer.objects.active = body
bpy.ops.object.join()
person = body
person.name = "person"

# Faces that lie on the grass and face down are never seen (pitch is limited to 80 deg): drop them.
bpy.ops.object.mode_set(mode="EDIT")
bm = bmesh.from_edit_mesh(person.data)
for f in bm.faces:
    f.select_set(f.normal.z < -0.35 and max(v.co.z for v in f.verts) < 0.035)
bmesh.update_edit_mesh(person.data)
bpy.ops.mesh.delete(type="FACE")
bpy.ops.object.mode_set(mode="OBJECT")
print("PERSON", len(person.data.vertices), "verts", len(person.data.polygons), "faces")
HOLE = min((v.co - O).length for v in person.data.vertices)
json.dump({"cuff": cuff, "rWrist": R_WRIST, "hole": HOLE, "h0": hf["h0"],
           "bbox": [[min(v.co[i] for v in person.data.vertices) for i in range(3)], [max(v.co[i] for v in person.data.vertices) for i in range(3)]],
           "radius": max(v.co.length for v in person.data.vertices)},
          open(os.path.join(OUT, "person_layout.json"), "w"), indent=1)
print("HOLE", round(HOLE, 4))

# ---------------------------------------------------------------- atlas UVs
uv = person.data.uv_layers.new(name="atlas")
person.data.uv_layers.active = uv
bpy.ops.object.mode_set(mode="EDIT")
bpy.ops.mesh.select_all(action="SELECT")
bpy.ops.uv.smart_project(angle_limit=math.radians(60), island_margin=0.0015, area_weight=0.0, scale_to_bounds=True)
bpy.ops.object.mode_set(mode="OBJECT")

# ---------------------------------------------------------------- the grass plane (for AO and cast shadow)
GX0, GX1, GY0, GY1 = -1.35, 1.35, -0.55, 1.25
bpy.ops.mesh.primitive_plane_add(size=1, location=((GX0 + GX1) / 2, (GY0 + GY1) / 2, 0.0))
ground = bpy.context.object
ground.name = "ground"
ground.scale = (GX1 - GX0, GY1 - GY0, 1)
bpy.ops.object.transform_apply(scale=True)

sun_data = bpy.data.lights.new("sun", "SUN")
sun_data.energy = 1.0
sun_data.angle = math.radians(0.53)
sun = bpy.data.objects.new("sun", sun_data)
sc.collection.objects.link(sun)
sun.rotation_mode = "QUATERNION"
sun.rotation_quaternion = Vector((0, 0, 1)).rotation_difference(Vector(SUN_ENU))
world = bpy.data.worlds.new("bake_world")
sc.world = world
world.use_nodes = True
bg = world.node_tree.nodes["Background"]
bg.inputs["Strength"].default_value = 0.0


def new_image(name, w, h, float_=True, alpha=False):
    img = bpy.data.images.new(name, w, h, alpha=alpha, float_buffer=float_)
    img.colorspace_settings.name = "Non-Color"
    return img


def bake_material(kind, target, src_info):
    """A bake material: `kind` in {albedo, normal, rest, id, white}; the target image node active."""
    m = bpy.data.materials.new(f"bake_{kind}")
    m.use_nodes = True
    nt = m.node_tree
    for n in list(nt.nodes):
        nt.nodes.remove(n)
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    tgt = nt.nodes.new("ShaderNodeTexImage")
    tgt.image = target
    d, nrm, kid = src_info if src_info else (None, None, 9)
    uvn = nt.nodes.new("ShaderNodeUVMap")
    uvn.uv_map = "src"
    if kind == "albedo":
        em = nt.nodes.new("ShaderNodeEmission")
        if d:
            t = nt.nodes.new("ShaderNodeTexImage")
            t.image = d
            nt.links.new(uvn.outputs["UV"], t.inputs["Vector"])
            # RGB in linear (the image's own colour space decodes it), alpha into the blue... no: alpha baked separately.
            nt.links.new(t.outputs["Color"], em.inputs["Color"])
        else:
            em.inputs["Color"].default_value = (0.5, 0.5, 0.5, 1)
        nt.links.new(em.outputs["Emission"], out.inputs["Surface"])
    elif kind == "alpha":
        em = nt.nodes.new("ShaderNodeEmission")
        if d:
            t = nt.nodes.new("ShaderNodeTexImage")
            t.image = d
            nt.links.new(uvn.outputs["UV"], t.inputs["Vector"])
            nt.links.new(t.outputs["Alpha"], em.inputs["Color"])
        else:
            em.inputs["Color"].default_value = (1, 1, 1, 1)
        nt.links.new(em.outputs["Emission"], out.inputs["Surface"])
    elif kind == "rest":
        em = nt.nodes.new("ShaderNodeEmission")
        at = nt.nodes.new("ShaderNodeAttribute")
        at.attribute_name = "rest_pos"
        nt.links.new(at.outputs["Vector"], em.inputs["Color"])
        nt.links.new(em.outputs["Emission"], out.inputs["Surface"])
    elif kind == "id":
        em = nt.nodes.new("ShaderNodeEmission")
        at = nt.nodes.new("ShaderNodeAttribute")
        at.attribute_name = "kind"
        nt.links.new(at.outputs["Fac"], em.inputs["Color"])
        nt.links.new(em.outputs["Emission"], out.inputs["Surface"])
    elif kind == "normal":
        bs = nt.nodes.new("ShaderNodeBsdfDiffuse")
        if nrm:
            t = nt.nodes.new("ShaderNodeTexImage")
            t.image = nrm
            t.image.colorspace_settings.name = "Non-Color"
            nt.links.new(uvn.outputs["UV"], t.inputs["Vector"])
            nm = nt.nodes.new("ShaderNodeNormalMap")
            nm.uv_map = "src"
            nm.inputs["Strength"].default_value = 1.0
            nt.links.new(t.outputs["Color"], nm.inputs["Color"])
            nt.links.new(nm.outputs["Normal"], bs.inputs["Normal"])
        nt.links.new(bs.outputs["BSDF"], out.inputs["Surface"])
    else:  # white diffuse (AO, shadow)
        bs = nt.nodes.new("ShaderNodeBsdfDiffuse")
        bs.inputs["Color"].default_value = (1, 1, 1, 1)
        nt.links.new(bs.outputs["BSDF"], out.inputs["Surface"])
    nt.nodes.active = tgt
    return m


slot_src = [src.get(m.name) if m else None for m in person.data.materials]


def bake(kind, bake_type, target, obj=None, **kw):
    obj = obj or person
    mats = [bake_material(kind, target, slot_src[i] if obj is person else None) for i in range(max(1, len(obj.data.materials)))]
    # Swap slot by slot: clearing the material list would clamp every face's material index to 0.
    old = list(obj.data.materials)
    if not old:
        obj.data.materials.append(mats[0])
    else:
        for i, m in enumerate(mats):
            obj.data.materials[i] = m
    bpy.ops.object.select_all(action="DESELECT")
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.bake(type=bake_type, use_clear=True, margin=8, **kw)
    if not old:
        obj.data.materials.clear()
    else:
        for i, m in enumerate(old):
            obj.data.materials[i] = m
    for m in mats:
        bpy.data.materials.remove(m)


def save(img, name):
    p = os.path.join(MAPS, name)
    img.filepath_raw = p
    img.file_format = "OPEN_EXR"
    img.save()
    print("BAKED", name)


# The ground must not be in the person's albedo/normal/rest bakes but must occlude in AO/shadow.
ground.hide_render = True
for kind, btype, extra in (("albedo", "EMIT", {}), ("alpha", "EMIT", {}), ("rest", "EMIT", {}), ("id", "EMIT", {})):
    img = new_image(f"person_{kind}", RES, RES)
    bake(kind, btype, img, **extra)
    save(img, f"person_{kind}.exr")
img = new_image("person_normal", RES // 2, RES // 2)
sc.render.bake.normal_space = "OBJECT"
bake("normal", "NORMAL", img)
save(img, "person_normal.exr")
img = new_image("person_gnormal", RES // 2, RES // 2)
bake("white", "NORMAL", img)
save(img, "person_gnormal.exr")

ground.hide_render = False
gm = bpy.data.materials.new("ground_white")
gm.use_nodes = True
gm.node_tree.nodes["Principled BSDF"].inputs["Base Color"].default_value = (0.2, 0.3, 0.1, 1)
ground.data.materials.append(gm)
sc.world.light_settings.distance = 0.35
for kind, btype in (("ao", "AO"), ("sun", "SHADOW")):
    img = new_image(f"person_{kind}", RES // 2, RES // 2)
    if btype == "DIFFUSE":
        sc.render.bake.use_pass_direct = True
        sc.render.bake.use_pass_indirect = False
        sc.render.bake.use_pass_color = False
    bake("white", btype, img)
    save(img, f"person_{kind}.exr")

# ---------------------------------------------------------------- the grass: cast shadow and contact AO
def bake_ground(tag, x0, x1, y0, y1, w):
    """Sun visibility and AO on the grass in the rectangle [x0,x1]x[y0,y1] (person metres)."""
    # a unit plane's mesh, placed and sized by its object transform only
    ground.data.vertices.foreach_set("co", [-0.5, -0.5, 0, 0.5, -0.5, 0, -0.5, 0.5, 0, 0.5, 0.5, 0][: 3 * len(ground.data.vertices)])
    ground.data.update()
    ground.location = ((x0 + x1) / 2, (y0 + y1) / 2, 0)
    ground.scale = (x1 - x0, y1 - y0, 1)
    bpy.context.view_layer.update()
    print("GROUND PLANE", tag, tuple(round(v, 4) for v in ground.dimensions), tuple(round(v, 4) for v in ground.location))
    assert abs(ground.dimensions.x - (x1 - x0)) < 1e-4 and abs(ground.dimensions.y - (y1 - y0)) < 1e-4
    h = int(round(w * (y1 - y0) / (x1 - x0)))
    for kind, btype in (("ao", "AO"), ("sun", "SHADOW")):
        img = new_image(f"{tag}_{kind}", w, h)
        ground.data.materials[0] = bake_material("white", img, None)
        bpy.ops.object.select_all(action="DESELECT")
        ground.select_set(True)
        bpy.context.view_layer.objects.active = ground
        bpy.ops.object.bake(type=btype, use_clear=True, margin=0)
        save(img, f"{tag}_{kind}.exr")
    print("GROUND RECT", tag, x0, x1, y0, y1, w, h)


bake_ground("ground", GX0, GX1, GY0, GY1, int(A.get("gres", 2048)))
bake_ground("groundhand", -0.16, 0.16, -0.12, 0.12, int(A.get("hres", 2048)))

bpy.ops.wm.save_as_mainfile(filepath=os.path.join(OUT, "person.blend"))
print("DONE")
