import { postNorth } from './survey'
import { PerspectiveCamera, Vector3 } from 'three'
import { begins, blend, clamp, ease, lifts, movingLayer, overview, type Part } from './model'
import { compression, pressing, inkPlane, type Pose } from './story'

export type Screen = {
	w: number
	h: number
	phone: boolean
	low: boolean
	cx: number
	cy: number
	width: number
	height: number
}
export function screen(w: number, h: number, titleBottom: number, toolsTop: number): Screen {
	const low = h <= 510 && w > h
	const phone = !low && (w / h <= 0.9 || w <= 720)
	const t = Math.max(titleBottom + 10, Math.min(211, h * 0.3))
	const b = Math.max(t + 0.28 * h, (toolsTop || h - 133) - 7)
	return {
		w,
		h,
		phone,
		low,
		cx: phone ? 0.5 : low ? 0.663 : 0.632,
		cy: phone ? ((t + b) * 0.5) / h : low ? 0.48 : 0.476,
		width: w * (phone ? 0.946 : low ? 0.577 : 0.646),
		height: phone ? b - t : h - (low ? 121 : 164),
	}
}
export const anchor = new Vector3(-postNorth.x, -postNorth.y, -postNorth.z)
const v = (x: number, y: number, z: number) => new Vector3(x, y, z)
export type Lens = { at: Vector3; distance: number; pitch: number; yaw: number; span: number; cx: number; cy: number }
const scale = (s: Screen, width: number, height: number) => s.h * Math.max(height / s.height, width / s.width)
export const levels = (p: Pose) => (p.chapter === 'press' ? pressing(compression(p)) : lifts(p.pull))

/** At either end of the lift fit the actual projected silhouette, not a
 * sphere: the returning shoulder can be a metre in front of the centre. */
function whole(s: Screen, p: Pose, parts: Part[], y: number[], expanded: boolean): Lens {
	const { w, h, phone, low } = s
	const length = y.at(-1)!,
		middle = (2045.95 + length) * 0.5
	const distance = 6620 + length * 2.55
	const pitch = expanded ? 0.167 : p.tilt,
		yaw = p.yaw - (expanded ? 0.325 : 0)
	const c = Math.cos(yaw),
		sin = Math.sin(yaw),
		cy = Math.cos(pitch),
		sy = Math.sin(pitch)
	let left = Infinity,
		right = -Infinity,
		top = -Infinity,
		bottom = Infinity
	for (const part of parts) {
		for (let i = 0; i < 8; i++) {
			const x = (i & 1 ? part.min : part.max)[0],
				z = (i & 2 ? part.min : part.max)[2],
				e = (i & 4 ? part.min : part.max)[1] + y[part.level] - middle
			const f = c * z - sin * x,
				d = distance - f * cy - e * sy
			const u = (c * x + sin * z) / d,
				t = (e * cy - f * sy) / d
			left = Math.min(left, u)
			right = Math.max(right, u)
			bottom = Math.min(bottom, t)
			top = Math.max(top, t)
		}
	}
	const across = (w * (phone ? 0.951 : low ? 0.56 : 0.618)) / (right - left)
	const high = (phone ? s.height : s.height - (expanded ? 9 : 16)) / (top - bottom)
	const k = 0.088 * Math.min(across, high)
	const focal = Math.min(across, high) - 0.25 * k * Math.max(0, 1 - Math.abs(across - high) / k) ** 2
	const centreX = phone
		? 0.5
		: Math.max(expanded ? 0.575 : 0.652, (low ? 0.36 : 0.34) + (0.5 * (right - left) * focal) / w)
	return {
		at: v(0, middle, 0),
		yaw,
		pitch,
		distance,
		span: (h * distance) / focal,
		cx: centreX - ((left + right) * 0.5 * focal) / w,
		cy: s.cy + ((top + bottom) * 0.5 * focal) / h,
	}
}

export function dissolve(a: Lens, b: Lens, t: number): Lens {
	if (t >= 1) return b
	if (t <= 0) return a
	const yaw = b.yaw - a.yaw
	const mix = (x: number, y: number) => blend(x, y, t)
	return {
		at: a.at.clone().lerp(b.at, t),
		yaw: a.yaw + Math.atan2(Math.sin(yaw), Math.cos(yaw)) * t,
		pitch: mix(a.pitch, b.pitch),
		span: mix(a.span, b.span),
		distance: mix(a.distance, b.distance),
		cx: mix(a.cx, b.cx),
		cy: mix(a.cy, b.cy),
	}
}

