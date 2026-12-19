# Cosmic lane (s ≈ 3.3–27): what is drawn, from what, under which licence

One continuous take from the field above Hangzhou to the edge of the observable universe.
Every visual reads the eye's true place in its node's frame (doubles → floats per frame);
weights follow sizes and places, never an `s` band (see `scene/weights.ts`,
`scene/handover.test.ts`).

| s | What | File(s) | Visual |
|---|------|---------|--------|
| 3.3–6 | The field, West Lake, the city: Sentinel-2 at 10 m and 40 m on the tangent plane at 30.25° N 120.12° E, colour-fitted to the Blue Marble | `assets/cosmic/regional-s2-a.webp`, `regional-s2-b.webp` | `earth-imagery.ts` (ground patch and globe share it) |
| 5.5–8 | The Earth: Blue Marble NG (October), a 500 m inset of East China, Black Marble lights, NASA clouds, analytic atmosphere | `earth-day-w/e.webp`, `earth-inset.webp`, `earth-night.webp`, `/assets/earth-spin-orbit/clouds-nasa-2k.jpg` | `earth.ts` |
| 7–9 | The Moon at its true place and size (LRO/LROC), Earth–Moon line (示意) | `/assets/solar-system/moon-lroc-2k.jpg` | `earth.ts` |
| 8.5–13 | Orbits of the planets (mean elements, epoch 2026-10-15), true-size dots, heliopause and termination shock | — | `solar-system.ts` |
| 13–19.5 | 109,399 HYG stars at their true positions, B−V colours, brightness from the eye | `assets/cosmic/hyg-stars.bin` | `stars.ts` |
| 0–23 | The Milky Way: one emitting and absorbing volume (night sky from inside, the disc from outside), LMC, SMC and M33 at their true places | `assets/cosmic/milkyway-faceon.webp` | `galaxy.ts`, `satellites.ts` |
| 22–24 | Andromeda at its true place and tilt (the Milky Way's model, 示意) | — | `andromeda.ts` |
| 22.5–26 | The cosmic web as 80,000 galaxies (Zel'dovich approximation, 示意), box tiled 3 × 3 × 3 around us | `assets/cosmic/galaxies.bin` | `universe.ts` |
| 26–27 | The edge: WMAP 9-year ILC map on the sphere of the observable universe | `assets/cosmic/cmb.webp` | `universe.ts` |

## Sources, licences, credits

| Asset | Source | Licence | Credit line |
|---|---|---|---|
| Blue Marble Next Generation, October 2004 (world 21600 and tile D1) | [NASA Earth Observatory, Blue Marble](https://earthobservatory.nasa.gov/features/BlueMarble) | Public domain ([NASA media guidelines](https://www.nasa.gov/nasa-brand-center/images-and-media/)) | NASA Earth Observatory |
| Black Marble 2016, 3 km | [NASA Earth Observatory, Night Lights](https://earthobservatory.nasa.gov/features/NightLights) | Public domain (as above) | NASA Earth Observatory |
| Clouds (existing site asset) | see `public/assets/earth-spin-orbit/SOURCES.md` | Public domain | NASA |
| Moon (existing site asset) | NASA LRO/LROC colour mosaic, `public/assets/solar-system` | Public domain | NASA / GSFC / Arizona State University |
| Sentinel-2 L2A TCI, tiles 51RTP and 50RQU, 2025-09-16 | Copernicus Sentinel-2 L2A true-colour COGs from the [AWS Open Data registry](https://registry.opendata.aws/sentinel-2-l2a-cogs/) (`s3://sentinel-cogs/sentinel-s2-l2a-cogs/`) | [Copernicus open licence](https://sentinels.copernicus.eu/documents/247904/690755/Sentinel_Data_Legal_Notice) (free, full and open, as quoted on the AWS registry page) | Contains modified Copernicus Sentinel data 2025 |
| HYG database v4.1 | [astronexus/HYG-Database](https://github.com/astronexus/HYG-Database) | [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) | HYG database by David Nash (astronexus.com), CC BY-SA 4.0; `hyg-stars.bin` is a derived work under the same licence |
| WMAP 9-year ILC map | [NASA LAMBDA, WMAP ILC map](https://lambda.gsfc.nasa.gov/product/wmap/dr5/ilc_map_get.html) | Public domain | NASA / WMAP Science Team |
| Milky Way face-on map | generated here (`tools/cosmic/make_galaxy_map.py`) from published arm fits (Reid et al. 2019) and bar geometry (Wegg et al. 2015) | CC0 (this repository) | — (示意 for the far side) |
| Cosmic web galaxies | generated here (`tools/cosmic/make_web.py`): BBKS spectrum, σ8 0.81, Zel'dovich displacement | CC0 (this repository) | — (示意: realistic statistics, not the real sky) |

Not used, on purpose: Gaia / ESA archive products, AT-HYG, EOX cloudless mosaics (their terms
differ from the raw Sentinel-2 data), IllustrisTNG, Sketchfab.

## Rebuilding

The generators run on the M4 (never on the Windows hosts); their inputs live outside git in
`~/sow-assets/scale-of-everything/v1/src/` there:

- `make_earth_textures.py SRC OUT` — Blue Marble halves, inset, night lights
- `make_regional.py` — the two Sentinel-2 levels (needs `tifffile`, `pyproj`)
- `make_stars.py hygdata_v41.csv OUT` — the star catalogue (Sun and HIP 71683 left out: they
  are nodes of the scale graph)
- `make_cmb.py wmap_ilc_9yr_v5.fits OUT` — the CMB map (needs `healpy`)
- `make_web.py web.png SEED galaxies.bin N` — the galaxy catalogue (seed 20261015, N 80000)
- `make_galaxy_map.py` — the Milky Way face-on map
