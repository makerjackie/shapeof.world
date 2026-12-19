# humanoid-robot · file map

World scaffold (2026-12-20): physics, model, network and inference are real and tested; the
picture is a placeholder. Sources: `SOURCES.md`. Third-party notices: `NOTICE.md`.

## Data flow, one frame

```
useFrame (scene/RobotStage.tsx, priority -1)
  sim.advance(frame time x time scale, at most 50 steps)          sim/simulation.ts
    every 2 ms step:  external forces (push, drag) -> PD torque -> mj_step     sim/control.ts
    every 10th step:  heading hold -> 47 observations -> LSTM -> 12 targets    sim/observation.ts, sim/policy.ts
  body groups <- data.xpos / data.xquat (one THREE.Group per MuJoCo body)
  sim.readTelemetry(telemetry)  -> everything the see-through layer needs       sim/telemetry.ts
React (HumanoidRobot.tsx) reads `telemetry` ten times a second for the readouts.
```

## Files

| Path | What |
| --- | --- |
| `index.tsx`, `HumanoidRobot.tsx` | Entry, UI shell: commands, push, keyboard, share state, readouts, credits, test probe `window.__humanoidRobot` |
| `scene/RobotStage.tsx` | R3F canvas: placeholder studio (`STUDIO`), robot rig, push/drag arrows, drag input, follow camera |
| `scene/robot-geometry.ts` | Visual meshes to three.js, placeholder materials, MuJoCo/three frame conversion |
| `sim/g1-deploy.ts` | Every deploy constant, each citing unitree_rl_gym `file:line` |
| `sim/observation.ts`, `sim/control.ts` | Observation (47) and action -> PD target -> torque |
| `sim/policy.ts` | The LSTM policy in plain JS (about 60 lines of math) |
| `sim/simulation.ts` | The deploy_mujoco.py loop plus push, drag, heading hold, fall check, telemetry, foot contacts |
| `sim/physics.ts`, `sim/load.ts` | MuJoCo compile with checks; browser loader (wasm, weights, meshes in parallel) |
| `sim/visual-pack.ts` | Decoder for `assets/g1-visual.bin`; skips `logo_link` |
| `assets/` | Physics XML, visual pack, weights, reference outputs, `manifest.json` (hashes, checks) |
| `tools/export_g1_assets.py` | Rebuilds every asset from the pinned upstream commit |
| `licenses/` | Full licence texts, served with the world |
| `*-model.test.ts` | Node tests; MuJoCo WASM runs inside vitest |

## For the look pass

- Replace `STUDIO`, `placeholderMaterial` and the CSS freely; keep the sim and telemetry contracts.
- Never draw `logo_link`. If meshes are re-exported (`tools/export_g1_assets.py --ratio`), the
  visual test checks the logo again. Higher ratios cost download: 8% is 434 KB.
- Normals are computed on load with `toCreasedNormals` (about 0.3 s on desktop). Baking them in
  the export would cut phone start-up time.
- The arms are welded on in the 12-DoF training model; that is the model, not a bug.
- Physics must stay exactly the deploy loop: change visuals, not `sim/`. The tests compare with
  the native run to 2 mm.
- No backdrop blur over the canvas; post-processing anti-aliasing should be SMAA, not MSAA.
- Wording: say "open example policy in simulation"; never "this is how G1 walks"; no Unitree logo.
