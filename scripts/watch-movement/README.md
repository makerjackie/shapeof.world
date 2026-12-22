# Building the watch movement

The model of the `watch-movement` world is generated; nothing is modelled by hand.

```bash
cd scripts/watch-movement
python3 -m venv /tmp/watch && /tmp/watch/bin/pip install shapely numpy pygltflib matplotlib fonttools brotli
npm i --prefix /tmp/watch @gltf-transform/core @gltf-transform/extensions @gltf-transform/functions meshoptimizer

# Lettering: Cormorant Garamond SemiBold (OFL 1.1) as a plain TTF
/tmp/watch/bin/python -c "from fontTools.ttLib import TTFont; f=TTFont('../../node_modules/@fontsource/cormorant-garamond/files/cormorant-garamond-latin-600-normal.woff2'); f.flavor=None; f.save('/tmp/watch/engraving.ttf')"

node layout.mjs > /tmp/watch/layout.json                 # positions and escapement outlines from the world itself
/tmp/watch/bin/python build.py /tmp/watch/layout.json /tmp/watch/movement.glb /tmp/watch/engraving.ttf
cp pack.mjs /tmp/watch/ && node /tmp/watch/pack.mjs /tmp/watch/movement.glb ../../public/assets/watch-movement/v1/movement.glb
```

- `solid.py` turns flat outlines into parts with polished bevels.
- `parts_small.py` makes gears, screws, jewels and arbors.
- `build.py` and `bridges.py` make this movement.

Change tooth counts, positions or the escapement in the world's `model.ts` and
`escapement.ts`, then build again: the picture and the motion use the same numbers.
