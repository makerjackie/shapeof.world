import { angle, EARTH_KM, unit, type Site, type Vector } from './sphere'

export type Airport = Site & {
  index: number
  code: string
  city: string
  name: string
  region: string
  point: Vector
  out: Link[]
  incoming: number
}
export type Link = { to: Airport; km: number; sharedOnly: boolean }
export type Network = {
  airports: Airport[]
  byCode: Map<string, Airport>
  ranked: Airport[]
  size: number
  sharedOnly: number
}

/** Read the independently published ODbL data (layout in assets/flow/NOTICE.md).
 * A failed transfer must never look like a disconnected part of the world. */
export function decodeNetwork(bytes: Uint8Array): Network {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  const decoder = new TextDecoder('utf-8', { fatal: true })
  let cursor = 0
  const u8 = () => view.getUint8(cursor++)
  const u16 = () => { const value = view.getUint16(cursor, true); cursor += 2; return value }
  const coord = (limit: number) => {
    const value = view.getInt32(cursor, true) / 10000
    if (Math.abs(value) > limit) throw new Error('Out of range coordinate')
    cursor += 4
    return value
  }
  const text = (length = u8()) => {
    if (cursor + length > bytes.length) throw new Error('Truncated text')
    const s = decoder.decode(bytes.subarray(cursor, cursor + length))
    cursor += length
    return s
  }
  if (text(4) !== 'OFL1') throw new Error('Unknown airport format')
  const count = u16()
  if (!count || count > 32768) throw new Error('Missing airports')
  const regions = Array.from({ length: u8() }, () => text())
  const airports: Airport[] = [], byCode = new Map<string, Airport>()
  const edges: number[][] = []
  for (let index = 0; index < count; index++) {
    const code = text(3), lat = coord(90), lon = coord(180)
    const region = regions[u8()], city = text(), name = text()
    if (!/^[A-Z]{3}$/.test(code) || byCode.has(code) || !region || !name || !city) {
      throw new Error('Invalid airport')
    }
    const airport: Airport = { index, code, lat, lon, region, city, name, point: unit({ lat, lon }), incoming: 0, out: [] }
    airports.push(airport)
    byCode.set(code, airport)
    edges.push(Array.from({ length: u16() }, u16))
  }
  if (cursor !== bytes.length) throw new Error('Unexpected data')
  let size = 0, sharedOnly = 0
  for (const origin of airports) {
    let last = -1
    for (const bits of edges[origin.index]) {
      const index = bits & 32767, to = airports[index]
      if (!to || last >= index || to === origin) throw new Error('Invalid directed link')
      last = index
      const shared = !!(bits & 32768)
      if (shared) sharedOnly++
      to.incoming++
      origin.out.push({ to, km: EARTH_KM * angle(origin.point, to.point), sharedOnly: shared })
      size++
    }
  }
  const ranked = airports.slice().sort((a, b) => b.out.length - a.out.length || b.incoming - a.incoming || a.index - b.index)
  return { airports, byCode, ranked, size, sharedOnly }
}

export function summarize(airport: Airport) {
  const regions = new Set<string>()
  let local = 0, sharedOnly = 0, longest: Link | undefined
  for (const link of airport.out) {
    regions.add(link.to.region)
    if (link.to.region === airport.region) local++
    if (link.sharedOnly) sharedOnly++
    if (!longest || link.km > longest.km) longest = link
  }
  const total = airport.out.length
  return { total, regions: regions.size, local, other: total - local, sharedOnly, longest }
}

export type Journey = {
  stops: Airport[]
  km: number
  alternatives: number
  shared: number
}

/** Breadth-first in number of flight legs. Finish the whole layer before
 * choosing the shortest distance among ties. This is a connectivity model:
 * dates, waiting times, permissions and actual schedules are unknown. */
export function connect(net: Network, from: Airport, to: Airport, omit?: Airport, skipShared = false): Journey | null {
  if (from === omit || to === omit) return null
  const n = net.airports.length
  const depth = new Int16Array(n).fill(-1), previous = new Int16Array(n).fill(-1)
  const distance = new Float64Array(n), ways = new Float64Array(n)
  const queue = new Uint16Array(n)
  let head = 0, tail = 0
  queue[tail++] = from.index
  ways[from.index] = 1
  depth[from.index] = 0
  while (head < tail) {
    const i = queue[head++]
    if (depth[to.index] >= 0 && depth[i] >= depth[to.index]) break
    for (const link of net.airports[i].out) {
      if (link.to === omit || (skipShared && link.sharedOnly)) continue
      const j = link.to.index
      if (depth[j] < 0) {
        queue[tail++] = j
        depth[j] = depth[i] + 1
        distance[j] = Infinity
      }
      if (depth[j] !== depth[i] + 1) continue
      ways[j] = Math.min(Number.MAX_SAFE_INTEGER, ways[j] + ways[i])
      const km = distance[i] + link.km
      if (km < distance[j]) {
        previous[j] = i
        distance[j] = km
      }
    }
  }
  if (depth[to.index] < 0) return null
  const stops: Airport[] = []
  let shared = 0
  for (let k = to.index; k >= 0; k = previous[k]) {
    const port = net.airports[k]
    if (stops.length && port.out.find(l => l.to === stops[stops.length - 1])?.sharedOnly) shared++
    stops.push(port)
  }
  return { stops: stops.reverse(), km: distance[to.index], alternatives: ways[to.index], shared }
}

/** Number of distinct other airports accessible in at most one transfer.
 * Include the first hop once and never count a return to the origin. */
export function reach(from: Airport, omit?: Airport, skipShared = false) {
  const direct = new Set<Airport>(), two = new Set<Airport>()
  const accept = (link: Link) => link.to !== omit && link.to !== from && !(skipShared && link.sharedOnly)
  if (from !== omit) for (const link of from.out) {
    if (!accept(link)) continue
    direct.add(link.to)
    two.add(link.to)
    for (const next of link.to.out) if (accept(next)) two.add(next.to)
  }
  return { direct: direct.size, total: two.size }
}
