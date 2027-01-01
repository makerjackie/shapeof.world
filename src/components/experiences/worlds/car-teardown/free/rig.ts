import * as T from 'three'
import { arrive, previousFrame } from './arrival'
import { arc, bestFrame, compose, floorPitch, frameAt, smooth, tween, type Format, type Frame } from './camera'
import { collect, finale, peel, touchdown } from './choreography'
import { arranged, blocker, bundle, carriedBy, heavy, initial, kind, pieces, putDown, type Layout, type Piece, type Spot } from './layout'
import type { FreeCar } from './model'
import { animate, blend, carried, contact, current, flight, onHinge, place, position, raised, supportHeight, type Flight, type Pose } from './motion'
import type { Session } from './session'
import { positionNuts } from './hardware'
import { workshopSounds } from './sound'

type Travel = { from: Frame; to: Frame; time: number; duration: number; crossing: number; mode: 'pan' | 'gesture' | 'photo' | 'return' }
type Wrench = { id: Piece; aim: Pose; time: number; drop?: Spot }
type Options = {
	layout: Layout
	save: Session['save']
	notify: Session['notify']
	invite?: Session['invite']
	setClosing?: Session['setClosing']
	invalidate(): void
	interact(): void
}
const liftTime = .22
const sides = ['glassL','mirrorL','glassR','mirrorR'] as const

