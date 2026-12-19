"""Author the student's textures from the raw bakes and export what the person node ships.

  Blender --background <bake>/person.blend --python author_person.py -- out=<public asset dir> [tex=4096]

Reads <bake>/maps/*.exr (bake_person.py). Writes into out/:
  person.glb            Draco mesh (positions, normals, atlas UV), person frame, z up
  person_albedo.webp    colour (sRGB) + alpha (hair cards): MakeHuman skin normalised to the shared
                        SKIN albedo, the casual suit recoloured into a school tracksuit (navy, white
                        stripes, zip, badge), hair darkened, book and shoes as baked
  person_normal.webp    object-space normal (person frame) incl. the clothes' fold normal map
  person_light.webp     R: sun visibility (shadows, the one Sun), G: ambient occlusion, B: material
  ground_light.webp     R: sun visibility, G: AO on the grass around him (2.7 m x 1.8 m)
  groundhand_light.webp the same, finer, around the left hand (0.32 m x 0.24 m)
and <bake>/person_assets.json (rectangles, sizes) for gen_layout.py.
"""
import json
import os
import subprocess
import sys

import bpy
import numpy as np

sys.path.insert(0, os.path.dirname(__file__))
from mpfb_env import args  # noqa: E402

A = args()
BAKE = os.path.dirname(bpy.data.filepath)
MAPS = os.path.join(BAKE, "maps")
OUT = os.path.expanduser(A["out"])
os.makedirs(OUT, exist_ok=True)
TEX = int(A.get("tex", 4096))
SKIN = np.array([0.4, 0.235, 0.17])
person = bpy.data.objects["person"]


def load(name):
    img = bpy.data.images.load(os.path.join(MAPS, name + ".exr"))
    a = np.array(img.pixels[:], dtype=np.float32).reshape(img.size[1], img.size[0], 4)
    bpy.data.images.remove(img)
    return a


def resize(a, w, h):
    if a.shape[1] == w and a.shape[0] == h:
        return a
    yi = ((np.arange(h) + 0.5) * a.shape[0] / h).astype(int)
    xi = ((np.arange(w) + 0.5) * a.shape[1] / w).astype(int)
    return a[yi][:, xi]


def write(name, rgba, srgb, q, lossless=False):
    img = rgba.copy()
    if srgb:
        c = np.clip(img[..., :3], 0, None)
        img[..., :3] = np.where(c <= 0.0031308, 12.92 * c, 1.055 * np.power(c, 1 / 2.4) - 0.055)
    img = np.clip(img, 0, 1)
    h, w = img.shape[:2]
    b = bpy.data.images.new(name, w, h, alpha=True, float_buffer=False)
    b.colorspace_settings.name = "Non-Color"
    b.pixels.foreach_set(img.astype(np.float32).ravel())
    png = os.path.join(BAKE, name + ".png")
    b.filepath_raw = png
    b.file_format = "PNG"
    b.save()
    out = os.path.join(OUT, name + ".webp")
    cmd = ["cwebp", "-quiet", "-m", "6", "-exact"] + (["-lossless"] if lossless else ["-q", str(q), "-sharp_yuv"]) + [png, "-o", out]
    if rgba.shape[2] == 4 and np.all(rgba[..., 3] > 0.999):
        cmd.insert(1, "-noalpha")
    subprocess.run(cmd, check=True)
    print("WROTE", out, os.path.getsize(out))
    return os.path.getsize(out)


# ---------------------------------------------------------------- the source-UV map (which garment panel)
def bake_uvsrc(res):
    img = bpy.data.images.new("uvsrc", res, res, float_buffer=True)
    mats = []
    old = list(person.data.materials)
    for i in range(len(old)):
        m = bpy.data.materials.new(f"uvsrc{i}")
        m.use_nodes = True
        nt = m.node_tree
        for n in list(nt.nodes):
            nt.nodes.remove(n)
        out = nt.nodes.new("ShaderNodeOutputMaterial")
        em = nt.nodes.new("ShaderNodeEmission")
        uv = nt.nodes.new("ShaderNodeUVMap")
        uv.uv_map = "src"
        nt.links.new(uv.outputs["UV"], em.inputs["Color"])
        nt.links.new(em.outputs["Emission"], out.inputs["Surface"])
        t = nt.nodes.new("ShaderNodeTexImage")
        t.image = img
        nt.nodes.active = t
        person.data.materials[i] = m
        mats.append(m)
    person.data.uv_layers.active = person.data.uv_layers["atlas"]
    sc = bpy.context.scene
    sc.render.engine = "CYCLES"
    sc.cycles.samples = 1
    for o in bpy.data.objects:
        o.select_set(o is person)
    bpy.context.view_layer.objects.active = person
    bpy.ops.object.bake(type="EMIT", use_clear=True, margin=8)
    for i, m in enumerate(old):
        person.data.materials[i] = m
    a = np.array(img.pixels[:], dtype=np.float32).reshape(res, res, 4)
    return a


