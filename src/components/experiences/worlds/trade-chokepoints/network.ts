/**
 * The sea as a network: ports and junctions joined by legs, seven of which pass a chokepoint.
 * Shut a gate and every voyage is worked out again as the shortest way that is left. Distances come from
 * the legs themselves (tools/legs.mjs, measured by tools/bake-chart.mjs). No strings, no drawing.
 */
import data from './network.json'

export const GATES = ['suez', 'bab', 'hormuz', 'malacca', 'panama', 'bosporus', 'danish'] as const
export type GateId = (typeof GATES)[number]
export type Closed = ReadonlySet<GateId>
export type Cargo = 'container' | 'crude' | 'lng' | 'grain'

/** Positions are chart degrees: x is longitude (it may run past 180), y is latitude on Mercator's projection. */
export type Edge = {
  id: number; a: string; b: string; km: number; gate?: GateId; gateAt: number
  x: Float32Array; y: Float32Array; room: Float32Array; at: Float32Array
}
export type Leg = { edge: Edge; dir: 1 | -1 }
export type Voyage = { km: number; legs: Leg[] }

const RAD = Math.PI / 180
export const mercator = (lat: number) => Math.log(Math.tan(Math.PI / 4 + lat * RAD / 2)) / RAD
export const latitude = (y: number) => (2 * Math.atan(Math.exp(y * RAD)) - Math.PI / 2) / RAD
export const haversine = (a: number, b: number, c: number, d: number) =>
  12742.0176 * Math.asin(Math.sqrt(Math.sin((d - b) * RAD / 2) ** 2 + Math.cos(b * RAD) * Math.cos(d * RAD) * Math.sin((c - a) * RAD / 2) ** 2))

type Raw = { a: string; b: string; km: number; gate?: string; gateAt?: number; line: number[] }
export const EDGES: readonly Edge[] = (data.edges as Raw[]).map((raw, id) => {
  const n = raw.line.length / 3, edge = { x: new Float32Array(n), y: new Float32Array(n), room: new Float32Array(n), at: new Float32Array(n) }
  for (let i = 0; i < n; i++) {
    const [lon, lat, room] = raw.line.slice(i * 3, i * 3 + 3)
    edge.x[i] = lon; edge.y[i] = mercator(lat); edge.room[i] = room
    if (i) edge.at[i] = edge.at[i - 1] + haversine(raw.line[i * 3 - 3], raw.line[i * 3 - 2], lon, lat)
  }
  const stretch = raw.km / edge.at[n - 1]
  for (let i = 0; i < n; i++) edge.at[i] *= stretch
  return { id, a: raw.a, b: raw.b, km: raw.km, gate: raw.gate as GateId | undefined, gateAt: raw.gateAt ?? 0, ...edge }
})
export const PLACES = data.places as unknown as Record<string, [number, number]>
export const SHEETS = data.sheets as Record<string, { w: number; e: number; s: number; n: number; reach: number }>

const ways = new Map<string, Leg[]>()
for (const edge of EDGES) {
  for (const [node, dir] of [[edge.a, 1], [edge.b, -1]] as const) ways.set(node, [...ways.get(node) ?? [], { edge, dir }])
}
export const endOf = ({ edge, dir }: Leg) => dir > 0 ? edge.b : edge.a

export const keyOf = (closed: Closed) => GATES.reduce((bits, gate, i) => closed.has(gate) ? bits | 1 << i : bits, 0)
/**
 * Panama is only chosen when it saves a good deal: a ship books, pays and waits, and the largest, 400 metres long,
 * do not fit its locks (366 metres at most). In kilometres, and only for choosing; distances are never padded.
 */
