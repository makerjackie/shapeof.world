"""The person's empty dome over the hand (Blender, on bake/person.blend).

The engine bounds a mesh node's float32 error by k = radius / nearest content. The person's
nearest content to the eye over the hand is the sleeve's cuff, 5-6 cm away, but a hole sphere
centred on the hand origin stops covering the eye once it rises above ~4 cm, so the bound falls
back to the near floor and over-counts. This finds the largest empty sphere centred on the
vertical through the hand origin, per centre height, and writes the table into
person_layout.json ("dome": [[zM, rM], ...], rM 1 mm inside the nearest person vertex).

  Blender --background bake/person.blend --python dome.py -- out=<bake dir>
"""
import json
import os
import sys

import bpy
from mathutils import Vector

args = dict(a.split("=", 1) for a in sys.argv[sys.argv.index("--") + 1:])
OUT = args["out"]
P = json.load(open(os.path.join(OUT, "person_layout.json")))
person = bpy.data.objects["person"]
M = person.matrix_world
verts = [M @ v.co for v in person.data.vertices]
h0 = P["h0"]
table = []
for i in range(0, 61):
    zc = h0 + 0.005 * i
    c = Vector((0.0, 0.0, zc))
    r = min((v - c).length for v in verts) - 0.001
    table.append([round(zc, 4), round(r, 4)])
P["dome"] = table
json.dump(P, open(os.path.join(OUT, "person_layout.json"), "w"), indent=1)
print("DOME", table[:: 6])
