# Inside a gasoline car

Open `/car-teardown` or `/zh/car-teardown`. Both routes use the same scene, numbers and timing. [Chinese guide](SOURCE.md) · [Parameters, equations, limits and asset credits](SOURCES.md) · [Versioned asset digests](assets.sha256).

## Tour and controls

Five chapters cover sixteen steps. Next runs the throttle, gear change, cornering, braking and downhill demonstrations if the visitor has yet to try them. A manual adjustment marks that demonstration complete. The step bar also handles keyboard travel and direct chapter jumps. A drag or pinch takes over the camera. Recenter returns it to the current shot.

In a cylinder view, scrubbing the crank stops at the chosen angle. The four stroke buttons select useful inspection angles. In the gearbox, inspect a sleeve while changing gear. The selector moves four times more slowly in close-up. In the exploded car, tap a visible system or select it from the rail. At the parts bench, choose the assembly and pick a part in 3D or from its list. Previous, next and related-part buttons follow the catalogued relationships. Select an enclosed part and press Reveal part to separate the assembly. The split distances are illustrative. Tapping a repeated component pins the point touched on that instance. A menu selection or link uses a representative instance for the same part number.

At the body bench the seats, cockpit controls and pedals have separate cutaways. Close the card to restore the exterior. Door and mirror shots use the side actually touched. The steering wheel, central display and brake pedal each use a named mesh from the model for their menu and share targets.

## Matched descent

Open `/car-teardown?qa=1&s=step:descent,p:0x27-42,at:3,done:1` at brake onset. The trace is a three-second coast followed by a 42% request. Choose the engine, differential or disc in the picture or in the readings. A close-up pauses the motion. Press Escape to return to the same measurement. With the time slider focused, End shows the result and Home rewinds all readings and mechanical angles. The initial view also has a link to replay these controls in the EV.

Change only `p` to `100` for immediate maximum demand, or `0` to coast all the way. The gasoline cutaway accepts the same bounded pedal trace as the EV, recomputes all results and opens still. The optional `look` field accepts `engine`, `axle`, `disc` and `energy`. The time `at` is in simulated seconds. The `done` flag records stepper progress and carries no claim about who drove the car.

## Source map

| Area | Entry points |
| --- | --- |
| Shell, controls, navigation | `CarTeardown.tsx`, `DriveDeck.tsx`, `EnginePartsUI.tsx`, `journey.ts`, `use-drive.ts`, `use-chapter-pan.ts` |
| Frame scheduling, travel, framing | `Scene.tsx`, `JourneyCamera.tsx`, `camera-plan.ts`, `continuity.ts`, `poster-framing.ts` |
| Body and adjacent systems | `ConceptCar.tsx`, `cabin-view.ts`, `MechanismScene.tsx`, `Systems.tsx`, `Electrical.tsx` |
| Matched descent | `DescentPanel.tsx`, `descent.ts`, `descent-stand.ts`, [shared solver](../../../../lib/drive-compare/descent.ts) |
| Crank and four strokes | `CadEngine.tsx`, `Combustion*.tsx`, `combustion-*.ts`, `model.ts` |
| Gearbox and final drive | `driveline.ts`, `transmission-model.ts`, `transmission-geometry.ts`, `Transmission.tsx`, `Clutch.tsx` |
| Motion on the road | `steering-model.ts`, `brake-model.ts`, `suspension-model.ts`, `rolling-model.ts`, `AckermannPlan.tsx`, `BrakeSection.tsx`, `RoadLab.tsx`, `SpringTrace.tsx` |
| Sound | `motor-audio.ts` handles site mute, visibility and scheduling. `motor-audio-voice.ts` converts mechanical events into stereo samples. `motor-audio-buffer.ts` bridges short frame delays. A long interruption fades to low air noise and discards expired impact tails before playback recovers. |
| Inspection | `teardown-registry.ts`, `subassemblies.ts`, `part-notes.ts`, `part-hit.ts`, `mesh-parts.ts`, `TeardownPart.tsx` |
| Configuration and restoration | `vehicle-spec.ts`, `asset-config.ts`, `share-pose.ts` |

## Rendering

