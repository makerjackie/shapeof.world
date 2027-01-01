import * as T from 'three'
import { halfPi, smooth } from './camera'
import { bounds, bundle, footprint, kind, obstacles, pieces, type Piece, type Spot } from './layout'
import { blend, current, type Pose } from './motion'
import { pick, project, rayFrom } from './pick'
import type { Rig } from './rig'

type Point = T.Vector2
type Grip = {
	id: Piece; start: Pose; offset: T.Vector3; loose: boolean
	locked?: Piece; near: boolean; slot?: Spot; roll: number
}
type Stroke = { from: Point; last: Point; touch: boolean; moving: boolean; grip?: Grip }
const clamp = T.MathUtils.clamp

function take(r: Rig, start: Point, touch: boolean): Grip | undefined {
	const hit = pick(r, start, touch)
	if (!hit) return
	r.touch()
	const point = hit.point
	const id = r.layout.floor[hit.id] ? hit.id : bundle(r.layout.floor, hit.id, r.format.compact)[0]
	const pose = current(r.model.parts[id])
	const loose = !!r.layout.floor[id]
	return {
		id, loose, start: pose, near: false, roll: 0,
		offset: point.sub(pose.p).applyQuaternion(pose.q.clone().invert()),
		locked: loose ? undefined : r.need(id),
	}
}

function move(r: Rig, grip: Grip, at: Point, stroke: Stroke) {
	const { id, start, locked, loose } = grip
	const part = r.model.parts[id], type = kind(id)
	const delta = at.clone().sub(stroke.from)
	const distance = delta.length()
	const unit = r.view.span / r.format.height
	if (locked) {
		// Loaded joints deflect a few millimetres, then stop giving.
		const shift = new T.Vector3(delta.x, -delta.y, 0).applyQuaternion(r.camera.quaternion)
		shift.setLength((type === 'wheel' ? .034 : .043) * (1 - Math.exp(-distance * unit * 6)))
		part.root.position.copy(start.p).add(shift)
		if (type === 'wheel') {
			const nuts = r.model.parts[locked]
			nuts.root.position.copy(nuts.home).setY(nuts.home.y + r.lift).add(shift)
		}
		r.repaint()
		return
	}
	const wheel = type === 'wheel' && !loose
	const home = r.socket(id)
	// Large panels are often picked up by a corner. Accept lining up
	// that same corner as well as aiming for the centre of the socket.
	const gap = loose ? Math.min(
		project(r, home.p).distanceTo(at),
		project(r, grip.offset.clone().applyQuaternion(home.q).add(home.p)).distanceTo(at),
	) : Infinity
	const radius = clamp((type === 'nuts' ? .12 : type === 'seat' ? .18 : .3) / unit, stroke.touch ? 26 : 18, 74)
	const near = loose && gap < radius * (grip.near ? 1.25 : 1)
	const need = near && r.need(id)
	if (need && !grip.near) r.highlight(need, true, true)
	if (!near && grip.near) r.clearHint()
	grip.near = near
	const q = wheel ? new T.Quaternion() : loose ? start.q.clone() : part.flat.clone()
	const hold = (wheel ? .386 : part.half.y) + (type === 'nuts' ? .11 : .18)
	const offset = grip.offset.clone().applyQuaternion(q).multiplyScalar(.7)
	const aim = at.clone()
	const { width, height, clean } = r.format
	const safe = wheel ? .46 : Math.min(.48, part.half.z * .8)
	const margin = Math.min(safe / unit, width * .13)
	aim.x = clamp(aim.x, margin, width - margin)
	aim.y = clamp(aim.y, margin, height - (clean ? 0 : height < 510 ? 68 : 100) - margin)
	const ray = rayFrom(r, aim).ray
	// Retain part of the grab offset. The hand follows a horizontal plane
	// right down to the floor, even with a strongly foreshortened camera.
	// A shallow drag above the horizon has no floor intersection. Stop
	// that ray at the far rim of the working area instead of flinging the
	// part tens of metres into the distance.
	const turn = r.layout.floor[id]?.[2]
	const [w, d] = footprint(id, turn, r.layout.floor)
	const rim = (key: 'x' | 'z', size: number) => {
		const dir = ray.direction[key]
		return Math.abs(dir) < 1e-6 ? Infinity :
			(Math.sign(dir) * (bounds[key] - size / 2) + offset[key] - ray.origin[key]) / dir
	}
	const reachFloor = (ray.origin.y - hold - offset.y) / Math.max(.001, -ray.direction.y)
	const distanceToHand = Math.max(.1, Math.min(reachFloor, rim('x', w), rim('z', d)))
	const p = ray.at(distanceToHand, new T.Vector3()).sub(offset)
	p.y = clamp(p.y, hold, 2.48)
	// Sliding towards the eye on the same ray does not move the grab
	// point on screen. Let a hovering part clear its neighbours this way
	// and leave the nearest empty patch of floor for the actual drop.
	const ahead = ray.direction.clone().negate()
	for (const [i, box] of obstacles(r.layout.floor, id).entries()) {
		const dx = p.x - box.x, dz = p.z - box.z
		const a = (box.w + w) / 2 + .06, b = (box.d + d) / 2 + .06
		if (Math.abs(dx) >= a || Math.abs(dz) >= b) continue
		const height = i ? Math.max(.91, box.h) : 1.64
		const lift = Math.min((height + hold - p.y) / Math.max(.001, ahead.y),
			(a - dx * Math.sign(ahead.x)) / Math.max(.001, Math.abs(ahead.x)),
			(b - dz * Math.sign(ahead.z)) / Math.max(.001, Math.abs(ahead.z)))
		if (lift > 0) p.addScaledVector(ahead, lift)
	}
	grip.slot = turn ? [p.x, p.z, turn] : [p.x, p.z]
	const reach = smooth(distance / clamp(.45 / unit, 40, 99))
	const tug = { p, q, spread: 1, fall: part.nuts || part.loom ? 0 : 1 }
	const roll = (at.x - stroke.last.x) * Math.cos(r.view.yaw) - (at.y - stroke.last.y) * Math.sin(r.view.yaw)
	if (Math.abs(roll) > .3) grip.roll = Math.sign(roll) * clamp(Math.abs(roll) * unit * 3.8, .11, .22)
	const pose = blend(start, tug, reach)
	const lift = Math.sin(reach * Math.PI)
	if (!loose) {
		pose.p.addScaledVector(part.outward, lift * (type === 'nuts' ? .09 : .28))
		pose.p.y += lift * (type === 'hood' ? .42 : .12)
		if (type === 'seat' && reach < 1) {
			const sign = Math.sign(start.p.z) || (!r.layout.floor.seatR || r.camera.position.z < 0 && r.layout.floor.seatL ? -1 : 1)
			const aperture = new T.Vector3(-.22, .72, sign * 1.32)
			pose.p.copy(start.p).lerp(aperture, smooth(reach / .53)).lerp(tug.p, smooth((reach - .4) / .6))
			pose.q.copy(start.q).slerp(tug.q, smooth((reach - .45) / .55))
		}
	}
	if (near && !need) {
		const close = blend(pose, home, .98 + .02 * smooth(1 - gap / radius))
		close.p.addScaledVector(part.outward, .052 + .09 * smooth(gap / radius))
		r.hold(id, close)
	} else r.hold(id, pose)
}

