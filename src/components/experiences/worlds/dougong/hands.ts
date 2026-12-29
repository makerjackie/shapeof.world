import { observeWorldReducedMotion, worldPrefersReducedMotion } from '~/lib/world-motion'
import { isWorldPaused, subscribeWorldPlayback } from '~/lib/world-playback'
import {
	joint,
	landing,
	loose,
	pickup,
	pickupLimit,
	clearAfter,
	returnTime,
	placeOf,
	ready,
	wrongWay,
	type Carry,
	type Place,
	type Point,
} from './assembly'
import { clamp, dragPull, ease } from './model'
import {
	detailAt,
	done,
	fitView,
	kit,
	kitLayer,
	startPose,
	towerArc,
	Sway,
	traceDepth,
	depthTrace,
	travelToSeat,
	type Chapter,
	type Pose,
} from './story'
import { Workshop, type Change } from './Workshop'
import { WoodSound } from './sound'

type Flight = {
	index: number
	from: Place
	to: Place
	start: number
	duration: number
	goal: 'seat' | 'lean' | 'return'
	demo: boolean
}
type Motion = { from: Pose; to: Partial<Pose>; start: number; duration: number; keys: (keyof Omit<Pose, 'chapter'>)[] }
type Hold = {
	aim?: Place
	amount?: number
	waiting?: number
	index: number
	point: Point
	from: Place
	near: boolean
	turned: boolean
	moved: boolean
	touch: boolean
}
type Gesture = 'pan' | 'turn' | 'lift' | 'press' | 'reach' | 'shake' | 'tower'
const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y)
const middle = (a: Point, b: Point) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 })

