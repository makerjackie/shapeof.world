# Rebuilding the four-door sedan

From the repository root, run Blender in the background with its bundled glTF exporter.

```sh
blender -b --factory-startup --python-exit-code 1 -P scripts/cars/sedan.py
(cd public/assets/electric-car/v1 && shasum -a 256 -c ../../../../src/components/experiences/worlds/electric-car/assets-v1.sha256)
```

The reference build uses Blender 5.3.1 on macOS arm64. The equivalent command with the official headless module in Python 3.13 is `python3.13 scripts/cars/sedan.py`. Blender and Draco versions can change the exact byte output. There are no source models, image textures or new npm dependencies.

The normal build writes the ignored `public/assets/electric-car/v1/sedan.glb`, the section loops and pivots in `section-profile.ts` and test points in `tools/gauge.ts`. Commit the TypeScript outputs with the generator. The section loops come from the same surfaces as the animated parts. The build checks dimensions, tangent continuity, door joints, suspension clearance, seat travel and the charge port. To inspect a separate uncompressed grey model, append `-- --clay`. To verify a full rebuild without changing the runtime or test files, append `-- --out out/check.glb`.

The browser loads `/assets/electric-car/v1/sedan.glb` or the directory specified by `VITE_SEDAN_ASSET_BASE` and uses the existing shared Draco decoder in `/assets/car-teardown/v2/decoders/draco/gltf/` (base override `VITE_CAR_ASSET_BASE`). Record intentional changes in [the digest](../assets-v1.sha256) and [the byte budget](../asset-config.ts). Capture the two loading frames in `art/` and all poster sizes from the same model.
