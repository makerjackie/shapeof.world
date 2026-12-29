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

/** A gap *between* two courses. The plate is fixed. Open from the top down.
 * Each moving part carries everything above it by exactly the same distance.
 * Reversing a drag traverses precisely the same path, even mid-lift. */
export const gaps = [0, 123, 152, 213, 209, 135, 151, 387, 245, 142, 182, 364, 330, 190, 247, 190, 529] as const
export const last = gaps.length - 1
export const clamp = (v: number, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, v))
export const ease = (v: number) => {
	const t = clamp(v)
	return t * t * (3 - 2 * t)
}
// Start the upper stack a little sooner so the main lap is legible
// halfway through the gesture. Adjacent lifts overlap in time.
const duration = 0.18
export function begins(i: number) {
	const cross = 7
	return i >= cross
		? (0.342 * (last - i)) / (last - cross)
		: 0.342 + ((1 - duration - 0.342) * (cross - i)) / (cross - 1)
}
export function lifts(open: number) {
	const y = [0]
	for (let i = 1; i <= last; i++) {
		const phase = (open - begins(i)) / duration
		y.push(y[i - 1] + ease(phase) * gaps[i])
	}
	return y
}
export function focus(open: number) {
	return open < 0.435 ? 'lift' : open < 0.66 ? 'lap' : 'pins'
}
export function movingLayer(open: number) {
	if (focus(open) === 'lap') return 6
	if (focus(open) === 'pins') return open < 0.82 ? 5 : 1
	let best = last
	for (let i = last - 1; i > 0; i--) {
		if (open > (begins(i) + begins(i + 1) + duration) * 0.5) best = i
	}
	return best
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
