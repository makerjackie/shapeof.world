# The Leaning Earth / 歪着转的地球

Everything here is either computed in this folder or made from the public
pictures below. Project code: AGPL-3.0-only.

NASA material is used under
[NASA's media guidelines](https://www.nasa.gov/nasa-brand-center/images-and-media/),
and NSIDC material under its
[use and citation policy](https://nsidc.org/about/data-use-and-copyright): free
to use, including commercially, with credit and without implying endorsement.

## Pictures

| File | Original | Credit | What was done |
|---|---|---|---|
| `assets/month-01` to `month-12` | [Blue Marble Next Generation with topography, 2004](https://visibleearth.nasa.gov/collection/1484/blue-marble), 5400 × 2700, one per month: `https://assets.science.nasa.gov/content/dam/science/esd/eo/images/bmng/bmng-topography/<month>/world.topo.2004MM.3x5400x2700.jpg` | NASA Earth Observatory, Reto Stöckli | Reduced to 1024 × 512; sea ice added |
| the sea ice in them | [Sea Ice Index, Version 4 (G02135)](https://nsidc.org/data/g02135/versions/4), monthly mean concentration 2004, 25 km, [doi:10.7265/a98x-0f50](https://doi.org/10.7265/a98x-0f50) | Fetterer, F., Knowles, K., Meier, W. N., Savoie, M., Windnagel, A. K. and Stafford, T. (2025), National Snow and Ice Data Center | Moved from its polar grids to a plain map and drawn as white over the sea; the gap round the Pole that the satellites never see is filled in |
| `assets/month-00` | the twelve above | as above | Their average. Stands in for snow and ice when the axis has been changed |
| `/assets/solar-system/earth-bmng-4k.webp`, `earth-night.webp` | Blue Marble Next Generation; Black Marble 2016 | NASA Earth Observatory | [Record](../../../../../public/assets/solar-system/SOURCES.md) |
| `/assets/earth-spin-orbit/clouds-nasa-2k.webp` | Blue Marble: Clouds, 2002 | NASA Goddard Space Flight Center, Reto Stöckli | [Record](../../../../../public/assets/earth-spin-orbit/SOURCES.md) |
| `/assets/solar-system/v2/milky-way-2k.webp`, `stars.bin` | Deep Star Maps 2020; Yale Bright Star Catalogue | NASA/GSFC Scientific Visualization Studio, ESA/Gaia/DPAC; D. Hoffleit, W. H. Warren Jr. | [Record](../solar-system/SOURCES.md) |

`scripts/build-earth-seasons.py` makes the monthly pictures from the originals.

## Numbers

| What | How | From |
|---|---|---|
| Where the Sun is | Meeus's short series, about 0.01°; `model.test.ts` holds it against Astronomy Engine from 1950 to 2090 | J. Meeus, *Astronomical Algorithms*, ch. 25; [NOAA solar calculation details](https://gml.noaa.gov/grad/solcalc/calcdetails.html) |
| Sunrise and sunset | The Sun's centre 0.833° below a level horizon | NOAA, as above |
| Sunlight through the year | Daily average on a level square metre above the air, 1361 W/m² at the average distance | A. Berger 1978, *J. Atmos. Sci.* 35, 2362; G. Kopp and J. Lean 2011, *Geophys. Res. Lett.* 38, L01706 |
| How far the ground carries you | The circle of latitude on the WGS 84 ellipsoid; one turn | WGS 84 |
| Clocks | The browser's copy of the [IANA time zone database](https://www.iana.org/time-zones), daylight saving included. Places without a known zone are read off the longitude and marked so. The count covers every zone except Antarctica's | IANA |
| Glint on the sea | Slopes of a sea under a light wind | C. Cox and W. Munk 1954, *J. Opt. Soc. Am.* 44, 838 |
| Air and sky colours | Light scattered once by air and haze, with ozone; path lengths by an approximation of the Chapman function | C. Schüler, "An Approximation to the Chapman Grazing-Incidence Function", *GPU Pro 3*, 2012 |

## What is simplified or drawn

- The air is drawn about three times deeper than it is. The clouds are one old
  composite, not today's weather. City lights are from 2016.
- One year: the Sun and Earth are greatly enlarged against the orbit and the
  Earth's spin is slowed; the oval of the orbit is exact and hardly shows.
- With a changed axis only the light is worked out. Snow and ice are the yearly
  average. No climate is modelled; the real one would shift a great deal.
- The nearest and farthest days leave out the Moon's pull, which moves the exact
  moment by up to two days.
- Looking up: the path of the Sun is exact and without the bending of light by
  the air (about half a degree at the horizon). The Sun is drawn slightly larger
  than life. Fields, beach, snow, hills and person are drawn.
