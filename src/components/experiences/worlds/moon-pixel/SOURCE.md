# How empty is the solar system? / 太阳系有多空？

The world with the id `moon-pixel`. It began as a homage to
[If the Moon Were Only 1 Pixel](https://joshworth.com/dev/pixelspace/pixelspace_solarsystem.html)
by Josh Worth; the address keeps the old name. Nothing of his page is used here.
Project code: AGPL-3.0-only.

## Numbers

All of them live in `model.ts` and are checked in `model.test.ts`.

| What | Value | From |
|---|---|---|
| Speed of light | 299,792.458 km/s | exact |
| Astronomical unit | 149,597,870.7 km | exact |
| Radius of the Sun | 695,700 km | IAU 2015 nominal value |
| Mean, equatorial and polar radii, mean distances of the planets | table `BODIES` | [NASA Planetary Fact Sheet](https://nssdc.gsfc.nasa.gov/planetary/factsheet/) |
| Moon: mean, nearest and farthest distance | 384,400 / 356,400 / 406,700 km | [NASA Moon Fact Sheet](https://nssdc.gsfc.nasa.gov/planetary/factsheet/moonfact.html); the last two are the extremes over many years |
| Farthest people have been | 406,771 km, Artemis II, April 2026 | [NASA](https://www.nasa.gov/news-release/nasas-artemis-ii-crew-eclipses-record-for-farthest-human-spaceflight); that note was written before the peak, the figure in kilometres comes from later press reports |
| Voyager 1 | 172.6 au from the Sun, December 2026 | our own estimate from [NASA: one light-day from Earth on 18 November 2026](https://www.nasa.gov/news-release/nasas-voyager-1-makes-history-reaching-one-light-day-from-earth/) (173.1 au from the Earth, which then stood about 0.8 au behind the Sun) plus 3.57 au a year |
| Proxima Centauri | 4.2465 light-years; 0.154 radii of the Sun | Gaia; [Kervella et al. 2017](https://doi.org/10.1051/0004-6361/201629930) |

### Light

Distance divided by the speed of light, from the middle of the Sun: Mercury 3 min 13 s,
Venus 6 min 1 s, Earth 8 min 19 s, Mars 12 min 40 s, Jupiter 43 min 16 s, Saturn 1 h 19 min,
Uranus 2 h 39 min, Neptune 4 h 10 min. The eight planets one behind the other are
392,757 km wide, 1.31 seconds of light. By car: 120 km/h without a stop, 142 years to the Earth.

### Seven planets between the Earth and the Moon

Room from surface to surface = distance between the middles − 6,378.1 km − 1,737.4 km.

| | Mean distance 384,400 | Nearest 356,400 | Farthest 406,700 |
|---|---|---|---|
| Laid pole to pole, 364,797 km long (this is what is drawn) | 11,488 km to spare | 16,512 km short | 33,788 km to spare |

They fit once the Moon is farther than 372,912 km. Sampling 20 years with the largest
terms of the Moon's distance (Meeus, *Astronomical Algorithms*, ch. 47; good to about
20 km against his worked example) gives 71% of the time pole to pole, 46% with
mean diameters and 33% with equators side by side. The sentence that goes round the net,
"all planets fit with 4,385 km to spare", uses mean diameters and measures from the
middle of the Earth to the middle of the Moon.

### The Sun as a basketball

A 24 cm ball for 1,391,400 km, one to 5.8 billion. Mercury 10.0 m (0.8 mm),
Venus 18.7 m (2.1 mm), Earth 25.8 m (2.2 mm), Mars 39.3 m (1.2 mm), Jupiter 134 m (2.4 cm),
Saturn 246 m, Uranus 495 m, Neptune 776 m (8.5 mm), Voyager 1 4.45 km. The Moon is 6.6 cm from the
Earth, light moves 5.2 cm a second, Proxima Centauri is a ball of 3.7 cm 6,930 km away.
Mars at its closest (2003, 55.8 million km) is 9.6 m from the Earth.

Each planet lies at its true size on a coin at its true size: a United States cent is 19.05 mm wide and
1.52 mm thick ([United States Mint](https://www.usmint.gov/learn/coins-and-medals/circulating-coins/penny)).
The relief is our own drawing (`coin.ts`) after the wheat side of the 1909 cent, which is in the public domain; no
photograph or model is used. Mercury is 0.84 mm, Jupiter 24.1 mm. The camera begins a hand's breadth from the bead and draws back
until the ball at the foot of the lawn is in the picture. `stand.test.ts` checks the sizes, that every
bead lies on its coin and that nothing moves off it when the picture is turned.

 From the Earth bead the
ball is as wide as the Sun in the sky, half a degree. Distances on the globe are great circles
on a sphere of 6,371 km; the city named is the one in `cities.ts` nearest to the circle.

### Rough figures

- Asteroids: 1.1 to 1.9 million wider than a kilometre ([NASA](https://science.nasa.gov/solar-system/asteroids/facts/)). Shared out over the belt between 2.1 and 3.3 au that leaves a few million km each; the text says "more than a million".
- "1,300 Earths inside Jupiter", "21 Earths across the rings" (main rings, 273,000 km): by volume and by width.
- Messages to Mars: 55 to 401 million km, 3 to 22 minutes.

## What is not real

- The planets stand in one straight line, at their mean distances. They never do.
- Posts, signs, the mirror and dashes. The signs are thousands of kilometres wide.
- Going faster than light, and seeing the sky unchanged while doing so. At light speed itself nothing outside could be seen the way it is drawn.
- In the first picture sizes are true and the distance is not; the text says so.
- The light in the gap runs at its true speed, but a beam from the side would be invisible.
- Dusk, the lamps in the windows, the grass, the flags, the wooden posts under the coins and the glow of the ball. The beads get a little more light than their shaded side would have, or Mercury would be a black dot. Trees stand where the aerial photograph shows dark, rough green; their shape and height are guessed.
- Clouds on the Earth are an old composite, not today's weather.

## Pictures and data

| File in `art/` | Original | Credit and terms | What was done |
|---|---|---|---|
| `sun-disc.webp`, `sun-limb.webp` | SDO/AIA 304 Å and 171 Å, 31 August 2012, 19:48 UTC, through the [Helioviewer API](https://api.helioviewer.org/docs/v2/) | Courtesy of [NASA/SDO](https://sdo.gsfc.nasa.gov/) and the AIA, EVE, and HMI science teams; public domain | Two wavelengths joined, false colour, the far corona faded out |
| `milky-way.webp` | [Deep Star Maps 2020, SVS 4851](https://svs.gsfc.nasa.gov/4851), Milky Way layer | NASA/Goddard Space Flight Center Scientific Visualization Studio; Gaia DR2: ESA/Gaia/DPAC; public domain (NASA) | Resized, dimmed |
| `city-a.webp`, `city-b.webp` | NAIP through the [USGS NAIP Plus service](https://imagery.nationalmap.gov/arcgis/rest/services/USGSNAIPPlus/ImageServer) | USDA National Agriculture Imagery Program; [public domain](https://www.usgs.gov/faqs/what-are-terms-uselicensing-map-services-and-data-national-map): "free and in the public domain. There are no restrictions" | Haze taken out, darker, edges matched to the next picture |
| `city-c.webp`, `city-d.webp` | [USGS Imagery Only](https://basemap.nationalmap.gov/arcgis/rest/services/USGSImageryOnly/MapServer) base map | Map services and data available from U.S. Geological Survey, National Geospatial Program; public domain | As above |
| `city-e.webp`, `region.webp` | Landsat WELD 1999 and Blue Marble Next Generation (August 2004) through [NASA GIBS](https://www.earthdata.nasa.gov/engage/open-data-services-software-policies/data-use-guidance) | NASA EOSDIS GIBS; NASA Earth Observatory; free to use with credit | Landsat over land, Blue Marble over open sea |
| `city.bin` | Outlines and heights of buildings: [OpenStreetMap](https://www.openstreetmap.org/copyright) | © OpenStreetMap contributors, [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/). This file is a derived database and is offered under the same licence | Points that hardly bend an outline dropped; towers with parts drawn from their parts; trees added from the NAIP picture (green and near infrared) |

From elsewhere on this site: planets, stars and rings in `/assets/solar-system/v2/`
([record](../solar-system/SOURCES.md)), the Earth `/assets/solar-system/earth-bmng-4k.webp` and
its clouds `/assets/earth-spin-orbit/clouds-nasa-2k.webp` (NASA Earth Observatory).

NASA material is used under [NASA's media guidelines](https://www.nasa.gov/nasa-brand-center/images-and-media/).
No agency named here endorses this page.

## Making the files again

In `tools/`: `bake_sun.py` and `bake_milky_way.py` for the sky, `city.sh` to fetch the outlines,
then `bake_city.py <folder>` for everything around Central Park. They need Python with NumPy and Pillow.
