import * as T from 'three'
import { mix, smooth } from './model.ts'
import { SEED, DUCT, SPINNER, OUTER, radius } from './airway.ts'
import { compression } from './process.ts'

export const SHOTS = ['fan', 'split', 'press', 'fire', 'blade', 'wake', 'throttle'] as const
export type Shot = (typeof SHOTS)[number]
const base = {
	height: 0,
	roll: 0,
	depth: 0,
	cut: -3,
	wake: 0,
	press: 0,
	fire: 0,
	blade: 0,
	throttle: 0,
	split: 0,
	close: 0,
}
export type Pose = typeof base & {
	aim: number
	distance: number
	yaw: number
	pitch: number
	centerX: number
	centerY: number
	lens: number
}
export function portrait(w: number, h: number) {
	return w / h < 0.9 || (w <= 720 && h > 510)
}

/** Shift the film back instead of aiming at the text. The optical
 * axis passes through the spinner at both ends of the journey. */
export function pose(shot: Shot, w: number, h: number): Pose {
	const phone = portrait(w, h),
		low = h <= 510 && !phone,
		short = phone && h < 746
	if (shot === 'fan') {
		const distance = 7.86
		const diameter = phone
			? Math.min(w * 0.965, h * (short ? 0.49 : 0.52))
			: Math.min(w * 0.523, h * (low ? 0.609 : 0.718))
		return {
			...base,
			aim: 0.41,
			distance,
			yaw: phone ? (short ? 0.122 : 0.215) : 0.395,
			pitch: -0.077,
			centerX: phone ? (short ? 0.519 : 0.523) : 0.671,
			centerY: phone ? (short ? 0.569 : 0.535) : 0.435,
			lens: (diameter * (distance - 1.03)) / 3.79,
		}
	}
	if (shot === 'split') {
		if (phone) {
			const distance = 3.92
			return {
				...base,
				split: 1,
				close: 1,
				cut: 9,
				aim: 1.179,
				height: 0.911,
				distance,
				yaw: 0.867,
				pitch: 0.046,
				roll: -0.031,
				centerX: 0.537,
				centerY: short ? 0.588 : 0.548,
				lens: Math.min(w * 0.55, h * (short ? 0.294 : 0.332)) * distance,
			}
		}
		const distance = 11.3,
			size = Math.min(w * 0.077, low ? h * 0.126 : (h * 0.51 - 79) / 3.31)
		return {
			...base,
			split: 1,
			aim: 2.32,
			distance,
			yaw: 1.155,
			pitch: 0.127,
			centerX: low ? 0.65 : 0.627,
			centerY: low ? 0.424 : 0.451,
			lens: size * distance,
			cut: 9,
		}
	}
	if (shot === 'press') {
		const distance = 4.62
		// The closest booster tips project 1.15 m below the optical axis.
		const scale = phone ? h * 0.214 : low ? h * 0.299 : Math.min(h * 0.381, (h * 0.524 - 76) / 1.15)
		return {
			...base,
			press: 1,
			cut: 9,
			aim: 2.29,
			height: 0.08,
			distance,
			yaw: 1.187,
			pitch: 0.221,
			roll: phone ? (short ? -0.841 : -0.957) : -0.21,
			centerX: phone ? 0.532 : 0.613,
			centerY: phone ? (short ? 0.536 : 0.512) : low ? 0.456 : 0.432,
			lens: distance * Math.min(w * (phone ? 0.416 : 0.279), scale),
		}
	}
	if (shot === 'fire') {
		const distance = 2.1
		// Keep the outer fuel lines clear of the fixed-height step bar.
		const scale = phone
			? Math.min(h * 0.46, (h * 0.445 - 82) / 0.76)
			: low
				? h * 0.478
				: Math.min(h * 0.568, (h * 0.495 - 74) / 0.76)
		return {
			...base,
			fire: 1,
			cut: 9,
			aim: 3.636,
			height: 0.024,
			distance,
			yaw: 2.451,
			pitch: 0.171,
			roll: -0.249,
			centerX: phone ? 0.516 : 0.644,
			centerY: phone ? (short ? 0.555 : 0.541) : 0.464,
			lens: distance * Math.min(w * (phone ? 0.804 : 0.464), scale),
		}
	}
	if (shot === 'blade') {
		const distance = 2.22
		return {
			...base,
			blade: 1,
			cut: 9,
			aim: 4.18,
			height: phone ? 0.558 : 0.599,
			depth: 0.16,
			distance,
			yaw: 1.203,
			pitch: 0.057,
			roll: phone ? 0.315 : 0.628,
			centerX: phone ? 0.495 : 0.61,
			centerY: phone ? (short ? 0.543 : 0.53) : 0.479,
			lens:
				distance * Math.min(w * (phone ? 1.239 : 0.623), h * (phone ? (short ? 0.491 : 0.585) : low ? 0.617 : 0.815)),
		}
	}
	if (shot === 'wake') {
		const distance = 6.85
		return {
			...base,
			wake: 1,
			aim: 5.02,
			height: 0.048,
			distance,
			yaw: phone ? 2.449 : 2.268,
			pitch: phone ? 0.165 : 0.112,
			roll: 0,
			centerX: phone ? 0.544 : 0.636,
			centerY: phone ? (short ? 0.547 : 0.519) : 0.421,
			lens: distance * Math.min(w * (phone ? 0.304 : 0.168), h * (phone ? 0.191 : low ? 0.199 : 0.24)),
		}
	}
	const distance = 8.32
	return {
		...base,
		throttle: 1,
		aim: 0.56,
		height: -0.17,
		distance,
		yaw: phone ? 0.286 : 0.478,
		pitch: -0.052,
		centerX: phone ? 0.493 : 0.634,
		centerY: phone ? (short ? 0.534 : 0.501) : 0.421,
		lens: distance * Math.min(w * (phone ? 0.18 : 0.098), h * (phone ? 0.095 : low ? 0.124 : 0.137)),
	}
}

