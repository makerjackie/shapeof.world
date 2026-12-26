import { readBoolean, readNumber, readOption, readPattern } from '~/lib/share-state'
import { connect, reach, summarize, type Airport, type Journey, type Network } from './model'
import { angle, clamp, DEG, geographic, greatCircle, mapRuler, wrap, type Site } from './sphere'
import { type Camera } from './view'

export const itinerary = [
  ['sky', 'network'], ['one', 'network'], ['more', 'network'],
  ['atlanta', 'hubs'], ['london', 'hubs'], ['beijing', 'hubs'], ['singapore', 'hubs'],
  ['ruler', 'curve'], ['shorter', 'curve'], ['pole', 'curve'],
  ['options', 'reroute'], ['bridge', 'reroute'], ['records', 'reroute'],
  ['start', 'explore'], ['plan', 'explore'],
] as const
export type Stop = (typeof itinerary)[number][0]
export type Chapter = (typeof itinerary)[number][1]
export type Page = {
  id: Stop
  from: string
  to: string
  cut: string
  tried: boolean
}

const examples: Partial<Record<Stop, string[]>> = {
  one: ['ENH','WUH'], more: ['ENH','WUH'],
  atlanta: ['ATL'], london: ['LHR'], beijing: ['PEK'], singapore: ['SIN'],
  ruler: ['HKG','JFK'], shorter: ['HKG','JFK'], pole: ['HKG','JFK'],
  options: ['WUH','JFK','PEK'], bridge: ['ENH','JFK','WUH'], records: ['ABY','LHR'],
  start: ['SZX'], plan: ['WUH','JFK'],
}

export function visit(id: Stop): Page {
  const [from = 'WUH', to = 'JFK', cut = ''] = examples[id] ?? []
  return { id, from, to, cut, tried: false }
}

export function restore(incoming: Record<string,string>, net: Network) {
  const value = readOption(incoming, 'at', itinerary.map(([id]) => id), 'sky')
  const airport = (key: string) => net.byCode.get(readPattern(incoming,key,/^[A-Z]{3}$/, ''))
  const page = visit(value)
  if (value === 'start' || value === 'plan') {
    page.from = airport('a')?.code ?? page.from
    if (value === 'plan') {
      page.to = airport('b')?.code ?? page.to
      if (page.from === page.to) page.to = page.from === 'JFK' ? 'WUH' : 'JFK'
      const cut = airport('no')?.code
      if (cut && cut !== page.from && cut !== page.to) page.cut = cut
    }
  }
  const experiment = value === 'options' || value === 'bridge' || value === 'records' || (value === 'plan' && !!page.cut)
  page.tried = experiment && readBoolean(incoming, 'done', false)
  const origin = makeScene(net, page).home
  const camera: Camera = {
    lat: readNumber(incoming, 'y', origin.lat, { min: -88, max: 88 }),
    lon: readNumber(incoming, 'x', origin.lon, { min: -180, max: 180 }),
    zoom: readNumber(incoming, 'z', origin.zoom, { min: .65, max: 8 }),
    flat: readBoolean(incoming, 'map', origin.flat),
  }
  const port = airport('pick'), via = airport('via')
  const picked = port ? { port, via: via?.out.some(leg => leg.to === port) ? via : undefined } : null
  return { page, camera, picked }
}

export type Ink = 'air' | 'glow' | 'far' | 'near' | 'leg' | 'lost' | 'ruler' | 'choice' | 'feeder'
export type Arc = { a: Airport; b: Airport; ink: Ink; slot?: number }
export type Scene = {
  page: Page
  home: Camera
  origin: Airport
  end: Airport
  closed?: Airport
  info: ReturnType<typeof summarize>
  access: ReturnType<typeof reach>
  route: Journey | null
  original: Journey | null
  arcs: Arc[]
  pins: Airport[]
  options: Airport[]
  overview: boolean
  curve: boolean
}

/** Keep a representative spread of links on the opening globe. The full
 * data drives picking, the counts, and every routing experiment. This is a
 * schematic sample, with extra space for long links to clear the horizon. */
const samples = new WeakMap<Network, Arc[]>()
function overview(net: Network): Arc[] {
  const existing = samples.get(net)
  if (existing) return existing
  const selected: Arc[] = []
  for (const a of net.airports) for (const { to: b, km } of a.out) {
    const seed = Math.imul(a.index + 1, 1664525) ^ Math.imul(b.index + 1, 1013904223)
    const fraction = ((seed ^ seed >>> 13) >>> 0) / 0x100000000
    if (fraction < (.018 + Math.min(1, km / 7800) * .066)) {
      selected.push({ a, b, ink: (seed & 7) === 0 ? 'glow' : 'air' })
    }
  }
  samples.set(net, selected)
  return selected
}

const camera = (point: Site, zoom: number, flat = false): Camera =>
  ({ lat: clamp(point.lat, -88, 88), lon: wrap(point.lon), flat, zoom })

/** Keep the seam in the largest unused longitude gap. A polar arc can
 * pass far north of both airports, so include its interior in the fit. */
