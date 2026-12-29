import * as T from 'three'
import { DEG, ENTERED, ease, mix } from './model'
import { hoop } from './drawing'
import { SET } from './cast'

export const CHAPTERS = ['whole', 'dive', 'catch', 'cast', 'tension', 'unpick', 'draw'] as const
export type Chapter = (typeof CHAPTERS)[number]
export const ABOVE = -104 * DEG
export type Layout = { width: number; height: number }
export type Shot = {
	x: number
	y: number
	z: number
	h: number
	sx: number
	sy: number
	fov: number
	yaw: number
	tilt: number
	zoom: number
}

export function cameraAt(camera: T.PerspectiveCamera, shot: Shot, size: Layout) {
	const { width, height } = size
	const { x, y, z, h, sx, sy, fov, yaw, tilt } = shot
	camera.fov = fov
	const dist = h / (2 * Math.tan((fov * DEG) / 2))
	const target = new T.Vector3(x, y, z)
	camera.position.set(Math.sin(yaw) * Math.cos(tilt), Math.sin(tilt), Math.cos(yaw) * Math.cos(tilt))
	camera.position.multiplyScalar(dist).add(target)
	camera.up.set(0, 1, 0)
	camera.lookAt(target)
	camera.near = dist * 0.035
	camera.far = dist * 4 + 930
	camera.aspect = width / height
	camera.setViewOffset(width, height, width * (0.5 - sx), height * (0.5 - sy), width, height)
	camera.updateMatrixWorld()
}

export function moveCamera(a: Shot, b: Shot, q: number): Shot {
	if (q >= 1) return b
	if (q <= 0) return a
	const h = a.h * Math.pow(b.h / a.h, q)
	// Follow the subject at constant screen speed on a long lens.
	const f = Math.abs(a.h - b.h) < 0.0001 ? q : (a.h - h) / (a.h - b.h)
	return {
		x: mix(a.x, b.x, f),
		y: mix(a.y, b.y, f),
		z: mix(a.z, b.z, f),
		h,
		sx: mix(a.sx, b.sx, q),
		sy: mix(a.sy, b.sy, q),
		fov: mix(a.fov, b.fov, q),
		yaw: mix(a.yaw, b.yaw, q),
		tilt: mix(a.tilt, b.tilt, q),
		zoom: mix(a.zoom, b.zoom, q),
	}
}

export function shaftPosition(step: Chapter, t: number) {
	if (step === 'dive') return ABOVE * (1 - t)
	if (step === 'catch') return t * ENTERED
	if (step === 'cast') return mix(ENTERED, SET, t)
	return 0
}

