# Solar System Family Portrait / 太阳系全家福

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

## What is drawn, not photographed

No spacecraft has a usable map of the whole globe of these, so the pattern is
made from noise and only the overall look follows real pictures: the clouds of
Venus, Uranus, Neptune, Titan, the Sun with its spots, and the rings of Uranus
(radii from the [NASA ring fact sheet](https://nssdc.gsfc.nasa.gov/planetary/factsheet/uranringfact.html)).
Neptune's colour follows Irwin et al. 2024. Shadows on Mars and the Moon are
2.2 times too steep so that relief can be seen from afar. The air above each
edge is thicker than in reality. Clouds on the Earth are an old composite, not
today's weather.

## Sizes, distances and orbits

- Equatorial radii, flattening, tilt and rotation: [JPL planetary physical parameters](https://ssd.jpl.nasa.gov/planets/phys_par.html), [satellite parameters](https://ssd.jpl.nasa.gov/sats/phys_par/), [NASA fact sheets](https://nssdc.gsfc.nasa.gov/planetary/factsheet/).
- Orbits: [JPL approximate positions of the planets](https://ssd.jpl.nasa.gov/planets/approx_pos.html), fixed elements for the year 2000. Good for the average distances counted here, not for pointing a telescope. Towards the end of the 500 years counted from Neptune they are a simplification.
- Portrait: real sizes, made-up places. Moons beside a planet are real in size and far too close.
- Planets between Earth and Moon: mean distance 384,400 km, diameters at the equator, Saturn's axis along the row. They do not fit when the Moon is at its nearest.
- In fast-forward, planets and the Sun are drawn far too large; their paths are to scale.

## Facts

- Mercury is the nearest planet on average, to the Earth and to every other planet: T. Stockman, G. Monroe, S. Cordner, [Venus is not Earth's closest neighbor](https://physicstoday.aip.org/opinion/venus-is-not-earths-closest-neighbor), *Physics Today*, 12 March 2019 (1.04 AU against 1.14 AU for Venus). The share of days shown on screen is counted here, not taken from the article.
- Neptune's and Uranus's colours: P. Irwin et al., [Modelling the seasonal cycle of Uranus's colour and magnitude, and comparison with Neptune](https://doi.org/10.1093/mnras/stad3761), *MNRAS*, 2024.
- NASA fact pages, checked 2026-12-23: [Sun](https://science.nasa.gov/sun/facts/) (99.8% of the mass), [Mercury](https://science.nasa.gov/mercury/facts/) (−180 °C), [Venus](https://science.nasa.gov/venus/venus-facts/) (hot enough to melt lead), [Mars](https://science.nasa.gov/mars/facts/) (rust, Olympus Mons), [Jupiter](https://science.nasa.gov/jupiter/jupiter-facts/), [Io](https://science.nasa.gov/jupiter/jupiter-moons/io/), [Europa](https://science.nasa.gov/jupiter/jupiter-moons/europa/europa-facts/) (twice the Earth's water), [Ganymede](https://science.nasa.gov/jupiter/jupiter-moons/ganymede/), [Callisto](https://science.nasa.gov/jupiter/jupiter-moons/callisto/), [Saturn](https://science.nasa.gov/saturn/facts/) (rings about 10 m thick), [Enceladus](https://science.nasa.gov/saturn/moons/enceladus/) (E ring), [Titan](https://science.nasa.gov/saturn/moons/titan/), [Uranus](https://science.nasa.gov/uranus/facts/) (21-year winter), [Triton](https://science.nasa.gov/neptune/neptune-moons/triton/) (captured, backwards), [Pluto](https://science.nasa.gov/dwarf-planets/pluto/facts/) (reclassified in 2006).
