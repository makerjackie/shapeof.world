import * as T from 'three'
import { Batch, skin, surface, Yarn, densify } from './geometry'
import { length } from './thread'
import { fairlead, between } from './cast'
import { clamp, ease, mix, distance, type Point } from './model'

export const LOOPS = 9,
	SPACING = 3.64
export const SWATCH_END = 4.26
const start = -LOOPS * SPACING
export type Row = 'chain' | 'lock'
export function swatchPose(row: Row, tall: boolean) {
	const first = row === 'chain'
	const front = tall ? 13.4 : 9.84
	return { x: first ? 0.14 : -0.49, z: first ? -front : front, angle: first ? -0.084 : 0.069 }
}
function edge(z: number) {
	return SWATCH_END + 0.165 * Math.sin(z * 0.72) + 0.13 * Math.cos(z * 2.31)
}
function deck(x: number, z: number) {
	const wave =
		0.22 * Math.sin(x * 0.27 + 0.15 * z) + 0.139 * Math.cos(z * 0.431 - 0.21 * x) + 0.109 * Math.sin(0.7 * x - 0.45 * z)
	const fray = 0.116 * ease(1 - Math.abs(x - 4.2) / 0.96) * Math.cos(4.81 * z)
	const lift = 0.69 * ease((x - z * 0.31 - 1.36) / 5) + 0.72 * ease((-x - z * 0.4 - 30.8) / 7.12)
	return 1.24 + 0.68 * wave + 0.82 * lift + fray + 0.126 * Math.cos(1.12 * x) * ease((Math.abs(z) - 4) / 2.3)
}

function denim() {
	const b = new Batch()
	const samples = 120,
		across = 39
	const points = (u: number, v: number): Point => {
		const z = (v - 0.5) * 13.98 + 0.261 * Math.sin(u * 6.71) + 0.13 * Math.cos(33 * u)
		const x = mix(-37.446 + 0.11 * Math.sin(3.14 * z), edge(z), u)
		return [x, deck(x, z), z]
	}
	const g = skin(samples, across, (u, v) => points(u, v), false)
	const pos = g.getAttribute('position'),
		uv = g.getAttribute('uv')
	for (let i = 0; i < pos.count; i++) uv.setXY(i, pos.getX(i) * 1.264, pos.getZ(i) * 1.41)
	b.add(g, 'denim')
	const lip = [
		[0, 0],
		[0.126, -0.087],
		[0.164, -0.382],
		[0.122, -0.793],
		[-0.027, -0.908],
		[-0.218, -0.94],
	]
	for (const side of [0, 1])
		for (const end of [true, false]) {
			const sign = side === 1 ? 1 : -1
			b.add(
				skin(
					end ? across : samples,
					lip.length - 1,
					(u, _, __, j) => {
						const [x, y, z] = points(end ? side : u, end ? u : side)
						const [dx, dy] = lip[j]
						return [x + (end ? sign * dx : 0), y + dy, z + (end ? 0 : sign * dx)]
					},
					false,
				),
				'selvage',
			)
		}
	// Broken weft ends, some curled against the table.
	for (let i = 1; i <= 96; i++) {
		const [x, y, z] = points(1, i / 97)
		const drop = 0.27 + 0.42 * Math.abs(Math.sin(38.7 * i))
		b.wire(
			[
				[x - 0.269, y - 0.13, z],
				[x + 0.01, y - 0.114, z + 0.016],
				[x + 0.31 + 0.22 * Math.cos(3.1 * i), y - drop, z + 0.16 * Math.sin(13 * i)],
			],
			0.04 + 0.02 * Math.cos(3.89 * i),
			'fiber',
			4,
			1,
		)
	}
	for (let i = 1; i <= 142; i++) {
		const v = i % 2
		const [x, y, z] = points(i / 144, v)
		const k = v ? 1 : -1
		const s = 0.36 + 0.15 * Math.sin(i * 64) + 0.43 * Math.max(0, Math.sin(i * 43)) ** 3
		b.wire(
			[
				[x, y - 0.104, z - 0.147 * k],
				[x - 0.045, y - 0.118, z + 0.21 * k],
				[x + 0.37 * Math.cos(i * 7), y - 0.35 - 0.125 * Math.sin(i * 37), z + s * k],
			],
			0.052,
			'fiber',
			4,
			1,
		)
	}
	return b.build()
}

