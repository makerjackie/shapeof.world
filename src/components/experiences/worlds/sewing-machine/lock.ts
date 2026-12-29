import { ease, type Point } from './model.ts'
import { fairlead } from './cast.ts'

export const gauge = 4.27
const H = 1.06
export const warp = (x: number) => 0.088 * Math.sin(0.356 * x) + 0.042 * Math.sin(2.3 * x + 0.3)

// The red bight bends across the white yarn. More upper tension moves
// their shared point upward. At either extreme the far colour is exposed.
export function lockSample(balance: number) {
	const red: Point[] = [],
		cream: Point[] = []
	const slack = ease(-balance),
		taut = ease(balance)
	const seat = (taut - slack) * 1.34
	for (let i = -4; i <= 3; i++) {
		const x = i * gauge,
			h = warp(x),
			joint = h + seat
		const bight = 0.257 + 0.073 * slack
		const cap = Math.max(H + h - 0.11, joint + 0.025)
		const neck = Math.min(joint - 0.164, h - H - 0.084)
		const start = x - gauge
		const from: Point = [start + 1.18, warp(start + 1.18) + H + 0.113 + slack * 0.27, 0]
		const under: Point = [start + 1.16, warp(start + 1.16) - H - 0.097 - taut * 0.07, 0.015]
		// Allow for the two yarn radii. The red bight crosses the white
		// transversely. Its legs are on opposite sides of the lower yarn.
		const upperPath = fairlead(
			red.at(-1) ?? from,
			[
				[[x - 1.46, warp(x - 1.46) + H + 0.148 + slack * 0.268, 0.019 + slack * 0.169], 0.98],
				[[x - 0.372, cap + 0.226, -0.212], 0.243],
				[[x - 0.135, joint + 0.166, 0.03 - bight - 0.049], 0.103],
			],
			[x - 0.136, joint, 0.03 - bight],
			6,
		)
		for (let k = 1; k <= 18; k++) {
			const a = (Math.PI * k) / 18
			upperPath.push([x - 0.136 * Math.cos(a), joint - Math.sin(a) * bight, 0.03 - bight * Math.cos(a)])
		}
		upperPath.push(
			...fairlead(
				upperPath.at(-1)!,
				[
					[[x + 0.138, joint + 0.138, 0.03 + bight + 0.044], 0.119],
					[[x + 0.345, cap + 0.224, 0.281], 0.285],
				],
				[x + 1.18, warp(x + 1.18) + H + 0.123 + slack * 0.237, 0],
				6,
			).slice(1),
		)
		const lowerPath = fairlead(
			cream.at(-1) ?? under,
			[
				[[x - 1.41, warp(x - 1.41) - H - 0.127 - 0.113 * taut, 0.034], 0.61],
				[[x - 0.62, neck, 0.05], 0.243],
				[[x - 0.393, joint + 0.015, 0.03], 0.201],
				[[x, joint + 0.007, 0.03], 0.163],
				[[x + 0.397, joint + 0.015, 0.03], 0.211],
				[[x + 0.62, neck, 0.03], 0.25],
			],
			[x + 1.16, warp(x + 1.16) - H - 0.097 - 0.083 * taut, 0.015],
			5,
		)
		red.push(...upperPath.slice(i === -4 ? 0 : 1))
		cream.push(...lowerPath.slice(i === -4 ? 0 : 1))
	}
	return { red, cream, seat }
}
