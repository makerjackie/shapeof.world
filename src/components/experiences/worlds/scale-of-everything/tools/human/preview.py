"""Quick Cycles preview of a human-lane .blend: straight down (orthographic) and one oblique view.

  Blender --background file.blend --python preview.py -- out=dir [w=2.9] [cx=0] [cy=0.25] [res=1600]
"""
import math
import os
import sys

import bpy
from mathutils import Vector

sys.path.insert(0, os.path.dirname(__file__))
from mpfb_env import args  # noqa: E402
from sun import SUN_ENU  # noqa: E402

A = args()
OUT = os.path.expanduser(A.get("out", "~/sow/tmp/soe-human/preview"))
os.makedirs(OUT, exist_ok=True)
W = float(A.get("w", 2.9))
CX = float(A.get("cx", 0.0))
CY = float(A.get("cy", 0.25))
RES = int(A.get("res", 1600))

sc = bpy.context.scene
sc.render.engine = "CYCLES"
sc.cycles.device = "GPU"
try:
    prefs = bpy.context.preferences.addons["cycles"].preferences
    prefs.compute_device_type = "METAL"
    prefs.get_devices()
    for d in prefs.devices:
        d.use = True
except Exception as e:
    print("GPU setup", e)
sc.cycles.samples = int(A.get("samples", 64))
sc.cycles.use_denoising = True
sc.view_settings.view_transform = "Standard"

if "preview_ground" not in bpy.data.objects:
    bpy.ops.mesh.primitive_plane_add(size=8, location=(CX, CY, 0))
    g = bpy.context.object
    g.name = "preview_ground"
    m = bpy.data.materials.new("grass_preview")
    m.use_nodes = True
    m.node_tree.nodes["Principled BSDF"].inputs["Base Color"].default_value = (0.09, 0.16, 0.05, 1)
    m.node_tree.nodes["Principled BSDF"].inputs["Roughness"].default_value = 0.9
    g.data.materials.append(m)

sun_data = bpy.data.lights.new("sun", "SUN")
sun_data.energy = 4.0
sun_data.angle = math.radians(0.53)
sun = bpy.data.objects.new("sun", sun_data)
sc.collection.objects.link(sun)
sun.rotation_mode = "QUATERNION"
sun.rotation_quaternion = Vector((0, 0, 1)).rotation_difference(Vector(SUN_ENU))
world = bpy.data.worlds.new("sky") if not sc.world else sc.world
sc.world = world
world.use_nodes = True
world.node_tree.nodes["Background"].inputs["Color"].default_value = (0.45, 0.6, 0.85, 1)
world.node_tree.nodes["Background"].inputs["Strength"].default_value = 0.6

cam_data = bpy.data.cameras.new("cam")
cam = bpy.data.objects.new("cam", cam_data)
sc.collection.objects.link(cam)
sc.camera = cam

def shot(name, ortho, loc, rot, w=None, res=(RES, int(RES * 9 / 16))):
    cam_data.type = "ORTHO" if ortho else "PERSP"
    if ortho:
        cam_data.ortho_scale = w
    else:
        cam_data.lens = 35
    cam.location = loc
    cam.rotation_euler = rot
    sc.render.resolution_x, sc.render.resolution_y = res
    sc.render.filepath = os.path.join(OUT, name)
    bpy.ops.render.render(write_still=True)

shot("top.png", True, (CX, CY, 5), (0, 0, 0), W)
shot("oblique.png", False, (CX + 1.2, CY - 2.6, 1.4), (math.radians(64), 0, math.radians(25)))
if A.get("side"):
    # the left hand from the south, level with the grass (is it resting on the ground?)
    shot("side.png", True, (0.0, -3.0, 0.04), (math.radians(90), 0, 0), 0.4)
print("PREVIEW", OUT)
