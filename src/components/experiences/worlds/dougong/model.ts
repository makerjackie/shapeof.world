/** Full-size millimetres. See SOURCES.md for survey means vs. reconstruction. */
export const chi = 306
export const fen = chi * 0.06
export const course = 20 * fen
export const arm = 14 * fen
export const spacer = 6 * fen
export const fit = 0.35 // clearance on each side, including the floor of a blind mortise
export const section = {
	post: { top: 552.6, foot: 387.3, ear: 137.4, waist: 77.9, slope: 151.4 },
	block: { top: 297.9, depth: 272.7, foot: 206.7, shoe: 191.1, height: 183.3, slope: 75.6 },
	out: 664.9,
	inside: 672.3,
	cross: 1525.5,
	short: 978.5,
	brace: 169.7,
	rail: 165.6,
	seat: 170.6,
} as const

/** The gap above course i-1 opens only after the higher joint has
 * released. In the last few centimetres of travel the camera pulls back
 * and the separated groups nest closer, leaving the pegs by their seats.
 * At every position, including this return, all relative lifts are >= 0. */
export const gaps = [0, 149, 238, 1104, 339, 498, 645, 504, 442, 237, 245, 452, 344, 260, 254, 246, 578] as const
export const compact = [0, 12, 145, 202, 202, 12, 102, 361, 12, 107, 145, 313, 82, 157, 91, 144, 353] as const
export const last = gaps.length - 1
export const clamp = (v: number, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, v))
export const ease = (v: number) => {
	const t = clamp(v)
	return t * t * (3 - 2 * t)
}
export const blend = (a: number, b: number, t: number) => a + (b - a) * t

// Longer strokes at the two crosses give the hand time to stop there.
// The pin layers still each have their own release and their own sound.
export const revealEnd = 0.903
const stops = [
	revealEnd,
	0.873,
	0.827,
	0.712,
	0.669,
	0.637,
	0.506,
	0.457,
	0.424,
	0.382,
	0.33,
	0.257,
	0.217,
	0.165,
	0.119,
	0.07,
	0,
] as const
export const begins = (i: number) => stops[i]
export const overview = (open: number) => ease((open - revealEnd) / (1 - revealEnd))
export function lifts(open: number) {
	const y = [0]
	const settle = overview(open)
	for (let i = 1; i <= last; i++) {
		// Dwell with both shoulders exposed before following the next seat.
		const end = i === 3 ? 0.783 : i === 6 ? 0.574 : begins(i - 1)
		const phase = (open - begins(i)) / (end - begins(i))
		y.push(y[i - 1] + ease(phase) * blend(gaps[i], compact[i], settle))
	}
	return y
}
export function movingLayer(open: number) {
	for (let i = last; i > 1; i--) if (open < stops[i - 1]) return i
	return 1
}
/** The first closes at the bottom. A long movement can seat several in a single frame. */
export function landings(before: number, after: number) {
	const layers: number[] = []
	for (let i = 1; i <= last; i++) if (before > begins(i) && after <= begins(i)) layers.push(i)
	return layers
}
export type Grain = 'x' | 'y' | 'z'
export type Part = {
	id: string
	level: number
	grain: Grain
	min: [number, number, number]
	max: [number, number, number]
	offset: number
	count: number
}
export const pullDistance = (height: number) => Math.min(height * 0.46, 455)

/** Browser pointer coordinates have finite precision. Avoid leaving the
 * final shoulder a fraction of a pixel off its seat when reversing a drag
 * in a different number of events. There is no snapping between the stops. */
export function dragPull(open: number, dy: number, height: number) {
	const travel = pullDistance(height)
	if (travel <= 0) return open
	const px = open * travel - dy
	return px < 0.01 ? 0 : px > travel - 0.01 ? 1 : px / travel
}
