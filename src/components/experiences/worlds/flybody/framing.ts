import * as T from 'three'
import { eye, headCentre, type Fly, type Pose } from './fly'
import { ease, jump, mix, STOP_MS } from './model'
import type { Light } from './light'

export type Frame = { leap: number; eyes: number; wings: number; brain: number; signal: number; pull: number; release: number }
const vec = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z)

/** The target, field angle and offsets travel continuously with the specimen. */
export function frameFly(
	fly: Fly,
	cam: T.PerspectiveCamera,
	canvas: HTMLCanvasElement,
	light: Light,
	f: Frame,
	pose: Pose,
	zoom: number,
	swat: boolean,
) {
	const { leap, eyes, wings, brain, signal, pull, release } = f
	const w = canvas.clientWidth,
		h = canvas.clientHeight,
		aspect = w / h
	const portrait = aspect < 0.9 || (w <= 720 && h > w),
		low = h <= 510
	const head = brain + signal
	const j = jump(pose.ms),
		going = ease(-1.7, STOP_MS, pose.ms) * leap
	const orbit = going * (0.132 - 0.32 * pose.direction.x)
	const startAngle = mix(portrait ? 0.766 : 0.498, portrait ? 0.67 : 0.46, leap)
	const turn = mix(mix(Math.PI * 0.5, -0.544, pull), -0.167, release),
		rise = mix(mix(0.014, 1.372, pull), 0.414, release)
	const azimuth = mix(mix(mix(startAngle + orbit, 0.25, eyes), -0.641, wings), turn, head)
	const elevation = mix(
		mix(
			mix(mix(portrait ? 0.308 : 0.199, portrait ? 0.33 : 0.298, leap) - (portrait ? 0.149 : 0.126) * going, 0.124, eyes),
			0.431,
			wings,
		),
		rise,
		head,
	)
	const look = vec(-Math.sin(azimuth) * Math.cos(elevation), Math.sin(elevation), Math.cos(azimuth) * Math.cos(elevation))
	const target = vec(mix(portrait ? 0.42 : 0.51, portrait ? 0.426 : 0.23, leap), mix(0.914, 1.046, leap), 0)
	target.x += pose.direction.x * j.travel * 0.475 * leap
	target.y += j.rise * 0.978 * leap
	target.z += pose.direction.z * j.travel * 0.475 * leap
	target.lerp(vec(0.17, 3.53, 0), wings)
	const focal = eye.clone().applyMatrix4(fly.head.matrixWorld)
	const cornea = vec(-0.794, 0.002, 0.42).applyMatrix4(fly.head.matrixWorld)
	const centre = headCentre.clone().applyMatrix4(fly.head.matrixWorld)
	const mid = vec(mix(-0.316, 0.343, release), mix(-0.132, 0.037, release), 0).applyMatrix4(fly.root.matrixWorld)
	target.lerp(centre.lerp(mid, pull), head)
	target.lerp(focal, (1 - 1 / (zoom * zoom)) * (1 - head))
	const approach = ease(0, 0.77, eyes)
	target.lerp(cornea, 1 - (1 - approach) ** 3)
	const frameWidth = portrait ? mix(4.31, 4.71, leap) : Math.max(mix(6.71, 7.24, leap), (low ? 3.986 : 3.76) * aspect)
	const brainWidth = portrait ? 0.844 : Math.max(low ? 1.3 : 1.122, aspect * 0.687)
	const faceWidth = portrait ? 1.127 : Math.max(low ? 1.829 : 1.605, aspect * 0.966)
	const fullWidth = portrait ? 5.42 : Math.max(6.93, aspect * 4.74)
	const neckWidth = portrait ? 1.52 : Math.max(low ? 2.42 : 2.19, 1.25 * aspect)
	const flightWidth = portrait ? 6.15 : Math.max(7.35, aspect * (low ? 6.95 : 5.49))
	let width = (frameWidth * (1 + going * (portrait ? 0.418 : low ? 0.485 : 0.411))) / zoom
	const towards = (end: number, t: number) => {
		width *= Math.pow(end / width, t)
	}
	towards(flightWidth, wings)
	towards(
		mix(brainWidth / zoom, faceWidth, signal / (head || 1)) *
			Math.pow(neckWidth / faceWidth, pull) *
			Math.pow(fullWidth / neckWidth, release),
		head,
	)
	towards(portrait ? 0.062 : 0.112, approach)
	const distance = mix(12.6, 4.62, Math.max(eyes, head * (1 - pull)))
	const acrossFrame = pose.direction.x * Math.cos(startAngle) + pose.direction.z * Math.sin(startAngle)
	const follow = 0.046 * acrossFrame * ease(0.34, 1, going)
	const shiftForEye = 0.12 * ease(1.65, 3.8, zoom)
	let x = portrait
		? 0.499 - 0.025 * leap - (0.062 + 0.019 * pose.direction.x) * going - follow
		: mix(0.638, 0.56, leap) - going * 0.041 + shiftForEye
	if (low && !portrait) x += 0.041 * leap
	let y = portrait ? (h < 710 ? 0.581 : 0.548) : low ? 0.462 : 0.451
	x = mix(
		mix(mix(x, 0.5, eyes), portrait ? 0.5 : low ? 0.661 : 0.608, wings),
		portrait ? 0.5 : (low ? 0.636 : 0.59) - 0.02 * release,
		head,
	)
	y = mix(
		mix(mix(y, 0.5, eyes), portrait ? 0.548 : low ? 0.422 : 0.414, wings),
		portrait ? (h < 710 ? 0.581 : 0.548) : 0.485,
		head,
	)
	cam.fov = (2 * Math.atan((0.5 * width) / (distance * aspect)) * 180) / Math.PI
	cam.position.copy(target).addScaledVector(look, distance)
	cam.lookAt(target)
	cam.setViewOffset(w, h, (0.5 - x) * w, (0.5 - y) * h, w, h)
	cam.updateMatrixWorld()

	const anchor = vec(0, 0.865, 0).project(cam),
		cw = canvas.width,
		ch = canvas.height
	light.uFraming.value.set(cw, ch, (1 + anchor.x) * 0.5 * cw, (1 + anchor.y) * 0.5 * ch)
	const hand = light.uHand.value
	if (eyes < 0.74) {
		const across = hand.x * Math.cos(azimuth) + hand.y * Math.sin(azimuth)
		const vertical = hand.x * Math.sin(azimuth) - hand.y * Math.cos(azimuth)
		const towards = vec(across, mix(-0.87 + 0.47 * vertical, vertical - 0.23, leap)).normalize()
		hand.x = towards.x
		hand.y = towards.y
	}
	const missing = swat ? ease(1, 8, pose.ms) * (1 - (pose.landing ?? 0)) : 0
	const focus = mix(-focal.applyMatrix4(cam.matrixWorldInverse).z + 0.23, distance, Math.max(head, missing, eyes, wings))
	return { azimuth, focus, going }
}
