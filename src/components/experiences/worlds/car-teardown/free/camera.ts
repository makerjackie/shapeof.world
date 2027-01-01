import * as T from 'three'
import { planCamera } from '../camera-plan'
import { obstacles, type Layout } from './layout'

export type Frame = { yaw: number; pitch: number; fov: number; centre: T.Vector3; span: number; cx: number; cy: number }
export type Format = { width: number; height: number; clean: boolean; compact?: boolean; card?: boolean; top?: number; bottom?: number }
export const halfPi = Math.PI / 2
export const smooth = (k: number) => k <= 0 ? 0 : k >= 1 ? 1 : k * k * (3 - 2 * k)
export const arc = (r: number) => Math.atan2(Math.sin(r), Math.cos(r))

// Frame the free space between the title/action and the common bottom
// hint on a phone. A line wrap in either language can cost a whole seat.
function windowOnFloor(format: Format) {
	const { height: h, top, bottom } = format
	if (top === undefined || bottom === undefined) return
	return { centre: (top + bottom) / (2 * h), height: Math.max(.32, (bottom - top) / h) }
}

export function showroom(format: Format): Frame {
	const { width, height, clean } = format
	const view = planCamera({ width, height, clean, place: 'free', selected: null, separation: 0, wheel: 0, alternate: false })
	const s = new T.Spherical().setFromVector3(view.offset)
	const room = windowOnFloor(format)
	return {
		yaw: s.theta, pitch: halfPi - s.phi, fov: 36, centre: view.target,
		span: Math.max(2 * s.radius * Math.tan(Math.PI / 10), room ? 3.18 / room.height : 0), cx: view.cx, cy: room?.centre ?? view.cy,
	}
}

export function frameAt(f: Frame, w: number, h: number, camera: T.PerspectiveCamera) {
	camera.fov = f.fov
	camera.zoom = 1
	const distance = f.span / (2 * Math.tan(f.fov * Math.PI / 360))
	camera.near = Math.max(.02, distance - 14)
	camera.far = distance + 110
	camera.rotation.set(-f.pitch, f.yaw, 0, 'YXZ')
	camera.position.set(0, 0, distance).applyQuaternion(camera.quaternion).add(f.centre)
	camera.setViewOffset(w, h, w * (.5 - f.cx), h * (.5 - f.cy), w, h)
	camera.updateMatrixWorld()
}

export function tween(a: Frame, b: Frame, t: number): Frame {
	const mix = (x: number, y: number) => T.MathUtils.lerp(x, y, t)
	return {
		yaw: a.yaw + arc(b.yaw - a.yaw) * t, pitch: mix(a.pitch, b.pitch),
		centre: a.centre.clone().lerp(b.centre, t), fov: mix(a.fov, b.fov),
		cx: mix(a.cx, b.cx), cy: mix(a.cy, b.cy), span: mix(a.span, b.span),
	}
}

/** Fit a set of real footprints in perspective. For each point x,y,z in
 * camera axes, x ± z*tan(fov/2) bounds the permitted optical centre. This
 * accounts for the near rim protruding towards the viewer at low angles. */
export function compose(format: Format, layout: Layout, yaw: number, pitch: number, album = layout.arranged): Frame {
	const { width: w, height: h, clean, card } = format
	const aspect = w / h, tall = aspect < .93, low = !tall && h <= 510
	const loose = Object.keys(layout.floor), room = windowOnFloor(format)
	if (!loose.length && !card) return { ...showroom(format), yaw, pitch }
	const cx = card || clean || tall ? .5 : low ? .65 : album ? .595 : .55
	const cy = card ? .448 : clean ? .5 : tall ? room?.centre ?? .555 : low ? .48 : .46
	const width = card ? .91 : clean || tall ? .94 : low ? .622 : album ? .727 : .828
	const height = card ? .792 : clean ? .90 : tall ? room?.height ?? .55 : low ? .604 : .735
	const fov = album ? 1.2 : 32
	const tangent = Math.tan(fov * Math.PI / 360)
	const sx = tangent * aspect * width, sy = tangent * height
	const lens = new T.Quaternion().setFromEuler(new T.Euler(-pitch, yaw, 0, 'YXZ'))
	const inverse = lens.clone().invert()
	const v = new T.Vector3()
	let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity
	for (const box of obstacles(layout.floor)) {
		for (const x of [-1, 1]) for (const z of [-1, 1]) for (const y of [0, box.h]) {
			v.set(box.x + x * box.w / 2, y, box.z + z * box.d / 2).applyQuaternion(inverse)
			minX = Math.min(minX, v.x - v.z * sx)
			maxX = Math.max(maxX, v.x + v.z * sx)
			minY = Math.min(minY, v.y - v.z * sy)
			maxY = Math.max(maxY, v.y + v.z * sy)
		}
	}
	const centre = new T.Vector3((minX + maxX) * .5, (minY + maxY) * .5, 0).applyQuaternion(lens)
	const span = Math.max((maxX - minX) / (aspect * width), (maxY - minY) / height)
	return { yaw, pitch, cx, cy, span, centre, fov }
}

export function floorPitch(count: number, pitch: number) {
	return count ? Math.max(pitch, .5 + .56 * smooth(count / 45)) : Math.min(pitch, .9)
}

export function bestFrame(format: Format, layout: Layout) {
	const base = showroom(format)
	return layout.arranged ? compose(format, layout, format.width / format.height < .93 ? halfPi : 0, halfPi)
		: compose(format, layout, base.yaw, floorPitch(Object.keys(layout.floor).length, base.pitch))
}
