import type { Model } from './decode'
import { fit, section, type Part } from './model.ts'
import { seatX, under } from './survey.ts'

type Point = { x: number; z: number }
type Plane = { y: number; faces: Point[][] }
export type Footprint = { x0: number; z0: number; x1: number; z1: number }
export type Seat = { low: string; high: string; y: number; pads: Footprint[] }

/** Use the same quantised, bevelled triangles that the visitor sees. Only
 * opposing, level cheeks bear vertically. End faces of the registration
 * pins and the upright walls of a mortise are deliberately excluded. */
function planes({ position: p, index }: Model, part: Part) {
	const up = new Map<number, Plane>(),
		down = new Map<number, Plane>()
	for (let i = part.offset; i < part.offset + part.count; i += 3) {
		const a = index[i] * 3,
			b = index[i + 1] * 3,
			c = index[i + 2] * 3
		const y = p[a + 1]
		if (p[b + 1] !== y || p[c + 1] !== y) continue
		const ny = (p[b + 2] - p[a + 2]) * (p[c] - p[a]) - (p[b] - p[a]) * (p[c + 2] - p[a + 2])
		const table = ny > 0 ? up : down
		if (!table.has(y)) table.set(y, { y, faces: [] })
		table.get(y)!.faces.push([a, b, c].map((j) => ({ x: p[j], z: p[j + 2] })))
	}
	return { part, up: [...up.values()], down: [...down.values()] }
}

function contains(plane: Plane, x: number, z: number) {
	return plane.faces.some(([a, b, c]) => {
		const cross = (p: Point, q: Point) => (q.x - p.x) * (z - p.z) - (q.z - p.z) * (x - p.x)
		const u = cross(a, b),
			v = cross(b, c),
			w = cross(c, a)
		return Math.min(u, v, w) >= -1e-6 || Math.max(u, v, w) <= 1e-6
	})
}

/** On W2 the horizontal seats are rectilinear, including the openings
 * around pins. Partition at every corner of both outlines, then coalesce
 * adjacent occupied cells. Tests independently clip triangle pairs to
 * verify the area, so a future oblique cut cannot silently fill a hole. */
function common(a: Plane, b: Plane) {
	const corners = [...a.faces, ...b.faces].flat()
	const cuts = (key: keyof Point) => [...new Set(corners.map((p) => p[key]))].sort((x, y) => x - y)
	const xs = cuts('x'),
		zs = cuts('z')
	const pads: Footprint[] = []
	for (let j = 1; j < zs.length; j++) {
		const z0 = zs[j - 1],
			z1 = zs[j],
			z = 0.5 * (z0 + z1)
		let start: number | undefined
		for (let i = 1; i <= xs.length; i++) {
			const x = i < xs.length ? 0.5 * (xs[i - 1] + xs[i]) : 0
			if (i < xs.length && contains(a, x, z) && contains(b, x, z)) {
				start ??= xs[i - 1]
			} else if (start !== undefined) {
				const x1 = xs[i - 1]
				const prev = pads.find((p) => p.x0 === start && p.x1 === x1 && p.z1 === z0)
				if (prev) prev.z1 = z1
				else pads.push({ x0: start, x1, z0, z1 })
				start = undefined
			}
		}
	}
	return pads
}

// Each circular rafter meets the front top arris of each purlin. A point
// of tangency has zero extent. Its visible halo is applied in the shader.
export function roofSeats(): Seat[] {
	return (['chengchuan', 'liaoyan'] as const).map((low, i) => {
		const z = 80 + i * section.out
		const pads = seatX.flatMap((x) => [-x, x]).map((x) => ({ x0: x, x1: x, z0: z, z1: z }))
		return { low, high: 'rafters', y: under(z), pads }
	})
}

/** Follow every downward seat reachable from these two loaded purlins.
 * Reverse assembly order is a topological sort. A connection hidden
 * elsewhere in the tower cannot light up just because it is level. */
export function loadPath(data: Model) {
	const list = data.parts
		.filter((p) => p.grain !== 'y')
		.sort((a, b) => b.level - a.level)
		.map((p) => planes(data, p))
	const seats = roofSeats()
	const loaded = new Set(seats.map((s) => s.low))
	for (const high of list) {
		if (!loaded.has(high.part.id)) continue
		for (const low of list) {
			if (low.part.level >= high.part.level || low.part.max[1] + 1 < high.part.min[1]) continue
			if ([0, 2].some((k) => low.part.max[k] <= high.part.min[k] || low.part.min[k] >= high.part.max[k])) continue
			for (const a of low.up)
				for (const b of high.down) {
					if (Math.abs(b.y - a.y - fit) > 0.051) continue
					const pads = common(a, b)
					if (pads.length) {
						seats.push({ low: low.part.id, high: high.part.id, y: a.y, pads })
						loaded.add(low.part.id)
					}
				}
		}
	}
	return seats.sort((a, b) => b.y - a.y)
}

// The most complex timber is the nidao arm. Its four small mortises
// split the rectangular shoulders into 26 patches, with the holes intact.
const maxPads = 26
export function contactUniforms(seats: Seat[], name: string) {
	const bounds = new Float32Array(4 * maxPads)
	const levels = new Float32Array(2 * maxPads)
	let count = 0
	for (const { low, high, pads, y } of seats) {
		if (low !== name && high !== name) continue
		const at = high === 'rafters' ? 0.041 : 0.95 - y * 0.00049
		for (const { x0, x1, z0, z1 } of pads) {
			bounds.set([x0, z0, x1, z1], count * 4)
			levels.set([y, at], count * 2)
			count++
		}
	}
	return {
		seats: { value: bounds },
		stages: { value: levels },
		seatCount: { value: count },
		atPost: { value: Number(name === 'pupai' || name === 'post') },
	}
}