export function viewOf(step: Chapter, t: number, focus: number, size: Layout): Shot {
	const { width, height } = size,
		aspect = width / height,
		tall = aspect < 0.9,
		low = height <= 510,
		compact = tall && height <= 735
	const bobbin: Shot = {
		x: 1.2,
		y: tall ? -19.86 : -18.23,
		z: 0,
		h: tall ? Math.max(65, 39.65 / aspect) : Math.max(low ? 58.35 : 50.25, 55 / aspect),
		sx: tall ? 0.497 : 0.641,
		sy: tall ? 0.579 : low ? 0.451 : 0.472,
		fov: 25.3,
		yaw: 1.897,
		tilt: -0.184,
		zoom: 1,
	}
	if (step === 'whole')
		return {
			x: 128,
			y: 93,
			z: 0,
			h: Math.max(tall ? 655 : low ? 538 : 463, (tall ? 482 : 770) / aspect),
			sx: tall ? 0.467 : low ? 0.671 : 0.649,
			sy: tall ? 0.557 : low ? 0.47 : 0.462,
			fov: tall ? 28 : 21,
			yaw: tall ? 0.65 : 0.565,
			tilt: tall ? 0.302 : 0.234,
			zoom: 0,
		}
	if (step === 'draw')
		return {
			x: 0,
			y: 1,
			z: 0,
			h: hoop(aspect).h,
			sx: tall ? 0.5 : 0.65,
			sy: tall ? 0.55 : low ? 0.5 : 0.512,
			fov: 24,
			yaw: 0,
			tilt: 1.04,
			zoom: 0.17,
		}
	if (step === 'unpick')
		return {
			x: tall ? -9.25 : -6,
			y: 1.53,
			z: 0,
			h: tall ? Math.max(72, 63.5 / aspect) : Math.max(low ? 68 : 58.91, 82 / aspect),
			sx: tall ? 0.5 : 0.642,
			sy: tall ? 0.551 : low ? 0.48 : 0.503,
			fov: 23.25,
			yaw: 0.038,
			tilt: 1.15,
			zoom: 0.11,
		}
	if (step === 'tension')
		return {
			x: 33,
			y: 124,
			z: 54,
			h: tall ? Math.max(compact ? 92 : 83, 36 / aspect) : Math.max(low ? 83 : 68, 66 / aspect),
			sx: tall ? 0.496 : 0.641,
			sy: tall ? 0.403 : low ? 0.371 : 0.319,
			fov: 27.3,
			yaw: tall ? 0.13 : 0.269,
			tilt: 0.089,
			zoom: 0.27,
		}
	if (step === 'dive') {
		const start: Shot = {
			x: 0.73,
			y: tall ? 8.17 : 8.43,
			z: 0,
			h: tall ? Math.max(26.2, 11.8 / aspect) : Math.max(low ? 20.55 : 17.86, 19 / aspect),
			sx: tall ? 0.522 : 0.637,
			sy: tall ? 0.572 : 0.498,
			fov: tall ? 16 : 17.62,
			yaw: tall ? 1.982 : 1.992,
			tilt: tall ? 0.155 : 0.159,
			zoom: 0.528,
		}
		const cut = moveCamera(start, bobbin, ease((t - 0.199) / 0.801))
		cut.y = mix(start.y, bobbin.y, ease((t - 0.119) / 0.866))
		cut.zoom = mix(0.528, 1, Math.max(0, Math.min(1, (t - 0.214) / 0.476)))
		return cut
	}
	if (step === 'catch') {
		const close: Shot = {
			x: 0.97,
			y: -5.98,
			z: 0,
			h: Math.max(tall ? 22 : low ? 18.35 : 16.25, (tall ? 10.2 : 18) / aspect),
			sx: tall ? 0.49 : 0.601,
			sy: tall ? 0.566 : low ? 0.461 : 0.479,
			fov: 23.5,
			yaw: 2.32,
			tilt: -0.073,
			zoom: 1,
		}
		return moveCamera(bobbin, close, ease(t / 0.63) * focus)
	}
	const d = shaftPosition('cast', t) / DEG
	const surround = ease((d - 31) / 53)
	const side = ease((d - 41) / 93) * (1 - ease((d - 136) / 58))
	const open: Shot = {
		...bobbin,
		x: mix(1.2, 0.46, surround),
		y: mix(bobbin.y, -20.6, surround),
		h: bobbin.h * (1 + 0.081 * surround - 0.182 * side * (tall && !compact ? 1 : 0.18)),
		fov: 25.3 - 4.74 * side,
		yaw: 1.897 - 1.867 * side,
		tilt: -0.184 + 0.204 * side,
		sy: mix(bobbin.sy, tall ? 0.557 : low ? 0.452 : 0.471, surround),
	}
	const lock: Shot = {
		x: 0,
		y: 0.824,
		z: 3.12,
		h: tall ? Math.max(12, 6.72 / aspect) : Math.max(low ? 7.38 : 5.61, 6.8 / aspect),
		sx: tall ? 0.487 : 0.623,
		sy: tall ? 0.587 : low ? 0.478 : 0.562,
		fov: 22,
		yaw: 0.838,
		tilt: -0.051,
		zoom: 1,
	}
	const close = moveCamera(open, lock, ease((d - 174) / 57))
	// Track the rise off the stop before zooming into the lock. Otherwise
	// the shrinking loop races ahead of the frame at about 200 degrees.
	const rise = (0.059 * ease((d - 164) / 23) + 0.235 * ease((d - 190) / 12)) * (1 - ease((d - 202) / 22))
	close.y = mix(open.y, lock.y, ease((d - 171) / 59)) + close.h * rise * (tall ? 0.36 : 1)
	if (tall) close.sx += 0.068 * ease((d - 150) / 18) * (1 - ease((d - 173) / 24))
	return close
}

// Keep the projected subject in MomentCard's 1080 × 918 image area
// on both sides of the cover crop. Leave the bottom gradient clear.
export function cardView(step: Chapter, t: number, focus: number, size: Layout): Shot {
	const card = { width: 1080, height: 918 },
		aspect = size.width / size.height
	const ratio = card.width / card.height
	const vertical = Math.min(1, aspect / ratio)
	const q = viewOf(step, t, focus, size)
	let h = viewOf(step, t, focus, card).h
	let cy = 0.458
	if (step === 'whole') h = 482
	if (step === 'tension') {
		h = aspect < 0.9 ? 83 : 76
		cy = 0.285
	}
	if (step === 'unpick') {
		h = 64
		q.x = -9.5
	}
	if (step === 'draw') {
		const { w, d } = hoop(aspect)
		h = Math.max(((w + 25) / ratio) * 1.09, (d * 0.887 + 21) / 0.77)
	}
	return { ...q, h: h / vertical, sx: 0.5, sy: 0.5 + (cy - 0.5) * vertical }
}
