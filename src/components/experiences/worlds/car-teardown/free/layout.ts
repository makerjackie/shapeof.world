import { kind, pieces, type Floor, type Layout, type Piece, type Spot } from './inventory'
import { wide, tall } from './photo'

export * from './inventory'
export { wide as portrait } from './photo'

export const NUT_PITCH = .047
export const arranged = (vertical = false): Layout => ({ floor: { ...(vertical ? tall : wide) }, arranged: true, tall: vertical })

// Plan envelopes when laid face up, in metres. A door with its glass
// still in the channel needs the extra height of the window.
const size: Record<string, Spot> = {
	wheel: [.768,.768], nuts: [.26,.15], door: [1.52,.805], hood: [1.76,1.5],
	seat: [1.03,.4], driver: [1.05,.42], back: [.76,.3], front: [.43,1.86], rear: [.56,1.89],
	handwheel: [.34,.34], gas: [.12,.064], pedal: [.1,.17], dash: [.57,1.37],
	glass: [1.32,.392], quarterL: [.36,.24], quarterR: [.36,.24],
	mirror: [.23,.23], lamp: [.37,.50], lampRL: [.22,.66], lampRR: [.22,.66],
	hatch: [.44,1.48], wiperL: [.19,.61], wiperR: [.12,.6],
	liner: [.85,.66], caliper: [.12,.21], rotor: [.32,.32],
	strut: [.49,.59], strutRL: [.59,.72], strutRR: [.59,.72],
	screen: [.86,1.36], backlight: [.92,1.12], steering: [1.39,1.50],
	battery: [.29,.2], airbox: [.66,.37], cooler: [.48,1.41], loom: [1.50,.54],
	gearbox: [.85,.39], engine: [.86,.54], diff: [.32,1.49], shaft: [1.83,.14],
	flank: [4.75,.9], roof: [2.52,1.51], tub: [2.51,1.43],
}
export function footprint(id: Piece, turn = 0, floor?: Floor): Spot {
	const [w, d] = size[id] ?? size[kind(id)]
	let depth = d
	if (id === 'doorL' || id === 'doorR') {
		const side = id === 'doorL' ? 'L' : 'R'
		if (!floor?.[`glass${side}`]) depth = 1.40
		else if (!floor[`mirror${side}`]) depth = .87
	}
	return turn % 2 ? [depth, w] : [w, depth]
}
// The upturned arches extend almost a metre above the floor. Include
// their tops when framing a crowded floor at an oblique angle.
const height: Record<string, number> = { flank: .97, tub: .74, bumper: .69, engine: .69, strut: .65 }
export type Rect = { x: number; z: number; w: number; d: number; h: number }
export const car: Rect = { x: .067, z: 0, w: 4.77, d: 2.12, h: 1.46 }
export function rect(id: Piece, spot: Spot, floor?: Floor): Rect {
	const [w, d] = footprint(id, spot[2], floor)
	return { x: spot[0], z: spot[1], w, d, h: height[kind(id)] ?? .55 }
}
export const clearance = .05
export function overlaps(a: Rect, b: Rect, gap = clearance) {
	return Math.abs(a.x - b.x) < (a.w + b.w) / 2 + gap - 1e-6 && Math.abs(a.z - b.z) < (a.d + b.d) / 2 + gap - 1e-6
}
export function obstacles(floor: Floor, except?: Piece): Rect[] {
	const out = [car]
	for (const p of pieces) if (p !== except && floor[p]) out.push(rect(p, floor[p], floor))
	return out
}
export const bounds = { x: 8.6, z: 7.35 }

/** The closest legal point lies on an expanded edge, or at the intersection
 * of two such edges. Round OUT to centimetres, including the saved poses. */