// Stations are the actual cutting heights in the lower timber. Ling and
// the two short arms need different angles to see the notch floor.
const shoulder = [125, 170, 257, 489, 481, 538, 591, 706, 800, 877, 992, 1108, 1203, 1346, 1456, 1660, 1815]
const depth = [0, 0, 0, 0, 0, 136, 84, 0, 173, 333, 481, 417, 367, 240, 362, 100, 10]
const breadth = [1284, 1284, 1350, 1470, 1300, 1260, 1550, 1610, 1690, 1820, 2110, 1980, 2030, 1975, 2090, 2020, 2130]
function close(s: Screen, p: Pose): Lens {
	const i = movingLayer(p.pull)
	const a = ease((p.pull - begins(i)) / (begins(i - 1) - begins(i)))
	// Follow the gap under the piece, keeping its lower shoulder in
	// the middle third. Low-pass adjacent marks rather than snapping.
	const near = (run: number[]) => blend(0.5 * (run[i] + (run[i + 1] ?? run[i])), 0.5 * (run[i] + run[i - 1]), a)
	const z = near(depth)
	const angle = p.yaw - 0.061 * Math.sin(p.pull * 11)
	const positions = lifts(p.pull)
	const carry = (i: number, start: number) => positions[i] * (1 - ease((p.pull - start) / (begins(i - 1) - start)))
	const follow = carry(6, 0.542) + carry(3, 0.759)
	const cross = ease((p.pull - 0.441) / 0.08) * (1 - ease((p.pull - 0.576) / 0.075))
	const short = ease((p.pull - 0.632) / 0.083) * (1 - ease((p.pull - 0.784) / 0.078))
	const at = v(Math.sin(angle) * z, near(shoulder) + 124 + follow + cross * 108 + short * 57, Math.cos(angle) * z)
	const width = near(breadth) * (1 - 0.169 * short + 0.044 * cross)
	// Open the frame while transferring focus to the block below. Its
	// upper lip should enter before the lower arm leaves the picture.
	const transfer = ease((p.pull - 0.77) / 0.029) * (1 - ease((p.pull - 0.799) / 0.039))
	const span = scale(
		s,
		width * (s.phone ? 0.94 - 0.155 * short + 0.122 * transfer : 1 - 0.07 * short + 0.35 * transfer),
		s.phone ? 1200 : 997 - 106 * short + 475 * transfer,
	)
	return {
		at,
		yaw: angle,
		pitch: clamp(p.tilt + 0.036 * short, 0.108, 0.32),
		cx: s.phone ? 0.5 + 0.044 * Math.sin(2 * angle) * (cross + 0.36 * short) : 0.628,
		cy: s.cy + 0.026,
		span,
		distance: 4850,
	}
}
export const towerSpan = (s: Screen) => scale(s, 45200, 72300)
function lens(s: Screen, p: Pose, parts: Part[]): Lens {
	const { phone, cx, cy } = s
	// The corner of the overhanging roof rises to the left of the post.
	// On short screens allow for the title's lower edge as well as the base.
	const headroom = phone ? clamp(cy - (0.5 * s.height) / s.h - 0.247, 0, 0.077) : 0
	const { chapter, action, tilt: pitch, yaw } = p
	switch (chapter) {
		case 'turn':
			return whole(s, p, parts, levels(p), false)
		case 'open': {
			const t = overview(p.pull)
			if (t > 0) return dissolve(close(s, p), whole(s, p, parts, levels(p), true), t)
			const k = ease(p.pull / 0.088)
			if (k < 1) return dissolve(whole(s, p, parts, levels(p), false), close(s, p), k)
			return close(s, p)
		}
		case 'fit': {
			const level = clamp(action)
			const at = v(0, phone ? 226 : 246, phone ? 930 : 561).lerp(
				v(0, phone ? 440 : 433, phone ? 688 : 576),
				level,
			)
			const loose = {
				at,
				yaw,
				pitch: blend(pitch, phone ? 0.494 : 0.515, level),
				span: phone ? scale(s, 2180, 2640) : scale(s, 3480, 2530),
				distance: 7850,
				cx,
				cy,
			}
			// Once only the last, crooked timber remains, close in on the
			// open lap without moving the camera under a gripping finger.
			const tilted = {
				at: v(0, 761, 0),
				yaw,
				pitch: 0.294,
				span: scale(s, phone ? 1765 : 2070, 1765),
				distance: 5310,
				cx,
				cy,
			}
			const work = dissolve(loose, tilted, clamp(action - 1))
			const end = {
				at: v(0, 478, 0),
				yaw: yaw + Math.PI,
				pitch: 0.372,
				span: scale(s, 1980, 1380),
				distance: 5070,
				cx,
				cy,
			}
			const view = dissolve(work, end, p.finish)
			// A small recoil when the last shoulder touches. Both end poses
			// (including reduced motion and a shared photo) are at rest.
			const dip = Math.sin(Math.PI * clamp(Math.sqrt(p.finish) / 0.246)) ** 2
			view.at.y -= 15 * dip
			view.span *= 1 - 0.004 * dip
			return view
		}
		case 'press': {
			const bearing = ease(compression(p) / 0.92)
			return {
				at: v(phone ? 0 : 74, blend(1390, 936, bearing), 114),
				yaw,
				pitch,
				span: scale(s, blend(phone ? 3150 : 3590, phone ? 2500 : 2560, bearing), blend(3900, 2620, bearing)),
				distance: 8590,
				cx: phone ? 0.475 : cx,
				cy: phone ? cy + 0.035 + 0.64 * headroom : cy,
			}
		}
		case 'reach':
			return {
				at: v(0, -416, 0),
				yaw,
				pitch,
				span: phone ? scale(s, 3870, 6540) : s.low ? (s.h * 4920) / s.height : 7370,
				distance: phone ? 10780 : 12800,
				cx: phone ? 0.358 : 0.368,
				cy: phone ? cy + 0.013 + 0.34 * headroom : 0.415,
			}
		case 'shake': {
			const base = { at: v(0, 459, 0), yaw, pitch, span: scale(s, 2750, 3840), distance: 9600, cx, cy }
			const focus = Math.atan(inkPlane.slope) - Math.PI / 2
			const joint = v(inkPlane.x, 1297, inkPlane.z).applyAxisAngle(v(0, 1, 0), focus)
			return dissolve(
				base,
				{
					at: joint,
					yaw: focus,
					pitch: 0.196,
					span: scale(s, phone ? 704 : 1230, s.low ? 781 : phone ? 902 : 767),
					distance: 3550,
					cx: phone ? cx : s.low ? 0.639 : 0.596,
					cy: phone ? cy + 0.027 : cy,
				},
				action,
			)
		}
		case 'tower': {
			// First expose the row of brackets. Let the fifth storey rise
			// into the top of frame only after the adjoining bays are clear.
			const t = action,
				m = ease((t - 0.29) / 0.71)
			const centre = v(0, 820, 514).lerp(v(anchor.x, anchor.y + 32750, anchor.z), m)
			// Re-centre the close shot on W2 before the camera would pass
			// inside a neighbouring roof. The full orbit opens above the bay.
			const angle = blend(-0.36 + (yaw + 0.36) * 0.32, yaw, ease((t - 0.145) / 0.405)) + 0.34 * (1 - t)
			centre.x = blend(0, anchor.x, ease((t - 0.169) / 0.504))
			centre.applyAxisAngle(v(0, 1, 0), angle)
			const start = scale(s, 4130, 3550),
				end = towerSpan(s)
			const span = start * Math.pow(end / start, t),
				distance = span * blend(1.66, 1.46, m)
			return {
				at: centre,
				yaw: angle,
				pitch: pitch + blend(-0.142, -Math.asin(27850 / (end * 1.46)), m),
				distance,
				span,
				cx: phone ? 0.5 : blend(0.659, 0.606, t) - 0.044 * Math.sin(t * Math.PI) ** 2,
				cy,
			}
		}
	}
}

export function shot(s: Screen, p: Pose, parts: Part[]) {
	const view = lens(s, p, parts)
	view.span /= p.zoom
	view.cx += p.x
	view.cy += p.y
	return view
}
export function frame(camera: PerspectiveCamera, s: Screen, view: Lens) {
	const { at, pitch, distance, cx, cy, span } = view
	camera.position.set(at.x, at.y + distance * Math.sin(pitch), at.z + distance * Math.cos(pitch))
	camera.lookAt(at)
	camera.near = Math.max(45, distance * 0.015)
	camera.far = Math.max(86000, distance * 6)
	camera.fov = (2 * Math.atan(span / (2 * distance)) * 180) / Math.PI
	camera.setViewOffset(s.w, s.h, (0.5 - cx) * s.w, (0.5 - cy) * s.h, s.w, s.h)
	camera.updateMatrixWorld()
	return { x: cx, y: cy, pitch }
}