alb = load("person_albedo")
N = alb.shape[0]
alpha = load("person_alpha")[..., 0]
rest = load("person_rest")[..., :3]
kind = np.round(load("person_id")[..., 0] * 10).astype(int)
uvs = bake_uvsrc(N)
col = alb[..., :3].copy()
print("KINDS", {k: int((kind == k).sum()) for k in range(10)})

# ---------------------------------------------------------------- skin: one albedo for the whole person
skin = kind == 1
lum = col.mean(-1)
m = col[skin & (lum > 0.05)].mean(0)
print("SKIN MEAN", m.round(4))
col[skin] = SKIN + (col[skin] * (SKIN / m) - SKIN) * 0.75

# ---------------------------------------------------------------- tracksuit (from the casual suit)
suit = kind == 2
shirt = suit & (uvs[..., 1] > 0.5)
pants = suit & ~shirt
NAVY = np.array([0.016, 0.026, 0.075])
WHITE = np.array([0.70, 0.70, 0.68])
c0 = col.copy()
r, g, b = c0[..., 0], c0[..., 1], c0[..., 2]
orange = suit & (r > 1.6 * b) & (r > 0.15)
grey = suit & (np.abs(r - b) < 0.06) & (np.abs(g - b) < 0.06) & (lum > 0.25)
base = shirt & ~orange & ~grey
lum_s = c0[base].mean(-1).mean()
shade = np.clip(c0.mean(-1) / max(lum_s, 1e-4), 0.6, 1.4)
col[shirt] = NAVY * (0.75 + 0.25 * shade[shirt])[:, None]


def soft(mask, within):
    """The mask's 3x3 average (anti-aliased edge), kept inside `within`."""
    m = mask.astype(np.float32)
    a = sum(np.roll(np.roll(m, dy, 0), dx, 1) for dy in (-1, 0, 1) for dx in (-1, 0, 1)) / 9.0
    return np.where(within, a, 0.0)[..., None]


w_or = soft(orange, suit)
col = col * (1 - w_or) + WHITE * w_or
# The logo (grey ring and its orange figure) sits on the chest front: cleared to plain navy.
front_sign = np.sign(np.median(rest[grey & shirt][:, 1])) if (grey & shirt).any() else -1.0
rx, ry, rz = rest[..., 0], rest[..., 1], rest[..., 2]
logo_zone = shirt & (ry * front_sign > 0) & (np.abs(rx) < 0.13) & (rz > 1.15) & (rz < 1.48)
col[logo_zone & (orange | grey)] = NAVY
print("FRONT SIGN", front_sign, "logo px", int((logo_zone & (orange | grey)).sum()))
# Zip down the centre front, from the hem to the collar; a puller near the top.
hem = np.percentile(rz[shirt], 2)
neck = np.percentile(rz[shirt & (np.abs(rx) < 0.05) & (ry * front_sign > 0)], 99)
zipz = shirt & (ry * front_sign > 0) & (np.abs(rx) < 0.0045) & (rz > hem) & (rz < neck)
teeth = (np.floor(rz / 0.0025) % 2 == 0)
col[zipz] = np.where(teeth[zipz][:, None], np.array([0.30, 0.30, 0.32]), np.array([0.12, 0.12, 0.14]))
pull = shirt & (ry * front_sign > 0) & (np.abs(rx - 0.004) < 0.004) & (np.abs(rz - (neck - 0.03)) < 0.012)
col[pull] = np.array([0.45, 0.45, 0.48])
# School badge on his left chest (schematic: a white shield with a navy band).
bx, bz = 0.095, neck - 0.12
badge = shirt & (ry * front_sign > 0) & (np.abs(rx - bx) < 0.022) & (rz < bz + 0.024) & (rz > bz - 0.024 + 0.4 * np.abs(rx - bx))
col[badge] = WHITE
col[badge & (np.abs(rz - bz) < 0.005)] = NAVY * 1.5
# Trousers: navy, two white stripes down the outer side of each leg.
col[pants] = NAVY * (0.85 + 0.15 * np.clip(shade[pants], 0.6, 1.4))[:, None]
side = np.sign(rx)
zb = np.floor(rz / 0.02).astype(int)
stripe = np.zeros_like(pants)
for sgn in (-1, 1):
    sel = pants & (side == sgn) & (rz < hem + 0.02)
    if not sel.any():
        continue
    # The leg's centre and half-width as smooth functions of height (robust per-2 cm extents, then
    # a cubic fit), so the stripes run straight down the outer seam with no steps between bins.
    zs, cs, rs = [], [], []
    for z in np.unique(zb[sel]):
        xs = rx[sel & (zb == z)]
        if xs.size < 50:
            continue
        lo, hi = np.percentile(xs, 2), np.percentile(xs, 98)
        if hi - lo < 0.04:
            continue
        zs.append((z + 0.5) * 0.02)
        cs.append(0.5 * (lo + hi))
        rs.append(0.5 * (hi - lo))
    zs, cs, rs = map(np.array, (zs, cs, rs))
    cfit = np.polyfit(zs, cs, 3)
    rfit = np.polyfit(zs, rs, 3)
    zz = np.clip(rz[sel], zs.min(), zs.max())
    o = (rx[sel] - np.polyval(cfit, zz)) * sgn / np.polyval(rfit, zz)
    stripe[sel] = ((o > 0.80) & (o < 0.88)) | ((o > 0.92) & (o < 1.02))