export class Hands {
	private view: Workshop
	private size: ResizeObserver
	private title?: HTMLElement
	private listeners = new AbortController()
	private points = new Map<number, Point>()
	private raf = 0
	private ready = false
	private time = 0
	private lastInput = 0
	private last = 0
	private motion?: Motion
	private change?: Change
	private began = 0
	private demo?: number
	private tracing = false
	private flight?: Flight
	private puttingBack?: Flight
	private returning?: Carry
	private hold?: Hold
	private hand?: Carry
	private selected = -1
	private sway = new Sway()
	private orbitStart = 0
	private gesture: Gesture | null = null
	private closed = false
	private published = ''
	private paused = false
	private stopPlayback: () => void
	private stopMotion: () => void
	sound = new WoodSound()
	constructor(
		private canvas: HTMLCanvasElement,
		private pose: Pose,
		private update: (p: Pose, shown: boolean) => void,
		private publishLink: (p: Pose) => void,
		failed: () => void,
	) {
		this.view = new Workshop(canvas, this.wake, failed)
		this.sway = new Sway(pose.slip)
		const tools = canvas.parentElement?.querySelector<HTMLElement>('.wk-tools')
		this.size = new ResizeObserver(() => {
			const title = this.title
			this.view.resize(
				canvas.clientWidth,
				canvas.clientHeight,
				title?.offsetHeight ? title.offsetTop + title.offsetHeight : 0,
				tools?.offsetTop ?? 0,
			)
			this.wake()
		})
		for (const el of [canvas, tools]) if (el) this.size.observe(el)
		this.watchTitle()
		const { signal } = this.listeners
		canvas.addEventListener('pointerdown', this.down, { signal })
		canvas.addEventListener('pointermove', this.drag, { signal })
		for (const type of ['pointerup', 'pointercancel', 'lostpointercapture'] as const)
			canvas.addEventListener(type, this.up, { signal })
		canvas.addEventListener('wheel', this.wheel, { passive: false, signal })
		canvas.addEventListener('contextmenu', (e) => e.preventDefault(), { signal })
		// The shell also handles ArrowDown to leave a world. Claim it for
		// the timber before the shell's bubbling handler sees the event.
		window.addEventListener('keydown', this.key, { signal, capture: true })
		window.addEventListener('keyup', this.stopTurning, { signal })
		document.addEventListener('visibilitychange', this.visibility, { signal })
		this.stopPlayback = subscribeWorldPlayback({ onPause: this.visibility, onResume: this.visibility })
		this.stopMotion = observeWorldReducedMotion(this.wake)
		this.sound.enter(pose.chapter)
		this.view
			.load(pose.chapter)
			.then(() => {
				if (this.closed) return
				this.ready = true
				this.visibility()
			})
			.catch(() => {
				if (!this.closed) failed()
			})
	}
	watchTitle() {
		if (this.title) this.size.unobserve(this.title)
		this.title = this.canvas.parentElement?.querySelector<HTMLElement>('.wk-title') ?? undefined
		if (this.title) this.size.observe(this.title)
	}
	private visibility = () => {
		this.paused = isWorldPaused() || document.hidden
		this.sound.pause(this.paused)
		if (this.paused) {
			cancelAnimationFrame(this.raf)
			this.raf = 0
			this.release()
		} else this.wake()
	}
	private wake = () => {
		this.lastInput = this.time
		if (this.raf || !this.ready || this.closed || this.paused) return
		this.last = performance.now()
		this.raf = requestAnimationFrame(this.draw)
	}
	private publish(force = false) {
		const p = this.pose
		const shown = done(p) || !!this.flight?.demo || this.demo !== undefined
		const key = [p.chapter, p.built, p.lean, detailAt(p.pull), p.action >= 0.99, shown].join(',')
		if (force || key !== this.published) {
			this.published = key
			this.update({ ...p }, shown)
		}
	}
	private draw = (now: number) => {
		this.raf = 0
		if (this.pose.chapter === 'tower' && !this.view.canPullBack()) return
		const calm = worldPrefersReducedMotion()
		const dt = clamp((now - this.last) / 1000, 0, 0.096)
		this.time += dt
		const p = this.pose
		if (this.change) {
			this.change.progress = calm ? 1 : ease((this.time - this.began) / 1.08)
			if (this.change.progress === 1) this.change = undefined
		}
		if (this.motion) {
			const { from, to, keys, start, duration } = this.motion
			const t = calm ? 1 : ease((this.time - start) / duration)
			const load = p.action
			for (const key of keys) p[key] = t === 1 ? to[key]! : from[key] + (to[key]! - from[key]) * t
			if (p.chapter === 'press') this.underLoad(load, p.action)
			if (t === 1) {
				if (p.chapter === 'fit' && p.finish === 1) p.action = 1
				this.motion = undefined
			}
		}
		if (this.tracing) {
			p.trace = calm ? 1 : Math.min(1, p.trace + dt / 3)
			if (p.trace === 1) this.tracing = false
		}
		if (this.demo !== undefined) {
			const t = calm ? 10 : this.time - this.demo
			if (p.chapter === 'open') {
				p.pull = 0.56 * ease(t / 1.36) + 0.203 * ease((t - 1.91) / 0.69) + 0.237 * ease((t - 3.22) / 1.04)
				if (t >= 4.26) {
					p.pull = 1
					this.demo = undefined
				}
			}
			if (p.chapter === 'shake') {
				// Hold the close-up through a full reversal, then let the ink
				// settle. The near end of the through beam points screen left.
				const x = Math.sin(t * 7.68) * ease(t / 0.52) * ease((3.38 - t) / 0.52) * 294
				this.sway.move(p.base - x)
				p.base = x
				p.action = Math.max(p.action, ease((t - 0.46) / 1.24))
				if (t >= 3.38) this.demo = undefined
			}
		}
		if (this.flight) {
			const { index, from, to, start, duration, goal, demo } = this.flight
			const t = calm ? 1 : clamp((this.time - start) / duration)
			this.hand = { index, place: landing(from, to, t, goal === 'seat', goal === 'return') }
			if (goal === 'seat' && index < kit.length - 1) p.action = fitView(index + ease(t))
			if (t === 1) {
				this.flight = undefined
				this.hand = undefined
				this.selected = -1
				if (goal === 'seat') {
					p.built = index + 1
					if (p.built === 3) this.view.pinStart = calm ? -1 : this.time
					this.sound.hit(p.built === kit.length ? 'last' : kitLayer[index])
					if (p.built === kit.length) {
						if (calm) p.finish = p.action = 1
						else this.glide({ finish: 1, x: 0, y: 0, zoom: 1 }, 1.55)
					} else if (demo) this.tryNext(true)
				} else if (goal === 'lean') {
					p.lean = index
					this.sound.hit(kitLayer[index], 0.24)
					if (index === kit.length - 1 && p.built === index)
						this.glide({ action: fitView(p.built, p.lean) }, 0.88)
				} else if (p.action > 1) this.glide({ action: 1 }, 0.84)
			}
		}
		if (this.puttingBack) {
			const { index, from, to, start, duration } = this.puttingBack
			const t = calm ? 1 : clamp((this.time - start) / duration)
			this.returning = t < 1 ? { index, place: landing(from, to, t, false, true) } : undefined
			if (t === 1) this.puttingBack = undefined
		}
		let moving = this.followPick()
		if (p.chapter === 'shake') {
			if (!this.points.size && this.demo === undefined) {
				p.base *= calm ? 0 : Math.exp(-dt * 11)
				if (Math.abs(p.base) < 0.23) p.base = 0
			}
			if (calm && this.demo === undefined && !this.points.size) this.sway = new Sway(this.sway.set)
			moving = this.sway.tick(dt) || (!this.points.size && !!p.base)
			p.slip = this.sway.offset
		}
		this.view.draw(p, calm ? 4.6 : this.time, this.change, this.hand, this.selected, this.returning)
		this.canvas.toggleAttribute('data-ready', true)
		const live =
			this.tracing ||
			this.motion ||
			this.change ||
			this.flight ||
			this.puttingBack ||
			moving ||
			this.demo !== undefined
		if (live) this.lastInput = this.time
		// Allow a short tail for the shower and swifts. A resting chapter
		// holds its last frame until input, resize or visibility changes.
		const outdoors = p.chapter === 'reach' || p.chapter === 'tower'
		this.publish(!live && !this.points.size && this.dirty)
		if (this.dirty || live || this.points.size) this.publishLink(p)
		this.dirty = !!live || !!this.points.size
		if (
			!this.raf &&
			// The shell samples twice after its poster has painted. Give it a
			// short run of identical frames even with reduced motion: WebGL
			// can discard the back buffer as soon as a frame is composited.
			(live ||
				this.time < 0.19 ||
				(!calm &&
					(this.time < 4.6 ||
						this.time - this.view.pinStart < 0.26 ||
						(outdoors && this.time - this.lastInput < 10))))
		) {
			this.last = now
			this.raf = requestAnimationFrame(this.draw)
		}
	}
	private dirty = true
	private glide(to: Motion['to'], duration = 1.02, delay = 0) {
		this.motion = {
			from: { ...this.pose },
			to,
			start: this.time + delay,
			duration,
			keys: Object.keys(to) as Motion['keys'],
		}
		this.wake()
	}
	private release() {
		if (this.hold?.turned) this.pose.lean = this.hold.index
		this.points.clear()
		this.keyTurn = false
		this.hand = undefined
		this.hold = undefined
		this.gesture = null
		this.canvas.removeAttribute('data-held')
	}
	enter(chapter: Chapter, restart = false) {
		const old = this.pose
		this.release()
		this.tracing = false
		this.motion = this.demo = this.flight = this.returning = this.puttingBack = undefined
		this.selected = -1
		this.sway = new Sway()
		this.view.pinStart = -1
		this.change = { from: { ...old }, progress: 0 }
		this.began = this.time
		const p = (this.pose = startPose(chapter))
		if (chapter === 'open' && old.chapter === 'turn' && !restart) p.yaw = old.yaw
		if (chapter === 'tower' && !worldPrefersReducedMotion()) {
			p.action = 0
			this.glide({ action: 1 }, 4.24, 0.86)
		}
		this.sound.enter(chapter)
		this.sound.wake()
		this.publish(true)
		this.wake()
	}
	reset() {
		this.enter(this.pose.chapter, true)
	}
	show() {
		this.sound.wake()
		const p = this.pose,
			calm = worldPrefersReducedMotion()
		switch (p.chapter) {
			case 'open':
				if (calm) p.pull = 1
				else if (p.pull > 0.01) this.glide({ pull: 1 }, 1.5)
				else this.demo = this.time
				break
			case 'fit':
				if (calm) {
					p.built = kit.length
					p.finish = p.action = 1
					p.lean = -1
					this.hand = this.flight = this.returning = this.puttingBack = undefined
				} else this.tryNext(true)
				break
			case 'press':
				this.glide({ action: 1 }, p.trace < 0 ? 1.38 : Math.max(0.42, (1 - p.trace) * 3))
				break
			case 'reach':
				this.glide({ action: 1 }, 1.38)
				break
			case 'shake':
				if (calm) {
					p.action = 1
					this.sway = new Sway(-9.4)
				} else this.demo = this.time
				break
		}
		this.wake()
	}
	// Taking hold during the automatic demonstration hands control to
	// the pointer at the very same pose, including halfway through a lift.
	private grab() {
		this.demo = undefined
		if (this.motion?.to.finish === undefined) this.motion = undefined
		this.sound.wake()
		this.dirty = true
	}
	private point(e: MouseEvent) {
		const rect = this.canvas.getBoundingClientRect()
		return { x: e.clientX - rect.left, y: e.clientY - rect.top }
	}
	private down = (e: PointerEvent) => {
		if (this.points.size >= 2 || this.paused) return
		this.grab()
		this.canvas.setPointerCapture(e.pointerId)
		const point = this.point(e)
		this.points.set(e.pointerId, point)
		this.canvas.toggleAttribute('data-held', true)
		this.gesture = e.shiftKey || e.button === 2 ? 'pan' : null
		const p = this.pose,
			{ table, screen } = this.view
		if (p.chapter === 'tower') this.orbitStart = p.yaw
		if (this.points.size === 2) {
			if (this.hold?.turned) p.lean = this.hold.index
			this.hold = this.hand = undefined
			this.gesture = 'pan'
		} else if (p.chapter === 'fit' && p.built < kit.length && !this.gesture && table) {
			const touch = e.pointerType !== 'mouse'
			const index = table.hit(point, screen, p, touch)
			if (index >= 0) {
				if (this.flight?.demo) this.flight.demo = false
				if (this.flight) return
				this.clearSocket(index)
				const returning = this.returning?.index === index
				const from = placeOf(table.part(index), p, screen, this.returning)
				if (returning) this.returning = this.puttingBack = undefined
				this.selected = index
				this.hold = {
					index,
					point,
					from,
					near: false,
					turned: p.lean === index && index === p.built,
					moved: false,
					waiting: worldPrefersReducedMotion() ? undefined : this.puttingBack?.start,
					touch,
				}
			} else if (p.zoom > 1) this.gesture = 'pan'
		}
		this.wake()
	}

