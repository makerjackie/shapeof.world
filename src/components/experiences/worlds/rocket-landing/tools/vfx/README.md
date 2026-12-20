# Deck fire and smoke flipbooks (offline)

The fire that spreads over the deck at touchdown, and the smoke and steam it throws up, are
flipbooks rendered from fluid simulations: the usual way games and films put simulated fire into
a real-time scene. Nothing here runs in the page; the page loads the WebP atlases in
`public/assets/rocket-landing/vfx/` and the numbers in `../../deck-vfx-books.ts`.

Tool: **Blender 4.5.18 LTS** (macOS arm64, `blender-4.5.18-macos-arm64.dmg` from
download.blender.org, SHA-256 checked against the published `.sha256`), installed as an
application in `~/Applications` on the build machine. Blender is GPL; we only run it as an
application. Its output (the images) is ours. Mantaflow is Blender's built-in gas solver.

## Steps

`build.sh` runs everything (a few hours of CPU at `nice -n 15`, 4 threads):

1. `sim_deck_fire.py`: a 0.9 m nozzle 4 m above a steel plate (the domain floor, closed; the other
   sides open) blowing burning gas straight down at 90 m/s. 22 x 22 x 6 m, 160 cells across
   (0.14 m) with noise upres x2, 30 fps. Low heat buoyancy and a fast burn keep the flame in a
   sheet on the deck with tongues at the rim; it reaches steady state in under a second.
2. `sim_puff.py`: a 1 m ball emitting smoke outward and a little up for 6 frames, then left to
   roll, expand and thin out. 10 m cube, 96 cells (noise x2), 24 fps.
3. `render_flipbook.py`: Cycles (CPU), orthographic camera, film transparent, three passes:
   - `A`: three sun lamps, pure red, green and blue, from the frame's +X, +Y and +Z. The smoke is
     grey (albedo 0.85, anisotropy 0.55), so each channel is the smoke lit from one side alone.
   - `B`: the same from -X, -Y, -Z. Together: the "six-way" light maps of real-time smoke.
   - `E`: no lamps, the flame's own light (white) seen through the smoke.
   The deck fire is rendered from the side (7 degrees above the deck, 20 m wide, 512 x 128) and
   from straight above (20 m, 256 x 256); the column of the incoming jet above 1.6 m is masked
   out (the page draws the jet itself).
4. `pack_flipbook.py`: frames into atlases (fire 64 frames, a seamless loop: the first 8 frames are
   cross-faded with the 8 that follow the last; puff 64 frames, one-shot). A: light from +X, +Y,
   +Z and coverage; B: light from -X, -Y (the fire books: flame light instead), -Z. Light maps
   premultiplied, scaled to the 99.8th percentile, sRGB curve; a 0.6-0.8 px blur takes out
   path-tracing noise.
5. `encode_webp.mjs`: WebP (sharp, from the site's own dependencies), full size and a half-size
   set for phones; reports the round-trip error per channel.
6. `make_books_ts.mjs`: writes `deck-vfx-books.ts`.

`inspect_vdb.py` prints grid statistics of a cache (radius of the flame on the deck and so on);
`exr_preview.py` turns passes into PNGs for looking at.

## What is 示意

The simulated jet is about 90 m/s, not the real exhaust (thousands of m/s), and 4 m above the
plate; the page scales the sheet to the reach it uses for each nozzle height. Colours of the flame
come from a ramp in the page (near-white core, yellow-orange body, orange-red edges), not from
the simulation. Soot and steam share one simulated puff, tinted in the page.
