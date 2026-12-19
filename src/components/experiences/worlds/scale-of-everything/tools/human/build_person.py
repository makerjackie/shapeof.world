"""Build the student (MPFB 2 / MakeHuman CC0 assets): body, skin, eyes, brows, hair, clothes, rig.

Run on the M4:
  BLENDER_USER_RESOURCES=~/sow/tmp/soe-human/blender-user \
  /Applications/Blender.app/Contents/MacOS/Blender --background --python build_person.py -- out=/path/person.blend

Stage 1 only builds and saves the rest-pose character; pose_person.py poses it, bake_person.py
bakes and exports.
"""
import os
import sys

import bpy

sys.path.insert(0, os.path.dirname(__file__))
from mpfb_env import args, asset, services  # noqa: E402

S = services()
A = args()
OUT = os.path.expanduser(A.get("out", "~/sow/tmp/soe-human/blend/person_rest.blend"))
os.makedirs(os.path.dirname(OUT), exist_ok=True)

for o in list(bpy.data.objects):
    bpy.data.objects.remove(o, do_unlink=True)

# A 16-year-old East Asian boy, ~1.70 m, slim. MakeHuman age: 0.1875 = 11 y, 0.5 = 25 y (linear between).
AGE = float(A.get("age", 0.34))  # ~17.8 y; younger settings give child proportions in MakeHuman
macro = {
    "gender": 1.0,
    "age": AGE,
    "muscle": 0.5,
    "weight": 0.42,
    "proportions": 0.6,
    "height": float(A.get("height", 0.69)),
    "cupsize": 0.5,
    "firmness": 0.5,
    "race": {"asian": 1.0, "caucasian": 0.0, "african": 0.0},
}
HS = S.HumanService
basemesh = HS.create_human(mask_helpers=True, detailed_helpers=True, extra_vertex_groups=True, feet_on_ground=True, scale=0.1, macro_detail_dict=macro)
basemesh.name = "body"

# Realistic hand deformation targets (Hands 01 pack, CC0): knuckles and finger corrections.
TS = S.TargetService
for name, w in [("jujube_knobby_knuckles", 0.6), ("mindfront_hand_fingers_correction", 1.0)]:
    TS.load_target(basemesh, asset("targets", "hands", name + ".target"), weight=w, name=name)
# Eyes closed (resting in the sun), a hint of a smile. Expression units ship with MPFB itself.
units = S.LocationService.get_mpfb_data(os.path.join("targets", "expression", "units", "asian"))
for name, w in [("eye-left-closure", 1.0), ("eye-right-closure", 1.0), ("mouth-corner-puller", 0.18)]:
    TS.load_target(basemesh, os.path.join(units, name + ".target.gz"), weight=w, name=name)
print("HEIGHT", round(basemesh.dimensions.z, 3))

# The rig first, so that every proxy added below gets its weights.
HS.add_builtin_rig(basemesh, "default", import_weights=True)

HS.set_character_skin(asset("skins", "young_asian_male", "young_asian_male.mhmat"), basemesh, skin_type="ENHANCED_SSS")

def mhclo(kind, name, sub=1):
    folder = asset(kind, name)
    f = [x for x in os.listdir(folder) if x.endswith(".mhclo")][0]
    t = {"eyes": "Eyes", "eyebrows": "Eyebrows", "eyelashes": "Eyelashes", "hair": "Hair", "clothes": "Clothes", "teeth": "Teeth"}[kind]
    o = HS.add_mhclo_asset(os.path.join(folder, f), basemesh, asset_type=t, subdiv_levels=sub, material_type="MAKESKIN")
    print("ADDED", kind, name, o.name if o else None)
    return o

for kind, name in [("eyes", "high-poly"), ("eyebrows", "eyebrow001"), ("eyelashes", "eyelashes01")]:
    try:
        mhclo(kind, name, 0)
    except Exception as e:  # keep going: report what is missing
        print("SKIP", kind, name, e)

hair = mhclo("hair", A.get("hair", "short02"), 0)
top = mhclo("clothes", A.get("clothes", "male_casualsuit02"), 0)
shoes = mhclo("clothes", A.get("shoes", "shoes05"), 0)

bpy.ops.wm.save_as_mainfile(filepath=OUT)
print("SAVED", OUT, [o.name for o in bpy.data.objects])
