// Public first-seen dates from web-v2026.12.27.1 (693d6a046dd3), grouped for readability.
// Later launches and removals must not change the inputs to this historical regression.
const launches = {
  '2026-07-11': ['global-flight-network'],
  '2026-07-12': ['cow-anatomy', 'periodic-table'],
  '2026-07-17': ['solar-system'],
  '2026-07-18': ['eclipses', 'fourier', 'moon-pixel', 'neural-playground'],
  '2026-07-19': ['aurora', 'galaxy-collision', 'three-body'],
  '2026-07-20': ['boids-flocking', 'fluid-sim', 'mandelbrot-zoom', 'strange-attractors'],
  '2026-07-23': ['cnn-vision'],
  '2026-07-27': ['kakeya-needle', 'phone-elements', 'radio-spectrum', 'rainbow', 'trade-chokepoints'],
  '2026-08-01': ['formula-bloom', 'moon-voyage'],
  '2026-08-10': ['butterfly-effect', 'complex-mapping'],
  '2026-08-13': ['earth-spin-orbit'],
  '2026-08-19': ['equation-wormhole'],
  '2026-09-05': ['photon'],
  '2026-09-06': ['human-atlas'],
  '2026-09-12': ['flybody', 'light-speed', 'standard-model', 'tshirt-world'],
  '2026-09-23': ['cafe-terrace', 'earth-and-nature', 'frontscope', 'starry-night', 'vegetation-atlas'],
  '2026-10-11': ['ink-landscape'],
  '2026-10-12': ['follow-the-money'],
  '2026-10-17': ['black-hole-flyby', 'ukulele'],
  '2026-10-26': ['campfire'],
  '2026-10-29': ['power-grid'],
  '2026-10-30': ['llm-inside', 'watch-movement'],
  '2026-12-22': ['tiangong'],
  '2026-12-23': ['heartbeat', 'last-day', 'no-tibet', 'pond-drop', 'qingming-scroll', 'typhoon-eye'],
  '2026-12-24': ['cell-machines', 'euv-lithography', 'eye', 'fourth-dimension', 'immune-battle', 'snowflake'],
  '2026-12-25': [
    'brain-writing', 'cell-division', 'deep-time', 'dna-to-protein', 'earthquake',
    'ev-battery', 'flight', 'scale-of-everything', 'tidal-disruption', 'volcano',
  ],
  '2026-12-27': [
    'airport', 'car-teardown', 'city-cutaway', 'digestion', 'electric-car',
    'hospital', 'inside-a-neighborhood', 'supermarket', 'teeth',
  ],
}
const firstSeen = Object.fromEntries(Object.entries(launches).flatMap(([day, ids]) =>
  ids.map((id) => [id, day] as const),
))

// Only the discovery fields of the four entries in that tag, not a live
// changelog slice. A second edition on Dec 27 must not change this fixture.
const decemberDate = '2026-12-27'
const majorUpdates = [
  'moon-voyage', 'typhoon-eye', 'heartbeat', 'watch-movement', 'phone-elements', 'ev-battery',
  'global-flight-network', 'campfire', 'rainbow', 'solar-system', 'black-hole-flyby', 'tidal-disruption',
]
export const decemberReleaseFixture = {
  manifest: {
    version: '2026.12.27.1',
    date: decemberDate,
    changelogIds: [
      '2026-12-27-behind-the-street',
      '2026-12-27-two-cars',
      '2026-12-27-from-the-first-bite',
      '2026-12-27-look-closer',
    ],
  },
  releases: [
    {
      id: '2026-12-27-behind-the-street', date: decemberDate,
      worldIds: ['inside-a-neighborhood', 'city-cutaway', 'supermarket', 'airport'],
    },
    { id: '2026-12-27-two-cars', date: decemberDate, worldIds: ['car-teardown', 'electric-car'] },
    { id: '2026-12-27-from-the-first-bite', date: decemberDate, worldIds: ['teeth', 'digestion', 'hospital'] },
    { id: '2026-12-27-look-closer', date: decemberDate, worldIds: majorUpdates, majorUpdateWorldIds: majorUpdates },
  ],
  firstSeen,
  publicIds: Object.keys(firstSeen),
}

// Neither the source array nor the catalogue is in the order chosen by the editor.
// The first launch has no usable poster. It must still be reachable through the directory.
const date = '2027-01-01'
export const futureMissingPosterId = 'zinc'
export const futureReleaseFixture = {
  manifest: {
    version: '2027.1.1.2', date,
    changelogIds: ['first', 'second', 'first', 'missing', 'yesterday'],
  },
  releases: [
    { id: 'morning', date, worldIds: ['dawn'] },
    {
      id: 'second', date,
      worldIds: ['sail', 'wind', 'ace', 'bridge', 'zinc', 'draft'],
      majorUpdateWorldIds: ['bridge', 'bridge', 'draft'],
      previewWorldIds: ['sketch'],
    },
    {
      id: 'first', date,
      worldIds: ['zinc', 'orbit', 'draft', 'wind', 'zinc', 'fern', 'bridge', 'undated'],
      majorUpdateWorldIds: ['orbit', 'orbit', 'trail'],
    },
    {
      id: 'yesterday', date: '2026-12-31',
      worldIds: ['history', 'lamp'], majorUpdateWorldIds: ['lamp', 'history'],
    },
  ],
  firstSeen: {
    zinc: date, wind: date, sail: date, ace: date, draft: date, sketch: date, dawn: date,
    bridge: '2026-03-01', orbit: '2026-04-01', history: '2026-02-01', lamp: '2026-06-01',
    fern: '2026-05-01', trail: '2026-05-01',
  },
  publicIds: ['ace', 'sail', 'wind', 'zinc', 'bridge', 'orbit', 'dawn', 'lamp', 'trail', 'fern', 'history', 'undated'],
} as const
