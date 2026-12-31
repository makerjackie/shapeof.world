/** Order of the shelves, then of the pictures on each one. The first picture gets a 1080px cover.
 * Related picks fill out smaller subjects without changing the catalogue or its filter counts. */
type HomeField = {
  title: { zh: string; en: string }
  picks: readonly string[]
  related?: readonly string[]
}

export const homeFields: Readonly<Record<string, HomeField>> = {
  cosmos: {
    title: { zh: '宇宙', en: 'Space' },
    picks: ['black-hole-flyby', 'solar-system', 'aurora', 'galaxy-collision', 'tiangong'],
  },
  physics: {
    title: { zh: '物理', en: 'Physics' },
    picks: ['snowflake', 'fluid-sim', 'rainbow', 'light-speed', 'flight'],
  },
  'earth-climate': {
    title: { zh: '地球', en: 'Earth' },
    picks: ['typhoon-eye', 'vegetation-atlas', 'volcano', 'last-day', 'earthquake'],
  },
  'life-body': {
    title: { zh: '生命', en: 'Life' },
    picks: ['pond-drop', 'digestion', 'cell-division', 'teeth', 'cell-machines'],
  },
  'computing-engineering': {
    title: { zh: '机械与工程', en: 'Machines & engineering' },
    picks: ['watch-movement', 'car-teardown', 'sewing-machine', 'airport', 'city-cutaway'],
  },
  works: {
    title: { zh: '历史与文化', en: 'History & culture' },
    picks: ['qingming-scroll', 'starry-night', 'ink-landscape', 'cafe-terrace'],
    related: ['dougong'],
  },
  'ai-ml': {
    title: { zh: '人工智能', en: 'Artificial intelligence' },
    picks: ['llm-inside', 'neural-playground', 'cnn-vision'],
    related: ['brain-writing', 'flybody'],
  },
  'math-signals': {
    title: { zh: '数学', en: 'Mathematics' },
    picks: ['mandelbrot-zoom', 'kakeya-needle', 'fourier', 'fourth-dimension', 'three-body'],
  },
  'chem-materials': {
    title: { zh: '化学与材料', en: 'Chemistry & materials' },
    picks: ['campfire', 'periodic-table', 'phone-elements', 'ev-battery'],
    related: ['euv-lithography'],
  },
  'economy-society': {
    title: { zh: '经济与社会', en: 'Economy & society' },
    picks: ['follow-the-money', 'supermarket', 'boids-flocking', 'tshirt-world'],
    related: ['trade-chokepoints'],
  },
}

/** A launch can have been in the workshop for months. Use its first public announcement
 * when available, not the last time it was revised or its poster was replaced. */
type Launch = {
  date: string
  worldIds?: readonly string[]
  majorUpdateWorldIds?: readonly string[]
  previewWorldIds?: readonly string[]
}

const openingSelection = ['turbofan-engine', 'rocket-landing', 'bianzhong', 'deep-dive', 'webb-telescope', 'night-sky']
const selectedThrough = '2026-12-30'

export function newArrivals(ids: readonly string[], firstSeen: Readonly<Record<string, string>>, releases: readonly Launch[]) {
  const launches = new Map<string, string>()
  for (const entry of releases) {
    for (const id of entry.worldIds ?? []) {
      if (entry.previewWorldIds?.includes(id) || entry.majorUpdateWorldIds?.includes(id)) continue
      if (!launches.has(id) || launches.get(id)! > entry.date) launches.set(id, entry.date)
    }
  }
  const date = (id: string) => launches.get(id) ?? firstSeen[id] ?? ''
  // Poster generation reads source files, the page reads summaries. Use the same tie-breaker in both.
  const newest = [...ids].sort((a, b) => date(b).localeCompare(date(a)) || a.localeCompare(b))
  // A later launch always displaces the oldest pin. No new edition has to be set up.
  return [...new Set([
    ...newest.filter((id) => date(id) > selectedThrough),
    ...openingSelection.filter((id) => ids.includes(id)),
    ...newest,
  ])].slice(0, 6)
}

/** A changed order must never put the wrong image on a link. Without a matching
 * contact sheet we use the individual thumbnails until the next poster run. */