	private up = (e: PointerEvent) => {
		if (!this.points.delete(e.pointerId)) return
		const hold = this.hold,
			p = this.pose
		if (hold) {
			const { index, turned, near, moved, from } = hold
			const returning = e.type !== 'pointerup' || (moved ? !near : p.lean === index && index !== p.built)
			this.drop(index, this.hand?.place ?? from, turned, returning, false)
			this.hold = undefined
		}
		if (
			p.chapter === 'tower' &&
			e.type === 'pointerup' &&
			this.gesture === 'turn' &&
			Math.abs(p.yaw - this.orbitStart) > 0.063
		)
			this.sound.hit('clapper')
		if (p.chapter === 'shake' && this.gesture === 'shake') this.inspect()
		if (p.chapter === 'reach' && this.gesture === 'reach') this.glide({ action: Math.round(p.action) }, 0.31)
		this.gesture = this.points.size ? 'pan' : null
		this.canvas.toggleAttribute('data-held', this.points.size > 0)
		this.publish(true)
		this.wake()
	}
	// If a different timber is resting on the lip, lift it away and
	// return it to its own spot on the bench alongside the next move.
	private clearSocket(except: number) {
		const p = this.pose,
			{ table, screen } = this.view
		if (!table || p.lean < 0 || p.lean === except) return
		const index = p.lean,
			part = table.part(index)
		const from = placeOf(part, p, screen)
		this.puttingBack = {
			index,
			from,
			to: loose(part, index, screen, p.yaw),
			start: this.time,
			duration: returnTime,
			goal: 'return',
			demo: false,
		}
		this.returning = { index, place: from }
		p.lean = -1
	}
	private drop(index: number, from: Place, turned: boolean, returning: boolean, demo: boolean) {
		const { table, screen } = this.view,
			p = this.pose
		if (!table) return
		this.clearSocket(index)
		p.lean = -1
		const part = table.part(index)
		const good = !wrongWay(index, p, turned)
		const to = returning ? loose(part, index, screen, p.yaw) : good ? joint(part) : ready(part, p.built, true)
		const start = this.puttingBack ? Math.max(this.time, this.puttingBack.start + clearAfter) : this.time
		this.flight = {
			index,
			from,
			to,
			start,
			duration: demo
				? 0.51
				: returning
					? 0.384
					: this.hand?.index === index && start === this.time
						? 0.303
						: 0.627,
			goal: returning ? 'return' : good ? 'seat' : 'lean',
			demo,
		}
		this.wake()
	}
	private tryNext(demo: boolean) {
		const { table, screen } = this.view,
			p = this.pose
		if (!table || this.flight || p.built >= kit.length) return
		const i = demo ? p.built : this.selected >= p.built ? this.selected : p.built
		const from = placeOf(table.part(i), p, screen, this.returning)
		if (this.returning?.index === i) this.returning = this.puttingBack = undefined
		this.drop(i, from, demo || p.lean === i, p.lean === i && i !== p.built, demo)
	}
	private followPick() {
		const hold = this.hold
		if (!hold?.aim) return false
		const limit = hold.waiting === undefined ? 1 : pickupLimit(this.time - hold.waiting)
		const amount = hold.amount ?? 1
		this.hand = { index: hold.index, place: pickup(hold.from, hold.aim, Math.min(limit, amount)) }
		return limit < amount
	}
	private drag = (e: PointerEvent) => {
		const a = this.points.get(e.pointerId)
		if (!a) return
		const b = this.point(e)
		const other = [...this.points.values()].find((v) => v !== a)
		const dx = b.x - a.x,
			dy = b.y - a.y
		const { screen: s, table } = this.view,
			p = this.pose
		if (other) this.zoom(distance(b, other) / Math.max(1, distance(a, other)), middle(a, other), middle(b, other))
		else if (this.hold && table) {
			const hold = this.hold
			const travelled = distance(hold.point, b)
			if (travelled < 4 && !hold.moved) return
			hold.moved = true
			p.lean = -1
			const { place, near } = table.drag(hold.index, p, s, b, hold.touch, hold.turned)
			hold.near = near
			hold.aim = place
			hold.amount = clamp(travelled / 19)
			this.followPick()
		} else {
			if (!this.gesture) {
				if (Math.hypot(dx, dy) < 1.5) return
				const vertical = Math.abs(dy) >= Math.abs(dx)
				switch (p.chapter) {
					case 'open':
						this.gesture = vertical ? 'lift' : 'turn'
						break
					case 'fit':
						this.gesture = p.finish === 1 ? 'turn' : 'pan'
						break
					case 'press':
						this.gesture = vertical ? 'press' : 'turn'
						break
					case 'reach':
						this.gesture = 'reach'
						break
					case 'shake':
						this.gesture = 'shake'
						break
					case 'tower':
						this.gesture = vertical ? 'tower' : 'turn'
						break
					default:
						this.gesture = 'turn'
				}
			}
			const unit = Math.PI / Math.min(s.w * 0.86, s.h * 0.8)
			switch (this.gesture) {
				case 'pan':
					this.zoom(1, a, b)
					break
				case 'turn':
					if (p.chapter === 'tower') p.yaw = towerArc(p.yaw + (dx * Math.PI) / (s.w * 0.69))
					else p.yaw += dx * unit
					if (p.chapter === 'turn') p.tilt = clamp(p.tilt + dy * unit * 0.75, 0.046, 1.08)
					break
				case 'lift': {
					const before = p.pull
					p.pull = dragPull(before, dy, s.h)
					if (p.pull < before) this.sound.seat(before, p.pull)
					break
				}
				case 'press':
					this.push(dy / (s.height * 0.41))
					break
				case 'reach':
					p.action = clamp(p.action + dx / (s.width * 0.33))
					break
				case 'tower':
					p.action = clamp(p.action + dy / (s.height * 0.67))
					break
				case 'shake':
					this.slide((((dx * s.h) / Math.min(s.w, s.h)) * 4.9) / p.zoom)
			}
		}
		this.points.set(e.pointerId, b)
		this.wake()
	}
	private slide(dx: number) {
		const p = this.pose
		const x = clamp(p.base + dx, -347, 347)
		this.sway.move(p.base - x)
		p.base = x
	}
	private inspect() {
		if (this.pose.action < 1) this.glide({ action: 1, x: 0, y: 0, zoom: 1 }, 1.12, 0.43)
	}
	private underLoad(before: number, after: number) {
		const p = this.pose
		const end = p.trace < 0 ? 1 : travelToSeat
		if (after > before)
			for (const t of [0.36, 0.62, 0.82, 1])
				if (before < t * end && after >= t * end) this.sound.hit(t === 1 ? 2 : 4, t === 1 ? 0.65 : 0.26)
		if (p.trace >= 0) p.trace = depthTrace(after)
		else if (after === 1) {
			p.trace = 0
			this.tracing = true
		}
	}
	private push(delta: number) {
		const p = this.pose
		// Taking over in mid-pulse must start at the very same seat.
		if (p.action === 1 && p.trace >= 0 && p.trace < 1) {
			if (delta >= 0 && this.tracing) return
			this.tracing = false
			p.action = traceDepth(p.trace)
		}
		// A fractional CSS pixel at the end of the first downward stroke
		// should not leave a closed-looking joint without a load path.
		const depth = clamp(p.action + delta)
		const next = p.trace < 0 && depth >= 0.995 ? 1 : depth
		this.underLoad(p.action, next)
		p.action = next
	}
	private zoom(factor: number, from: Point, to: Point) {
		const { pose, view } = this
		const { w, h } = view.screen
		const z = clamp(pose.zoom * factor, 1, 6)
		const scale = z / pose.zoom,
			bound = 0.59 * (z - 1)
		pose.x = clamp(pose.x + (1 - scale) * (from.x / w - view.pivot.x) + (to.x - from.x) / w, -bound, bound)
		pose.y = clamp(pose.y + (1 - scale) * (from.y / h - view.pivot.y) + (to.y - from.y) / h, -bound, bound)
		pose.zoom = z
	}
	private wheel = (e: WheelEvent) => {
		e.preventDefault()
		this.grab()
		const step = e.deltaMode ? 18 : e.ctrlKey ? 5 : 1
		this.zoom(Math.exp(-e.deltaY * step * 0.0018), this.point(e), this.point(e))
		this.wake()
	}

