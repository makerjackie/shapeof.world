import { clamp, smooth } from './descent'
import { HEADING } from './practice'
import { legFoot, STATIONS } from './rocket-geometry'

// An illustrative impulse response in metres, after the solver has classified
// the landing. The struts, ship and camera have progressively longer lags.
// Sample by time so reverse scrubbing also unwinds the suspension.
export function touchdown(t: number, speed: number) {
	if (t <= 0 || t >= 1.6) return { stroke: 0, sink: 0, dip: 0 }
	const v = clamp(speed, 0, 3)
	const peak = 0.23 + 0.066 * v
	const u = clamp(t / 0.184)
	const stroke =
		peak * (smooth(0, 1, u) - smooth(0.184, 0.46, t) + 0.165 * (smooth(0.46, 0.63, t) - smooth(0.63, 0.96, t))) +
		0.184 * v * u * (1 - u) ** 2
	const sink = (0.11 + 0.024 * v) * (smooth(0, 0.264, t) - 1.22 * smooth(0.264, 0.88, t) + 0.22 * smooth(0.88, 1.6, t))
	const dip = (0.34 + 0.05 * v) * (smooth(0.076, 0.303, t) - 1.09 * smooth(0.303, 0.723, t) + 0.09 * smooth(0.723, 1, t))
	return { stroke, sink, dip }
}

const stations = STATIONS.map((angle) => [Math.cos(angle - HEADING), Math.sin(angle - HEADING)])

// At first contact the body is still upright. As it takes up the deck's
// attitude, solve the nozzle height from the lowest pad relative to that
// plane. At full alignment all four pads have zero signed distance.
export function supportedHeight(pitch: number, roll: number, settle: number, stroke: number) {
	const foot = legFoot(1, stroke)
	if (!pitch && !roll) return -foot.axial
	const c = Math.cos(roll * settle), s = Math.sin(roll * settle)
	const x = -Math.sin(roll), y = Math.cos(roll) * Math.cos(pitch * (1 - settle))
	const z = Math.cos(roll) * Math.sin(pitch * (1 - settle))
	const nx = c * x + s * y, ny = c * y - s * x
	let low = Infinity
	for (const [a, b] of stations) low = Math.min(low, a * nx + b * z)
	return -(foot.radial * low + foot.axial * ny) / (Math.cos(pitch) * Math.cos(roll))
}
