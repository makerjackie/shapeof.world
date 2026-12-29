import { ease, type Point } from './model.ts'
import { fairlead } from './cast.ts'

export const gauge = 4.27
export const H = 1.06
export const warp = (x: number) => 0.074 * Math.sin(0.356 * x) + 0.024 * Math.sin(2.3 * x)
export const seating = (balance: number) => (ease(balance) - ease(-balance)) * 1.34
export const dimple = (x: number) => ease(1 - Math.abs(x / gauge - Math.round(x / gauge)) * 4.1)

// The white thread runs across the inside of the red bight. Its crown
// and the bottom of the bight straddle the meeting plane. Keep the
// incoming leg on the camera side so we can see both crossings.
export function lockSample(balance: number) {
	const red: Point[] = [],
		cream: Point[] = []
	const slack = ease(-balance),
		taut = ease(balance)
	const seat = seating(balance)
	for (let i = -4; i <= 3; i++) {
		const x = i * gauge,
			h = warp(x)
		const joint = h + seat,
			bridge = joint + 0.126
		const snug = 0.051 + 0.078 * taut
		const seatZ = -0.28 - 0.162 * taut
		const low = Math.min(h - H + snug, bridge - 0.22)
		const high = Math.max(h + H + 0.077, bridge + 0.113)
		// Ease the legs apart in the direction of sewing. Seen obliquely
		// the span is wider, while the contact radii and wrap stay the same.
		const half = 0.231 + 0.091 * slack,
			depth = 0.282 + 0.042 * slack
		const start = x - gauge
		const top = (u: number): Point => [u + 1.17, warp(u + 1.17) + H + 0.089 + slack * 0.314, 0]
		const bottom = (u: number): Point => [u + 1.23, warp(u + 1.23) - H + snug, seatZ]
		const upperPath = fairlead(
			red.at(-1) ?? top(start),
			[
				[[x - 1.724, warp(x - 1.724) + H + 0.112 + slack * 0.432, -0.026 + slack * 0.235], 0.72],
				[[x - 0.378, high, 0.265], 0.368],
				[[x - half, bridge + 0.176, depth + 0.017], 0.156],
			],
			[x - half, bridge, depth],
			8,
		)
		for (let k = 1; k <= 24; k++) {
			const a = (Math.PI * k) / 24
			upperPath.push([x - half * Math.cos(a), bridge - 0.247 * Math.sin(a), depth * Math.cos(a)])
		}
		upperPath.push(
			...fairlead(
				upperPath.at(-1)!,
				[
					[[x + half, bridge + 0.176, -depth - 0.014], 0.152],
					[[x + 0.375, high, -0.292], 0.352],
				],
				top(x),
				8,
			).slice(1),
		)
		const lowerPath = fairlead(
			cream.at(-1) ?? bottom(start),
			[
				[[x - 1.695, warp(x - 1.695) - H + snug - 0.011, seatZ + 0.012], 0.55],
				[[x - 0.539, low, -0.091 - 0.13 * taut], 0.344],
				[[x - 0.473, bridge - 0.091, -0.079], 0.28],
				[[x - 0.236, bridge, -0.048], 0.147],
				[[x, bridge, 0], 0.09],
				[[x + 0.236, bridge, 0.048], 0.147],
				[[x + 0.48, bridge - 0.078, 0.079], 0.28],
				[[x + 0.546, low, 0.101 - 0.119 * taut], 0.357],
			],
			bottom(x),
			7,
		)
		red.push(...upperPath.slice(i === -4 ? 0 : 1))
		cream.push(...lowerPath.slice(i === -4 ? 0 : 1))
	}
	return { red, cream, seat }
}
