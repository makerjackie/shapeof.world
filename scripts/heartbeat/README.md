# Building the heart

Makes `public/assets/heartbeat/v1/heart.bin` (0.84 MB) from BodyParts3D meshes (CC BY 4.0).

```bash
cd scripts/heartbeat
python3 -m venv /tmp/heart && /tmp/heart/bin/pip install numpy scipy trimesh manifold3d networkx rtree scikit-image shapely fast-simplification
npm i --prefix /tmp/heart meshoptimizer

# ref/ holds atlas.json and the body-N.gz chunks of the human-atlas world
node extract.mjs ref /tmp/heart/parts                                  # heart parts as STL, in millimetres
/tmp/heart/bin/python build.py /tmp/heart/parts /tmp/heart/heart.npz   # hollow walls and vessels, squeezed poses (3 min)
/tmp/heart/bin/python second.py /tmp/heart/parts /tmp/heart/heart.pkl  # valves, signal times, wiring, blood routes
/tmp/heart/bin/python export.py /tmp/heart/heart.pkl /tmp/heart/raw
cp pack.mjs /tmp/heart/ && node /tmp/heart/pack.mjs /tmp/heart/raw ../../public/assets/heartbeat/v1/heart.bin
```

`build.py` leaves `stage1.pkl`, `voxels.npz` and `stage/` in the current folder; `second.py` reads them. `field.py` holds the distance-field helpers.

Axes: x to the patient's left, y up, z to the front, origin in the middle of the heart.