export function flatView(scene: Scene, current: Camera): Camera {
  if (scene.curve) return camera({ lat: 48, lon: mapRuler(scene.origin, scene.end).at(.5).lon }, .96, true)
  if (!scene.original && scene.page.id !== 'plan') return camera({ lat: 12, lon: current.lon }, .74, true)
  const points: Site[] = [scene.origin, scene.end]
  for (const arc of scene.arcs) {
    if (arc.ink !== 'leg' && arc.ink !== 'lost') continue
    const circle = greatCircle(arc.a.point, arc.b.point)
    for (let j = 0; j <= 32; j++) points.push(geographic(circle.at(j / 32)))
  }
  const lat = points.map(p => p.lat), lon = points.map(p => p.lon).sort((a,b) => a-b)
  let gap = 0, start = 0
  for (let i = 0; i < lon.length; i++) {
    const next = lon[i + 1] ?? lon[0] + 360
    if (next - lon[i] > gap) { gap = next - lon[i]; start = next }
  }
  const span = 360 - gap, north = Math.max(...lat), south = Math.min(...lat)
  const zoom = clamp(Math.min(3.05 / (span * DEG), 1.35 / ((north-south)*DEG)), .65, 3.8)
  return camera({ lat: (north+south)*.5, lon: start + .5*span }, zoom, true)
}

function journeyView(stops: Airport[], a: Airport, b: Airport) {
  const point = greatCircle(a.point, b.point).at(.5)
  const middle = geographic(point)
  const extent = Math.max(0, ...stops.map(port => angle(port.point, point)))
  return camera(middle, clamp(.64 / Math.max(.265, Math.sin(Math.min(extent, Math.PI / 2))), .88, 1.9))
}

function legs(path: Journey | null, ink: 'leg' | 'lost'): Arc[] {
  if (!path) return []
  return path.stops.slice(1).map((b, slot) => ({ a: path.stops[slot], b, ink, slot }))
}

export function makeScene(net: Network, page: Page): Scene {
  const { id, tried } = page
  const origin = net.byCode.get(page.from)!, end = net.byCode.get(page.to)!
  const closed = tried ? net.byCode.get(page.cut) : undefined
  const info = summarize(origin), access = reach(origin, closed)
  const curve = id === 'ruler' || id === 'shorter' || id === 'pole'
  const free = id === 'plan' || id === 'options' || id === 'bridge' || id === 'records'
  const original = free ? connect(net, origin, end) : null
  const route = !free ? null : closed || (id === 'records' && tried)
    ? connect(net, origin, end, closed, id === 'records') : original
  const options = free && original?.stops.length === 3 ?
    origin.out.filter(x => x.to !== closed && x.to.out.some(y => y.to === end)).map(x => x.to) : []
  let home = camera({ lat: 32, lon: 89 }, 1.012), pins: Airport[] = [], arcs: Arc[] = []
  if (id === 'sky') {
    arcs = overview(net)
  } else if (id === 'one' || id === 'more') {
    pins = [origin, end]
    if (id === 'more') {
      arcs = end.out.filter(l => l.to !== origin).map(l => ({ a: end, b: l.to, ink: 'far' }))
    }
    arcs.push({ a: origin, b: end, ink: 'feeder' })
    home = id === 'one' ? camera({ lat: 30, lon: 112 }, 5.6) : camera({ lat: 31.8, lon: 112 }, 1.98)
  } else if (curve) {
    pins = [origin, end]
    arcs.push({ a: origin, b: end, ink: 'ruler' })
    if (id !== 'ruler') arcs.push({ a: origin, b: end, ink: 'leg', slot: 0 })
    home = id === 'pole' ? journeyView(pins, origin, end)
      : camera({ lat: 48, lon: mapRuler(origin, end).at(.5).lon }, .96, true)
  } else if (free) {
    const current = route?.stops ?? original?.stops ?? [origin, end]
    pins = [...new Set([...current, ...(closed ? [closed] : [])])]
    if (!route && id === 'records') pins = [origin, end]
    if (original && original !== route) {
      const kept = new Set(route?.stops.slice(1).map((b,i) => route.stops[i].code + b.code))
      arcs.push(...legs(original, 'lost').filter(leg => !kept.has(leg.a.code + leg.b.code)))
    }
    if (id === 'options') {
      for (const via of options) {
        if (via === route?.stops[1]) continue
        arcs.push({ a: origin, b: via, ink: 'choice' }, { a: via, b: end, ink: 'choice' })
      }
    }
    arcs.push(...legs(route, 'leg'))
    home = journeyView(pins, origin, end)
  } else {
    pins = [origin]
    arcs = origin.out.map(link => ({
      a: origin, b: link.to, ink: link.to.region === origin.region ? 'near' : 'far',
    }))
    home = camera({ lat: origin.lat + (id === 'singapore' ? 10 : 0), lon: origin.lon + (id === 'london' ? 6 : 0) }, id === 'start' ? 1.5 : 1.25)
  }
  return { page, home, origin, end, closed, access, route, original, options, pins, arcs, info, curve, overview: id === 'sky' }
}