export function between(a: Pose, b: Pose, k: number): Pose {
	const p = { ...a }
	for (const key of Object.keys(a) as Array<keyof Pose>) p[key] = mix(a[key], b[key], k)
	// Seat the blade before the service opening closes over it.
	if ((a.blade === 1 && b.wake === 1) || (a.wake === 1 && b.blade === 1))
		p.cut = mix(9, -3, smooth((p.wake - 0.685) / 0.315))
	return p
}
export function compose(camera: T.PerspectiveCamera, p: Pose, w: number, h: number) {
	const { aim, height, depth, distance, yaw, pitch, centerX, centerY, lens } = p
	const horiz = distance * Math.cos(pitch)
	camera.position.set(aim - Math.cos(yaw) * horiz, height + distance * Math.sin(pitch), depth + Math.sin(yaw) * horiz)
	camera.lookAt(aim, height, depth)
	if (p.roll) camera.rotateZ(p.roll)
	camera.fov = (360 / Math.PI) * Math.atan((0.5 * h) / lens)
	camera.setViewOffset(w, h, (0.5 - centerX) * w, (0.5 - centerY) * h, w, h)
	camera.updateMatrixWorld()
}

// The optical plane of the mobile close-up lies just ahead of the fan.
export const MOBILE_SEED = 0.391
export function inlet(close: number) {
	const x = mix(SEED, MOBILE_SEED, close),
		inner = radius(SPINNER, x),
		outer = radius(DUCT, x)
	return { x, inner, outer }
}
export function atInlet(share: number, close: number) {
	const { x, inner, outer } = inlet(close)
	return new T.Vector3(x, Math.sqrt(mix(inner ** 2, outer ** 2, share)), 0.08)
}
export function fromInlet(y: number, close: number) {
	const { inner, outer } = inlet(close)
	return (Math.max(y, 0) ** 2 - inner ** 2) / (outer ** 2 - inner ** 2)
}

// The ball is held just in front of the rotor train for comparison.
// Each stop lies at the exit of the pressure stage used for its volume.
const exitX = [
	0.795,
	1.29,
	1.495,
	1.67,
	1.845,
	2.02,
	...Array.from({ length: 9 }, (_, i) => 2.32 + ((i + 1) * 1.04) / 9),
]
export function parcelAt(u: number) {
	const row = Math.min(compression.length - 2, Math.floor(u * (compression.length - 1)))
	const x = mix(exitX[row], exitX[row + 1], u * (compression.length - 1) - row)
	const r = radius(OUTER, x)
	return new T.Vector3(x, 0.462 * r, r + 0.158)
}
