# The Scale of Everything — numbers and sources

Values were fetched and checked on 2026-12-19 unless marked **not verified**. The C0
feasibility spike used procedural content only; C1 adds the CC0 MakeHuman student listed
under *Third-party assets* below. Every number used by
`engine/spike-graph.ts` is listed here under the source key the node carries. Values are
real unless the line says **schematic** (示意); schematic choices are positions picked to
test the engine, not measurements.

## Cosmic

### `observable-universe`
- Comoving radius ≈ 14.26 Gpc = 46.5 billion ly = **4.40 × 10²⁶ m**.
  [Wikipedia: Observable universe](https://en.wikipedia.org/wiki/Observable_universe)
  (derived from the Planck 2018 cosmological parameters).
- The observable universe is centred on the observer by definition, so the engine places
  its centre at the Earth.

### `laniakea`
- Major-axis diameter ≈ 124 Mpc (radius used: **62 Mpc**), Dupuy & Courtois 2023,
  *A&A* 678, A176; supercluster defined by Tully et al. 2014,
  ["The Laniakea supercluster of galaxies"](https://arxiv.org/abs/1409.0880).
  Summary: [Wikipedia: Laniakea Supercluster](https://en.wikipedia.org/wiki/Laniakea_Supercluster).
- **Schematic:** the Local Group's position inside Laniakea (0.55 of its radius in a
  chosen direction).

### `local-group`
- Diameter ≈ 5.11 Mpc (radius used: **2.555 Mpc**); barycentre ≈ **447 kpc** from the
  Milky Way towards Andromeda.
  [Wikipedia: Local Group](https://en.wikipedia.org/wiki/Local_Group).

### `andromeda`
- Distance **752 kpc**; D25 diameter **46.56 kpc** (radius used 23.28 kpc). Position
  RA 00h 42m 44.3s, Dec +41° 16′ 09″ (**not verified** in this session).
  [Wikipedia: Andromeda Galaxy](https://en.wikipedia.org/wiki/Andromeda_Galaxy) (infobox,
  citing NED and RC3).

### `milky-way`
- Disc radius of order 50,000 ly; the spike uses a bounding radius of **5 × 10²⁰ m**
  (≈ 16 kpc), an order-of-magnitude value (**not verified** against a cited source yet).
  The spiral point cloud is **schematic**.
- Equatorial → galactic rotation: the 10-digit matrix of the Hipparcos catalogue
  (ESA SP-1200, vol. 1, §1.5.3), used in `spike-graph.ts` (key `galactic-frame`).
  **Not verified** against the catalogue text in this session; its first row gives the
  galactic-centre direction RA 266.40°, Dec −28.94°, as expected.

### `sun-galactic-position`
- Distance to the Galactic Centre (Sgr A*) **8.178 kpc** (± 0.013 stat ± 0.022 sys),
  GRAVITY Collaboration 2019,
  ["A geometric distance measurement to the Galactic Center black hole with 0.3% uncertainty"](https://arxiv.org/abs/1904.05721).
- Height of the Sun above the Galactic mid-plane **20.8 ± 0.3 pc**, Bennett & Bovy 2019,
  ["Vertical waves in the solar neighbourhood in Gaia DR2"](https://arxiv.org/abs/1809.03507).
  (Only the published number is used; no Gaia data is shipped.)

### `galactic-frame`
- Ecliptic ↔ equatorial: J2000 mean obliquity **23.4393°** (84381.406″, IAU 2006;
  **not verified** in this session — NASA's 23.44°, see `earth`, was).
- Equatorial ↔ galactic: Hipparcos matrix above. Check in `graph.test.ts`: the ecliptic
  pole comes out 60.19° from the galactic pole.

### `alpha-centauri`
- Distance **1.3319 pc = 4.344 ly** (parallax 750.81 ± 0.38 mas, Akeson et al. 2021);
  α Cen A radius **1.223 R☉**; position RA 14h 39m 36.49s, Dec −60° 50′ 02.4″.
  [Wikipedia: Alpha Centauri](https://en.wikipedia.org/wiki/Alpha_Centauri) (infobox).
- The solar-neighbourhood node leaves a 3.9 × 10¹⁶ m hole around the Sun: no star is
  nearer than Proxima Centauri (1.30 pc).

### `hyg`
- Star positions, absolute magnitudes and B−V colours: the HYG database v4.1 (CC BY-SA 4.0,
  astronexus; see `scene/cosmic/README.md` for the exact file, licence and credit).

## Solar system

### `heliopause`
- Voyager 1 crossed the heliopause at **121.6 au** (25 Aug 2012), Voyager 2 at
  **119 au** (5 Nov 2018); the termination shock at ~84 au (Voyager 2; **not verified**
  in this session). The spike uses
  **120 au** for the shell and 84 au for its inner hole.
  [AIP Inside Science: Voyager 2 crosses into the interstellar void](https://www.aip.org/inside-science/voyager-2-spacecraft-crosses-into-the-interstellar-void),
  [Gurnett et al. 2019, plasma densities near and beyond the heliopause (Nature Astronomy)](https://space.physics.uiowa.edu/~dag/publications/2019_PlasmaDensitiesNearAndBeyondTheHeliopauseFromVoyager-Instruments_Nature_Astronomy.pdf).
- **Schematic:** the heliosphere is drawn as a Sun-centred sphere; the real one has a tail.

### `sun`
- Nominal solar radius **695 700 km** (IAU 2015 Resolution B3,
  [Prša et al. 2016](https://arxiv.org/abs/1510.07674));
  [NASA Sun fact sheet](https://nssdc.gsfc.nasa.gov/planetary/factsheet/sunfact.html):
  volumetric mean radius 695,700 km.

### `au`
- Astronomical unit **149 597 870 700 m exactly** (IAU 2012 Resolution B2).
  [Observatoire de Paris / SYRTE: the 2012 re-definition of the au](https://syrte.obspm.fr/IAU_resolutions/Sumredef_au.html).
- The Earth is placed **1.495978707 × 10¹¹ m + 0.37 m** from the Sun: 1 au to ten digits
  plus a deliberately odd 0.37 m that tests sub-metre bookkeeping.
- **Place and time (hub decision 1, `engine/sun.ts`):** the field at 30.25°N, 120.12°E,
  2026-10-15 10:30 CST (02:30 UTC). The Sun there: ENU (0.3190, −0.5990, 0.7345),
  elevation 47.3°, azimuth 152.0°; subsolar point 8.48°S, 138.97°E. The Earth's
  heliocentric longitude (21.77°) and rotation angle are solved from the subsolar point
  (`earthAtEpoch` in `spike-graph.ts`); `sun.test.ts` reads the Sun back through the graph
  (error 6 × 10⁻⁴, the hub vector's own rounding) and cross-checks the longitude against
  Standish's planetary elements (21.38°).
- Planet positions at the epoch: E. M. Standish, *Keplerian Elements for Approximate
  Positions of the Major Planets*, Table 1 (1800–2050),
  [JPL Solar System Dynamics](https://ssd.jpl.nasa.gov/planets/approx_pos.html);
  radii and albedos from the [NSSDCA planetary fact sheet](https://nssdc.gsfc.nasa.gov/planetary/factsheet/).

### `earth`
- Volumetric mean radius **6371.000 km**; obliquity to orbit **23.44°**; semi-major axis
  149.598 × 10⁶ km.
  [NASA Earth fact sheet](https://nssdc.gsfc.nasa.gov/planetary/factsheet/earthfact.html).
- The ground patch is a 600 km square on the sphere of the mean radius, centred on the field
  at 30.25°N, 120.12°E (spherical latitude). **Schematic:** the sports field itself.

### `moon`
- Volumetric mean radius **1737.4 km**; semi-major axis **0.3844 × 10⁶ km**.
  [NASA Moon fact sheet](https://nssdc.gsfc.nasa.gov/planetary/factsheet/moonfact.html).
  Its place at the epoch: Meeus, *Astronomical Algorithms* (2nd ed.) ch. 47, largest
  periodic terms (≈ 0.3°), precessed to J2000 (`engine/ephemeris.ts`): 402 500 km away,
  52° east of the Sun (a waxing crescent), just above the east-south-east horizon.

## Human and cellular

### `person`
- The figure is a teenage student lying on his back on the infield turf beside the red
  track, head to the east, left hand flat on the grass 0.6 m north of the south straight's
  inner kerb (HOME is on its back). Track: IAAF standard 400 m (straights 84.39 m, inner
  radius 36.5 m, 8 lanes × 1.22 m), [World Athletics Track and Field Facilities Manual](https://worldathletics.org/about-iaaf/documents/technical-information).
- Height **1.7 m**: a round adult height, consistent with the national means in
  NCD Risk Factor Collaboration 2016,
  ["A century of trends in adult human height"](https://pmc.ncbi.nlm.nih.gov/articles/PMC4961475)
  (eLife 5:e13410). Not a specific person.

### Third-party assets (human lane, C1)
- **The student** (`public/assets/scale-of-everything/human/v1/person.glb` and its maps;
  the hand node's `hand_*` maps and `hand_field.bin`) is generated from MakeHuman assets
  through MPFB 2.0.18 in Blender 5.2 by `tools/human/*.py` (posed, re-textured and baked;
  nothing hand-made). Every asset used carries the header *"This asset was explicitly
  released as CC0 in september 2020 … Copyright (C) 2020 Data Collection AB"*:
  base mesh and targets (incl. expression units), skin `young_asian_male`
  (texture `young_lightskinned_male_diffuse3`), clothes `male_casualsuit02` (recoloured to a
  navy tracksuit) and `shoes05`, hair `short02`, eyes `high-poly`, `eyebrow001`,
  `eyelashes01`, the default rig. The hand targets `jujube_knobby_knuckles` and
  `mindfront_hand_fingers_correction` come from the *Hands 01* asset pack
  (https://files.makehumancommunity.org/asset_packs/hands01/hands01_cc0.zip, MakeHuman
  community asset packs; targets by the community authors *jujube* and *mindfront*). The pack is
  distributed as the CC0 edition (`_cc0`); the `.target` files themselves carry no licence
  header; the CC0 status rests on the pack's CC0 distribution (accepted by the hub in the C1 review).
  Licence: **CC0 1.0** (the header in each `.mhclo`/`.mhmat`/`.obj` file of the asset packs
  installed with [MPFB](http://static.makehumancommunity.org/mpfb.html);
  [CC0 1.0 deed](https://creativecommons.org/publicdomain/zero/1.0/)). Credit (not required):
  MakeHuman community, Data Collection AB. MPFB itself (GPL-3.0) is a tool only; none of
  its code is shipped.
- The book, the turf, the track, the campus and the city are procedural (our own code);
  the campus and streets are **schematic** (示意), not a map of the real site (no OSM data).

### `hand`
- Hand length ≈ **0.19 m** and breadth across the back of the hand ≈ **8.5 cm**: typical
  adult values. Measured distributions are in the US Army ANSUR II survey
  ([Defense Health Agency: Anthropometric Database](https://ph.health.mil/topics/workplacehealth/ergo/Pages/Anthropometric-Database.aspx)).
  ANSUR II (Gordon et al. 2014, NATICK/TR-15/007) gives mean hand lengths of about 19.4 cm
  (men) and 18.1 cm (women) and hand breadths of about 8.9 and 8.0 cm: the values used sit
  between them.

### `skin`
- A **1 cm** patch of the back of the hand; below it a 1 mm patch of the dead layer and a
  0.4 mm patch of the living layer (10–70 µm deep), each a slab. Stratum corneum 10–40 µm thick depending on
  site, 15–20 cell layers.
  [Wikipedia: Stratum corneum](https://en.wikipedia.org/wiki/Stratum_corneum).
- **Schematic:** where on the hand the patch is, and which cell is followed inward.

### `corneocyte`
- Corneocytes ~25–35 µm across (700–900 µm² single-sided area), about 1 µm thick;
  other sources give 30–50 µm. The spike uses **35 µm** as the shown size.
  Review of corneocyte morphology (University of Birmingham repository, accepted version):
  [Review_Corneocytes_AE_Accepted_Version.pdf](https://birmingham.elsevierpure.com/files/107333705/Review_Corneocytes_AE_Accepted_Version.pdf)
  (authors and journal to be recorded from the PDF before C1);
  [Wikipedia: Corneocyte](https://en.wikipedia.org/wiki/Corneocyte).

### `keratinocyte`
- Living keratinocyte diameter ≈ **12 µm**: BioNumbers
  [BNID 108894](https://bionumbers.hms.harvard.edu/bionumber.aspx?id=108894)
  (12.5 µm, cultured neonatal epidermal keratinocytes); Barrandon & Green 1985
  ([PNAS, PMC390574](https://pmc.ncbi.nlm.nih.gov/articles/PMC390574)): 11–12 µm
  size threshold in culture.
- Depth: living cells start **10–20 µm** below the surface (below the stratum corneum);
  the followed cell's top touches the dead layer at **10 µm**, its centre at **15.5 µm** (half-height 5.5 µm).

### `nucleus`
- Mammalian nucleus **5–10 µm** across; the spike uses **7 µm**.
  BioNumbers [BNID 109953](https://bionumbers.hms.harvard.edu/bionumber.aspx?id=109953)
  and [BNID 100440](https://bionumbers.hms.harvard.edu/bionumber.aspx?id=100440).

## Inside the nucleus (inward lane, C1)

Molecular structures are files from the PDB archive, which is in the public domain:
"data files contained in the PDB archive are available under the CC0 1.0 Universal (CC0 1.0)
Public Domain Dedication" ([RCSB PDB usage policy](https://www.rcsb.org/pages/usage-policy)).
They are converted offline by `tools/build-inward.mjs` into `assets/inward/` (142 KB). The
colours of molecules follow the Goodsell convention (one flat, warm colour per kind of
molecule, as in [RCSB PDB-101 Molecule of the Month](https://pdb101.rcsb.org/motm/motm-about));
molecules have no colour at this size, and the world says so.

### `nuclear-pore`
- Nuclear pore complexes ≈ **10 per µm²** of nuclear envelope in HeLa cells (10.1 per µm²
  averaged over genome-edited lines; Otsuka et al. 2023, *Nature*,
  [PDF](https://salilab.org/pdf/Otsuka_Nature_2023.pdf)); 7 per µm² in MDCK cells
  ([BioNumbers BNID 110698](https://bionumbers.hms.harvard.edu/bionumber.aspx?id=110698)).
  Cytoplasmic ring ≈ **120 nm** across (**not verified** in this session against a primary
  source). **Schematic:** pore positions (a jittered 0.316 µm lattice).

### `chromatin`
- Interphase chromatin is a disordered 5–24 nm chain at varying density, not a regular 30 nm
  fibre: Ou et al. 2017, "ChromEMT", *Science* 357, eaag0025
  ([PubMed 28751582](https://pubmed.ncbi.nlm.nih.gov/28751582/)). Nucleosomes gather in
  "clutches": Ricci et al. 2015, *Cell* 160, 1145 (**not verified** in this session).
- Density used: **1.5 × 10⁵ nucleosomes per µm³** (≈ 3 × 10⁷ nucleosomes, a diploid human
  genome at ~200 bp per nucleosome, in a nucleus of ~200 µm³); linkers **20–64 bp**.
- **Schematic (示意):** every chain path, linker length and orientation, the clutches, the 45 nm
  mound under HOME (so nothing lies between the eye and HOME), and which nucleosome is followed.

### `nucleosome-1kx5`
- PDB **1KX5**: nucleosome core particle, 147 bp DNA + histone octamer, 1.94 Å. Davey, Sargent,
  Luger, Mäder & Richmond 2002, *J. Mol. Biol.* 319, 1097
  ([rcsb.org/structure/1KX5](https://www.rcsb.org/structure/1KX5)). CC0 1.0.
- All 13 607 heavy atoms of model 1 are used (hydrogens omitted, first alternate location).
  Atoms are drawn at their **Bondi (1964) van der Waals radii**: C 1.70, N 1.55, O 1.52,
  P 1.80, S 1.80 Å (Bondi, *J. Phys. Chem.* 68, 441).
- The followed carbon (HOME) is C5′ of nucleotide 2 of chain I (next to the dyad), chosen by
  the build script because no other atom of the particle reaches into a cone above it.

### `b-dna`
- PDB **1BNA**: B-DNA dodecamer CGCGAATTCGCG. Drew, Wing, Takano, Broka, Tanaka, Itakura &
  Dickerson 1981, *PNAS* 78, 2179 ([rcsb.org/structure/1BNA](https://www.rcsb.org/structure/1BNA)).
  CC0 1.0. Its central base pairs give the linker templates; rise and twist are measured from
  the crystal steps (mean **0.315 nm**, **36.3°** per bp; textbook B-DNA 0.34 nm, 10.5 bp per
  turn, 2.0 nm wide).

### `carbon-density`
- Electron density of the carbon atom from its Hartree–Fock wave function in a Slater-type
  basis (E = −37.688618960 Eh): Koga, Kanayama, Watanabe & Thakkar 1999, *Int. J. Quantum
  Chem.* 71, 491 (doi:10.1002/(SICI)1097-461X(1999)71:6<491::AID-QUA6>3.0.CO;2-T), exponents and
  coefficients as transcribed in [theochem/BFit](https://github.com/theochem/BFit)
  `bfit/data/neutral/c.slater`. Checked in `physics.test.ts`: it integrates to 6 electrons and
  has two shells (radial maxima near 0.17 and 1.2 bohr).
- Bohr radius **5.29177210544 × 10⁻¹¹ m** (CODATA 2022,
  [NIST](https://physics.nist.gov/cgi-bin/cuu/Value?bohrrada0)).
- The drawn opacity of an atom is 1 − exp(−κ F / F0), F the electron column along the view
  ray, F0 set so that the opacity is ½ at the van der Waals radius; κ is an exposure (it falls
  as the camera enters the atom). Other elements use carbon's profile scaled to their radius
  (**schematic**).

### `carbon-12`
- Carbon-12 rms charge radius **2.4702 ± 0.0022 fm** and helium-4 **1.6755 fm**: Angeli &
  Marinova 2013, *At. Data Nucl. Data Tables* 99, 69 (doi:10.1016/j.adt.2011.12.006),
  [IAEA online table](https://www-nds.iaea.org/radii).
- **Schematic (示意):** the arrangement of the 12 nucleons. Nucleons have no fixed positions;
  the picture uses the alpha-cluster model of ¹²C (three ⁴He-like clusters, Brink 1966), with
  the cluster size from the ⁴He radius and the triangle scaled so the charge radius comes out
  at 2.4702 fm (`c12.ts`, checked in `physics.test.ts`).

### `proton-radius`
- Proton rms charge radius **0.84075(64) fm** (CODATA 2022,
  [NIST](https://physics.nist.gov/cgi-bin/cuu/Value?rp)). Each nucleon is drawn as a Gaussian
  density with this rms radius.

## Third-party assets (cosmic lane, C1)

The Earth, the region around the field, the stars, the Milky Way, the cosmic web and the CMB
(details and rebuild commands: `scene/cosmic/README.md`).

| Asset | Source | Licence | Credit line |
|---|---|---|---|
| Blue Marble Next Generation, October 2004 (world 21600 and tile D1) | [NASA Earth Observatory, Blue Marble](https://science.nasa.gov/earth/earth-observatory/blue-marble-next-generation/) | Public domain ([NASA media guidelines](https://www.nasa.gov/nasa-brand-center/images-and-media/)) | NASA Earth Observatory |
| Black Marble 2016, 3 km | [NASA Earth Observatory, Night Lights](https://science.nasa.gov/earth/earth-observatory/earth-at-night/) | Public domain (as above) | NASA Earth Observatory |
| Clouds (existing site asset) | see `public/assets/earth-spin-orbit/SOURCES.md` | Public domain | NASA |
| Moon (existing site asset) | NASA LRO/LROC colour mosaic, `public/assets/solar-system` | Public domain | NASA / GSFC / Arizona State University |
| Sentinel-2 L2A TCI, tiles 51RTP and 50RQU, 2025-09-16 | Copernicus Sentinel-2 L2A true-colour COGs from the [AWS Open Data registry](https://registry.opendata.aws/sentinel-2-l2a-cogs/) (`s3://sentinel-cogs/sentinel-s2-l2a-cogs/`) | [Copernicus open licence](https://sentinels.copernicus.eu/documents/247904/690755/Sentinel_Data_Legal_Notice) (free, full and open, as quoted on the AWS registry page) | Contains modified Copernicus Sentinel data 2025 |
| HYG database v4.1 | [astronexus/HYG-Database](https://codeberg.org/astronexus/hyg) | [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) | HYG database by David Nash (astronexus.com), CC BY-SA 4.0; `hyg-stars.bin` is a derived work under the same licence |
| WMAP 9-year ILC map | [NASA LAMBDA, WMAP ILC map](https://lambda.gsfc.nasa.gov/product/wmap/dr5/ilc_map_get.html) | Public domain | NASA / WMAP Science Team |
| Milky Way face-on map | generated here (`tools/cosmic/make_galaxy_map.py`) from published arm fits (Reid et al. 2019) and bar geometry (Wegg et al. 2015) | CC0 (this repository) | — (示意 for the far side) |
| Cosmic web galaxies | generated here (`tools/cosmic/make_web.py`): BBKS spectrum, σ8 0.81, Zel'dovich displacement | CC0 (this repository) | — (示意: realistic statistics, not the real sky) |

Not used, on purpose: Gaia / ESA archive products, AT-HYG, EOX cloudless mosaics (their terms
differ from the raw Sentinel-2 data), IllustrisTNG, Sketchfab.

## Generated in this repository

- The campus, its streets and buildings (`scene/human/field.ts`): schematic, not a map. The
  streets only appear where the Sentinel-2 picture itself is built-up; the tree crowns over the
  woods are a brightness pattern laid on the satellite colour (`farDetailed`).
- All colours below about 0.2 µm are a convention: molecules and atoms have no colour.
