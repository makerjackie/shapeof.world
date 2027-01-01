import { readBoolean, readPattern, type ShareState } from '~/lib/share-state'

export const corners = ['FL', 'FR', 'RL', 'RR'] as const
export type Corner = typeof corners[number]
export const pieces = [
	'nutsFL', 'nutsFR', 'nutsRL', 'nutsRR',
	'wheelFL', 'wheelFR', 'wheelRL', 'wheelRR',
	'hood', 'doorL', 'doorR', 'front', 'rear', 'seatL', 'seatR', 'driver', 'back',
] as const
export type Piece = typeof pieces[number]
export type Kind = 'nuts' | 'wheel' | 'door' | 'seat' | 'bumper' | 'hood'
export function kind(id: Piece): Kind {
	if (id === 'hood') return id
	if (id === 'front' || id === 'rear') return 'bumper'
	if (id.startsWith('wheel')) return 'wheel'
	if (id.startsWith('nuts')) return 'nuts'
	return id.startsWith('door') ? 'door' : 'seat'
}

export type Spot = readonly [x: number, z: number]
export type Floor = Partial<Record<Piece, Spot>>
export type Layout = { floor: Floor; arranged: boolean }
export const initial = (): Layout => ({ floor: {}, arranged: false })

/** Any ONE of the listed removals clears a path. The two centre seats can
 * come out through either side. This is a clearance model, not a shop manual. */
export const access: Partial<Record<Piece, readonly Piece[]>> = {
	wheelFL: ['nutsFL'], wheelFR: ['nutsFR'], wheelRL: ['nutsRL'], wheelRR: ['nutsRR'],
	seatL: ['doorL'], seatR: ['doorR'], driver: ['seatR', 'seatL'], back: ['seatR', 'seatL'],
}

function closed(floor: Floor, id: Piece, replacing?: Piece) {
	return access[id]?.every(p => p === replacing || !floor[p])
}

/** Reverse moves are checked against all paths, including alternate exits. */
export function blocker(floor: Floor, id: Piece, side = 1): Piece | undefined {
	if (floor[id]) return pieces.find(p => p !== id && floor[p] && closed(floor, p, id))
	if (!closed(floor, id)) return
	const next = access[id]!.find(p => p.endsWith(side < 0 ? 'L' : 'R')) ?? access[id]![0]
	return blocker(floor, next, side) ?? next
}

export const NUT_SCALE = 3
export const NUT_PITCH = .096
// Conservative plan-view envelopes in metres, measured with the parts resting
// in their final poses. The mark in the middle is the centre of that envelope.
const footprints: Record<Kind, Spot> = {
	wheel: [.768, .768], nuts: [.5, .112], door: [1.515, 1.06],
	hood: [1.76, 1.5], seat: [1.05, .425], bumper: [.56, 1.92],
}
export function footprint(id: Piece): Spot {
	if (id === 'back') return [.76, .305]
	if (id === 'front') return [.43, 1.92]
	return footprints[kind(id)]
}

export type Rect = { x: number; z: number; w: number; d: number }
export const car: Rect = { x: .067, z: 0, w: 4.77, d: 2.12 }
export function rect(id: Piece, [x, z]: Spot): Rect {
	const [w, d] = footprint(id)
	return { x, z, w, d }
}
export const clearance = .055
export function overlaps(a: Rect, b: Rect, gap = clearance) {
	return Math.abs(a.x - b.x) < (a.w + b.w) / 2 + gap - 1e-6 && Math.abs(a.z - b.z) < (a.d + b.d) / 2 + gap - 1e-6
}
export function obstacles(floor: Floor, except?: Piece): Rect[] {
	return [car, ...pieces.flatMap(p => p !== except && floor[p] ? [rect(p, floor[p])] : [])]
}
export const bounds = { x: 5.95, z: 5.4 }

/** The closest legal point to a release is on an edge or at the intersection
 * of two expanded edges. Snap those edges OUT to centimetres so saving and
 * reopening a position cannot introduce an overlap. */
export function settle(id: Piece, floor: Floor, at: Spot): Spot {
	const [w, d] = footprint(id)
	const walls = obstacles(floor, id)
	const axis = (key: 'x' | 'z', size: number, aim: number) => {
		const extent = Math.floor((bounds[key] - size / 2) * 100)
		const goal = Math.round(Math.max(-extent, Math.min(extent, aim * 100)))
		const points = new Set([goal, -extent, extent])
		for (const box of walls) {
			const reach = 100 * ((size + (key === 'x' ? box.w : box.d)) / 2 + clearance)
			points.add(Math.floor(box[key] * 100 - reach))
			points.add(Math.ceil(box[key] * 100 + reach))
		}
		return Array.from(points).filter(n => Math.abs(n) <= extent).map(n => n / 100)
	}
	const xs = axis('x', w, at[0]), zs = axis('z', d, at[1])
	let best = Infinity, spot: Spot = at
	for (const x of xs) for (const z of zs) {
		const score = (x - at[0]) ** 2 + (z - at[1]) ** 2
		if (score >= best || walls.some(b => overlaps(b, { x, z, w, d }))) continue
		best = score
		spot = [x, z]
	}
	return spot
}

// Vertical bumper covers, axle pairs and two pairs of seats. Rotating
// the camera a quarter turn preserves the same photograph on a phone.
export const portrait: Record<Piece, Spot> = {
	rear: [-2.76, 0], front: [2.82, 0], hood: [4.06, 0],
	driver: [-2.57, -1.43], seatL: [-2.57, -2.02], seatR: [-2.57, 1.43], back: [-2.57, 2.02],
	doorL: [.07, -1.74], doorR: [.07, 1.74],
	wheelRL: [-1.43, -1.63], wheelRR: [-1.43, 1.63],
	wheelFL: [1.57, -1.63], wheelFR: [1.57, 1.63],
	nutsRL: [-1.43, -2.2], nutsRR: [-1.43, 2.2],
	nutsFL: [1.57, -2.2], nutsFR: [1.57, 2.2],
}

export const arranged = (): Layout => ({ floor: { ...portrait }, arranged: true })

/** Stable piece order and 1 cm precision. Each entry is five base-36
 * characters, at most twelve per field (the share codec allows 64). */
export function publish(layout: Layout): ShareState {
	if (layout.arranged) return { step: 'free', laid: true }
	const coord = (n: number) => (600 + Math.round(n * 100)).toString(36).padStart(2, '0')
	const packed = pieces.map((p, i) => {
		const pt = layout.floor[p]
		return pt ? i.toString(36) + coord(pt[0]) + coord(pt[1]) : ''
	}).join('')
	return { step: 'free', loose: packed.slice(0, 60) || 'none', ...(packed.length > 60 ? { more: packed.slice(60) } : {}) }
}

export function readLayout(source: Record<string, string>): Layout {
	if (readBoolean(source, 'laid', false)) return arranged()
	const field = (key: string) => readPattern(source, key, /^(?:[0-9a-z]{5}){1,12}$/, '')
	const data = field('loose') + field('more')
	const wanted: Floor = {}, floor: Floor = {}
	for (let i = 0; i < data.length; i += 5) {
		const id = pieces[parseInt(data[i], 36)]
		const n = (j: number) => (parseInt(data.slice(i + j, i + j + 2), 36) - 600) / 100
		if (id) wanted[id] = [n(1), n(3)]
	}
	// Dependencies precede their children. A malformed link cannot take
	// a wheel through its nuts or insert a seat behind two closed doors.
	for (const p of pieces) if (wanted[p] && !blocker(floor, p)) floor[p] = settle(p, floor, wanted[p])
	return { floor, arranged: false }
}