	private keyTurn = false
	private stopTurning = (e: KeyboardEvent) => {
		if (this.keyTurn && /^[ad]$/i.test(e.key)) {
			if (this.pose.chapter === 'tower' && !this.paused) this.sound.hit('clapper')
			this.keyTurn = false
		}
	}
	private key = (e: KeyboardEvent) => {
		if (
			!this.ready ||
			this.paused ||
			this.canvas.closest('[inert], [data-panel-open="true"]') ||
			e.altKey ||
			e.ctrlKey ||
			e.metaKey ||
			e.defaultPrevented ||
			e.isComposing ||
			document.querySelector('dialog[open]')
		)
			return
		const target = e.target
		const k = e.key.toLowerCase(),
			p = this.pose
		if (
			target instanceof Element &&
			target !== this.canvas &&
			target !== document.body &&
			target !== document.documentElement
		) {
			const step =
				target.closest('.wk-steps') &&
				(/^(?:arrowup|arrowdown|a|d|[+=-])$/.test(k) || (p.chapter === 'fit' && /^[1-5]$/.test(k)))
			if (step) this.canvas.focus({ preventScroll: true })
			else if (!target.closest('.wk') || target.closest('input,textarea,select,button,a,[role="slider"]')) return
		}
		if (
			!['+', '=', '-', 'a', 'd', 'arrowup', 'arrowdown', 'home', 'enter', 'r', 'escape'].includes(k) &&
			!/^[1-5]$/.test(k)
		)
			return
		if (p.chapter !== 'fit' && /^(?:enter|r|escape|[1-5])$/.test(k)) return
		e.preventDefault()
		this.grab()
		const forward = k === 'arrowup' || k === 'd'
		const mid = { x: this.view.screen.w * 0.5, y: this.view.screen.h * 0.5 }
		if (k === 'home') this.reset()
		else if (['=', '+', '-'].includes(k)) this.zoom(k === '-' ? 0.83 : 1.2, mid, mid)
		else if (p.chapter === 'fit' && p.built < kit.length) {
			if (k === 'escape') {
				this.selected = -1
				if (p.lean >= 0)
					this.drop(p.lean, ready(this.view.table!.part(p.lean), p.built, true), false, true, false)
			} else if (k === 'enter' || k === 'r') this.tryNext(false)
			else if (/^[1-5]$/.test(k)) this.selected = Math.max(p.built, Number(k) - 1)
			else
				this.selected =
					this.selected < p.built
						? p.built
						: p.built +
							((this.selected - p.built + (forward ? 1 : -1) + kit.length - p.built) %
								(kit.length - p.built))
		} else if (p.chapter === 'shake') {
			this.slide(forward ? 191 : -191)
			this.inspect()
		} else if (p.chapter === 'reach') this.glide({ action: forward ? 1 : 0 }, 0.68)
		else if (k === 'a' || k === 'd') {
			const yaw = p.yaw + (forward ? 0.14 : -0.14)
			if (p.chapter === 'tower') {
				this.keyTurn ||= p.yaw !== towerArc(yaw)
				p.yaw = towerArc(yaw)
			} else p.yaw = yaw
		} else if (p.chapter === 'open') {
			const a = p.pull
			p.pull = clamp(p.pull + (forward ? 0.025 : -0.025))
			if (!forward) this.sound.seat(a, p.pull)
		} else if (p.chapter === 'press') this.push(forward ? -0.125 : 0.125)
		else if (p.chapter === 'tower') p.action = clamp(p.action + (forward ? -0.08 : 0.08))
		else p.tilt = clamp(p.tilt + (forward ? 0.055 : -0.055), 0.055, 1.12)
		this.publish(true)
		this.wake()
	}
	photo() {
		if (!this.ready) return null
		this.view.draw(
			this.pose,
			worldPrefersReducedMotion() ? 4.6 : this.time,
			this.change,
			this.hand,
			this.selected,
			this.returning,
		)
		return this.view.photo()
	}
	dispose() {
		this.closed = true
		this.stopPlayback()
		this.stopMotion()
		this.listeners.abort()
		this.size.disconnect()
		cancelAnimationFrame(this.raf)
		this.sound.close()
		this.view.dispose()
	}
}
