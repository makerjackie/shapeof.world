# Inside a gasoline car

Open `/car-teardown` or `/zh/car-teardown`. Both routes use the same scene, numbers and timing. [Chinese guide](SOURCE.md) · [Parameters, equations, limits and asset credits](SOURCES.md) · [Coupe digest](assets-v3.sha256) · [Shared and detail assets](assets.sha256) · [Rebuild the model](tools/README.md).

## Tour and controls

The twelve stops follow one spark to the rear wheels. Explore on the opening or closing screen leads to the engine bay, differential, downhill replay, energy balance and suspension. Old URLs open the same experiments. A side visit rejoins the tour at the next main stop. Gear changes and braking are demonstrated within their own screens. Adjusting either control takes over immediately.

Red shows where the engine transmits force. On the descent the drive path turns blue when the wheels turn the engine. The drivetrain first appears in full. Use From the start or drag along the eight stops to trace the motion more closely. A forward gear selected on the preceding screen stays engaged. `step:shaft,walk:3` opens the gearbox, and a link without `walk` shows the whole line.

In the two-turn step, drag the red ring to turn the crank by hand (`CrankHandle.tsx`). The slider does the same for keyboards.

In a cylinder view, scrubbing the crank stops at the chosen angle. The four strokes are written under the stretch of the slider they cover. In the gearbox, inspect a sleeve while changing gear. The selector moves four times more slowly in close-up. In the exploded car, tap a visible system or select it from the rail. At the parts bench, choose the assembly and pick a part in 3D or from its list. Previous, next and related-part buttons follow the catalogued relationships. Select an enclosed part and press Reveal part to separate the assembly. The split distances are illustrative. Tapping a repeated component pins the point touched on that instance. A menu selection or link uses a representative instance for the same part number.

At the body bench the seats, cockpit controls and pedals have separate cutaways. Close the card to restore the exterior. Door and mirror shots use the side actually touched. The steering wheel, central display and brake pedal each use a named mesh from the model for their menu and share targets.

## Matched descent

Open `/car-teardown?qa=1&s=step:descent,p:0x27-42,at:3,done:1` at brake onset. The trace is a three-second coast followed by a 42% request. Choose the engine, differential or disc in the picture or in the readings. A close-up pauses the motion. Use the arrows on the card to compare parts at the same instant. Press Escape to return to the same measurement. With the time slider focused, End shows the result and Home rewinds all readings and mechanical angles. The initial view also has a link to replay these controls in the EV.

Change only `p` to `100` for immediate maximum demand, or `0` to coast all the way. The gasoline cutaway accepts the same bounded pedal trace as the EV, recomputes all results and opens still. The optional `look` field accepts `engine`, `axle`, `disc` and `energy`. The time `at` is in simulated seconds. The `done` flag records stepper progress and carries no claim about who drove the car.

At the finish the description compares total disc heat in Wh. Open the disc to compare cumulative heat and mean temperature, or the energy card to compare the work diverted from the brakes. Both use the EV selected on the hill (62% by default, 98% with an older `near:1` link, 100% with `near:1,full:1`) at 26 °C. Trips in either direction preserve the time cursor and pack choice. The difference in brake heat equals the work entering the EV's regeneration path minus engine braking. Conversion losses and auxiliary loads affect how much the battery actually stores.

On a roomy screen, open Engine braking and choose **Before clutch opens**, then **After clutch opens**. The two stills are one 90 Hz step apart. Watch the crank stop while the shaft still turns and hydraulic pressure rises under the same demand. The shortcut appears only for an uninterrupted crossing of 800 rpm with an unchanged request. The time slider works on every screen.

### Reproduce the measurements

Use `p:0x27-42` and change the `at` and `look` fields. The table gives rounded readings from this model. The tiny mismatch when adding the displayed Wh values comes from rounding each item independently.

| Time | View | What to check |
| --- | --- | --- |
| 3.00 s | Overview | At 61.8 m the wheels are doing work on the engine at 4.9 kW and the discs at 123.3 kW. Both accumulated readings are still 0.0 Wh at onset. |
| 6.78 s | `look:disc` | The gasoline car's discs have generated 99.8 Wh and average 46.7 °C. The reference EV's discs have generated 38.5 Wh and average 32.1 °C. |
| 11.30 s | `look:energy` | The centre has stopped at 149.2 m. Initial motion supplied 111.8 Wh and gravity supplied 47.4 Wh. Air and rolling resistance took 12.4 Wh, the engine 4.3 Wh and the discs 142.6 Wh. |

Close the final card to compare **87.5 Wh more brake heat** in the gasoline car with **82.0 Wh recovered** in the EV. Follow the EV link to repeat this input at both charge levels. A shared replay does not count as manual driving.

## Source map