export function arrivalStrip(ids: readonly string[]) {
  return `/assets/posters/strip/${ids.join('_')}.webp`
}

// Across each band the light goes from dark to bright. Down the wall, night
// blues give way to greens, ochres and reds. New entries follow automatically.
const wallOrder = [
  ['solar-system', 'eclipses', 'global-flight-network', 'tiangong', 'earth-spin-orbit', 'moon-voyage', 'rocket-landing', 'electric-car', 'typhoon-eye', 'roller-coaster', 'frontscope', 'tshirt-world'],
  ['strange-attractors', 'night-sky', 'lightning', 'photon', 'light-speed', 'radio-spectrum', 'power-grid', 'euv-lithography', 'snowflake', 'cell-division', 'human-atlas', 'kakeya-needle'],
  ['complex-mapping', 'formula-bloom', 'flybody', 'mandelbrot-zoom', 'deep-dive', 'cnn-vision', 'starry-night', 'hospital', 'teeth', 'airport', 'ev-battery'],
  ['equation-wormhole', 'deep-time', 'scale-of-everything', 'pond-drop', 'aurora', 'no-tibet', 'last-day', 'bee-swarm', 'earth-and-nature', 'vegetation-atlas', 'trade-chokepoints', 'ink-landscape'],
  ['heartbeat', 'neural-playground', 'eye', 'cafe-terrace', 'wormhole', 'earthquake', 'dougong', 'cell-machines', 'three-body', 'city-cutaway', 'qingming-scroll', 'standard-model'],
  ['webb-telescope', 'bianzhong', 'moon-pixel', 'lock', 'ukulele', 'tunnel-shield', 'turbofan-engine', 'sewing-machine', 'fourier', 'inside-a-neighborhood', 'llm-inside', 'cow-anatomy', 'periodic-table'],
  ['tidal-disruption', 'black-hole-flyby', 'ear', 'campfire', 'fluid-sim', 'galaxy-collision', 'butterfly-effect', 'phone-elements', 'follow-the-money', 'car-teardown', 'supermarket'],
  ['digestion', 'fourth-dimension', 'volcano', 'watch-movement', 'brain-writing', 'dna-to-protein', 'immune-battle', 'boids-flocking', 'flight', 'rainbow'],
].flat()

type Subject = {
  id: string
  title: HomeField['title']
  members: readonly string[]
}

export function curateHome({
  ids, subjects, firstSeen, releases, hasThumb, hasCard,
}: {
  ids: readonly string[]
  subjects: readonly Subject[]
  firstSeen: Readonly<Record<string, string>>
  releases: readonly Launch[]
  hasThumb: (id: string) => boolean
  hasCard: (id: string) => boolean
}) {
  const available = ids.filter(hasThumb)
  const newIds = newArrivals(available, firstSeen, releases)
  const used = new Set(newIds)
  const order = [...new Set([...Object.keys(homeFields), ...subjects.map(({ id }) => id)])]
  const reserved = new Set(Object.values(homeFields).flatMap(({ picks, related }) => [...picks, ...(related ?? [])]))
  const fields = order.flatMap((id) => {
    const category = subjects.find((subject) => subject.id === id)
    if (!category?.members.length) return []
    const { title, picks, related = [] } = homeFields[id] ?? { title: category.title, picks: [] }
    const matches = (worldId: string) => category.members.includes(worldId)
    const options = [...new Set([
      ...picks.filter(matches), ...related, ...category.members.filter((worldId) => !reserved.has(worldId)),
    ])].filter((worldId) => available.includes(worldId) && !used.has(worldId))
    const lead = options.find((worldId) => matches(worldId) && worldId !== 'heartbeat' && worldId !== 'eye')
    const worldIds = [...new Set([...(lead ? [lead] : []), ...options])].slice(0, 5)
    for (const worldId of worldIds) used.add(worldId)
    return [{
      id, title, count: category.members.length, worldIds,
      relatedIds: worldIds.filter((worldId) => !matches(worldId)),
      hasLead: Boolean(lead && hasCard(lead)),
    }]
  })
  const publicIds = new Set(ids)
  const wall = [...new Set([...wallOrder.filter((id) => publicIds.has(id)), ...ids])]
  return { fields, newIds, wall }
}
