# Solar System Family Portrait / 太阳系全家福

The [short tour calculations](./SOURCE.md) give the orientation used for the seven planets, the lunar distances and the date-specific Voyager 1 estimate.

Everything drawn here is either computed in this folder or made from the public
pictures below. `scripts/build-solar-textures.py` turns the originals into
`public/assets/solar-system/v2/`; `pnpm assets:shrink` then saves each picture at
the smallest size that scores 80 or more against it with SSIMULACRA2.
Project code: AGPL-3.0-only.

NASA, JPL and USGS material is used under
[NASA's media guidelines](https://www.nasa.gov/nasa-brand-center/images-and-media/),
the [JPL image use policy](https://www.jpl.nasa.gov/jpl-image-use-policy/) and the
[USGS copyright policy](https://www.usgs.gov/information-policies-and-instructions/copyrights-and-credits):
free to use, including commercially, with credit and without implying endorsement.

## Pictures

| Files in `v2/` | Original | Credit | Terms | What was done |
|---|---|---|---|---|
| `mercury-*` | [Mercury global map 2013-05-14](https://commons.wikimedia.org/wiki/File:Mercury_global_map_2013-05-14_bright.png) | NASA/JHUAPL/Carnegie Institution, MESSENGER | Public domain (NASA) | Published in grey; a grey-brown tint was added |
| `venus-radar-2k` | [Magellan C3-MDIR colourized mosaic, 4641 m](https://planetarymaps.usgs.gov/mosaic/Venus_Magellan_C3-MDIR_Colorized_Global_Mosaic_4641m.tif) | NASA/JPL/USGS | Public domain | Resized. Radar brightness; the colour is not real |
| `mars-*` | [Viking MDIM 2.1 colour mosaic, 1 km](https://commons.wikimedia.org/wiki/File:Mars_Viking_MDIM21_ClrMosaic_1km.jpg) | NASA/JPL/USGS | Public domain | Colour balance |
| `mars-normal` | [MOLA MEGDR, 16 pixels per degree](https://pds-geosciences.wustl.edu/mgs/mgs-m-mola-5-megdr-l3-v1/mgsl_300x/) | NASA/GSFC, Mars Global Surveyor | Public domain | Heights turned into slopes |
| `moon-*` | [CGI Moon Kit, SVS 4720](https://svs.gsfc.nasa.gov/4720) | NASA's Scientific Visualization Studio; LROC, Arizona State University | Public domain (NASA) | Contrast |
| `moon-normal` | [LOLA LDEM_16](https://imbrium.mit.edu/DATA/LOLA_GDR/CYLINDRICAL/IMG/) | NASA/GSFC/MIT, Lunar Reconnaissance Orbiter | Public domain | Heights turned into slopes |
| `jupiter-*` | [PIA07782](https://photojournal.jpl.nasa.gov/catalog/PIA07782) | NASA/JPL/Space Science Institute, Cassini, December 2000 | JPL image use policy | Slightly more contrast |
| `saturn-*` | [OPAL Saturn maps 2024 and 2019](https://archive.stsci.edu/hlsp/opal), [doi:10.17909/T9G593](https://doi.org/10.17909/T9G593) | NASA/ESA/STScI, the OPAL programme (A. Simon, NASA GSFC) | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) | Heavily changed: averaged along each latitude, the strip in the rings' shadow filled in, recoloured after Cassini's natural-colour views |
| `ring-lit` | [PIA11142](https://photojournal.jpl.nasa.gov/catalog/PIA11142) | NASA/JPL/Space Science Institute, Cassini | JPL image use policy | One radial strip, fitted to the known ring edges; opacity estimated from brightness |
| `ring-unlit` | [PIA08389](https://photojournal.jpl.nasa.gov/catalog/PIA08389) | NASA/JPL/Space Science Institute, Cassini | JPL image use policy | One radial strip, fitted the same way |
| `io-2k`, `europa-2k`, `ganymede-2k`, `callisto-2k` | USGS Astrogeology global mosaics: [Io](https://planetarymaps.usgs.gov/mosaic/Io_GalileoSSI-Voyager_Global_Mosaic_ClrMerge_1km.tif), [Europa](https://planetarymaps.usgs.gov/mosaic/Europa_Voyager_GalileoSSI_global_mosaic_500m.tif), [Ganymede](https://planetarymaps.usgs.gov/mosaic/Ganymede_Voyager_GalileoSSI_Global_ClrMosaic_1435m.tif), [Callisto](https://planetarymaps.usgs.gov/mosaic/Callisto_Voyager_GalileoSSI_global_mosaic_1km.tif) | NASA/JPL/USGS, Voyager and Galileo | Public domain | Resized; Europa and Callisto are grey originals with a tint; ground never photographed is left plain |
| `enceladus-2k` | [PIA18435](https://photojournal.jpl.nasa.gov/catalog/PIA18435) | NASA/JPL-Caltech/Space Science Institute/Lunar and Planetary Institute | JPL image use policy | Enhanced colour toned down |
| `triton-2k` | [PIA18668](https://photojournal.jpl.nasa.gov/catalog/PIA18668) | NASA/JPL-Caltech/Lunar and Planetary Institute, Voyager 2 | JPL image use policy | Colour toned down; the unseen north left plain |
| `pluto-*` | [PIA11707](https://photojournal.jpl.nasa.gov/catalog/PIA11707) | NASA/Johns Hopkins University Applied Physics Laboratory/Southwest Research Institute, New Horizons | JPL image use policy | Unseen south left plain |
| `milky-way-2k` | [Deep Star Maps 2020, SVS 4851](https://svs.gsfc.nasa.gov/4851) | NASA/GSFC Scientific Visualization Studio; Gaia DR2: ESA/Gaia/DPAC | Public domain (NASA) | Milky Way layer only, dimmed |
| `stars.bin` | [Yale Bright Star Catalogue, 5th edition](http://tdc-www.harvard.edu/catalogs/bsc5.html) | D. Hoffleit, W. H. Warren Jr. | Catalogue of measurements | Position, brightness and colour of stars to magnitude 5.8 |
| `earth-1k`, `earth-clouds-1k` | Small copies of `../earth-bmng-4k.webp` and `../../earth-spin-orbit/clouds-nasa-2k.webp` | NASA Earth Observatory | Public domain (NASA) | [Record](../../../../../public/assets/solar-system/SOURCES.md) |

Saturn, as asked by the archive: this work used data acquired from the NASA/ESA
HST Space Telescope, associated with OPAL program (PI: Simon, GO13937), and
archived by the Space Telescope Science Institute, which is operated by the
Association of Universities for Research in Astronomy, Inc., under NASA contract
NAS 5-26555.

Voyager's tracks and photographs: [voyager/SOURCES.md](../../../../../public/assets/solar-system/voyager/SOURCES.md).

## How the appearance was reconstructed

The clouds of Venus, the ice giants, Titan’s haze and solar granulation are
shaded procedurally. The Venus surface under the clouds comes from the
Magellan radar mosaic above. The [Uranian ring radii](https://nssdc.gsfc.nasa.gov/planetary/factsheet/uranringfact.html)
follow the NASA ring table. The nine bands are widened to be legible.
The ice giants use the pale colours described by Irwin et al. (2024).
The 1989 storm on Neptune, narrow bright clouds, Saturn’s polar jet and
short-scale cloud motion are illustrations. They do not predict the weather.
Relief on the Moon and Mars is amplified by 2.2. Air above the limb is
thicker than in reality. Earth’s daylight, cloud and night maps have different
observation dates. Unmapped areas such as northern Triton remain plain.

The orange hydrocarbon haze on Titan uses [Cassini natural colour](https://science.nasa.gov/resource/cassinis-view-of-titan-natural-color-composite/)
as a reference. Move to the night side to see the [detached upper haze](https://science.nasa.gov/photojournal/ring-of-twilight/)
in simulated forward-scattered light. Haze heights, colour and contrast
are illustrative. The source for the backlit structure is a blue-filter view.

The south polar spray of Enceladus uses four bands of procedural vents
following the pattern of the [tiger stripes](https://science.nasa.gov/photojournal/tiger-stripes-on-enceladus-fracture-zones-and-plumes-sources/).
The light scattering and falling density were guided by [backlit Cassini views](https://science.nasa.gov/resource/spray-above-enceladus-iii/).
Vent locations, particle speeds and brightness are schematic. Saturn’s
rings receive an analytic shadow from its oblate globe. Ring opacity in
turn darkens the clouds. The two Cassini profiles show different faces of
the same rings.

## Sizes, distances and orbits

- [JPL planetary physical parameters](https://ssd.jpl.nasa.gov/planets/phys_par.html),
  [satellite parameters](https://ssd.jpl.nasa.gov/sats/phys_par/) and the
  [NASA fact sheets](https://nssdc.gsfc.nasa.gov/planetary/factsheet/) provide
  radii, flattening, tilt and rotation. The opening compares diameters at a
  common depth with posed locations. Surface longitudes and spin axes in
  the tour are composed for visibility. The Sun’s reference radius is
  695,700 km. The Moon’s is 1,737.4 km.
- The distance experiment freezes the eight planets at the chosen day’s
  00:00 UTC. It preserves the directions of the portrait while restoring the
  actual lengths from Earth at the slider’s endpoint. Lunar range is fixed
  at its mean. Flight instead uses full heliocentric vectors and a posed
  lunar phase. The throttle maps screen time to model time, starting at the
  vacuum speed of light (299,792.458 km/s). The upper end is 10,000 times
  faster on screen. The camera steers around obstacles and brakes several
  radii from a locked destination. Distances and one-way light times are to
  the body’s centre. No acceleration limits, bending of light, signal
  propagation corrections or relativistic optics are modelled.
- For the light-time experiment, the [NASA mean lunar distance](https://science.nasa.gov/moon/facts/)
  of 384,400 km and the [SI speed of light](https://www.nist.gov/si-redefinition/meter)
  of 299,792.458 km/s give about 1.282 s one way. This is a stationary
  centre-distance comparison, with no surface, orbital or atmospheric correction.
  The gold marker is c times the guess. It can pass the Moon. The cyan flash
  stops there. The timing comparison uses rounded milliseconds, independent of
  animation frame rate. Both radii switch together between 1× and 10×, while
  centre distance stays 1×. The light line, glow, and location rings are screen
  markers. The interaction takes inspiration from [NASA Eyes](https://eyes.nasa.gov/)
  for tracking a target. It uses the existing globes and original shader code.
- For the Earth–Moon row, use [representative perigee and apogee](https://science.nasa.gov/moon/supermoons/)
  of 363,300 and 405,500 km. At the mean 384,400 km, subtract the equatorial
  Earth radius and mean lunar radius to get 376,284.5 km of free space.
  Measure Saturn across its poles (flattening 0.09796) and the other six
  planets across their equators. The sum of 376,135.3 km leaves about
  149.2 km. Changing the radii, orientation or lunar distance can change
  the answer. Rings, atmosphere and gravity are ignored. The Moon is offset
  sideways when there is a shortfall, preserving its centre distance.
- The stop on the Moon's distance (`gap.ts`) uses the same mean distance, radii
  and row. The camera backs away from the Earth at one scale until the Moon is
  in view, pauses on the empty space, and the seven planets then slide in from
  beyond the edge of the screen. Only their arrival is staged. Nothing is
  resized. Old links to the orbit shot open this stop at the same fraction.
- The three moon systems of Jupiter, Saturn and Neptune follow [JPL mean elements](https://ssd.jpl.nasa.gov/sats/elem/)
  and the [Galilean satellite periods](https://nssdc.gsfc.nasa.gov/planetary/factsheet/joviansatfact.html).
  Circular orbits use mean distances, sidereal periods, approximate
  inclinations and staged phases. The planes approximate the host equator. The experiment
  omits precession and tidal evolution. Triton’s 157.3° inclination puts
  it in retrograde motion. The initial Laplace angle is 180° for the
  [near 4:2:1 resonance](https://science.nasa.gov/jupiter/jupiter-moons/ganymede/facts/).
  Satellite radius multipliers on the orbit views are 8
  for the Galilean moons, 28 for Enceladus, 5 for Titan and 2 for Triton.
  All bright tails in one system cover the same stretch of time (`wakeDays`
  in `satellites.ts`), so their lengths can be compared directly.
  In the Jupiter close-up
  Io’s shadow is projected using its real radius and orbit at 400× speed.
  Satellite centre crossings approximate eclipses. The shading omits
  penumbra, refraction and the Sun’s angular extent.

## Which planet is nearest

Positions use the mean ecliptic and equinox of J2000 and Julian centuries
from 2000-01-01 12:00. [JPL’s time-dependent elements](https://ssd.jpl.nasa.gov/planets/approx_pos.html)
use Table 1 for a run contained within 1800–2050. Other runs use Tables
2a and 2b, including the periodic outer-planet corrections, for the entire
run. Civil time approximates TDB. Earth stands for the Earth–Moon
barycentre. One astronomical unit is 149,597,870.7 km. The experiment is
intended for comparing geometric distances, not telescope pointing.

Earth and Mars sample once per day for approximately 8 and 15 Julian
years. Jupiter samples every 5 days for 60 years, Neptune every 15 days
for 500 years. Round the number of intervals to the nearest whole number
and include both endpoints. Every sample compares the other seven planets,
even where some orbits are outside the frame. Report the arithmetic mean,
smallest sampled separation and fraction of samples for which each body
was closest. The true minimum can lie between samples. The golden segment
connects the instantaneous nearest pair. Marker sizes are exaggerated.
The tests compare both element sets with an independent set of 200
archived NAIF vectors across 1978–2026. This checks the formulas during
the modern era and does not establish accuracy across five centuries.

## Voyager

See the [NASA spacecraft description](https://science.nasa.gov/mission/voyager/spacecraft/),
[science instruments](https://science.nasa.gov/mission/voyager/instruments/) and
[NASA reference diagram](https://ntrs.nasa.gov/citations/19880001821).
The code builds a 3.66 m dish, ten-sided bus, three finned power units,
a scanning platform, a 13 m magnetometer boom and two 10 m whips. The
inspection camera shows a model in metres under studio lighting. Small
components and the Golden Record cover are schematic. No archive music
or message is played.

Spacecraft and planets follow the local NAIF archive through 2026-09-18
UTC. The trajectory uses cubic Hermite interpolation with explicit
source handoffs. Flyby trails are planet-relative at each instant.
The observer camera uses the archived position, turning towards a limb
on close passes. Its apparent diameter uses a reference sphere. Archive
photos retain their own dates even as the mission clock advances. The
interval after the archive extrapolates constant heliocentric velocity.
The 120 AU and 2,000–100,000 AU rings indicate orders of magnitude.
Signal times divide geometric separation by the speed of light. All
sounds are synthesized locally, including planet-size cues, changes of
nearest neighbour and the original procedural Voyager score.

## First paint

The first frame draws broad zonal bands and a coarse radial opacity profile
while the Jupiter and Saturn strips are in flight. The preview fades into
the maps listed above. Ring transparency is an artistic estimate.

## Facts

- In the circular-orbit, long-time model, Mercury has the smallest mean distance to Earth and each of the other planets. Finite intervals on eccentric orbits can give different answers. See T. Stockman, G. Monroe, S. Cordner, [Venus is not Earth's closest neighbor](https://physicstoday.aip.org/opinion/venus-is-not-earths-closest-neighbor), *Physics Today*, 12 March 2019 (1.04 AU against 1.14 AU for Venus). Shares are recomputed over the stated sampling interval.
- Neptune's and Uranus's colours: P. Irwin et al., [Modelling the seasonal cycle of Uranus's colour and magnitude, and comparison with Neptune](https://doi.org/10.1093/mnras/stad3761), *MNRAS*, 2024.
- NASA fact pages, checked 2026-12-23: [Sun](https://science.nasa.gov/sun/facts/) (99.8% of the mass), [Mercury](https://science.nasa.gov/mercury/facts/) (−180 °C), [Venus](https://science.nasa.gov/venus/venus-facts/) (hot enough to melt lead), [Mars](https://science.nasa.gov/mars/facts/) (rust, Olympus Mons), [Jupiter](https://science.nasa.gov/jupiter/jupiter-facts/), [Io](https://science.nasa.gov/jupiter/jupiter-moons/io/), [Europa](https://science.nasa.gov/jupiter/jupiter-moons/europa/europa-facts/) (twice the Earth's water), [Ganymede](https://science.nasa.gov/jupiter/jupiter-moons/ganymede/), [Callisto](https://science.nasa.gov/jupiter/jupiter-moons/callisto/), [Saturn](https://science.nasa.gov/saturn/facts/) (rings about 10 m thick), [Enceladus](https://science.nasa.gov/saturn/moons/enceladus/) (E ring), [Titan](https://science.nasa.gov/saturn/moons/titan/), [Uranus](https://science.nasa.gov/uranus/facts/) (21-year winter), [Triton](https://science.nasa.gov/neptune/neptune-moons/triton/) (captured, backwards), [Pluto](https://science.nasa.gov/dwarf-planets/pluto/facts/) (reclassified in 2006).
