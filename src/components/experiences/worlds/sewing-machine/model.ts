/** mm, radians. The hole in the plate is the origin. +x toward the wheel,
 * +y up, +z toward the operator. Zero is bottom dead centre (Union Special,
 * Fig. 13). All joints follow the same shaft, including when it is reversed.
 * The dimensions, coordinate conversion and limits are listed in SOURCES.md. */
export const TURN = 2 * Math.PI
export const DEG = Math.PI / 180
export const STROKE = 31
export const ROD = 68
export const PITCH = 3.6
export const CLOTH = 1.05
// Negative-x wall of the milled needle slot in the sectioned bed.
export const slotWall = (z: number) => 0.03 - Math.sqrt(Math.max(0, 1.49 ** 2 - Math.max(0, -z, z - 3.68) ** 2))
export const SHAFT = 168
export const LOW_EYE = -8.7
export const HALF_EYE = 0.7
export const EYE_WIDTH = 0.42
export const NEEDLE_RADIUS = 0.5
export const POINT = 3.35
export const SCARF = 0.305
export const RISE = 1.8
export const GAP = 0.045
export const SHUTTLE_R = 18.25
export const BOBBIN_R = 10.21
export const HOOK_TOP = LOW_EYE + RISE + HALF_EYE + 0.6
export const AXLE = HOOK_TOP - SHUTTLE_R
export const WHEEL_X = 318
export const WHEEL_R = 79
export type Point = [x: number, y: number, z: number]
export const clamp = (n: number, a = 0, b = 1) => Math.min(b, Math.max(a, n))
export const ease = (t: number) => clamp(t) ** 2 * (3 - 2 * clamp(t))
export const mix = (a: number, b: number, f: number) => a + (b - a) * f
export const wrap = (a: number) => a - TURN * Math.floor(a / TURN)
export const distance = (a: Point, b: Point) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])

// Slider below the crank. The cross-head is constrained to z = 0.
export function needleRise(a: number) {
	const r = STROKE / 2
	return r * (1 - Math.cos(a)) + ROD - Math.sqrt(ROD ** 2 - (r * Math.sin(a)) ** 2)
}

// Law of cosines, using the crank centre, wrist pin and cross-head.
const reach = ROD + STROKE / 2 - RISE
export const CATCH = Math.acos((reach ** 2 + (STROKE / 2) ** 2 - ROD ** 2) / (STROKE * reach))
// The close-up ends as the nose emerges on the far side of the loop.
export const ENTERED = CATCH + 5.55 * DEG
export const APPROACH = -14 * DEG

/** Traditional four-bar linkage, Zheng et al. Fig. 2. Their (x,y,z) maps to
 * (x,z,y) here. A and D are fixed. C is the forward intersection of circles
 * about B and D. E is rigidly attached to BC, bent at C. */
export const CRANK_OFFSET = 139.7 * DEG
export const D: Point = [7.3, SHAFT + 26.74, -18.4]
export const M: Point = [-2.7, SHAFT - 7.6, 36.4]
export const N: Point = [24.4, SHAFT - 13.2, 40.5]
export function takeUp(a: number) {
	// Set the bottom of the eyelet's path at handwheel 135°.
	const phi = a + CRANK_OFFSET
	const z = 14.5 * Math.sin(phi),
		y = SHAFT + 14.5 * Math.cos(phi)
	const u = D[2] - z,
		v = D[1] - y,
		l = Math.hypot(u, v)
	const t = (25 ** 2 - 29.3 ** 2 + l ** 2) / (2 * l)
	const h = Math.sqrt(25 ** 2 - t ** 2)
	const b: Point = [7.3, y, z]
	const c: Point = [7.3, y + (v * t - u * h) / l, z + (u * t + v * h) / l]
	const bend = Math.atan2(y - c[1], z - c[2]) + 122.3 * DEG
	const eye: Point = [7.3, c[1] + 35.5 * Math.sin(bend), c[2] + 35.5 * Math.cos(bend)]
	return { b, c, eye, path: distance(N, eye) + distance(eye, M) }
}

// Two quadrature eccentrics with sliding yokes. The cloth follows the dog
// only during contact. Both halves of travel are continuous at 0 and 2π.
const CONTACT = 56 * DEG,
	MID = 195 * DEG
const HORIZONTAL = PITCH / (2 * Math.sin(CONTACT))
const VERTICAL = 0.8 / (1 - Math.cos(CONTACT))
export function feed(a: number) {
	const phase = wrap(a) - MID
	const y = VERTICAL * (Math.cos(phase) - Math.cos(CONTACT))
	// Feed regulator set for stitches toward the operator (+z).
	const z = HORIZONTAL * Math.sin(phase)
	const advance = phase <= -CONTACT ? 0 : phase >= CONTACT ? PITCH : PITCH * 0.5 + z
	return { y, z, advance, cloth: PITCH * Math.floor(a / TURN) + advance, foot: CLOTH + Math.max(0, y) }
}

// x of the flat at the back of the needle, measured from its axis.
// A relief *above* the eye, distinct from the long groove on the opposite side.
export function back(y: number) {
	const relief = ease((y - HALF_EYE) / 0.32) * ease((3.3 - y) / 1.1)
	return mix(NEEDLE_RADIUS, SCARF, relief)
}

/** Cross sections of the hook, in the co-rotating frame. s is the arc
 * distance behind the nose. The nose alone passes through the scarf.
 * The same swept solid is used to draw the blade and to check clearances. */
export const LIP = 16.4
export const HOOK_ARC = 3.48
export function blade(s: number) {
	const e = Math.max(0, s - LIP),
		end = Math.tanh(e / 5)
	s = Math.min(LIP, s)
	const f = ease(s / 13)
	const near = SCARF + GAP + 0.38 * Math.min(s / 1.1, 1) + 0.54 * f
	const width = 0.008 + 0.19 * s + 0.5 * f
	const outer = SHUTTLE_R + 0.6 * f
	const inner = SHUTTLE_R - 0.058 * s - 1.29 * f
	return {
		near: near + 0.17 * ease(e / 5),
		far: near + width + 0.95 * end,
		inner: inner - 0.38 * end - 1.08 * ease(e / 4),
		outer: outer - 0.09 * end,
	}
}
export const hookPhase = (a: number) => 2 * (CATCH - a)
export function hookPoint(a: number, s = 0, across = 0, depth = 0): Point {
	const { near, far, inner, outer } = blade(s)
	const r = mix(outer, inner, depth),
		phi = hookPhase(a) + s / SHUTTLE_R
	return [mix(near, far, across), AXLE + r * Math.cos(phi), r * Math.sin(phi)]
}

export function machine(a: number) {
	const lift = needleRise(a)
	const pin: Point = [0, SHAFT - (STROKE / 2) * Math.cos(a), (-STROKE / 2) * Math.sin(a)]
	const slide: Point = [0, SHAFT - STROKE / 2 - ROD + lift, 0]
	return { angle: a, lift, eye: LOW_EYE + lift, hook: hookPhase(a), pin, slide, lever: takeUp(a), feed: feed(a) }
}
export type Pose = ReturnType<typeof machine>