// Keep the chain one continuous thread. Each long bight runs back
// through its hole, under the swatch and through the next bight.
// Taking the finishing end first releases exactly one loop at a time.
export function release(row: Row, t: number) {
	const count = row === 'chain' ? LOOPS : 0.91
	const paid = clamp(row === 'chain' ? t / 0.874 : t) * count,
		whole = Math.floor(paid)
	const fraction = paid - whole,
		x = -paid * SPACING
	return { whole, fraction, x, left: LOOPS - paid }
}

function chain(t: number) {
	const red: Point[] = []
	const { left } = release('chain', t)
	const append = (x: number, h: number, z: number) => red.push([x, deck(x, z) + h, z])
	for (let i = 0; i < LOOPS; i++) {
		const f = clamp(left - i)
		const a = start + SPACING * i
		if (!f) break
		const extent = (SPACING + 0.798) * f
		const spread = (0.85 + 0.057 * Math.sin(i * 7.932)) * ease(f * 1.84)
		append(a, -0.74, -0.095)
		// The following loop slips between the two legs just inside the tip.
		for (let j = 0; j <= 48; j++) {
			const u = j / 48
			const theta = u * Math.PI * 2,
				along = Math.sin(theta / 2) ** 1.56
			const z = -(0.28 + 0.76 * along) * Math.sin(theta) * spread
			const h = 0.184 + (0.11 + 0.275 * along ** 5) * f + 0.062 * Math.sin(theta * 2) * f
			append(a + extent * along, h, z)
		}
		append(a + 0.146, -0.388, 0.041)
		if (i + 1 < left) append(a + 0.32, -0.84, 0.06)
	}
	return red
}
function lock(t: number) {
	const red: Point[] = []
	const put = (x: number, h: number, z = 0) => red.push([x, deck(x, z) + h, z])
	for (let i = 0; i < LOOPS; i++) {
		const x = start + i * SPACING
		put(x, -0.427, -0.048)
		put(x + 0.239, 0.106)
		put(x + SPACING * 0.515, 0.175)
		put(x + SPACING - 0.252, 0.104)
		if (i < LOOPS - 1) put(x + SPACING - 0.128, -0.459, 0.063)
	}
	// The short cut end can lift at the last interlock only.
	const x = -SPACING
	const cut = red.length - 4
	for (let k = cut + 1; k < red.length; k++) {
		const q = red[k]
		const f = (k - cut) / 3
		q[0] = mix(q[0], x + 0.41 * f, t)
		q[1] = mix(q[1], deck(q[0], 0) + 0.43 * f, t)
	}
	return red
}

// Around the loose end, every control point has a resting position
// and a displacement. The only unknown is the amount of slack on the
// table. Find the amplitude which uses up the actual withdrawn length.
type EndMotion = { dx: number; dz: number }
const flat: EndMotion = { dx: 0, dz: 0 }
function loosen(straight: Point[], waves: Point[], target: number, hi = 12) {
	const sample = (amp: number, emit = false) => {
		let x = 0,
			y = 0,
			z = 0,
			sum = 0
		for (let i = 0; i < straight.length; i++) {
			const p = straight[i],
				k = waves[i]
			const a = p[0] + k[0] * amp,
				b = p[1] + k[1] * amp,
				c = p[2] + k[2] * amp
			if (i > 0) sum += Math.sqrt((a - x) ** 2 + (b - y) ** 2 + (c - z) ** 2)
			x = a
			y = b
			z = c
			if (emit) {
				p[0] = a
				p[1] = b
				p[2] = c
			}
		}
		return sum
	}
	let lo = 0
	for (let pass = 0; pass < 28; pass++) {
		const mid = (lo + hi) / 2
		if (sample(mid) < target) lo = mid
		else hi = mid
	}
	sample((lo + hi) / 2, true)
	return straight
}

// A cubic B-spline keeps the direction and curvature continuous even
// when a newly released length reverses course on the desk. The end
// supports are extrapolated so both ends meet their guides exactly.
function restingArc(points: Point[]) {
	const first = points[0],
		last = points.at(-1)!
	const p = [between(first, points[1], -1), ...points, between(last, points.at(-2)!, -1)]
	const out: Point[] = []
	for (let i = 1; i < p.length - 2; i++) {
		for (let j = 0; j < 8; j++) {
			const t = j / 8
			const w = (1 - t) ** 3 / 6,
				x = (4 - 6 * t * t + 3 * t ** 3) / 6,
				z = t ** 3 / 6
			const coord = (axis: number) =>
				w * p[i - 1][axis] + x * p[i][axis] + (1 - w - x - z) * p[i + 1][axis] + z * p[i + 2][axis]
			out.push([coord(0), coord(1), coord(2)])
		}
	}
	out.push(last)
	return out
}