const BOTHER: Partial<Record<GateId, number>> = { panama: 2500 }
type Tree = Map<string, { km: number; cost: number; leg?: Leg }>
const trees = new Map<string, Tree>()
/** For every place: how far it is to `to` with these gates shut, and which leg to take first. */
export function homeward(to: string, closed: Closed): Tree {
  const key = `${to}/${keyOf(closed)}`, known = trees.get(key)
  if (known) return known
  const tree: Tree = new Map([[to, { km: 0, cost: 0 }]]), open = new Set([to])
  while (open.size) {
    let here = '', best = Infinity
    for (const node of open) if (tree.get(node)!.cost < best) { best = tree.get(node)!.cost; here = node }
    open.delete(here)
    for (const leg of ways.get(here) ?? []) {
      if (leg.edge.gate && closed.has(leg.edge.gate)) continue
      const node = endOf(leg), cost = best + leg.edge.km + (leg.edge.gate ? BOTHER[leg.edge.gate] ?? 0 : 0)
      if (cost < (tree.get(node)?.cost ?? Infinity)) { tree.set(node, { km: tree.get(here)!.km + leg.edge.km, cost, leg: { edge: leg.edge, dir: leg.dir > 0 ? -1 : 1 } }); open.add(node) }
    }
  }
  trees.set(key, tree)
  return tree
}
export function voyage(from: string, to: string, closed: Closed): Voyage | null {
  const tree = homeward(to, closed), start = tree.get(from)
  if (!start) return null
  const legs: Leg[] = []
  for (let node = from; node !== to;) { const { leg } = tree.get(node)!; legs.push(leg!); node = endOf(leg!) }
  return { km: start.km, legs }
}

/** Where a leg is at `s` kilometres from its first end. Writes x, y, the way it points and the open water around it. */
export type Spot = { x: number; y: number; dx: number; dy: number; room: number }
export function along(edge: Edge, s: number, out: Spot) {
  const { at, x, y, room } = edge
  let low = 0, high = at.length - 1
  while (high - low > 1) { const mid = low + high >> 1; if (at[mid] <= s) low = mid; else high = mid }
  const t = Math.min(1, Math.max(0, (s - at[low]) / (at[high] - at[low] || 1)))
  out.x = x[low] + (x[high] - x[low]) * t; out.y = y[low] + (y[high] - y[low]) * t
  out.dx = x[high] - x[low]; out.dy = y[high] - y[low]
  out.room = room[low] + (room[high] - room[low]) * t
  return out
}

export type Lane = { id: string; from: string; to: string; cargo: Cargo; weight: number }
/** Trunk routes. `weight` only decides how many ships are drawn on each; it is not a count of real ones. */
export const LANES: readonly Lane[] = [
  { id: 'cn-nwe', from: 'SZX', to: 'RTM', cargo: 'container', weight: 1 },
  { id: 'sg-nwe', from: 'SIN', to: 'RTM', cargo: 'container', weight: .5 },
  { id: 'cn-med', from: 'SHA', to: 'PIR', cargo: 'container', weight: .5 },
  { id: 'cn-usec', from: 'SHA', to: 'NYC', cargo: 'container', weight: .62 },
  { id: 'cn-uswc', from: 'SHA', to: 'LAX', cargo: 'container', weight: .72 },
  { id: 'usec-nwe', from: 'NYC', to: 'RTM', cargo: 'container', weight: .42 },
  { id: 'gulf-cn', from: 'RAS', to: 'SHA', cargo: 'crude', weight: .85 },
  { id: 'gulf-nwe', from: 'RAS', to: 'RTM', cargo: 'crude', weight: .42 },
  { id: 'baltic-nwe', from: 'PRI', to: 'RTM', cargo: 'crude', weight: .24 },
  { id: 'waf-cn', from: 'BON', to: 'SHA', cargo: 'crude', weight: .42 },
  { id: 'usg-nwe', from: 'HOU', to: 'RTM', cargo: 'crude', weight: .4 },
  { id: 'qatar-cn', from: 'RAS', to: 'SHA', cargo: 'lng', weight: .42 },
  { id: 'qatar-nwe', from: 'RAS', to: 'RTM', cargo: 'lng', weight: .24 },
  { id: 'usg-jp', from: 'HOU', to: 'TYO', cargo: 'lng', weight: .4 },
  { id: 'blacksea-med', from: 'ODS', to: 'PIR', cargo: 'grain', weight: .12 },
  { id: 'blacksea-cn', from: 'ODS', to: 'SHA', cargo: 'grain', weight: .24 },
  { id: 'br-cn', from: 'SAN', to: 'SHA', cargo: 'grain', weight: .42 },
  { id: 'usg-cn', from: 'HOU', to: 'SHA', cargo: 'grain', weight: .34 },
  { id: 'aus-cn', from: 'PHE', to: 'SHA', cargo: 'grain', weight: .3 },
]
