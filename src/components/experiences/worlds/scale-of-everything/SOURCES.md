# The Scale of Everything — numbers and sources

Values were fetched and checked on 2026-12-19 unless marked **not verified**. The C0
feasibility spike uses procedural content only: no third-party
image, model or catalogue file is shipped. Every number used by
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
- Height **1.7 m**: a round adult height, consistent with the national means in
  NCD Risk Factor Collaboration 2016,
  ["A century of trends in adult human height"](https://pmc.ncbi.nlm.nih.gov/articles/PMC4961475)
  (eLife 5:e13410). Not a specific person.

### `hand`
- Hand length ≈ **0.19 m** and breadth across the back of the hand ≈ **8.5 cm**: typical
  adult values. Measured distributions are in the US Army ANSUR II survey
  ([Defense Health Agency: Anthropometric Database](https://ph.health.mil/topics/workplacehealth/ergo/Pages/Anthropometric-Database.aspx)).
  **To verify:** compute the means from the ANSUR II public CSV before C1.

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
  the spike puts the followed cell at **18 µm**.

### `nucleus`
- Mammalian nucleus **5–10 µm** across; the spike uses **7 µm**.
  BioNumbers [BNID 109953](https://bionumbers.hms.harvard.edu/bionumber.aspx?id=109953)
  and [BNID 100440](https://bionumbers.hms.harvard.edu/bionumber.aspx?id=100440).