| Area | Entry points |
| --- | --- |
| Shell, controls, navigation | `CarTeardown.tsx`, `DriveDeck.tsx`, `EnginePartsUI.tsx`, `journey.ts`, `use-drive.ts`, `use-chapter-pan.ts` |
| Frame scheduling, travel, framing | `Scene.tsx`, `JourneyCamera.tsx`, `camera-plan.ts`, `continuity.ts`, `poster-framing.ts` |
| Opening and seven-system view | `Coupe.tsx`, `coupe-layout.ts`, `coupe-finishes.ts`, `PhotoSweep.tsx`, `scripts/cars/` |
| Detail body and adjacent systems | `ConceptCar.tsx`, `cabin-view.ts`, `MechanismScene.tsx`, `Systems.tsx`, `Electrical.tsx` |
| Matched descent | `DescentPanel.tsx`, `descent.ts`, `descent-stand.ts`, [shared solver](../../../../lib/drive-compare/descent.ts) |
| Force colour and the walk | `force.ts`, `torque-material.ts`, `camera-plan.ts` (stops), `journey.ts` (words) |
| Studio | `Studio.tsx`, `StudioShadows.tsx`, `studio-light.ts` |
| Crank and four strokes | `CrankHandle.tsx`, `CadEngine.tsx`, `Combustion*.tsx`, `combustion-*.ts`, `model.ts` |
| Gearbox and final drive | `driveline.ts`, `transmission-model.ts`, `transmission-geometry.ts`, `Transmission.tsx`, `Clutch.tsx` |
| Motion on the road | `steering-model.ts`, `brake-model.ts`, `suspension-model.ts`, `rolling-model.ts`, `AckermannPlan.tsx`, `BrakeSection.tsx`, `RoadLab.tsx`, `SpringTrace.tsx` |
| Sound | `motor-audio.ts` handles site mute, visibility and scheduling. `motor-audio-voice.ts` converts mechanical events into stereo samples. `motor-audio-buffer.ts` bridges short frame delays. A long interruption fades to low air noise and discards expired impact tails before playback recovers. |
| Inspection | `teardown-registry.ts`, `subassemblies.ts`, `part-notes.ts`, `part-hit.ts`, `mesh-parts.ts`, `TeardownPart.tsx` |
| Configuration and restoration | `vehicle-spec.ts`, `asset-config.ts`, `share-pose.ts` |

## Rendering

The first two views use the original Blender coupe. The drivetrain, suspension and steering sit in their parked positions. The split is deterministic and retains the installed scale of the CAD engine. The remaining views continue to load the v2 body and moving assemblies. Asset versioning and directory overrides are described in [tools/README.md](tools/README.md).

- No transmissive materials. In Three r183 any `transmission > 0` material makes every frame re-render all opaque objects into a multisampled half-float target (twice for double-sided glass, again inside the reflection pass). CarConcept glazing is replaced in `stageGlass` by tinted transparent glass with environment reflections; glass casts no shadow.
- The bonnet and crank retain their local clipping planes between shots. The studio keeps one short-range point light, driven by the active charge in the single-bore view. The engine bay prepares the actual section materials in advance, with the hidden bore excluded from animation, picking and drawing. This keeps a change in the light or clip count from relinking the material set during the dive.
- The key light updates its shadow map when a mechanism moves. The floor pass uses two reduced meshes in world coordinates. The key light shares them on wide views. Close-ups keep the original casters. Static shots stop drawing once the camera and contact pass settle. The car rests on the paper until you drag it. The lighting and background are generated locally by `studio-light.ts` and `Studio.tsx`.
- Where WebGL multi-draw is available, `display-batches.ts` submits moving pieces with compatible finishes together. Their original transforms and ray targets remain independent. The wide shot uses vertex occlusion and procedural tyre and rotor detail. Its hidden CAD and rigid batches are prepared while the closed car is on screen. The inspection views use the full assemblies.
- With the body closed, the engine and chassis are not drawn, shadowed, picked or animated (`mechanisms` group with `guardHiddenGroup` and `AnimationScope`).
- The 13 gearbox gears share one set of meshes between the close-up and the long view of the shaft. The separate downhill assembly samples the same tooth profiles five times per flank. `gear-set.ts` builds one geometry per idle callback during the piston and cylinder bank views. A direct link builds missing pieces on demand. `road-programs.ts` prepares the road, tyre, gear and caliper shaders before the camera reaches the axle.
- The cylinder bank can sleep between the shaft, descent and exploded views. The descent waits for both lazy assemblies before advancing the clock or synthesizing sound. Its isolated disc view hides the engine and transmission. Closing the car frees the working assembly.
- Live views use the site’s adaptive resolution, starting with a device pixel ratio of 1–1.6. The final averaging pass runs only on newly rendered frames. Capture mode uses up to 3. Short landscape replays disable the title's background blur to keep the rear rotor visible.
- Picking goes through `pointer-events.ts`: no raycasts while orbiting, 4 mm line tolerance, nearest hit per object, hidden objects skipped. Three's default one-metre line tolerance once produced tens of thousands of hits per move; do not restore it.
- `animation.tsx` / `visibility.ts`: hidden alternatives keep geometry but skip frame callbacks, world-matrix updates and picking. `RigidBatch` only wraps fixed local transforms.
- `brake-material.ts`: local guard for r183's anisotropic BRDF denominator (non-finite HDR pixels at grazing angles). Recheck after a Three upgrade.