function slot(id: Piece, floor: Floor, at: Spot, lean = 0): Spot | undefined {
	const turn = at[2] ?? 0
	const [w, d] = footprint(id, turn, floor)
	const walls = obstacles(floor, id)
	const axis = (key: 'x' | 'z', size: number, aim: number) => {
		const extent = Math.floor((bounds[key] - size / 2) * 100)
		const goal = Math.round(Math.max(-extent, Math.min(extent, aim * 100)))
		const points = new Set([goal, -extent, extent])
		for (const box of walls) {
			const reach = 100 * ((key === 'x' ? box.w : box.d) / 2 + size / 2 + clearance)
			points.add(Math.floor(box[key] * 100 - reach))
			points.add(Math.ceil(box[key] * 100 + reach))
		}
		return Array.from(points).filter(n => Math.abs(n) <= extent).map(n => n / 100)
			.sort((a,b) => Math.abs(a-aim) - Math.abs(b-aim))
	}
	const xs = axis('x', w, at[0]), zs = axis('z', d, at[1])
	let best = Infinity, spot: Spot | undefined
	for (const x of xs) {
		const dx = (x - at[0]) ** 2
		if (dx >= best) break
		const near = walls.filter(b => Math.abs(x - b.x) < (w + b.w) / 2 + clearance - 1e-6)
		for (const z of zs) {
			const base = dx + (z - at[1]) ** 2
			if (base >= best) break
			const score = base + lean * (.47 * x * x + z * z)
			if (score >= best || near.some(b => Math.abs(z - b.z) < (d + b.d) / 2 + clearance - 1e-6)) continue
			best = score
			spot = turn ? [x,z,turn] : [x,z]
		}
	}
	return spot
}
export function inside(box: Rect) {
	return Math.abs(box.x) + box.w / 2 <= bounds.x + 1e-6 && Math.abs(box.z) + box.d / 2 <= bounds.z + 1e-6
}
const small = (p: Piece) => {
	const [w, d] = footprint(p)
	return Math.max(w,d) < .65
}
/** Handle a drop as one transaction. Small loose fittings can make way
 * for a large one. Never make a newly replaced window cut into a neighbour. */
export function putDown(before: Floor, id: Piece, group: Piece[], aim: Spot | undefined, compact: boolean): Floor {
	const floor = { ...before }
	if (!aim) for (const key of group) delete floor[key]
	const insert = (p: Piece, at: Spot, lean = 0) => {
		const next = slot(p, floor, at, lean)
		if (!next) return false
		const prev = before[p]
		floor[p] = prev && prev[0] === next[0] && prev[1] === next[1] && prev[2] === next[2] ? prev : next
		return true
	}
	const repack = () => {
		const full = compact ? tall : wide
		const out: Floor = {}
		for (const p of pieces) if (floor[p]) out[p] = full[p]
		// The photographic rows assume detached glass. A complete door
		// needs a deeper footprint, including on a partially shared floor.
		for (const side of ['L', 'R'] as const) {
			const door = `door${side}` as const
			if (out[door] && (!out[`glass${side}`] || !out[`mirror${side}`])) out[door] = slot(door, out, full[door])!
		}
		return out
	}
	const pending: Piece[] = []
	if (aim) {
		const box = rect(id, aim, floor)
		if (compact && !small(id)) for (const p of pieces) {
			const pt = floor[p]
			if (pt && small(p) && overlaps(box, rect(p, pt, floor))) {
				delete floor[p]
				pending.push(p)
			}
		}
		for (const p of [id, ...group.filter(p => p !== id)]) {
			const at: Spot = p === id ? aim : [aim[0], aim[1]]
			floor[p] = at
			if (!insert(p, at, compact && p !== id ? .16 : 0)) {
				for (const k of group) floor[k] ??= aim
				for (const k of pending) floor[k] = before[k]
				return repack()
			}
		}
		for (const p of pending) if (!insert(p, before[p]!, .09)) {
			for (const q of pending) floor[q] ??= before[q]
			return repack()
		}
	} else {
		for (const p of ['doorL','doorR'] as const) {
			const pt = floor[p]
			if (pt && !insert(p, pt)) return repack()
		}
	}
	return floor
}
