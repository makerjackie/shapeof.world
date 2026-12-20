# Rocket landing: deck fire and smoke flipbooks

Files in `vfx/` (and the half-size set in `vfx/1k/` for phones):

| File | What | Frames |
| --- | --- | --- |
| `fire-side-a.webp`, `fire-side-b.webp` | The sheet of fire where the landing jet meets the deck, seen from 7 degrees above the deck (orthographic, 14 m wide, compressed 1.6x vertically) | 64, looping, 30 fps |
| `fire-top-a.webp`, `fire-top-b.webp` | The same simulation seen from straight above (14 m across) | 64, looping, 30 fps |
| `puff-a.webp`, `puff-b.webp` | One billowing puff of smoke or steam (6.5 m frame), played once over a particle's life | 64 |

- **Origin**: made for this project. Fluid simulations (Mantaflow, the gas and fire solver built into Blender) rendered with Cycles in **Blender 4.5.18 LTS**, then packed and encoded by the scripts in `src/components/experiences/worlds/rocket-landing/tools/vfx/` (`build.sh` rebuilds everything; see the README there). No photographs, game assets or third-party images are inputs.
- **Rights**: the images are original output of this project and are released with the project's licences. Blender is GPL software used only as an offline application; none of its code or data ships with the site.
- **Packing**: A: smoke lit from +X, +Y, +Z of the frame (premultiplied, sRGB curve) and coverage; B: smoke lit from -X, -Y, -Z (the fire books keep the flame's own light in the green channel instead of -Y). Numbers for the page are in `deck-vfx-books.ts`.
- **Scientific scope**: illustrative (示意). The simulated jet is about 90 m/s from 4 m above the plate, not the real exhaust (thousands of m/s); the page scales the sheet to the reach it uses for the nozzle height. Flame colours come from a ramp in the page, tuned by eye against public CC0 photographs of real landings (not included here).