## Poster and first frame

Use `pnpm posters car-teardown --base http://127.0.0.1:3221 --query 'capture=1&explode=0' --wait 3800` with a local server. The two clean, centred capture angles are 1600 × 1000 CSS pixels at 1.6× and 390 × 844 at 3×. For the in-world loading frames, run `node tools/render-arrival.mjs` here with `CAR_BASE_URL` pointing at a local dev server. These WebPs include extra floor so the car already sits in its interactive position while the models load.

## Sharing

Running links restore the experiment and its settings. Paused links additionally restore angle, driveline pose and relevant instrument state. The local controls support earlier system, view, gear, pedal, steering, explode and parts parameters. The shell captures a new canvas frame for the share card.

## Checks

Run `pnpm world:check --id car-teardown` from the repository root. The focused tests include section clearances, mesh raycasts, non-intersection of working gears, force balance, contact loss, sound timing, card coverage, link round trips and camera framing.

For browser verification, use a local development or preview server and mirror the versioned files. The scripts use isolated, muted browser contexts with `qa=1` and block external traffic, site music and tracking routes. Chrome is preferred, with a fallback to Playwright Chromium. `CAR_CHROMIUM` accepts a browser executable and `CAR_EVIDENCE_DIR` selects an output folder. The optional `-reduce` suffix tests reduced motion.

The focused replay checks direct links, four inspection cards, the displayed heat difference, Escape and focus restoration, keyboard seeks, returning through the stepper and reloading with a forged output field. It verifies both sides of the clutch cutoff where there is room for the shortcut, and its absence on compact viewports. It writes a JSON report and viewport images.

```sh
CAR_BASE_URL=http://127.0.0.1:3221 node src/components/experiences/worlds/car-teardown/tools/verify-descent.mjs 1440x900-zh 390x844-en 844x390-zh 320x568-en-reduce 568x320-en-reduce
```

Set `CAR_BROWSER_WS` to a Playwright WebSocket endpoint to reuse an existing browser. The tour script checks the order of the 12 main stops and both in-place demonstrations, checks visible controls, flips the part card in both directions and saves viewport evidence. It visits all five chapter tabs after the tour and pans the chapter strip on touch screens when the tabs overflow.

```sh
CAR_BASE_URL=http://127.0.0.1:3221 node src/components/experiences/worlds/car-teardown/tools/verify-journey.mjs 1440x900-zh 390x844-en 844x390-zh 320x568-en-reduce
```

To check repeated playback, use the development server with the same local assets. The following test follows the camera three times at different speeds. It checks that the gears keep their identities across shots, the hidden engine stays still and GPU resource counts return to the first completed tour's baseline. It also starts the bank at 500° and 800 rpm, crosses an ignition angle while the gearbox is in view and checks the first frame back for a glowing charge without a second spark. The test writes `replay.json` in the evidence folder. Production builds omit the inspection hooks.

```sh
CAR_BASE_URL=http://127.0.0.1:3221 node src/components/experiences/worlds/car-teardown/tools/verify-replay.mjs
```

The shorter development check below clicks five gear buttons in succession, checks reverse and paused selection, cycles full pressure and release three times, then starts again. It seeks to the same moment twice and checks the rotations of the visible wheels, four discs, two half-shafts, final drive and crank directly in the rendered scene. It saves these readings in `controls.json`.

```sh
CAR_BASE_URL=http://127.0.0.1:3221 node src/components/experiences/worlds/car-teardown/tools/verify-controls.mjs
```

For a comparison across revisions, run the current script against each local development server on the same machine, with the same Chrome binary and verified assets for each revision. Use separate evidence folders. The default sample is at 1440 × 900 with device pixel ratio 1. Add `--mobile` on both runs to measure Chrome emulation at 390 × 844. Add `--descent` only on the new build. That last row has no counterpart on the release.

```sh
CAR_BASE_URL=http://127.0.0.1:3221 CAR_EVIDENCE_DIR=.local/profile-release node src/components/experiences/worlds/car-teardown/tools/profile-journey.mjs
CAR_BASE_URL=http://127.0.0.1:3222 CAR_EVIDENCE_DIR=.local/profile-new node src/components/experiences/worlds/car-teardown/tools/profile-journey.mjs --descent
```

Each shot gets a separate context, two seconds to settle and four seconds of main render submissions. Compare only matching backend, buffer and input rows. The report gives frame intervals and wall time spent inside the main render call, with draw counts including auxiliary passes. The heap values are V8 bytes before and after collection. Three.js reports numbers of resources. These measurements do not give GPU time or VRAM usage. The readiness time includes development server and cold-cache costs. Repeat runs for noisy comparisons.