// The first loose fold bows away from the edge. As more yarn comes
// free its return bend travels along the far side of the swatch. The
// guides give directions, never a length or a number of turns.
function laidOut(origin: Point, tip: Point, needed: number, motion: EndMotion) {
	const guide = (open: boolean) => {
		const knots = open
			? [
					[8.66, origin[2] + 1.62],
					[6.08, 3.91],
					[8.98, 6.14],
					[12.86, 4.26],
					[13.73, 1.68],
					[8.92, -5.73],
					[9.14, -9.45],
					[5.52, -12.1],
					[0.56, -13.18],
					[-6.12, -11.54],
					[-11.2, -13.02],
					[-18.71, -14.32],
					[-23.44, -12.58],
					[-27.88, -13.36],
					[-28.91, -17.04],
					[-24.51, -19.66],
					[-17.63, -18.86],
					[-9.74, -14.59],
					[-2.89, -17.32],
					[3.76, -17.91],
					[8.76, -14.24],
					[16.22, -9.73],
					[14.31, -6.03],
					[14.66, -1.54],
				]
			: [
					[7.68, -0.924],
					[8.39, -0.429],
					[9.23, -0.296],
					[10.14, -0.71],
					[10.44, -1.56],
					[10.13, -4.08],
					[9.3, -5.27],
					[8.31, -6.12],
					[7.46, -7.11],
					[7.11, -7.89],
					[6.97, -8.43],
					[6.8, -8.97],
					[6.81, -9.41],
					[7.02, -10.18],
					[7.57, -10.99],
					[8.51, -11.52],
					[9.69, -11.78],
					[11.06, -11.66],
					[12.45, -11.08],
					[13.07, -10.21],
					[13.68, -9.03],
					[14.12, -6.2],
					[13.76, -3.02],
					[14.38, 0.373],
				]
		return restingArc([
			origin,
			...knots.map(([x, z], i): Point => [x, 0.231 + 0.098 * Math.sin(i * 1.46 + 1.36) ** 2, z]),
			tip,
		])
	}
	const fold = guide(false),
		curve = guide(true)
	const straight: Point[] = [],
		offset: Point[] = []
	const run = length(fold)
	let s = 0
	for (let i = 0; i < fold.length; i++) {
		if (i) s += distance(fold[i - 1], fold[i])
		const u = s / run,
			weight = ease((u - 0.817) / 0.183)
		const lift = Math.min(3, Math.hypot(motion.dx, motion.dz) * 0.36) * weight
		straight.push([mix(origin[0], tip[0], u), mix(origin[1], tip[1], u), mix(origin[2], tip[2], u)])
		offset.push([motion.dx * weight, lift, motion.dz * weight])
	}
	// At full reach, shorten the hand displacement rather than stretching
	// a single stitch. Otherwise debit it before solving for the resting arc.
	const extend = (points: Point[]) =>
		points.map(([x, y, z], i): Point => [x + offset[i][0], y + offset[i][1], z + offset[i][2]])
	const reach = extend(straight)
	if (length(reach) > needed) return loosen(straight, offset, needed, 1)
	const slack = extend(fold)
	const add = length(slack) < needed
	const a = add ? slack : reach,
		b = add ? extend(curve) : slack
	const wave = b.map(([x, y, z], i): Point => [x - a[i][0], y - a[i][1], z - a[i][2]])
	return loosen(a, wave, needed, add ? 1.45 : 1)
}