export class Rig {
	readonly sound = workshopSounds()
	readonly flying = new Map<Piece, Flight>()
	readonly compression = new T.Vector3()
	layout: Layout
	view: Frame
	lift: number
	moving?: Travel
	calm = false
	dirty = true
	held?: Piece
	closing = 0
	arriving?: { from: Frame; start: number; exposed: boolean; phase: number }
	private pulse?: { lights: T.MeshStandardMaterial[]; time: number; strength: number; reset: () => void; keyboard: boolean }
	private hintTimes = new Map<string, number>()
	private opening?: { id: 'doorL' | 'doorR'; time: number; still?: boolean }
	private weight?: { id: Piece; target: Pose }
	private wrench?: Wrench
	private changed = false
	private lastDrop = 0
	constructor(readonly model: FreeCar, readonly camera: T.PerspectiveCamera, public format: Format, readonly options: Options) {
		this.layout = options.layout
		this.lift = raised(this.layout)
		this.view = bestFrame(format, this.layout)
		this.applyCamera()
		this.support()
		for (const id of pieces) place(model.parts[id], this.destination(id))
		if (options.invite?.current && !Object.keys(this.layout.floor).length) {
			this.opening = { id: camera.position.z >= 0 ? 'doorR' : 'doorL', time: 0 }
		}
	}
	fromBench(camera: T.PerspectiveCamera, distance: number, start: number, exposed: boolean) {
		this.arriving = { from: previousFrame(camera,distance), start, exposed, phase: 0 }
		this.approach(start)
	}
	approach(amount: number) {
		if (!this.arriving) return
		const { start, exposed, from } = this.arriving
		const t = this.calm ? 1 : T.MathUtils.clamp(1 - amount/start, 0, 1)
		this.view = tween(from, bestFrame(this.format, this.layout), 1 - (1-t)**2)
		const room = Math.sin(Math.PI * t)
		this.view.span *= 1 + .58 * room
		const rise = this.format.width / this.format.height < .93 ? .53 : 1.08
		this.view.centre.y += .65 * room + rise * Math.sin(Math.PI * smooth(t / .46))
		this.applyCamera()
		// A short landscape viewport sees further past the engine
		// on its left. Start the axles beyond that side of the frame.
		const left = from.span * from.cx * this.format.width / this.format.height
		arrive(this.model, t, start, exposed, Math.max(9.12, 3.2 * left))
		this.arriving.phase = t
		this.dirty = true
		if (t === 1) {
			this.arriving = undefined
			this.repaint()
		}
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
	travel(to: Frame, duration: number, mode: Travel['mode'] = 'pan', crossing = 0) {
		this.moving = { from: this.view, to, duration, time: 0, mode, crossing }
		this.repaint(false)
	}
	resize(format: Format) {
		const old = this.format
		this.format = format
		if (this.layout.arranged && this.layout.tall !== (format.width / format.height < .93)) {
			this.arrange()
			return
		}
		if (this.closing && this.moving) {
			this.moving.to = bestFrame(format, this.layout)
			return
		}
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
	socket(id: Piece) {
		const host = carriedBy(id)
		if (host) {
			const door = this.model.parts[host]
			return carried(door, current(door), this.model.parts[id])
		}
		return position(this.model.parts[id], undefined, this.lift)
	}
	destination(id: Piece) {
		const spot = this.layout.floor[id]
		return spot ? position(this.model.parts[id], spot, this.lift, this.layout.arranged) : this.socket(id)
	}
	need(id: Piece) {
		return blocker(this.layout.floor, id, this.camera.position.z, this.format.compact)
	}
	private dismiss() {
		const { invite } = this.options
		if (invite?.current) {
			invite.current = false
			invite.seen?.()
		}
	}
	touch() {
		this.dismiss()
		if (!this.opening) return
		const id = this.opening.id
		this.opening = undefined
		this.flying.set(id, flight(this.model.parts[id], this.socket(id), 'resist'))
		this.repaint()
	}
	private invite(dt: number) {
		const cue = this.opening
		if (!cue || this.calm && cue.still) return
		cue.time = this.calm ? 1.39 : cue.time + dt
		cue.still = this.calm
		if (this.calm || cue.time > .24) this.dismiss()
		const openness = this.calm ? 1 : smooth((cue.time - .17) / .64) * (1 - smooth((cue.time - 1.39) / 1.14))
		const door = this.model.parts[cue.id]
		place(door, onHinge(door, this.socket(cue.id), openness * Math.PI / 30))
		this.dirty = true
		if (cue.time >= 2.53) this.opening = undefined
	}
	highlight(id: Piece, strong: boolean, install = false, keyboard = false) {
		const part = this.model.parts[id]
		this.clearHint()
		const originals = new Map<T.Mesh, T.MeshStandardMaterial>()
		const lights = new Map<T.MeshStandardMaterial, T.MeshStandardMaterial>()
		part.root.traverse(node => {
			if (!(node instanceof T.Mesh) || !(node.material instanceof T.MeshStandardMaterial)) return
			// The CAD carries many individual screw heads. Keep them in
			// the batch when highlighting the parent casting.
			if (id === 'engine' && (node.geometry.index?.count ?? node.geometry.attributes.position.count) < 3300) return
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
		this.pulse = {
			lights: [...lights.values()], keyboard, time: 0, strength: strong ? (part.nuts ? 5.6 : .7) : .072,
			reset: () => {
				for (const [mesh, original] of originals) mesh.material = original
				for (const m of lights.values()) m.dispose()
			},
		}
		if (strong) {
			const name = kind(id)
			const specific = name === 'bumper' || id === 'screen' || id === 'backlight' || id === 'driver' || id === 'back'
			const words = (install ? '+' : '-') + (specific ? id : name)
			const time = performance.now()
			if (!keyboard && time - (this.hintTimes.get(words) ?? -Infinity) < 2400) {
				this.repaint(false)
				return
			}
			if (!keyboard) this.hintTimes.set(words, time)
			const { width, height } = this.format
			const x = Math.min(152, width / 2)
			const focus = part.root.position.clone().project(this.camera)
			this.options.notify({ id, install, keyboard,
				x: T.MathUtils.clamp((1 + focus.x) * width / 2, x, width - x),
				y: T.MathUtils.clamp((1 - focus.y) * height / 2 - (part.nuts ? Math.min(122, .58 * height / this.view.span + 14) : 54), height < 510 ? 96 : 155, height - 92),
			})
			if (!keyboard) this.sound.hold()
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
		body.position.set(0,this.lift,0)
		pads.visible = this.lift > 0
		pads.scale.y = 1 + this.lift / .16
		motor.visible = (['hood', 'front', 'engine', 'flankL', 'flankR'] as const).some(id =>
			this.layout.floor[id] || this.flying.has(id) || this.held === id)
	}
	private commit(layout: Layout) {
		this.lastDrop = 0
		this.layout = layout
		this.options.save(layout)
		this.repaint()
	}
	private reset() {
		if (this.arriving) this.approach(0)
		this.wrench = this.weight = this.held = undefined
		this.touch()
		this.changed = false
		this.clearHint()
		this.flying.clear()
	}
	arrange() {
		this.reset()
		this.commit(arranged(this.format.width / this.format.height < .93))
		for (const id of pieces) {
			const part = this.model.parts[id]
			this.flying.set(id, flight(part, this.destination(id), 'display', peel(id)))
		}
		this.travel(bestFrame(this.format, this.layout), 1.56, 'photo')
	}
	restore() {
		this.reset()
		const floor = this.layout
		this.commit(initial())
		if (this.calm) return this.skip()
		this.closing = finale
		this.options.setClosing?.(true)
		for (const { id, delay } of collect) {
			this.flying.set(id, flight(this.model.parts[id], this.socket(id), 'collect', delay))
		}
		const to = bestFrame(this.format, this.layout)
		// A visitor may turn the photograph around. Measure the extra
		// room needed when its long side passes across the short screen.
		const turn = Math.abs(arc(this.view.yaw - to.yaw))
		const mid = tween(this.view, to, .4)
		const across = compose(this.format, floor, mid.yaw, mid.pitch)
		const crossing = Math.max(0, across.span - this.view.span) * smooth((turn - .67) / .8)
		this.travel(to, touchdown + .19, 'return', crossing)
	}
	skip() {
		this.reset()
		this.closing = this.lift = 0
		this.compression.z = 0
		this.moving = undefined
		this.view = bestFrame(this.format, this.layout)
		this.applyCamera()
		for (const id of pieces) place(this.model.parts[id], this.destination(id))
		this.support()
		this.options.setClosing?.(false)
		this.repaint()
	}
	resist(id: Piece) {
		this.wrench = this.weight = undefined
		const nuts = !this.layout.floor[id] && kind(id) === 'wheel' && this.need(id)
		if (nuts) this.flying.set(nuts, flight(this.model.parts[nuts], this.destination(nuts), 'resist'))
		this.held = undefined
		for (const p of bundle(this.layout.floor, id, this.format.compact && !this.layout.floor[id])) {
			this.flying.set(p, flight(this.model.parts[p], this.destination(p), 'resist'))
		}
		this.repaint()
	}
	hold(id: Piece, aim: Pose) {
		const part = this.model.parts[id]
		if (this.wrench?.id === id) this.wrench.aim = aim
		else if (part.nuts && !this.layout.floor[id] && this.lift !== supportHeight && !this.calm) {
			this.wrench = { id, aim, time: 0 }
		} else if (heavy(id) && !this.calm) {
			this.weight = { id, target: aim }
		} else {
			place(part, aim)
			if (this.format.compact && !this.layout.floor[id]) {
				for (const p of bundle(this.layout.floor, id, true)) {
					if (p !== id) place(this.model.parts[p], carried(part, aim, this.model.parts[p]))
				}
			}
		}
		this.repaint()
	}
	get busy() {
		return !!this.arriving || !!this.closing || !!this.wrench?.drop || Array.from(this.flying.values()).some(f => f.mode === 'display')
	}
	release(id: Piece, at?: Spot, roll = 0) {
		if (this.wrench && at) {
			this.wrench.drop = at
			return
		}
		const before = this.layout.floor
		const taking = !before[id] && !!at
		const group = bundle(before, id, this.format.compact && (taking || !at))
		const floor = putDown(before, id, group, at, !!this.format.compact)
		this.held = this.weight = undefined
		this.clearHint()
		this.commit({ floor, arranged: false })
		for (const p of pieces) {
			if (!group.includes(p) && before[p] === floor[p]) continue
			const part = this.model.parts[p]
			const mode = !group.includes(p) ? 'slide' : !at ? 'fit' : taking && kind(p) === 'wheel' ? 'tip' : 'set'
			this.flying.set(p, flight(part, this.destination(p), mode, 0, roll))
		}
		const count = Object.keys(floor).length
		const { yaw, pitch } = this.view
		this.travel(compose(this.format, this.layout, yaw, floorPitch(count, pitch), false), .81)
		if (taking && count === pieces.length) this.lastDrop = .55
	}
	private tickLift(dt: number) {
		const fitting = !this.calm && Array.from(this.flying).some(([id, f]) => kind(id) === 'nuts' && f.mode === 'fit')
		const old = this.lift
		if (this.closing) {
			this.closing = this.calm ? 0 : Math.max(0, this.closing - dt)
			const phase = finale - touchdown - this.closing
			const settle = smooth((phase - .32) / .25)
			this.lift = supportHeight * (1 - smooth(phase / .32)) - .012 * Math.sin(2 * Math.PI * settle) * (1 - settle)
			if (!this.closing) {
				this.lift = 0
				this.options.setClosing?.(false)
			}
		} else {
			const goal = this.wrench || fitting ? supportHeight : raised(this.layout)
			const dy = this.calm ? 1 : dt * supportHeight / (goal === 0 ? .36 : liftTime)
			this.lift += T.MathUtils.clamp(goal - this.lift, -dy, dy)
		}
		if (old === this.lift) return
		for (const id of pieces) {
			if (this.flying.has(id) || this.layout.floor[id] || id === this.held) continue
			const part = this.model.parts[id]
			const atGround = kind(id) === 'wheel' || kind(id) === 'nuts'
			part.root.position.y = part.home.y + (atGround ? Math.max(0, this.lift) : this.lift)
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
			const phase = path.mode === 'return'
				? T.MathUtils.clamp((path.time - 1.64) / (path.duration - 1.64), 0, 1)
				: Math.min(1, path.time / path.duration)
			const t = this.calm ? 1 : path.mode === 'gesture' ? 1 - (1 - phase) ** 3 : smooth(phase)
			this.view = tween(path.from, path.to, t)
			if (path.mode === 'return' && t < 1) {
				// In portrait the last studs and the open doors lie across
				// the short axis. Keep the dolly back until they lift away,
				// then follow the two doors through the last metre together.
				const { width, height, clean } = this.format
				const extra = width / height < .93 ? .42 : clean ? .19 : 0
				const wait = smooth((path.time - 2.15) / 3.1) * (1 - smooth((path.time - 5.6) / (path.duration - 5.6)))
				this.view.span *= (1 + .21 * Math.sin(Math.PI * t)) * (1 + extra * wait)
				this.view.span += path.crossing * smooth((path.time - 1.35) / 2.21) * (1 - smooth((path.time - 3.52) / 1.81))
			}
			if (path.mode === 'photo' && t > 0 && t < 1) {
				// A seat carried over a wheel is higher and wider in projection
				// than either resting layout. Give the arc room at its apex.
				const sweep = Math.sin(Math.PI * t)
				const turn = Math.abs(arc(path.from.yaw - path.to.yaw))
				const tight = this.format.clean || this.format.width / this.format.height < .93
				const clearance = tight ? .48 + .51 * smooth((turn - .6) / 1.25) : .32
				this.view.span *= 1 + sweep * (clearance + .18 * Math.max(0, turn - .6))
				if (this.format.width >= this.format.height) this.view.cy += .036 * sweep
			}
			if (t === 1) this.moving = undefined
		}
		this.applyCamera()
		this.tickLift(dt)
		this.tickWrench(dt)
		this.invite(dt)
		if (this.weight) {
			const { target, id } = this.weight, part = this.model.parts[id]
			const t = this.calm ? 1 : 1 - Math.exp(-dt / .083)
			const close = target.p.distanceToSquared(part.root.position) < .000002
			place(part, close ? target : blend(current(part), target, t))
			this.dirty = true
			if (close || t === 1) this.weight = undefined
		}
		this.compression.z = this.calm ? 0 : Math.max(0, this.compression.z - dt / .27)
		for (const [id, f] of this.flying) {
			const part = this.model.parts[id]
			f.elapsed = this.calm ? f.time : f.elapsed + dt
			const t = f.elapsed / f.time
			if (f.mode === 'display' && f.from.spread === 0) {
				f.from.p.y = part.home.y + this.lift
				if (t < 0) place(part, f.from)
			}
			if (t < 0) continue
			this.dirty = true
			if (f.mode === 'fit' || f.mode === 'collect' || f.mode === 'resist' && !this.layout.floor[id]) f.to = this.socket(id)
			place(part, animate(part, f))
			if (f.mode === 'tip' && !f.hit && t >= .28) {
				this.sound.drop(id, .5)
				f.hit = true
			}
			const strike = f.mode === 'tip' ? .81 : f.mode === 'set' ? contact(id) : .96
			if (t >= strike && !f.landed) {
				f.landed = true
				if (f.mode === 'fit' || f.mode === 'collect' && (kind(id) === 'door' || id === 'hood' || kind(id) === 'wheel')) this.sound.click(id)
				if (f.mode === 'set' || f.mode === 'tip' || f.mode === 'collect' && heavy(id)) {
					this.sound.drop(id)
					if (heavy(id) && !this.calm) this.compression.set(f.to.p.x, f.to.p.z, 1)
				}
			}
			if (t >= 1) this.flying.delete(id)
		}
		for (const id of sides) {
			if (!this.layout.floor[id] && id !== this.held && !this.flying.has(id)) place(this.model.parts[id], this.socket(id))
		}
		if (this.lastDrop && !this.held && !this.flying.size) {
			this.lastDrop = Math.max(0, this.lastDrop - dt)
			if (this.calm || !this.lastDrop) this.arrange()
		}
		this.support()
		if (this.pulse) {
			const glow = this.pulse
			glow.time += dt
			const k = glow.keyboard ? .55 : this.calm ? .72 : Math.max(.04, 1 - smooth((glow.time - .43) / .77))
			for (const material of glow.lights) material.emissiveIntensity = k * glow.strength
			if (!glow.keyboard && glow.time > (glow.strength < .1 ? .21 : 1.62)) this.clearHint()
		}
		if (this.flying.size || this.moving || this.pulse && !this.pulse.keyboard || this.closing || this.weight ||
			this.compression.z || this.lastDrop || this.opening && !this.calm || this.wrench || this.lift !== raised(this.layout)) this.repaint(false)
	}
	cancel() {
		if (this.held) this.resist(this.held)
		this.clearHint()
	}
}