w_st = soft(stripe, pants)
col = col * (1 - w_st) + WHITE * w_st
# Ribbed cuffs and collar: a fine darker band pattern at the garment openings.
cuffs = shirt & (rz < hem + 0.04)
col[cuffs] *= (0.9 + 0.1 * (np.floor(rx / 0.002) % 2))[cuffs][:, None]
print("TRACKSUIT px shirt", int(shirt.sum()), "pants", int(pants.sum()), "stripes", int(stripe.sum()))

# ---------------------------------------------------------------- hair and brows: black-brown
for k_, tone in ((4, np.array([0.030, 0.022, 0.018])), (5, np.array([0.03, 0.022, 0.018]))):
    sel = kind == k_
    if sel.any():
        l_ = col[sel].mean(-1)
        col[sel] = tone * np.clip(l_ / max(l_.mean(), 1e-4), 0.4, 2.2)[:, None]

sizes = {}
sizes["person_albedo.webp"] = write("person_albedo", np.concatenate([col, alpha[..., None]], -1), True, 88)

# ---------------------------------------------------------------- normal, light
nrm = load("person_normal")[..., :3]
nn = nrm / (np.linalg.norm(nrm, axis=-1, keepdims=True) + 1e-9)
sizes["person_normal.webp"] = write("person_normal", np.concatenate([nn * 0.5 + 0.5, np.ones(nn.shape[:2] + (1,))], -1), False, 90)
sun = load("person_sun")[..., 0]
ao = load("person_ao")[..., 0]
kk = resize(kind[..., None].astype(np.float32), sun.shape[1], sun.shape[0])[..., 0]
light = np.stack([np.clip(sun, 0, 1), np.clip(ao, 0, 1), kk / 8.0, np.ones_like(sun)], -1)
sizes["person_light.webp"] = write("person_light", light, False, 90)
meta = {}


def box(a, r):
    """Separable box blur of radius r px (edge-clamped): takes the path tracer's grain off the maps."""
    if r <= 0:
        return a
    for ax in (0, 1):
        p_ = np.pad(a, [(r, r) if i == ax else (0, 0) for i in range(a.ndim)], mode="edge")
        c = np.cumsum(p_, axis=ax, dtype=np.float64)
        c = np.concatenate([np.zeros_like(np.take(c, [0], axis=ax)), c], axis=ax)
        n = a.shape[ax]
        a = (np.take(c, np.arange(2 * r + 1, n + 2 * r + 1), axis=ax) - np.take(c, np.arange(0, n), axis=ax)) / (2 * r + 1)
    return a.astype(np.float32)


for tag, r in (("ground", 1), ("groundhand", 3)):
    s_ = box(box(load(f"{tag}_sun")[..., 0], r), r)
    a_ = box(box(load(f"{tag}_ao")[..., 0], r), r)
    g = np.stack([np.clip(s_, 0, 1), np.clip(a_, 0, 1), np.zeros_like(s_), np.ones_like(s_)], -1)
    sizes[f"{tag}_light.webp"] = write(f"{tag}_light", g, False, 92)
    meta[tag] = [s_.shape[1], s_.shape[0]]

# ---------------------------------------------------------------- the mesh
for o in list(bpy.data.objects):
    if o is not person:
        bpy.data.objects.remove(o, do_unlink=True)
me = person.data
me.uv_layers.remove(me.uv_layers["src"])
for a_ in [a.name for a in me.attributes if a.name in ("rest_pos", "kind")]:
    me.attributes.remove(me.attributes[a_])
me.materials.clear()
glb = os.path.join(OUT, "person.glb")
bpy.ops.export_scene.gltf(
    filepath=glb, export_format="GLB", use_selection=False, export_yup=False, export_materials="NONE",
    export_normals=True, export_texcoords=True, export_tangents=False, export_attributes=False,
    export_draco_mesh_compression_enable=True, export_draco_mesh_compression_level=7,
    export_draco_position_quantization=14, export_draco_normal_quantization=10, export_draco_texcoord_quantization=12,
    export_animations=False, export_skins=False, export_morph=False,
)
sizes["person.glb"] = os.path.getsize(glb)
print("WROTE", glb, sizes["person.glb"])
json.dump({"sizes": sizes, "groundPx": meta}, open(os.path.join(BAKE, "person_assets.json"), "w"), indent=1)
print("DONE")