- No transmissive materials. In Three r183 any `transmission > 0` material makes every frame re-render all opaque objects into a multisampled half-float target (twice for double-sided glass, again inside the reflection pass). CarConcept glazing is replaced in `stageGlass` by tinted transparent glass with environment reflections; glass casts no shadow.
- The bonnet and crank retain their local clipping planes between shots. The studio keeps one short-range point light, driven by the active charge in the single-bore view. The engine bay prepares the actual section materials in advance, with the hidden bore excluded from animation, picking and drawing. This keeps a change in the light or clip count from relinking the material set during the dive.
- The key light's shadow map is updated on demand (`gl.shadowMap.autoUpdate = false`): on view/assembly changes, up to 24 Hz while a selected mechanism runs, about 5 Hz in the exploded overview and 12 Hz during idle rotation.
- Floor reflection refreshes on camera, view or assembly changes (≤ 30 Hz) and at 8 Hz while only the idle turntable turns; running mechanisms never refresh it. The contact shadow is captured once per view and rotated with the turntable; it re-renders only for steering and suspension, where wheels move.
- As a control or shot takes over, the turntable settles to rest (exponential damping alone never reaches zero and kept both caches refreshing forever).
- With the body closed, the engine and chassis are not drawn, shadowed, picked or animated (`mechanisms` group with `guardHiddenGroup` and `AnimationScope`).
- The 13 gearbox gears share one set of meshes between the close-up and the long view of the shaft. `gear-set.ts` builds one geometry per idle callback during the piston and cylinder bank views. A direct link builds missing pieces on demand. `road-programs.ts` prepares the road, tyre, gear and caliper shaders before the camera reaches the axle.
- The cylinder bank sleeps off camera until the exploded view. Closing the car frees the working assembly. Each wiring loom, brake line, spring and anti-roll bar owns its tube geometry and releases it on unmount.
- Panels over the canvas use no `backdrop-filter`. Canvas DPR is capped at 1.3 (capture mode uses the device ratio).
- Picking goes through `pointer-events.ts`: no raycasts while orbiting, 4 mm line tolerance, nearest hit per object, hidden objects skipped. Three's default one-metre line tolerance once produced tens of thousands of hits per move; do not restore it.
- `animation.tsx` / `visibility.ts`: hidden alternatives keep geometry but skip frame callbacks, world-matrix updates and picking. `RigidBatch` only wraps fixed local transforms.
- `brake-material.ts`: local guard for r183's anisotropic BRDF denominator (non-finite HDR pixels at grazing angles). Recheck after a Three upgrade.

## Poster and first frame

Use `pnpm posters car-teardown --base http://127.0.0.1:3221 --query 'capture=1&explode=0' --wait 3800` with a local server. The two clean, centred capture angles are 1600 × 1000 CSS pixels at 1.6× and 390 × 844 at 3×. The live camera matches the cover crop before moving to the introductory composition. Manual control interrupts that move. Reduced motion skips the dolly.

## Sharing

Running links restore the experiment and its settings. Paused links additionally restore angle, driveline pose and relevant instrument state. The local controls support earlier system, view, gear, pedal, steering, explode and parts parameters. The shell captures a new canvas frame for the share card.

## Checks

Run `pnpm world:check --id car-teardown` from the repository root. The focused tests include section clearances, mesh raycasts, non-intersection of working gears, force balance, contact loss, sound timing, card coverage, link round trips and camera framing.

For browser verification, use a local development or preview server and mirror the versioned files. The scripts use isolated, muted browser contexts with `qa=1` and block external traffic, site music and tracking routes. Chrome is preferred, with a fallback to Playwright Chromium. `CAR_CHROMIUM` accepts a browser executable and `CAR_EVIDENCE_DIR` selects an output folder. The optional `-reduce` suffix tests reduced motion.

The focused replay checks direct links, four inspection cards, Escape and focus restoration, keyboard seeks, returning through the stepper and reloading with a forged output field. It writes a JSON report and viewport images.

```sh
CAR_BASE_URL=http://127.0.0.1:3221 node src/components/experiences/worlds/car-teardown/tools/verify-descent.mjs 1440x900-zh 390x844-en 844x390-zh 320x568-en-reduce
```

The tour script checks the order of all 21 states, checks visible controls, flips the part card in both directions and saves viewport evidence. It visits all five chapter tabs after the tour and pans the chapter strip on touch screens when the tabs overflow.

```sh
CAR_BASE_URL=http://127.0.0.1:3221 node src/components/experiences/worlds/car-teardown/tools/verify-journey.mjs 1440x900-zh 390x844-en 844x390-zh 320x568-en-reduce
```

To check repeated playback, use the development server with the same local assets. The following test follows the camera three times at different speeds. It checks that the gears keep their identities across shots, the hidden engine stays still and GPU resource counts return to the first completed tour's baseline. It also starts the bank at 500° and 800 rpm, crosses an ignition angle while the gearbox is in view and checks the first frame back for a glowing charge without a second spark. The test writes `replay.json` in the evidence folder. Production builds omit the inspection hooks.

```sh
CAR_BASE_URL=http://127.0.0.1:3221 node src/components/experiences/worlds/car-teardown/tools/verify-replay.mjs
```
