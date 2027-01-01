import * as T from 'three'
import { arc, bestFrame, compose, frameAt, smooth, tween, type Format, type Frame } from './camera'
import { arranged, blocker, initial, kind, pieces, type Layout, type Piece, type Spot } from './layout'
import type { FreeCar, Part } from './model'
import { animate, blend, flight, place, position, raised, supportHeight, type Flight, type Pose } from './motion'
import type { Session } from './session'
import { positionNuts } from './hardware'
import { workshopSounds } from './sound'

type Travel = { from: Frame; to: Frame; time: number; duration: number; mode: 'pan' | 'gesture' | 'photo' }
type Wrench = { id: Piece; aim: Pose; time: number; drop?: Spot }
type Options = {
	layout: Layout
	save: Session['save']
	notify: Session['notify']
	invalidate(): void
	interact(): void
}

const liftTime = .22
const collect: Piece[] = [
	'back', 'driver', 'seatL', 'seatR', 'rear', 'front', 'hood',
	'wheelRL', 'wheelRR', 'wheelFL', 'wheelFR', 'nutsRL', 'nutsRR', 'nutsFL', 'nutsFR', 'doorL', 'doorR',
]

export class Rig {
	readonly sound = workshopSounds()
	readonly flying = new Map<Piece, Flight>()
	layout: Layout
	view: Frame
	lift: number
	moving?: Travel
	calm = false
	dirty = true
	held?: Piece
	private pulse?: { part: Part; time: number; strength: number; reset: () => void }
	private closing = 0
	private wrench?: Wrench
	private changed = false
	private lastDrop = false
	constructor(readonly model: FreeCar, readonly camera: T.PerspectiveCamera, public format: Format, readonly options: Options) {
		this.layout = options.layout
		this.lift = raised(this.layout)
		this.view = bestFrame(format, this.layout)
		this.applyCamera()
		this.support()
		for (const id of pieces) place(model.parts[id], this.destination(id))
	}
	applyCamera() { frameAt(this.view, this.format.width, this.format.height, this.camera) }
	repaint(shadows = true) {
		if (shadows) this.dirty = true
		this.options.invalidate()
	}
	changedView() {
		if (!this.changed) this.options.interact()
		this.changed = true
	}
	travel(to: Frame, duration: number, mode: Travel['mode'] = 'pan') {
		this.moving = { from: this.view, to, duration, time: 0, mode }
		this.repaint(false)
	}
	resize(format: Format) {
		const old = this.format
		this.format = format
		if (old.width === format.width && old.height === format.height && old.clean === format.clean) {
			if (old.top === format.top && old.bottom === format.bottom) return
			if (this.moving && this.moving.mode !== 'gesture') {
				this.moving.to = compose(format, this.layout, this.moving.to.yaw, this.moving.to.pitch)
				return
			}
		}
		this.travel(bestFrame(format, this.layout), old.clean !== format.clean ? .84 : .22)
	}
	recenter() {
		this.changed = false
		this.travel(bestFrame(this.format, this.layout), .88)
	}
	destination(id: Piece) {
		return position(this.model.parts[id], this.layout.floor[id], raised(this.layout))
	}
	highlight(id: Piece, strong: boolean, install = false) {
		const part = this.model.parts[id]
		this.clearHint()
		const originals = new Map<T.Mesh, T.MeshStandardMaterial>()
		const lights = new Map<T.MeshStandardMaterial, T.MeshStandardMaterial>()
		part.root.traverse(node => {
			if (!(node instanceof T.Mesh) || !(node.material instanceof T.MeshStandardMaterial)) return
			const m = node.material
			let warm = lights.get(m)
			if (!warm) {
				warm = m.clone()
				warm.onBeforeCompile = m.onBeforeCompile
				warm.customProgramCacheKey = m.customProgramCacheKey
				warm.emissive.set('#ff7022')
				warm.emissiveIntensity = 0
				lights.set(m, warm)
			}
			originals.set(node, m)
			node.material = warm
		})
		this.pulse = { part, time: 0, strength: strong ? (part.nuts ? 5.6 : .7) : .072, reset: () => {
			for (const [mesh, original] of originals) mesh.material = original
			for (const m of lights.values()) m.dispose()
		} }
		if (strong) {
			const { width, height } = this.format
			const x = Math.min(152, width / 2)
			const focus = part.root.position.clone().project(this.camera)
			this.options.notify({ id, install,
				x: T.MathUtils.clamp((1 + focus.x) * width / 2, x, width - x),
				y: T.MathUtils.clamp((1 - focus.y) * height / 2 - (part.nuts ? Math.min(122, .58 * height / this.view.span + 14) : 54), height < 510 ? 96 : 155, height - 92),
			})
			this.sound.hold()
		}
		this.repaint(false)
	}
	clearHint() {
		if (!this.pulse) return
		this.pulse.reset()
		this.pulse = undefined
		this.options.notify(null)
		this.repaint(false)
	}
	private support() {
		const { body, pads, motor } = this.model
		body.position.y = this.lift
		pads.visible = this.lift > 0
		pads.scale.y = 1 + this.lift / .16
		motor.visible = Boolean(this.layout.floor.hood || this.flying.has('hood') || this.held === 'hood' ||
			this.layout.floor.front || this.flying.has('front') || this.held === 'front')
	}
	private commit(layout: Layout) {
		this.lastDrop = false
		this.layout = layout
		this.options.save(layout)
		this.repaint()
	}
	arrange() {
		this.wrench = undefined
		this.changed = false
		this.held = undefined
		this.clearHint()
		this.closing = 0
		this.commit(arranged())
		for (const id of pieces) {
			const part = this.model.parts[id]
			const delay = id === 'back' || id === 'driver' ? .4 : kind(id) === 'seat' ? .21
				: kind(id) === 'wheel' || id === 'hood' ? .15 : 0
			this.flying.set(id, flight(part, this.destination(id), 'display', delay))
		}
		this.travel(bestFrame(this.format, this.layout), 1.53, 'photo')
	}
	restore() {
		this.wrench = undefined
		this.changed = false
		this.held = undefined
		this.clearHint()
		this.commit(initial())
		this.closing = 2.75
		for (const [i, id] of collect.entries()) {
			const part = this.model.parts[id]
			const to = position(part, undefined, this.lift)
			this.flying.set(id, flight(part, to, 'collect', .112 * i))
		}
		this.travel(bestFrame(this.format, this.layout), 2.65, 'photo')
	}
	resist(id: Piece) {
		this.wrench = undefined
		const nuts = !this.layout.floor[id] && kind(id) === 'wheel' && blocker(this.layout.floor, id)
		if (nuts) this.flying.set(nuts, flight(this.model.parts[nuts], this.destination(nuts), 'resist'))
		this.held = undefined
		this.flying.set(id, flight(this.model.parts[id], this.destination(id), 'resist'))
		this.repaint()
	}
	hold(id: Piece, aim: Pose) {
		const part = this.model.parts[id]
		if (this.wrench?.id === id) this.wrench.aim = aim
		else if (part.nuts && !this.layout.floor[id] && this.lift !== supportHeight && !this.calm) {
			this.wrench = { id, aim, time: 0 }
		} else place(part, aim)
		this.repaint()
	}
	get busy() {
		return !!this.wrench?.drop || Array.from(this.flying.values()).some(f => f.mode === 'collect' || f.mode === 'display')
	}
	release(id: Piece, at?: Spot, roll = 0) {
		if (this.wrench && at) {
			this.wrench.drop = at
			return
		}
		const floor = { ...this.layout.floor }, part = this.model.parts[id]
		const taking = !floor[id] && !!at
		const tip = kind(id) === 'wheel' && !floor[id] && at
		if (at) floor[id] = at
		else delete floor[id]
		this.held = undefined
		this.clearHint()
		this.commit({ floor, arranged: false })
		const mode = !at ? 'fit' : tip ? 'tip' : 'set'
		this.flying.set(id, flight(part, this.destination(id), mode, 0, roll))
		if (taking && pieces.every(p => floor[p])) this.lastDrop = true
		else {
			const { yaw, pitch } = this.view
			const more = !!Object.keys(floor).length
			const goal = compose(this.format, this.layout, yaw, more ? T.MathUtils.clamp(pitch, .48, 1.21) : Math.min(pitch, .9), false)
			this.travel(goal, .81)
		}
	}
	private tickLift(dt: number) {
		this.closing = this.calm ? 0 : Math.max(0, this.closing - dt)
		const fitting = !this.calm && Array.from(this.flying).some(([id, f]) => kind(id) === 'nuts' && f.mode === 'fit')
		const goal = this.closing > 0 || this.wrench || fitting ? supportHeight : raised(this.layout)
		if (goal === this.lift) return
		const dy = this.calm ? 1 : dt * supportHeight / (goal === 0 ? .36 : liftTime)
		this.lift += T.MathUtils.clamp(goal - this.lift, -dy, dy)
		for (const id of pieces) {
			if (this.flying.has(id) || this.layout.floor[id] || id === this.held) continue
			const part = this.model.parts[id]
			part.root.position.y = part.home.y + this.lift
		}
		this.dirty = true
	}
	// Loosen while the four pads engage. Even a flick cannot lift a nut
	// clear of a stud until the wheel is supported.
	private tickWrench(dt: number) {
		const hand = this.wrench
		if (!hand) return
		const part = this.model.parts[hand.id]
		const seat = position(part, undefined, this.lift)
		if (this.lift < supportHeight) {
			place(part, seat)
			positionNuts(part.nuts!, 0, Math.PI * 2 * smooth(this.lift / supportHeight))
			// A cancelled gesture must restore even a partially turned nut.
			part.root.userData.spread = undefined
			return
		}
		hand.time += dt
		const t = this.calm ? 1 : smooth(hand.time / .102)
		place(part, blend(seat, hand.aim, t))
		this.dirty = true
		if (t === 1) {
			this.wrench = undefined
			if (hand.drop) this.release(hand.id, hand.drop)
		}
	}
	tick(dt: number) {
		if (this.moving) {
			const path = this.moving
			path.time += dt
			const phase = Math.min(1, path.time / path.duration)
			const t = this.calm ? 1 : path.mode === 'gesture' ? 1 - (1 - phase) ** 3 : smooth(phase)
			this.view = tween(path.from, path.to, t)
			if (path.mode === 'photo' && t > 0 && t < 1) {
				// A seat carried over a wheel is higher and wider in projection
				// than either resting layout. Give the arc room at its apex.
				const sweep = Math.sin(Math.PI * t)
				const turn = Math.abs(arc(path.from.yaw - path.to.yaw))
				this.view.span *= 1 + sweep * (.32 + .18 * Math.max(0, turn - .6))
				if (this.format.width >= this.format.height) this.view.cy += .036 * sweep
			}
			if (t === 1) this.moving = undefined
		}
		this.applyCamera()
		this.tickLift(dt)
		this.tickWrench(dt)
		for (const [id, f] of this.flying) {
			const part = this.model.parts[id]
			this.dirty = true
			f.elapsed = this.calm ? f.time : f.elapsed + dt
			const t = f.elapsed / f.time
			if (f.mode === 'display' && f.from.spread === 0) {
				f.from.p.y = part.home.y + this.lift
				if (t < 0) place(part, f.from)
			}
			if (t < 0) continue
			if (f.to.spread === 0) f.to.p.y = part.home.y + this.lift
			place(part, animate(part, f))
			if (f.mode === 'tip' && !f.hit && t >= .28) {
				this.sound.drop(id, .5)
				f.hit = true
			}
			const contact = f.mode === 'tip' ? .81 : f.mode === 'set' ? .6 : .94
			if (t >= contact && !f.landed) {
				f.landed = true
				if (f.mode === 'fit' || (f.mode === 'collect' && (kind(id) === 'door' || id === 'hood'))) this.sound.click(id)
				if (f.mode === 'set' || f.mode === 'tip') this.sound.drop(id)
			}
			if (t >= 1) this.flying.delete(id)
		}
		if (this.lastDrop && !this.held && !this.flying.size) this.arrange()
		this.support()
		if (this.pulse) {
			const glow = this.pulse
			glow.time += dt
			const k = this.calm ? .72 : Math.max(.04, 1 - smooth((glow.time - .43) / .77))
			glow.part.root.traverse(node => {
				if (node instanceof T.Mesh) node.material.emissiveIntensity = k * glow.strength
			})
			if (glow.time > (glow.strength < .1 ? .21 : 1.62)) this.clearHint()
		}
		if (this.flying.size || this.moving || this.pulse || this.closing || this.wrench || this.lift !== raised(this.layout)) this.repaint(false)
	}
	cancel() {
		// A second finger or pointer cancellation is not a refit. Stop the
		// lift immediately and return silently without latching a fastener.
		if (this.held) this.resist(this.held)
		this.clearHint()
	}
}