// As the last bight clears its hole the freed thread skims over
// the far selvedge, leaving the punctures on the empty swatch.
function peel(t: number, motion: EndMotion, target: number) {
	const path = chain(t)
	const { x } = release('chain', t)
	const pull = ease(t / 0.808)
	const free = ease((t - 0.874) / 0.126)
	const from = x + 0.06 + 3.44 * free
	const lift: Point[] = []
	for (let i = 0; i <= 110; i++) {
		const u = i / 110
		const wave = -9.93 + 0.96 * Math.sin(u * 13.9 + 0.76) - 0.47 * Math.cos(u * 21.4 + 0.81)
		const forward = wave * free - 3.91 * pull * (1 - free) * Math.sin(Math.PI * u * 0.78)
		const tip = 0.621 * Math.sin(6.14 * u) - 0.36 * Math.sin(4.9 * u)
		const arc = clamp((u - 0.802) / 0.198)
		const z = mix(forward + tip * ease(u / 0.513) * (1 - pull * 0.89), -1.31 - 3.23 * free, mix(ease(arc), arc * arc, free))
		const dx = mix(from, 6.91, u + 0.135 * free * arc ** 2 * (1 - arc))
		const rise = ease((dx - SWATCH_END + 0.66) / 3.29)
		const onTop = (1 - rise) * (1 - ease((-z - 7.03) / 1.58))
		const bottom = onTop * mix(2.12, 2.04, free) + 0.227 + 0.084 * Math.sin(9.74 * u) ** 2
		const h = bottom + (0.5 + 0.52 * pull) * Math.sin(u * Math.PI) * (1 - free)
		lift.push([dx, mix(mix(deck(x, 0) + 0.19, h, free), h, ease(i / 10)), z])
	}
	const connected = path.length
		? [...path, ...fairlead(path.at(-1)!, [[lift[0], 0.177]], lift[1], 4).slice(1), ...lift.slice(2)]
		: lift
	if (!target) return connected
	const tip: Point = [16.38, 0.226, -0.07 + 1.81 * ease(t / 0.157)]
	const loose = laidOut(connected.at(-1)!, tip, target - length(connected), motion)
	return [...connected, ...loose.slice(1)]
}
function secured(t: number, target: number) {
	const path = lock(t)
	const { x } = release('lock', t),
		a = path.at(-1)!
	const stretch = ease(t)
	const end = 14.33 + 1.46 * stretch
	const anchor: Point = [x + 0.42, deck(x, 0) + 0.18, 0.1]
	const tail = fairlead(
		a,
		[
			[anchor, 0.3],
			[[x + 1.8, 2.38 + 0.88 * stretch, -1.11 - 1.98 * stretch], 1.32],
			[[1.96, 2.26 + 0.73 * stretch, -0.87 - 2.81 * stretch], 2.5],
			[[5.1, 2.14 + 0.59 * stretch, -0.49 - 2.91 * stretch], 1.155],
			[[6.41, 0.292 + 0.89 * stretch, 0.38 - 3.15 * stretch], 0.98],
			[[10.1, 0.207 + 0.59 * stretch, 0.82 - 2.79 * stretch], 1.65],
			[[end - 3, 0.22 + 0.89 * stretch, 0.613 - 1.7 * stretch], 1.29],
			[[end - 1.17, 0.25 + 0.97 * stretch, -0.04 - 0.71 * stretch], 0.792],
		],
		[end, 0.263 + 1.21 * stretch, -0.496],
		8,
	)
	if (target) {
		const slack = tail.map(([x]): Point => {
			const t = clamp((x - 4.73) / (end - 4.73))
			return [0, 0, Math.sin(Math.PI * 2 * t) * Math.sin(Math.PI * t)]
		})
		loosen(tail, slack, target - length(path))
	}
	return [...path, ...tail.slice(1)]
}
const CHAIN_LENGTH = length(peel(0, flat, 0)) + 10.25
const LOCK_LENGTH = length(secured(1, 0)) + 0.016
export function freeEnd(row: Row, pull: number, motion: EndMotion = flat): Point[] {
	const t = clamp(pull)
	if (row === 'chain') return peel(t, motion, CHAIN_LENGTH)
	return secured(t, LOCK_LENGTH)
}

// Unspun plies fan out beyond the cut, with a few long cotton fibres.
// They are local to the cut plane and follow the last segment of the yarn.
function cutTip(material: T.Material) {
	const b = new Batch()
	for (let i = 0; i < 27; i++) {
		const f = i * 0.7264
		const w = Math.sin(f * 6.08),
			a = Math.cos(f * 9.17)
		const long = i < 5 ? 0.31 + 0.136 * w : 0.7 + 0.425 * w
		const side = i < 5 ? 0.16 : 0.36
		b.wire(
			[
				[-0.27, 0.051 * a, 0.138 * Math.cos(i * 4.82)],
				[-0.026, 0.086 * a, 0.165 * Math.cos(i * 4.82)],
				[long * 0.51, 0.117 + 0.106 * a - 0.1 * w, side * Math.cos(i * 4.82)],
				[long, 0.051 + 0.144 * Math.sin(f * 3.7) + 0.04 * a, side * Math.cos(i * 6.73)],
			],
			i < 5 ? 0.043 + 0.019 * a : 0.011 + 0.008 * a,
			'upper',
			4,
			2,
		)
	}
	const tip = new T.Mesh(b.build(), material)
	tip.frustumCulled = false
	return tip
}

