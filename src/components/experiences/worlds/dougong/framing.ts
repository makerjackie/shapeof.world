import { PerspectiveCamera } from 'three'
import { clamp, gaps, type Part } from './model'

export type Pose = {
	yaw: number
	tilt: number
	zoom: number
	x: number
	y: number
	pull: number
	chapter: number
}
export const startPose = (): Pose => ({ yaw: -0.635, tilt: 0.282, zoom: 1, x: 0, y: 0, pull: 0, chapter: 0 })

/** Bound the real projected corners, including the depth of the rafters.
 * The lens moves back with the lifted work, about a fixed bearing. */
export function frame(
	camera: PerspectiveCamera,
	width: number,
	height: number,
	pose: Pose,
	parts: Part[],
	levels: number[],
	titleBottom: number,
	toolsTop: number,
) {
	const low = height <= 510 && width > height
	const phone = !low && (width / height <= 0.9 || width <= 720)
	const { yaw, tilt, chapter, zoom } = pose
	const length = levels.at(-1)!,
		middle = (Math.max(...parts.map((p) => p.max[1])) + length) * 0.5
	const distance = 6620 + length * 5.18
	// A steep overhead view can hide every joint when the layers move.
	// Ease back into profile without losing the chosen azimuth.
	const profileTilt = tilt + (clamp(tilt, 0.178, 0.438) - tilt) * chapter
	const p = clamp(profileTilt - 0.025 * chapter - (0.198 * length) / levelsHeight, 0.04, 1.1)
	const c = Math.cos(yaw),
		s = Math.sin(yaw),
		cy = Math.cos(p),
		sy = Math.sin(p)
	let left = Infinity,
		right = -Infinity,
		top = -Infinity,
		bottom = Infinity
	for (const part of parts) {
		for (let v = 0; v < 8; v++) {
			const x = (v & 1 ? part.min : part.max)[0],
				y = (v & 2 ? part.min : part.max)[1] + levels[part.level] - middle,
				z = (v & 4 ? part.min : part.max)[2]
			const forward = c * z - s * x,
				d = distance - forward * cy - y * sy
			const u = (c * x + s * z) / d,
				h = (y * cy - forward * sy) / d
			left = Math.min(left, u)
			right = Math.max(right, u)
			bottom = Math.min(bottom, h)
			top = Math.max(top, h)
		}
	}
	// Frame the work between the translated heading and the touch targets.
	// A large left margin keeps the title clear at both desktop aspect ratios.
	const padTop = Math.max(titleBottom + 13, Math.min(216, height * 0.314))
	const padBottom = Math.max(padTop + height * 0.3, (toolsTop || height - 133) - 10)
	const centreY = phone ? (0.5 * (padTop + padBottom)) / height : low ? 0.485 : 0.474
	const roomW = width * (phone ? 0.936 : low ? 0.543 : 0.602)
	const roomH = phone ? padBottom - padTop : height - (low ? 125 : 194 - 9 * chapter)
	const across = roomW / (right - left),
		high = roomH / (top - bottom)
	// Round the corner where the limiting edge changes as the timbers turn.
	const k = 0.088 * Math.min(across, high)
	const measure = Math.min(across, high) - 0.25 * k * Math.max(0, 1 - Math.abs(across - high) / k) ** 2
	// Keep the left edge of the full stack clear of the paragraph,
	// including the wide diagonal views. Release that space gradually
	// as the stack grows taller and its projection narrows.
	const targetX = 0.655 - 0.065 * chapter - 0.035 * pose.pull
	const safeX = (low ? 0.379 : 0.354) + (0.5 * (right - left) * measure) / width
	const centreX = phone ? 0.5 : Math.max(targetX, safeX)
	const focal = measure * zoom
	const moveX = (centreX - 0.5 + pose.x) * width - (left + right) * 0.5 * focal
	const moveY = (centreY - 0.5 + pose.y) * height + (top + bottom) * 0.5 * focal
	camera.position.set(0, middle + distance * sy, distance * cy)
	camera.lookAt(0, middle, 0)
	camera.fov = (2 * Math.atan(height / (2 * focal)) * 180) / Math.PI
	camera.setViewOffset(width, height, -moveX, -moveY, width, height)
	camera.updateMatrixWorld()
	return { x: centreX, y: centreY, pitch: p }
}
const levelsHeight = gaps.reduce<number>((sum, gap) => sum + gap, 0)
