import * as T from 'three'
import { mix } from './model.ts'

export const SHOTS = ['fan', 'split', 'wake'] as const
export type Shot = (typeof SHOTS)[number]
export type Pose = {
	aim: number
	height: number
	distance: number
	yaw: number
	pitch: number
	roll: number
	centerX: number
	centerY: number
	lens: number
	cut: number
	wake: number
}

/** Shift the film back instead of aiming the camera at the text. Keeping
 * the lens axis on the spinner preserves the circular silhouette. */
export function pose(shot: Shot, w: number, h: number): Pose {
	const aspect = w / h
	const phone = aspect < 0.9 || (w <= 720 && h > 510)
	const low = h <= 510 && !phone
	const short = phone && h < 746
	if (shot === 'fan') {
		const distance = 7.86
		const diameter = phone
			? Math.min(w * 0.965, h * (short ? 0.49 : 0.52))
			: Math.min(w * 0.523, h * (low ? 0.609 : 0.718))
		return {
			aim: 0.41,
			height: 0,
			distance,
			yaw: phone ? (short ? 0.122 : 0.215) : 0.395,
			pitch: -0.077,
			roll: 0,
			centerX: phone ? (short ? 0.519 : 0.523) : 0.671,
			centerY: phone ? (short ? 0.569 : 0.535) : 0.435,
			lens: (diameter * (distance - 1.03)) / 3.79,
			cut: -3,
			wake: 0,
		}
	}
	if (shot === 'split') {
		const distance = 11.3
		const size = phone ? Math.min(w * 0.122, h * 0.073) : Math.min(w * 0.077, low ? h * 0.126 : (h * 0.51 - 79) / 3.31)
		return {
			aim: phone ? 2.016 : 2.32,
			height: 0,
			distance,
			yaw: phone ? 1.14 : 1.155,
			pitch: phone ? 0.545 : 0.127,
			roll: phone ? -0.429 : 0,
			centerX: phone ? 0.556 : low ? 0.65 : 0.627,
			centerY: phone ? (short ? 0.568 : 0.522) : low ? 0.424 : 0.451,
			lens: size * distance,
			cut: 9,
			wake: 0,
		}
	}
	const distance = 10.36
	return {
		aim: phone ? 5.44 : 5.54,
		height: -1.08,
		distance,
		yaw: phone ? 2.7 : 2.42,
		pitch: phone ? 0.558 : 0.45,
		roll: 0,
		centerX: phone ? 0.514 : low ? 0.672 : 0.647,
		centerY: phone ? (short ? 0.618 : 0.569) : low ? 0.494 : 0.511,
		lens: Math.min(w * (phone ? 0.151 : 0.077), h * (phone ? (short ? 0.073 : 0.088) : low ? 0.111 : 0.124)) * distance,
		cut: -3,
		wake: 1,
	}
}

export function between(a: Pose, b: Pose, k: number): Pose {
	const p = { ...a }
	for (const key of Object.keys(a) as Array<keyof Pose>) p[key] = mix(a[key], b[key], k)
	return p
}

export function compose(camera: T.PerspectiveCamera, p: Pose, w: number, h: number) {
	const { aim, height, distance, yaw, pitch, centerX, centerY, lens } = p
	const horiz = distance * Math.cos(pitch)
	camera.position.set(aim - Math.cos(yaw) * horiz, height + distance * Math.sin(pitch), Math.sin(yaw) * horiz)
	camera.lookAt(aim, height, 0)
	if (p.roll) camera.rotateZ(p.roll)
	camera.fov = (360 / Math.PI) * Math.atan((0.5 * h) / lens)
	camera.setViewOffset(w, h, (0.5 - centerX) * w, (0.5 - centerY) * h, w, h)
	camera.updateMatrixWorld()
}
