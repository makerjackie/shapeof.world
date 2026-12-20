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
   (0.14 m), 30 fps, 97 frames (28 min at 4 threads). Low heat buoyancy and a fast burn keep the
   flame low on the deck with tongues at the rim; steady within a second. The shipped bake also
   ran Mantaflow's noise upres (x2), but its flame grid came out sparse and speckled (a known
   weakness of wavelet noise on a fast jet), so the renders use the simulation's own grids.
2. `sim_puff.py`: a 1 m ball emitting smoke outward and a little up for 6 frames, then left to
   roll, expand (2.6 to 4.7 m) and thin out. 10 m cube, 96 cells, 24 fps.
3. `render_flipbook.py`: Cycles (CPU), orthographic camera, film transparent, three passes:
   - `A`: three sun lamps, pure red, green and blue, from the frame's +X, +Y and +Z. The smoke is
     grey (albedo 0.85, anisotropy 0.55), so each channel is the smoke lit from one side alone.
   - `B`: the same from -X, -Y, -Z. Together: the "six-way" light maps of real-time smoke.
   - `E`: no lamps, the flame's own light (white) seen through the smoke.
   The deck fire is rendered from the side (7 degrees above the deck, 14 m wide, 512 x 160,
   compressed 1.6x vertically through the pixel aspect: a thin sheet, as in the photographs) and
   from straight above (14 m, 256 x 256); smoke x5; flame dimming above 0.8 m; the incoming jet
   column (2 m round the axis, above 1.6 m) masked out (the page draws the jet itself). The
   light passes are rendered at half size with 32 samples and OpenImageDenoise (three
   single-colour lamps split the samples three ways; it keeps the channels apart), the flame
   pass at full size with 16 samples; the packer blurs the flame pass by 1 px (render noise,
   finer than the 0.14 m cells) and re-premultiplies the light with its coverage.
4. `pack_flipbook.py`: frames into atlases (fire 64 frames, a seamless loop: the first 8 frames are
   cross-faded with the 8 that follow the last; puff 64 frames, one-shot). A: light from +X, +Y,
   +Z and coverage; B: light from -X, -Y (the fire books: flame light instead), -Z. Light maps
   premultiplied, scaled to the 99.8th percentile, sRGB curve.
5. `encode_webp.mjs`: WebP (sharp, from the site's own dependencies), full size and a half-size
   set for phones; reports the round-trip error per channel.
6. `make_books_ts.mjs`: writes `deck-vfx-books.ts`.

`inspect_vdb.py` and `measure_extent.py` print grid statistics of a cache (radius and height of
the flame and smoke); `exr_preview.py` turns passes into PNGs for looking at; `yield.sh` pauses
these jobs while a browser on the same machine measures frame rates.

Sizes (q 86-88, sharp): desktop 3.82 MB in six files (largest `fire-side-a.webp` 1.38 MB),
phones 1.29 MB (`1k/`). Round-trip error 1.3-4.9 of 255 rms per channel.

## What is 示意

The simulated jet is about 90 m/s, not the real exhaust (thousands of m/s), and 4 m above the
plate; the page scales the sheet to the reach it uses for each nozzle height. Colours of the flame
come from a ramp in the page (near-white core, yellow-orange body, orange-red edges), not from
the simulation. Soot and steam share one simulated puff, tinted in the page.
