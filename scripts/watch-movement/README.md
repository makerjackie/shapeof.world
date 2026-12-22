# Building the watch

The model of the `watch-movement` world is generated; nothing is modelled by hand
except the hand itself, which is cut from a CC0 body mesh.

```bash
cd scripts/watch-movement
python3 -m venv /tmp/watch && /tmp/watch/bin/pip install shapely numpy pygltflib matplotlib fonttools brotli
npm i --prefix /tmp/watch @gltf-transform/core @gltf-transform/extensions @gltf-transform/functions meshoptimizer

# Lettering: Cormorant Garamond SemiBold (OFL 1.1) as a plain TTF
/tmp/watch/bin/python -c "from fontTools.ttLib import TTFont; f=TTFont('../../node_modules/@fontsource/cormorant-garamond/files/cormorant-garamond-latin-600-normal.woff2'); f.flavor=None; f.save('/tmp/watch/engraving.ttf')"

# The wrist, once: needs Blender's Python module (pip install bpy) and the Human Base Meshes bundle, CC0
# https://download.blender.org/demo/asset-bundles/human-base-meshes/
python -I arm_cut.py human_base_meshes_bundle.blend /tmp/watch/arm-raw.npz
/tmp/watch/bin/python arm_fit.py /tmp/watch/arm-raw.npz arm.npz strap.json     # strap.json holds the strap line used in strap.ts

node layout.mjs > /tmp/watch/layout.json                 # positions and escapement outlines from the world itself
/tmp/watch/bin/python build.py /tmp/watch/layout.json /tmp/watch/movement.glb /tmp/watch/engraving.ttf
cp pack.mjs /tmp/watch/ && node /tmp/watch/pack.mjs /tmp/watch/movement.glb ../../public/assets/watch-movement/v1/movement.bin
```

- `solid.py` turns flat outlines into parts with polished bevels.
- `parts_small.py` makes gears, screws, jewels and arbors.
- `build.py` and `bridges.py` make this movement.
- `case.py` makes the motion work, dial, hands, case and strap, and adds `arm.npz` if it is there.

Change tooth counts, positions or the escapement in the world's `model.ts` and
`escapement.ts`, then build again: the picture and the motion use the same numbers.

`pack.mjs` stores positions as whole steps of 1/1024 mm (1/256 or 1/128 mm for the
wrist and strap), compresses them with meshopt and gzips the result, which takes the
file from 3.5 MB to 1.1 MB without removing an edge. `load.ts` in the world folder
turns it back into millimetres.
