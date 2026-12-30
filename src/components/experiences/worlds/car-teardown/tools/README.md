# Preparing the local car assets

## Original coupe for the opening and seven-system view (v3)

Run from the repository root with Blender and the bundled glTF exporter. No input model, photographs, HDRI, bitmap textures or additional npm packages are needed for this file.

```sh
blender -b --factory-startup --python-exit-code 1 -P scripts/cars/build.py
(cd public/assets/car-teardown/v3 && shasum -a 256 -c ../../../../src/components/experiences/worlds/car-teardown/assets-v3.sha256)
```

The recorded output was built with the official Blender 5.3.1 headless Python module on macOS arm64. In a Python 3.13 environment with that module (`bpy==5.3.1`), the equivalent command is `python3.13 scripts/cars/build.py`. Versions of Blender and Draco can differ in their exact byte output. The build checks the door gaps, wheel contacts, axle alignment, rotor dimensions and the geometry and size budgets. It prints the bounds, triangle count and SHA-256. To inspect shape alone append `-- --clay`. This produces an uncompressed `out/clay.glb` without occlusion. Append `-- --out out/check.glb` to reproduce the finished asset separately.

The only new model is `public/assets/car-teardown/v3/coupe.glb`. Its public path is `/assets/car-teardown/v3/coupe.glb`, with an optional directory override `VITE_COUPE_ASSET_BASE`. Keep the v2 engine and decoder files available. After an intentional rebuild, record the size in `asset-config.ts`, update [the digest](../assets-v3.sha256), and recreate the two in-world loading frames with `tools/render-arrival.mjs` against that same model. GLBs stay outside Git.

## Shared CAD, decoder files and detail views (v2)

Run from the repository root. Inputs live in `.local/car-assets/`; generated binaries are not committed. Keep the source license documents with the inputs. Tools are offline preparation dependencies, not application dependencies:

```sh
npm install --prefix .local/car-prep --no-save @gltf-transform/core@4 @gltf-transform/extensions@4 @gltf-transform/functions@4 draco3dgltf three
# Copy the preparation module beside those dependencies, or provide equivalent Node resolution.
cp src/components/experiences/worlds/car-teardown/tools/prepare-assets.mjs .local/car-prep/prepare-assets.mjs
```

First convert the CC0 STEP into Y-up GLB with product names preserved. Blender adds casting bevels:

```sh
blender --background --python src/components/experiences/worlds/car-teardown/tools/bevel-engine.py -- .local/car-assets/innerscene-i4/model.glb .local/car-assets/v2/engine-beveled.glb
node .local/car-prep/prepare-assets.mjs
```

`prepare-assets.mjs` reads the compressed Khronos source, strips logos and placeholders, preserves native uniform scale, aligns wheel axes, moves the central controls rearward, and reconstructs rigid engine bind groups with semantic `kind`, cylinder and pivot metadata. The source engine's 45-degree pose is undone before runtime kinematics. Draco never merges different moving parts. KTX2 images stay embedded.

The project uses an existing v2 asset set. For local use, place a verified copy of the seven files under the ignored directory `public/assets/car-teardown/v2/`. From there, check `shasum -a 256 -c ../../../../src/components/experiences/worlds/car-teardown/assets.sha256`. The source models, temporary meshes and encoder are preparation inputs only. Keep the license notices and the full attribution chain in [SOURCES.md](../SOURCES.md).

See [the world README](../README.md) for the browser test and poster commands.
