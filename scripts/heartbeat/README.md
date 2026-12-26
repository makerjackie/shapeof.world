# Building the heart

Makes the files in `public/assets/heartbeat/v2/` from BodyParts3D meshes (CC BY 4.0). Blender 4 or later is needed for the light.

```bash
cd scripts/heartbeat; W=/tmp/heart; mkdir -p $W/b0 $W/v2
python3 -m venv $W/venv && $W/venv/bin/pip install numpy scipy trimesh manifold3d networkx rtree scikit-image shapely fast-simplification xatlas pillow
npm i --prefix $W meshoptimizer

# ref/ holds atlas.json and the body-N.gz chunks of the human-atlas world
node extract.mjs ref $W/parts                              # heart parts as STL, in millimetres
cp build.py field.py second.py $W/b0/ && cd $W/b0
../venv/bin/python build.py ../parts ../heart.npz          # rooms, walls, squeezed poses (3 min)
../venv/bin/python second.py ../parts ../heart.pkl         # valves, signal times, wiring, blood routes
cd - && $W/venv/bin/python export.py $W/heart.pkl $W/raw
cp pack.mjs $W/ && node $W/pack.mjs $W/raw $W/v2/heart.bin # wiring, routes, valve rings
cp -r skin $W/ && zsh $W/skin/make.sh $W                   # the skins and their pictures
```

What the page loads: `heart.bin` (wiring and routes), `skin.bin` (outer skin), `outer-*.webp` (its light and bumps), and once the outside is on
screen `inside.bin` (inner skin and valves), `section.bin` (what the cut face shows, and the way back from the squeezed heart to the resting one),
`inner-*.webp` and `grain-*.webp`.

The lamps in `skin/scene.py` and in the world's `lamps.ts` must stay the same: the shine drawn in the page belongs to the light in the pictures.

Axes: x to the patient's left, y up, z to the front, origin in the middle of the heart.
