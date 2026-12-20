# Car teardown

A fictional front-engine, rear-drive concept coupe: CarConcept bodywork (CC BY 4.0), Innerscene CAD engine parts (CC0) and original procedural mechanisms with calculated motion. Coordinates are front +X, up +Y, right +Z. Physical and construction values live in `vehicle-spec.ts`; `SOURCES.md` separates measured asset geometry, representative choices and physical laws. Large assets are not in Git (`asset-config.ts`, `tools/`).

## Files

- `CarTeardown.tsx`: DOM layer: heading card, system rail, instruments, part inspection, guided tour, share state and the opening-poster hand-off.
- `Scene.tsx`: canvas, camera framing (`StageFraming`, `ViewCamera`), idle turntable, render-pass scheduling, asset loading. `MechanismScene.tsx` (lazy) holds the procedural systems; `CadEngine.tsx` (lazy) drives the CAD engine.
- `ConceptCar.tsx`: CarConcept body and wheels: stage paint, glazing, door/hood/interior teardown moves.
- `model.ts`, `transmission-model.ts`, `steering-model.ts`, `brake-model.ts`, `suspension-model.ts`: pure mechanism models; their tests are the invariants (`*.test.ts`).
- Part inspection: `teardown-registry.ts` (groups per system), `engine-parts.ts`, `concept-body.ts`, `road-teardown.ts`, `drivetrain-teardown.ts`, `electrical-teardown.ts`, `detail-parts.ts`; `part-notes.ts` (how each group works with its neighbours, mesh source, display limits); `mesh-parts.ts` (picking, highlight and anchors for imported meshes); `TeardownPart.tsx` (the same for procedural parts); `EnginePartsUI.tsx` (list, markers, leaders, card).
- `Studio.tsx`, `StudioReflection.tsx`, `StudioShadows.tsx`: dark stage, cached blurred floor reflection, cached contact shadow.

## Rendering budget (keep these)

Measured on an M1 mini, headless Chromium + Metal; see the P0 report for numbers.

- No transmissive materials. In Three r183 any `transmission > 0` material makes every frame re-render all opaque objects into a multisampled half-float target (twice for double-sided glass, again inside the reflection pass). CarConcept glazing is replaced in `stageGlass` by tinted transparent glass with environment reflections; glass casts no shadow.
- The key light's shadow map is updated on demand (`gl.shadowMap.autoUpdate = false`): on view/assembly changes, every frame while a selected mechanism runs, 20 Hz in the exploded overview, 12 Hz while the idle turntable turns.
- Floor reflection refreshes on camera, view or assembly changes (≤ 30 Hz) and at 8 Hz while only the idle turntable turns; running mechanisms never refresh it. The contact shadow is captured once per view and rotated with the turntable; it re-renders only for steering and suspension, where wheels move.
- The turntable snaps to rest (exponential damping alone never reaches zero and kept both caches refreshing forever).
- With the body closed, the engine and chassis are not drawn, shadowed, picked or animated (`mechanisms` group with `guardHiddenGroup` and `AnimationScope`).
- Panels over the canvas use no `backdrop-filter`. Canvas DPR is capped at 1.3 (capture mode uses the device ratio).
- Picking goes through `pointer-events.ts`: no raycasts while orbiting, 4 mm line tolerance, nearest hit per object, hidden objects skipped. Three's default one-metre line tolerance once produced tens of thousands of hits per move; do not restore it.
- `animation.tsx` / `visibility.ts`: hidden alternatives keep geometry but skip frame callbacks, world-matrix updates and picking. `RigidBatch` only wraps fixed local transforms.
- `brake-material.ts`: local guard for r183's anisotropic BRDF denominator (non-finite HDR pixels at grazing angles). Recheck after a Three upgrade.

## Poster and first frame

Posters are this world's own first frame: `?capture=1&explode=0` (paused, UI hidden, assembled car, turntable at rest) at 1600×1000 CSS px × 2 for desktop and 390×844 × 3 for phones. `poster-framing.ts` reproduces the shell's `object-fit: cover` crop for the idle view at any aspect ratio; the world keeps the poster image in the same box until the car's first frame exists, then dissolves into it, and the turntable eases in from the poster pose. Recapture all five sizes whenever the first frame changes.

## Sharing

The world publishes its state to the shell (`useShareableState` context): system, view, rpm, slowdown, paused crank angle, gear, steering wheel, pedal force, speeds, bump, damping, teardown amounts and the selected part, plus a one-line summary. Links made with the legacy `?system=&view=&wheel=&pedal=&gear=&explode=&parts=&xray=` parameters still open. The share card redraws and reads the canvas in one task.

## Checks

`pnpm exec vitest run src/components/experiences/worlds/car-teardown`, `pnpm typecheck`, `pnpm world:check --id car-teardown`. The tests include real mesh raycasts for cylinder bores and cam/follower contact, gear-mesh interference, registry coverage, CAD/CarConcept node mapping and the poster crop.