function atCut(tip: T.Mesh, p: Point, inside: Point) {
	tip.position.set(...p)
	const dir = new T.Vector3(p[0] - inside[0], 0, p[2] - inside[2]).normalize()
	tip.rotation.y = Math.atan2(-dir.z, dir.x)
}

export class Pair extends T.Group {
	private secured: T.Mesh
	private motion = flat
	private released?: { end: EndMotion; elapsed: number }
	// A point on the loose yarn can follow the finger until the slack
	// runs out. The lockstitch can only straighten its short cut end.
	pull(x: number, z: number) {
		const { angle } = swatchPose('chain', false)
		this.motion = {
			dx: clamp(x * Math.cos(angle) - z * Math.sin(angle), -6.8, 15),
			dz: clamp(z * Math.cos(angle) + x * Math.sin(angle), -15, 8.36),
		}
		this.released = undefined
		this.samples.chain.amount = NaN
	}
	letGo(instant: boolean) {
		if (this.motion === flat) return
		this.released = { end: this.motion, elapsed: instant ? 1 : 0 }
		if (instant) this.settle(0)
	}
	settle(dt: number) {
		if (!this.released) return false
		const p = this.released
		p.elapsed += dt
		const k = 1 - ease(p.elapsed / 0.248)
		this.motion = k <= 0 ? flat : { dx: p.end.dx * k, dz: p.end.dz * k }
		this.samples.chain.amount = NaN
		if (!k) this.released = undefined
		return k > 0
	}
	private samples: Record<Row, { strip: T.Group; red: Yarn; amount: number; end: Point; tip: T.Mesh }>
	private readonly farTip: T.Mesh
	constructor(material: T.Material) {
		super()
		const cotton = denim()
		const piece = (row: Row) => {
			const strip = new T.Group()
			const red = new Yarn('upper', 0.169, 2440, 18)
			const mesh = new T.Mesh(red, material)
			mesh.frustumCulled = false
			strip.add(new T.Mesh(cotton, material), mesh)
			this.add(strip)
			if (row === 'lock') {
				const lower = new Batch()
				for (let i = 0; i <= LOOPS; i++) {
					const x = i * SPACING + start,
						y = deck(x, 0)
					lower.wire(
						[
							[x - 0.205, y - 0.53, 0.033],
							[x - 0.135, y - 0.051, 0.102],
							[x + 0.11, y - 0.052, 0.137],
							[x + 0.216, y - 0.46, 0.018],
						],
						0.12,
						'bobbin',
						6,
						3,
					)
				}
				strip.add(new T.Mesh(lower.build(), material))
			}
			const tip = cutTip(material)
			strip.add(tip)
			return { strip, red, tip, amount: NaN, end: [0, 0, 0] as Point }
		}
		this.samples = { chain: piece('chain'), lock: piece('lock') }
		this.farTip = cutTip(material)
		this.samples.chain.strip.add(this.farTip)
		const tie = new Batch()
		tie.wire(
			[
				[-0.25, -0.41, -0.336],
				[-0.21, 0.112, -0.22],
				[-0.063, 0.272, -0.109],
				[0.01, 0.31, 0.084],
				[0.12, 0.192, 0.281],
				[0.22, -0.41, 0.375],
			],
			0.112,
			'bobbin',
			10,
			4,
		)
		this.secured = new T.Mesh(tie.build(), material)
		this.samples.lock.strip.add(this.secured)
		this.add(new T.Mesh(surface(new T.PlaneGeometry(422, 359).rotateX(-Math.PI / 2), 'oak'), material))
	}
	endOf(row: Row) {
		const s = this.samples[row]
		return s.strip.localToWorld(new T.Vector3(...s.end))
	}
	pose(tall: boolean, upper: number, lower: number) {
		this.secured.position.set(-SPACING, deck(-SPACING, 0) - 0.475 + 0.53 * ease(lower), 0)
		for (const row of ['chain', 'lock'] as const) {
			const t = row === 'chain' ? upper : lower
			const s = this.samples[row],
				v = swatchPose(row, tall)
			s.strip.rotation.y = v.angle
			s.strip.position.set(v.x + (row === 'lock' ? ease(t) * 1.39 : 0), 0, v.z)
			if (t === s.amount) continue
			s.amount = t
			const line = freeEnd(row, t, this.motion)
			s.end = line.at(-1)!
			atCut(s.tip, s.end, line.at(-2)!)
			if (row === 'chain') {
				this.farTip.visible = t >= 0.874
				if (this.farTip.visible) atCut(this.farTip, line[0], line[1])
			}
			s.red.sweep(densify(line, 8, 0.097), 0, 0.212)
		}
	}
}
