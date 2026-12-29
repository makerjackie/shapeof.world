import { CLOTH, DEG, ENTERED, LOW_EYE, M, N, POINT, distance, ease, machine, wrap, type Point, type Pose } from './model.ts'

// Thread is a centreline, in millimetres. The same polyline goes to the renderer
// and to the length tests. The bend inside the pierced eye travels with it.
export const THICKNESS = 0.129
// One loose fibre at the crest, including its angular width.
export const LOOSE_RADIUS = THICKNESS * 1.23
export const EXIT: Point = [0.64, -1.25, 0]
export const FACE: Point = [-7.3, 83, 34]
export const clampGuide = (eye: number): Point => [-3.1, eye + 23.5, 2]
export function length(points: Point[]) {
	let n = 0
	for (let i = 1; i < points.length; i++) n += distance(points[i - 1], points[i])
	return n
}

// A one-parameter family of bowed strands between fixed ends. Solve for
// transverse deflection, rather than scaling an animation of a growing loop.
// Taper towards the fabric, where the needle and the yarn are pinched together.
function sag(a: Point, b: Point, target: number | null, direction: Point, count: number, pinch = false): Point[] {
	const points: Point[] = []
	const weights = new Float64Array(count + 1)
	for (let i = 0; i <= count; i++) {
		const t = i / count,
			s = pinch ? t * t * (1.42 - 0.42 * t) : t
		const x = pinch
			? 0.649 - (0.649 - a[0]) * Math.max(0, 1 - t / 0.177) ** 2.65 - (0.649 - b[0]) * t * t
			: a[0] + (b[0] - a[0]) * t
		points.push([x, a[1] + (b[1] - a[1]) * s, a[2] + (b[2] - a[2]) * t])
		const bow = pinch
			? (1.18 - 0.38 * t) * (1 + 1.56 * t) * (1 - t)
			: 1 + Math.sign(b[1] - a[1]) * 0.3 * Math.cos(t * Math.PI)
		weights[i] = Math.sin(t * Math.PI) * bow
	}
	if (target === null) return points
	const span = length(points),
		extra = target - span
	if (extra < -1e-7) throw new RangeError('Insufficient thread between the guides')
	let lo = 0,
		hi = target
	if (extra < 1e-10) hi = 0
	for (let pass = 0; pass < 28 && hi > lo; pass++) {
		const mid = (lo + hi) / 2
		let len = 0
		for (let i = 1; i <= count; i++) {
			const step = mid * (weights[i] - weights[i - 1])
			const here = points[i],
				prev = points[i - 1]
			const x = here[0] - prev[0] + direction[0] * step
			const y = here[1] - prev[1] + direction[1] * step
			const z = here[2] - prev[2] + direction[2] * step
			len += Math.sqrt(x * x + y * y + z * z)
		}
		if (len < target) lo = mid
		else hi = mid
	}
	for (let i = 1; i < count; i++) {
		const d = (lo + hi) * 0.5 * weights[i]
		for (let axis = 0; axis < 3; axis++) points[i][axis] += d * direction[axis]
	}
	return points
}

const eyeTurn: Point[] = [
	[-0.48, 19, 0],
	[-0.44, 15, 0],
	[-0.44, 0.35, 0],
	[-0.44, 0.12, 0],
	[-0.437, -0.07, 0],
	[-0.401, -0.225, 0],
	[-0.33, -0.33, 0],
	[-0.225, -0.384, 0],
	[-0.076, -0.398, 0],
	[0.15, -0.4, 0],
	[0.384, -0.4, 0],
]
const throughEye = (eye: number) => [clampGuide(eye), ...eyeTurn.map(([x, y, z]): Point => [x, eye + y, z])]
const heel = (eye: number): Point => [0.384, eye - 0.4, 0]
// The tightly wrapped bend at the edge of the eye is present even at BDC.
export const HELD = length(sag(heel(LOW_EYE), EXIT, null, [1, 0, 0], 96, true))
export function loop(lift: number) {
	const start = heel(LOW_EYE + lift)
	return sag(start, EXIT, HELD, [1, 0, 0], 96, true)
}

const tucked: Point = [0.64, CLOTH / 2, 0]
const bent = length(throughEye(0))

/** From the right check guide to the latest stitch. The section under the
 * plate is explicitly resolved through pickup only. Beyond it the bed hides
 * the hook, and stores the paid-out length without prescribing a path around
 * the basket. The next stitch exchanges equal lengths at the two boundaries. */
function runs(state: Pose) {
	const { angle, lift, eye, feed, lever } = state
	const phase = wrap(angle)
	const guide = clampGuide(eye)
	// a = k·2π + ENTERED loses a few ulps when reduced to one turn. Do not
	// prematurely move the captured leg below the bed on those turns.
	const after = phase - ENTERED > 8 * Number.EPSILON * Math.max(1, Math.abs(angle))
	// While the point is clear, the tail follows the previous puncture.
	// The next descent pins a fresh point of the top run to the plate hole.
	const tail = -feed.advance * ease((eye - POINT - feed.foot) / 2.7)
	const hole: Point = [tucked[0], tucked[1] + feed.foot - CLOTH, tail]
	const strand: Point[] = !after
		? [...loop(lift), hole]
		: eye < EXIT[1] + 0.4
			? [...sag(heel(eye), EXIT, null, [1, 0, 0], 96, true), hole]
			: [heel(eye), [EXIT[0], eye - 0.4, 0], hole]
	const spans = distance(M, FACE) + distance(FACE, guide)
	const straight = lever.path + spans + bent + length(strand)
	// When the nose clears the loop its excess length belongs to the
	// hidden part. Transfer the same amount, with no jump at the boundary.
	const transferred = after ? Math.max(0, HELD + distance(EXIT, hole) - length(strand)) : 0
	return { phase, guide, strand, transferred, straight, tail, after }
}

// The control length is fixed once, at the top of the take-up stroke,
// with 1.8 mm left for the spring and the curvature between the guides.
export const WORKING = runs(machine(260 * DEG)).straight + 1.8
export function thread(state: Pose) {
	const { phase, guide, strand, transferred, straight, tail, after } = runs(state)
	const slack = WORKING - straight
	const give = ease((phase - ENTERED) / (45 * DEG)) * ease((235 * DEG - phase) / (50 * DEG))
	const under = !after
		? 0
		: Math.max(0, slack - 0.6) * give + transferred * (1 - give) * ease((90 * DEG - phase) / (12 * DEG))
	const free = slack - under
	// Let the four free runs sag in front of the casting. Allocate the
	// available length first, then solve each span. The groove keeps the
	// last run straight. None of this changes the trapped length at the eye.
	const E = state.lever.eye
	const right = sag(N, E, distance(N, E) + 0.19 * free, [0.68, 0, 0.73], 16)
	const left = sag(E, M, distance(E, M) + 0.14 * free, [0.07, 0, 1], 16)
	const upper = sag(M, FACE, distance(M, FACE) + 0.49 * free, [0.31, 0, 0.95], 24)
	const lower = sag(FACE, guide, distance(FACE, guide) + 0.18 * free, [-0.24, 0, 0.97], 19)
	const path = [
		...right,
		...left.slice(1),
		...upper.slice(1),
		...lower.slice(1),
		...throughEye(state.eye).slice(1),
		...strand.slice(1),
	]
	return { path, strand, under, tail }
}