function orbit(r: Rig, dx: number, dy: number, zoom = 1, focus?: Point) {
	const view = r.moving?.mode === 'gesture' ? r.moving.to : r.view
	const { width, height } = r.format
	const s = 3.5 / Math.min(width, height)
	const span = clamp(view.span * zoom, 1.52, Math.max(19, 12 * height / width))
	const centre = view.centre.clone()
	if (focus && span !== view.span) {
		const v = new T.Vector3(focus.x - view.cx * width, view.cy * height - focus.y, 0)
		centre.addScaledVector(v.applyQuaternion(r.camera.quaternion), (view.span - span) / height)
		centre.x = clamp(centre.x, -5, 5)
		centre.y = clamp(centre.y, -.7, 1.4)
		centre.z = clamp(centre.z, -5, 5)
	}
	r.travel({
		...view, centre, span, yaw: view.yaw - dx * s,
		pitch: clamp(view.pitch + dy * s * .62, .19, halfPi),
	}, .104, 'gesture')
	r.changedView()
}

export function listen(canvas: HTMLCanvasElement, r: Rig) {
	const fingers = new Map<number, Point>()
	let stroke: Stroke | undefined
	const local = (e: MouseEvent) => {
		const bounds = canvas.getBoundingClientRect()
		return new T.Vector2(e.clientX - bounds.left, e.clientY - bounds.top)
	}
	const down = (e: PointerEvent) => {
		if (e.button !== 0 || fingers.size >= 2) return
		if (r.closing) return r.skip()
		if (r.busy) return
		const point = local(e), touch = e.pointerType !== 'mouse'
		canvas.setPointerCapture(e.pointerId)
		fingers.set(e.pointerId, point)
		r.clearHint()
		if (fingers.size > 1) {
			r.cancel()
			stroke = undefined
			return
		}
		const grip = take(r, point, touch)
		if (grip) r.moving = undefined
		stroke = { from: point, last: point, touch, moving: false, grip }
	}
	const onMove = (e: PointerEvent) => {
		const old = fingers.get(e.pointerId)
		if (!old) return
		const at = local(e)
		fingers.set(e.pointerId, at)
		if (fingers.size > 1) {
			const other = Array.from(fingers.values()).find(x => x !== at)!
			orbit(r, (at.x - old.x) / 2, (at.y - old.y) / 2, Math.max(20, old.distanceTo(other)) / Math.max(20, at.distanceTo(other)), other.clone().lerp(at, .5))
			return
		}
		if (!stroke) return
		const { grip, last, from, touch } = stroke
		if (!stroke.moving) {
			if (at.distanceTo(from) < (touch ? 11 : 5)) return
			stroke.moving = true
			r.moving = undefined
			if (grip) {
				const { id, locked } = grip
				r.held = id
				r.flying.delete(id)
				if (locked) r.highlight(locked, true)
				else {
					r.highlight(id, false)
					if (!grip.loose) r.sound.pick(id)
				}
			}
		}
		if (grip && r.held === grip.id) move(r, grip, at, stroke)
		else if (!grip) orbit(r, at.x - last.x, at.y - last.y)
		stroke.last = at
	}
	const up = (e: PointerEvent) => {
		if (!fingers.delete(e.pointerId)) return
		const grip = stroke?.grip
		const short = stroke && stroke.last.distanceTo(stroke.from) < (stroke.touch ? 16 : 10)
		stroke = undefined
		if (!grip || r.held !== grip.id) return
		const { id, locked, near, slot, roll } = grip
		if (locked || near && r.need(id) || !grip.loose && short) r.resist(id)
		else r.release(id, near ? undefined : slot, roll)
	}
	const abort = (e?: PointerEvent) => {
		if (e && !fingers.has(e.pointerId)) return
		fingers.clear()
		stroke = undefined
		r.cancel()
	}
	const wheel = (e: WheelEvent) => {
		e.preventDefault()
		if (!fingers.size && !r.busy) orbit(r, 0, 0, Math.exp(clamp(e.deltaY * (e.deltaMode ? .024 : .0013), -.3, .3)), local(e))
	}
	// Tab reaches the same physical parts as the pointer. Only intercept
	// arrows while the canvas itself owns focus, never the chapter bar.
	let focus: Piece = 'doorR'
	const show = () => r.highlight(focus, true, !!r.layout.floor[focus], true)
	const keydown = (e: KeyboardEvent) => {
		if (e.ctrlKey || e.metaKey || e.altKey || !['Enter',' ','ArrowLeft','ArrowUp','ArrowRight','ArrowDown','Escape'].includes(e.key)) return
		e.preventDefault()
		e.stopPropagation()
		if (r.closing) return r.skip()
		if (e.key === 'Escape') { abort(); canvas.blur(); return }
		if (fingers.size || r.busy || e.repeat && !e.key.startsWith('Arrow')) return
		r.touch()
		if (e.key.startsWith('Arrow')) {
			const step = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : -1
			const index = pieces.indexOf(focus)
			for (let i = 1; i <= pieces.length; i++) {
				const next = pieces[(index + step * i + pieces.length) % pieces.length]
				if (next === bundle(r.layout.floor, next, r.format.compact)[0]) { focus = next; break }
			}
			show()
			return
		}
		const input = r.need(focus)
		if (input) { r.highlight(input, true, !!r.layout.floor[focus]); return }
		if (r.layout.floor[focus]) r.release(focus)
		else {
			const part = r.model.parts[focus], at = part.home
			r.sound.pick(focus)
			const spot: Spot = [at.x, Math.sign(at.z || r.camera.position.z || 1) * (1.43 + part.half.z)]
			r.held = focus
			r.hold(focus, { ...current(part), p: at.clone().addScaledVector(part.outward, .18) })
			r.release(focus, spot, .16)
		}
	}
	const prev = canvas.getAttribute('tabindex')
	canvas.tabIndex = 0
	const controller = new AbortController()
	const opt = { signal: controller.signal }
	canvas.addEventListener('keydown', keydown, opt)
	canvas.addEventListener('focus', () => { if (canvas.matches(':focus-visible') && !r.busy) show() }, opt)
	canvas.addEventListener('blur', () => r.clearHint(), opt)
	canvas.addEventListener('pointerdown', down, opt)
	canvas.addEventListener('pointermove', onMove, opt)
	canvas.addEventListener('pointerup', up, opt)
	canvas.addEventListener('lostpointercapture', abort, opt)
	canvas.addEventListener('pointercancel', abort, opt)
	canvas.addEventListener('wheel', wheel, { ...opt, passive: false })
	window.addEventListener('blur', () => abort(), opt)
	return () => {
		controller.abort()
		if (prev === null) canvas.removeAttribute('tabindex')
		else canvas.setAttribute('tabindex', prev)
	}
}
