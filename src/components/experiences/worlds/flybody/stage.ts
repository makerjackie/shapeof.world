import * as T from 'three'
import { film } from '~/components/experiences/world-kit/film'
import { haptic } from '~/lib/app-bridge'
import { isWorldPaused, subscribeWorldPlayback } from '~/lib/world-playback'
import { observeWorldReducedMotion, worldPrefersReducedMotion } from '~/lib/world-motion'
import { dispose, loadFly } from './assets'
import { brain, type Brain } from './brain'
import { circuit, type Circuit } from './circuit'
import { Buzz } from './buzz'
import { Kind } from './cuticle'
import { buildFly, headCentre, type Fly, type Pose } from './fly'
import { frameFly, type Frame } from './framing'
import { Lens } from './lens'
import { lighting } from './light'
import {
	away,
	clamp,
	ease,
	LAUNCH_SECONDS,
	mix,
	RETURN_SECONDS,
	START_MS,
	STOP_MS,
	TAKEOFF_SECONDS,
	CRUISE_HZ,
	slowdown,
	palmPosition,
	FACET_STEP,
	FLASH_AT,
	LEG_AT,
	LIFT_AT,
	SIGNAL_END,
	PUSH_MS,
	type Trial,
	type Direction,
	type View,
} from './model'
import { contactHeight, peach } from './peach'
import { Shadow } from './shadow'
import { restore, type Settings, type Sight, type Spot } from './settings'
import { Reaction } from './trial'

const vec = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z)
export type SignalPhase = 'ready' | 'path' | 'flash' | 'leg' | 'lift'
type Events = {
	ready: () => void
	fail: (e: unknown) => void
	shown: (value: boolean) => void
	settings: (s: Settings) => void
	beat: (on: boolean) => void
	trial: (s: Trial) => void
	signal: (s: SignalPhase) => void
}

const destination = (v: View): Frame => ({
	leap: Number(v === 'leap'),
	eyes: Number(v === 'eyes'),
	wings: Number(v === 'wings'),
	brain: Number(v === 'brain'),
	signal: Number(v === 'signal'),
	pull: 0,
	release: 0,
})

export class Stage {
	private readonly gl: T.WebGLRenderer
	private readonly scene = new T.Scene()
	private readonly camera = new T.PerspectiveCamera(26, 1, 0.16, 40)
	private readonly light = lighting()
	private readonly shadow = new Shadow(this.light)
	private readonly fruit = peach(this.light)
	private readonly lens: Lens
	private readonly buzz = new Buzz()
	private fly?: Fly
	private atlas?: Brain
	private circuit?: Circuit
	private loading = false
	private readonly cancel = new AbortController()
	private readonly observer: ResizeObserver
	private readonly unpause: () => void
	private readonly unwatch: () => void
	private calm = worldPrefersReducedMotion()
	private width = 1
	private height = 1
	private readonly grounded = vec()
	private azimuth = 0.48
	private now = 0
	private frame = 0
	private last = 0
	private image: Frame
	private from: Frame
	private transition = 1
	private prior = { turn: 0, tilt: 0, zoom: 1 }
	private gesture: { id: number; x: number; y: number; at: number } | null = null
	private handDelay = 0
	private swatPoint?: T.Vector2
	private contacts = new Map<number, T.Vector2>()
	private pinch?: { span: number; zoom: number }
	private move: 'none' | 'swat' | 'prepare' | 'jump' | 'rest' | 'dodge' = 'none'
	private began = 0
	private shifted = 0
	private lastPose?: Pose
	private rewind?: { pose: Pose; start: number; duration: number }
	private direction: Direction = away(-1, 0, 0.48)
	private idleStart = 0
	private first = true
	private background = false
	private landed = false
	private kicked = false
	private struck = false
	private phase = 0.054
	private spin = 0
	private detached = 0
	private flapping = !this.calm
	private eyeStart: number | null = null
	private facets = 0
	private cueTime = 0
	private readonly reaction: Reaction
	private triggered: number | null = null
	private firing: SignalPhase = 'ready'
	private restored = false
	private get view() {
		return this.values.view
	}
	private get neural() {
		return this.view === 'brain' || this.view === 'signal'
	}
	constructor(
		private canvas: HTMLCanvasElement,
		private values: Settings,
		private events: Events,
	) {
		this.gl = new T.WebGLRenderer({ canvas, alpha: false, antialias: false, powerPreference: 'high-performance' })
		this.gl.info.autoReset = false
		this.gl.outputColorSpace = T.LinearSRGBColorSpace
		this.lens = new Lens(
			() => {
				this.background = true
				this.invalidate()
			},
			this.error,
			this.light,
		)
		this.scene.add(this.lens.room, this.lens.sight, this.fruit)
		this.reaction = new Reaction(events.trial, this.invalidate, this.dodge)
		this.image = destination(this.view)
		this.from = { ...this.image }
		this.facets = Number(values.sight === 'fly')
		if (this.neural) this.fetchBrain()
		if (this.view === 'eyes') this.lens.loadWindow()
		if (this.view === 'leap' && values.angle !== null) {
			this.direction = { x: Math.cos(values.angle), z: Math.sin(values.angle) }
			this.move = 'rest'
			this.began = -4
			this.kicked = true
			this.events.shown(true)
		}
		if (this.view === 'signal' && values.spot) {
			this.triggered = -SIGNAL_END
			this.restored = true
			this.firing = 'lift'
			events.signal('lift')
			events.shown(true)
		}
		if (values.held !== null) {
			this.phase = values.held
			this.spin = values.spin
			this.flapping = false
		}
		if (values.result !== null) {
			this.reaction.state = { phase: 'done', scores: [values.result] }
			this.events.trial(this.reaction.state)
			this.events.shown(true)
		}
		this.detached = Number(values.missing)
		if (values.missing && values.held === null && this.calm) this.spin = 1.04
		this.events.beat(this.flapping)
		this.observer = new ResizeObserver(this.resize)
		this.observer.observe(canvas)
		this.resize()
		this.unwatch = observeWorldReducedMotion(this.motion)
		this.unpause = subscribeWorldPlayback({ onPause: this.pause, onResume: this.resume })
		document.addEventListener('visibilitychange', this.resume)
		canvas.addEventListener('pointerdown', this.down)
		canvas.addEventListener('pointermove', this.drag)
		canvas.addEventListener('pointerup', this.up)
		canvas.addEventListener('lostpointercapture', this.stop)
		canvas.addEventListener('pointercancel', this.stop)
		canvas.addEventListener('wheel', this.wheel, { passive: false })
		canvas.addEventListener('keydown', this.key)
		window.addEventListener('keydown', this.dodgeKey, true)
		loadFly(this.cancel.signal)
			.then((parts) => {
				if (this.cancel.signal.aborted) {
					parts.forEach((p) => p.geometry.dispose())
					return
				}
				this.fly = buildFly(parts, this.light)
				this.fly.root.traverse((o) => {
					if (o instanceof T.Mesh && !o.material.transparent) o.layers.enable(1)
				})
				this.scene.add(this.fly.root)
				this.invalidate()
			})
			.catch(this.error)
	}
	private error = (e: unknown) => {
		if (!this.cancel.signal.aborted) this.events.fail(e)
	}
	private fetchBrain() {
		if (this.loading) return
		this.loading = true
		const signal = this.cancel.signal
		brain(signal)
			.then((a) => {
				if (signal.aborted) {
					dispose(a.mesh)
					return
				}
				this.atlas = a
				this.scene.add(a.mesh)
				this.invalidate()
			})
			.catch(this.error)
		circuit(signal)
			.then((c) => {
				if (signal.aborted) {
					dispose(c.mesh)
					return
				}
				this.circuit = c
				this.scene.add(c.mesh)
				this.invalidate()
			})
			.catch(this.error)
	}
	private resize = () => {
		const w = (this.width = this.canvas.clientWidth),
			h = (this.height = this.canvas.clientHeight)
		if (!w || !h) return
		const ratio = Math.min(Math.max(1.15, devicePixelRatio), 2, Math.sqrt(2.35e6 / (w * h)))
		this.gl.setPixelRatio(ratio)
		this.gl.setSize(w, h, false)
		this.lens.resize(this.canvas.width, this.canvas.height)
		this.invalidate()
	}
	private pause = () => {
		this.clearGesture()
		this.reaction.pause()
		this.buzz.playbackChanged()
		this.last = 0
	}
	private resume = () => {
		if (document.hidden || isWorldPaused()) return this.pause()
		this.buzz.playbackChanged()
		this.reaction.resume()
		this.last = 0
		this.invalidate()
	}
	private motion = () => {
		this.calm = worldPrefersReducedMotion()
		this.flapping = !this.calm && this.values.held === null
		this.events.beat(this.flapping)
		this.invalidate()
	}
	private update(values: Partial<Settings>) {
		this.values = { ...this.values, ...values }
		this.events.settings(this.values)
		this.invalidate()
	}
	private resetPose(duration: number) {
		if (this.lastPose && this.lastPose.ms > START_MS && !this.lastPose.returnTo) {
			this.rewind = { pose: { ...this.lastPose, ms: Math.min(10, this.lastPose.ms) }, start: this.now, duration }
		}
	}
	go(view: View) {
		this.buzz.enable()
		this.buzz.hover(0)
		this.buzz.stop()
		this.reaction.reset()
		this.resetPose(0.69)
		this.clearGesture()
		this.swatPoint = undefined
		this.move = 'none'
		this.from = { ...this.image }
		this.transition = 0
		this.prior = {
			turn: Math.atan2(Math.sin(this.values.turn), Math.cos(this.values.turn)),
			tilt: this.values.tilt,
			zoom: this.values.zoom,
		}
		this.update(restore({ macro: view }))
		this.direction = away(-1, 0, this.azimuth)
		this.idleStart = this.now
		this.triggered = null
		this.firing = 'ready'
		this.restored = false
		this.eyeStart = null
		if (view === 'wings') {
			this.spin = this.detached = 0
		}
		this.flapping = !this.calm
		this.events.beat(this.flapping)
		if (view === 'eyes') {
			this.facets = 0
			this.lens.loadWindow()
		}
		if (this.neural) this.fetchBrain()
		this.events.shown(false)
		this.events.signal('ready')
		this.events.trial(this.reaction.state)
		this.invalidate()
	}
	private aim(x: number, y: number) {
		const r = this.canvas.getBoundingClientRect(),
			centre = this.grounded
		const dx = (x - r.left) / r.width - (1 + centre.x) / 2
		const dy = (((y - r.top) / r.height - (1 - centre.y) / 2) * r.height) / r.width
		this.direction = away(dx, dy * 0.8, this.azimuth)
		this.invalidate()
	}
	private followPointer(x: number, y: number) {
		const r = this.canvas.getBoundingClientRect()
		this.swatPoint ??= new T.Vector2()
		this.swatPoint.set(clamp((x - r.left) / r.width), 1 - clamp((y - r.top) / r.height))
		if (this.move !== 'swat' || this.now - this.began < LAUNCH_SECONDS) this.aim(x, y)
	}
	private get zoomable() {
		return this.view === 'peach' || this.view === 'brain' || this.view === 'leap'
	}
	private zoom(value: number) {
		this.update({ zoom: T.MathUtils.clamp(value, 1, this.view === 'brain' ? 2.5 : 3.8) })
	}
	private span() {
		const [a, b] = this.contacts.values()
		return Math.max(2, a.distanceTo(b))
	}
	private clearGesture() {
		window.clearTimeout(this.handDelay)
		this.handDelay = 0
		this.contacts.clear()
		this.pinch = undefined
		this.gesture = null
		if (this.move === 'prepare') this.move = 'none'
	}
	private beginHand = () => {
		window.clearTimeout(this.handDelay)
		this.handDelay = 0
		if (!this.gesture) return
		if (this.view === 'peach') {
			this.followPointer(this.gesture.x, this.gesture.y)
			this.demonstrate()
		} else if (this.view === 'leap') {
			this.aim(this.gesture.x, this.gesture.y)
			this.resetPose(0.35)
			this.move = 'prepare'
			this.began = this.now
		}
	}
	private down = (e: PointerEvent) => {
		if (e.button !== 0 || !this.fly || this.move === 'swat') return
		if (e.pointerType === 'touch' && this.zoomable) {
			if (this.pinch || (!e.isPrimary && !this.contacts.size)) return
			this.contacts.set(e.pointerId, new T.Vector2(e.clientX, e.clientY))
			if (this.contacts.size === 2) {
				this.canvas.setPointerCapture(e.pointerId)
				window.clearTimeout(this.handDelay)
				this.handDelay = 0
				this.gesture = null
				if (this.move === 'prepare') this.move = 'none'
				this.pinch = { span: this.span(), zoom: this.values.zoom }
				this.invalidate()
				return
			}
		}
		if (!e.isPrimary) return
		this.buzz.enable()
		const r = this.canvas.getBoundingClientRect()
		const x = e.clientX - r.left,
			y = e.clientY - r.top
		this.canvas.setPointerCapture(e.pointerId)
		this.gesture = {
			id: e.pointerId,
			x: e.clientX,
			y: e.clientY,
			at: this.view === 'wings' ? this.values.speed : this.values.turn,
		}
		switch (this.view) {
			case 'brain':
				return
			case 'leap':
			case 'peach':
				// Let a second contact claim a pinch. A tap commits on release,
				// a held finger starts the gesture without waiting for release.
				if (e.pointerType === 'touch') {
					this.handDelay = window.setTimeout(this.beginHand, 90)
					this.invalidate()
				} else this.beginHand()
				break
			case 'eyes':
				this.look(this.values.sight)
				break
			case 'wings': {
				const p = this.balancePoint()
				if (Math.hypot(x - p.x, y - p.y) < Math.max(26, 0.04 * this.width)) this.detach()
				break
			}
			case 'signal': {
				if (this.firing === 'lift') {
					this.resetSignal()
					return
				}
				if (this.firing === 'leg' || this.firing === 'flash') return
				const spot = this.pick(x, y)
				if (spot) this.trigger(spot)
				break
			}
			case 'dodge':
				this.press(e.timeStamp)
		}
	}
	private drag = (e: PointerEvent) => {
		const finger = this.contacts.get(e.pointerId)
		finger?.set(e.clientX, e.clientY)
		if (this.pinch && finger) {
			this.zoom((this.pinch.zoom * this.span()) / this.pinch.span)
			return
		}
		const g = this.gesture
		if (g?.id !== e.pointerId) return
		if (this.view === 'brain') {
			this.update({
				turn: g.at + ((e.clientX - g.x) * 4.1) / this.width,
				tilt: T.MathUtils.clamp(this.values.tilt + ((e.clientY - g.y) * 2.4) / this.height, -0.96, 0.96),
			})
			g.y = e.clientY
		} else if (this.view === 'peach') {
			g.x = e.clientX
			g.y = e.clientY
			if (this.move === 'swat' && !this.struck) this.followPointer(g.x, g.y)
		} else if (this.view === 'leap') {
			if (this.handDelay) this.beginHand()
			this.aim(e.clientX, e.clientY)
		} else if (this.view === 'wings') this.tempo(g.at + ((e.clientX - g.x) * 180) / this.width)
	}
	private up = (e: PointerEvent) => {
		if (this.pinch && this.contacts.has(e.pointerId)) return this.clearGesture()
		if (this.gesture?.id !== e.pointerId) return
		if (this.view === 'peach') this.drag(e)
		if (this.handDelay) this.beginHand()
		if (this.view === 'leap') this.demonstrate()
		this.clearGesture()
	}
	private stop = (e: PointerEvent) => {
		if (this.gesture?.id !== e.pointerId && !this.contacts.has(e.pointerId)) return
		this.clearGesture()
		this.invalidate()
	}
	private wheel = (e: WheelEvent) => {
		if (e.ctrlKey || e.metaKey || !this.zoomable) return
		e.preventDefault()
		this.zoom(this.values.zoom * Math.exp(-e.deltaY * 0.0015))
	}
	private dodgeKey = (e: KeyboardEvent) => {
		if (
			this.view !== 'dodge' ||
			e.key !== ' ' ||
			e.repeat ||
			e.ctrlKey ||
			e.metaKey ||
			e.altKey ||
			e.defaultPrevented ||
			e.isComposing
		)
			return
		if (!['wait', 'early', 'cue', 'hit'].includes(this.reaction.state.phase)) return
		const target = e.target
		if (
			target instanceof Element &&
			target !== document.body &&
			target !== document.documentElement &&
			!this.canvas.closest('.wk')?.contains(target)
		)
			return
		if (this.canvas.closest('[inert], [data-panel-open="true"]') || document.querySelector('dialog[open]')) return
		e.preventDefault()
		this.press(e.timeStamp)
	}
	private key = (e: KeyboardEvent) => {
		if (e.defaultPrevented) return
		if (e.altKey || e.metaKey || e.ctrlKey || e.repeat) return
		if (this.zoomable && ['+', '=', '-', '0'].includes(e.key)) {
			e.preventDefault()
			this.zoom(e.key === '0' ? 1 : this.values.zoom * (e.key === '-' ? 0.8 : 1.25))
			return
		}
		const dir = e.key === 'ArrowLeft' || e.key === 'ArrowDown' ? -1 : 1
		if (e.key === ' ' || e.key === 'Enter') {
			e.preventDefault()
			if (this.view === 'dodge') this.press(e.timeStamp)
			else this.demonstrate()
		} else if (e.key.startsWith('Arrow') && this.view !== 'peach' && this.view !== 'dodge') {
			e.preventDefault()
			const horizontal = e.key === 'ArrowLeft' || e.key === 'ArrowRight'
			switch (this.view) {
				case 'brain':
					this.update({
						turn: this.values.turn + (horizontal ? dir * 0.28 : 0),
						tilt: T.MathUtils.clamp(this.values.tilt + (horizontal ? 0 : dir * 0.2), -0.96, 0.96),
					})
					break
				case 'leap':
					this.direction = away(horizontal ? dir : 0, horizontal ? 0 : -dir, this.azimuth)
					this.demonstrate()
					break
				case 'eyes':
					this.look(dir > 0 ? 'fly' : 'human')
					break
				case 'signal':
					this.trigger({ side: dir, x: 0, y: 0 })
					break
				case 'wings':
					this.tempo(this.values.speed + dir * 5)
					break
				default:
					return
			}
		}
	}
	look(sight: Sight) {
		this.buzz.enable()
		this.buzz.stop()
		this.eyeStart = null
		this.update({ sight })
		this.events.shown(true)
	}
	tempo(v: number) {
		this.buzz.enable()
		const speed = Math.round(T.MathUtils.clamp(v, 0, 100))
		if (!this.flapping) this.phase = (speed * 0.019 + 0.1) % 1
		this.update({ speed, ...this.freeze() })
	}
	private freeze() {
		return {
			held: this.flapping ? null : this.phase,
			spin: this.flapping ? 0 : Math.atan2(Math.sin(this.spin), Math.cos(this.spin)),
		}
	}
	play() {
		this.buzz.enable()
		this.flapping = !this.flapping
		this.events.beat(this.flapping)
		this.update(this.freeze())
	}
	detach() {
		this.buzz.enable()
		this.buzz.tap()
		const missing = !this.values.missing
		if (missing) this.spin = this.flapping && !this.calm ? 0.065 : 1.04
		else this.spin %= Math.PI * 2
		this.update({ missing, ...this.freeze() })
		this.events.shown(true)
	}
	private project(p: T.Vector3) {
		p.applyMatrix4(this.fly!.root.matrixWorld).project(this.camera)
		return { x: ((1 + p.x) * this.width) / 2, y: ((1 - p.y) * this.height) / 2 }
	}
	private pick(x: number, y: number): Spot | null {
		// Start at the actual surface under the finger, even at the curved rim.
		const { head, root } = this.fly!
		const ray = new T.Raycaster()
		ray.setFromCamera(new T.Vector2((2 * x) / this.width - 1, 1 - (2 * y) / this.height), this.camera)
		const detail = head.geometry.getAttribute('detail')
		const hit = ray.intersectObject(head, false).find(({ face }) => face && detail.getY(face.a) === Kind.eye)
		function spot(point: T.Vector3): Spot {
			const p = root.worldToLocal(point)
			return {
				side: p.z < 0 ? -1 : 1,
				x: T.MathUtils.clamp((Math.abs(p.z) - 0.307) / 0.145, -1, 1),
				y: T.MathUtils.clamp((p.y + 0.04) / 0.251, -1, 1),
				origin: [p.x, p.y, p.z],
			}
		}
		if (hit) return spot(hit.point)
		// Rounding a touch can miss a silhouette by half a pixel.
		// Snap near misses to the mesh, not to an ellipsoid in mid-air.
		const vertices = head.geometry.getAttribute('position')
		const q = vec(),
			near = vec(),
			screen = vec()
		let distance = T.MathUtils.clamp(0.035 * Math.min(this.width, this.height), 8, 16)
		let found = false
		for (let i = 0; i < detail.count; i++) {
			if (detail.getY(i) !== Kind.eye) continue
			q.fromBufferAttribute(vertices, i).applyMatrix4(head.matrixWorld)
			screen.copy(q).project(this.camera)
			const d = Math.hypot(((1 + screen.x) * this.width) / 2 - x, ((1 - screen.y) * this.height) / 2 - y)
			if (d < distance) {
				distance = d
				near.copy(q)
				found = true
			}
		}
		return found ? spot(near) : null
	}
	private trigger(spot: Spot) {
		this.buzz.enable()
		this.restored = false
		this.triggered = null
		this.firing = 'path'
		this.events.signal('path')
		this.events.shown(true)
		this.update({ spot })
	}
	resetSignal() {
		this.resetPose(0.6)
		this.from = { ...this.image }
		this.transition = 0
		this.triggered = null
		this.firing = 'ready'
		this.events.signal('ready')
		this.update({ spot: null })
	}
	private dodge = () => {
		this.move = 'dodge'
		this.began = this.now
		this.landed = false
		this.struck = true
		this.kicked = true
		haptic('tap', 0.76)
		this.direction = away(-0.77, -0.42, this.azimuth)
		if (this.reaction.state.phase === 'done') this.events.shown(true)
		this.invalidate()
	}
	press(at = performance.now()) {
		this.buzz.enable()
		if (this.view !== 'dodge' || isWorldPaused() || document.hidden) return
		if (this.reaction.state.phase === 'done') {
			if (this.values.result !== null) this.update({ result: null })
			this.move = 'none'
			this.events.shown(false)
		}
		this.reaction.press(at)
	}
	demonstrate() {
		if (this.move === 'swat') return
		this.buzz.enable()
		switch (this.view) {
			case 'eyes':
				return this.look(this.values.sight === 'human' ? 'fly' : 'human')
			case 'brain':
				return this.update({ turn: this.values.turn + 0.45 })
			case 'wings':
				return this.detach()
			case 'signal':
				return this.firing === 'lift' ? this.resetSignal() : this.trigger({ side: 1, x: -0.02, y: 0.17 })
			case 'dodge':
				return this.press()
		}
		if (this.view === 'peach' && !this.gesture) {
			this.swatPoint = undefined
			this.direction = away(-1, 0, this.azimuth)
		}
		if (this.move !== 'prepare') this.resetPose(0.35)
		this.shifted = this.move === 'prepare' ? ease(0, 0.29, this.now - this.began) : 0
		this.move = this.view === 'peach' ? 'swat' : 'jump'
		this.began = this.now
		this.landed = this.kicked = this.struck = false
		this.update({
			zoom: 1,
			swatted: this.move === 'swat',
			angle: this.view === 'leap' ? Math.atan2(this.direction.z, this.direction.x) : null,
		})
		const pan = this.direction.x * Math.cos(this.azimuth) + this.direction.z * Math.sin(this.azimuth)
		if (this.move === 'swat') void this.buzz.swat(pan, this.calm)
		this.events.shown(true)
	}
	private eyeView(dt: number) {
		// Start from frame zero when the window is visible, even on a slow connection.
		if (!this.lens.hasWindow) return false
		const fly = this.values.sight === 'fly'
		const dir = Number(fly) - this.facets
		this.facets = this.calm ? Number(fly) : this.facets + Math.sign(dir) * Math.min(Math.abs(dir), dt * 6)
		if (this.eyeStart === null) {
			this.eyeStart = this.now
			this.buzz.wind(fly ? 0.34 : 1)
		}
		const t = this.now - this.eyeStart
		const w = this.calm ? 1 : palmPosition(t, fly)
		this.lens.sight.material.uniforms.previous.value = fly && !this.calm && w < 1 ? palmPosition(t - FACET_STEP, true) : w
		this.light.uHand.value.set(-0.35, -0.93675, 1, w)
		return w < 1 || Math.abs(dir) > 0.001
	}
	private flight(pose: Pose, dt: number) {
		const hz = CRUISE_HZ / slowdown(this.values.speed)
		const run = this.view === 'wings' && this.flapping
		if (run) this.phase = (this.phase + dt * hz) % 1
		const loose = this.values.missing
		this.detached = clamp(this.detached + (loose ? 1 : -1) * dt * 5)
		if (loose) {
			if (run && !this.calm) this.spin += dt * 3.49
		} else {
			this.spin = Math.atan2(Math.sin(this.spin), Math.cos(this.spin)) * Math.exp(-9.8 * dt)
			if (Math.abs(this.spin) < 0.001) this.spin = 0
		}
		this.buzz.hover(run ? hz / CRUISE_HZ : 0)
		pose.hover = {
			phase: this.phase,
			amount: this.image.wings,
			hz: run ? hz : 0,
			yaw: this.spin,
			roll: this.detached * (0.59 + 0.24 * Math.sin(this.spin * 2)),
			detached: this.detached,
		}
		return run || this.detached !== Number(loose) || (!!this.spin && !loose)
	}
	private signal(pose: Pose) {
		if (!this.values.spot || !this.circuit || this.transition < 1) return false
		this.triggered ??= this.now
		const seconds = this.now - this.triggered
		const phase = seconds >= LIFT_AT ? 'lift' : seconds >= LEG_AT ? 'leg' : seconds >= FLASH_AT ? 'flash' : 'path'
		if (this.firing !== phase) {
			this.firing = phase
			this.events.signal(phase)
			if (!this.restored && phase === 'flash') haptic('thud', 0.82)
			if (!this.restored && phase === 'leg') {
				haptic('tap', 0.8)
				this.buzz.tap()
			}
		}
		this.image.pull = this.calm ? Number(seconds >= FLASH_AT) : ease(1.68, FLASH_AT + 0.16, seconds)
		this.image.release = this.calm ? Number(seconds >= LEG_AT) : ease(FLASH_AT + 0.25, LIFT_AT + 0.03, seconds)
		// GF-triggered leg extension and flight initiation share one zero. Warp
		// the separately measured escape pose between these landmarks.
		const t = clamp((seconds - LEG_AT) / (LIFT_AT - LEG_AT))
		pose.ms =
			mix(START_MS, -PUSH_MS, ease(FLASH_AT - 0.3, LEG_AT, seconds)) + PUSH_MS * t + 2.085 * ease(LIFT_AT, SIGNAL_END, seconds)
		pose.direction = { x: 0.95, z: 0.312 }
		pose.ready = ease(1.56, FLASH_AT, seconds)
		return seconds < SIGNAL_END
	}
	private escape(pose: Pose, t: number) {
		const hand = this.light.uHand.value,
			dodge = this.move === 'dodge'
		const end = this.calm ? 0.42 : dodge ? 0.93 : RETURN_SECONDS
		const launch = dodge ? 0.06 : LAUNCH_SECONDS
		if (!this.kicked && t >= launch - PUSH_MS * 0.001) {
			this.kicked = true
			haptic('tap', 0.59)
		}
		if (!this.struck && t >= 0.345) {
			this.struck = true
			haptic('thud', 0.86)
		}
		if (!this.landed && t >= end - 0.05) {
			this.landed = true
			this.buzz.tap()
		}
		if (t < end) {
			hand.z = dodge ? 1 - ease(0, 0.34, t) : ease(0, 0.065, t) * (1 - ease(0.34, this.calm ? 0.42 : 0.65, t))
			hand.w = dodge ? 1 : ease(0, 0.395, t)
			pose.ready = ease(0, launch - 0.018, t)
			const gone = dodge ? 0.28 : 0.46
			if (t < gone || this.calm) pose.ms = Math.max(START_MS, 1000 * (t - launch))
			else {
				const arrive = ease(gone, end, t),
					wave = Math.sin(Math.PI * arrive)
				pose.ms = 15 + (t - gone) * 1000
				pose.returnTo = vec(
					this.direction.x * 2.5 * (1 - arrive) + wave * 0.5,
					(this.width < this.height ? 7.5 : 4.1) * (1 - arrive),
					this.direction.z * 1.8 * (1 - arrive),
				)
				pose.ready = 1 - arrive
				pose.landing = ease(0.67, 1, arrive)
			}
		} else {
			this.move = 'none'
			this.idleStart = this.now
		}
	}
	private prepare(pose: Pose, t: number) {
		const hand = this.light.uHand.value
		hand.z = 0.96 * this.image.leap
		hand.w = 0.28
		if (this.move === 'prepare') {
			pose.ready = ease(0, 0.29, t)
			hand.w = 0.397
		} else if (this.move === 'jump' || this.move === 'rest') {
			const shift = this.calm ? 0 : 0.38 * (1 - this.shifted)
			pose.ready = mix(this.shifted, 1, ease(0, shift || 0.001, t))
			pose.ms = this.calm ? STOP_MS : clamp((t - shift) / TAKEOFF_SECONDS) * (STOP_MS - START_MS) + START_MS
			if (!this.kicked && pose.ms >= -PUSH_MS) {
				this.kicked = true
				haptic('tap', 0.73)
				this.buzz.tap()
			}
			hand.w = 0.397 + ease(START_MS, STOP_MS, pose.ms) * 0.328
			if (pose.ms >= STOP_MS - 0.0001) this.move = 'rest'
		}
	}
	private pose(dt: number) {
		const t = this.now - this.began
		const pose: Pose = { direction: this.direction, ready: 0, ms: START_MS, idle: 0 }
		const hand = this.light.uHand.value
		hand.set(this.direction.x, this.direction.z, 0, 0)
		let motion = false
		if (this.move === 'swat' || this.move === 'dodge') this.escape(pose, t)
		if (this.view === 'leap') this.prepare(pose, t)
		if (this.image.wings > 0) motion = this.flight(pose, dt)
		if (this.view === 'signal') motion = this.signal(pose) || motion
		if (this.view === 'eyes' && this.image.eyes >= 0.998) motion = this.eyeView(dt) || motion
		else if (this.from.eyes > 0.99 && this.image.eyes > 0.75) hand.set(-0.35, -0.93675, 1, 1)
		if (this.view === 'dodge') {
			if (this.reaction.nextFrame()) {
				this.cueTime = this.now
				this.buzz.wind()
			}
			if (this.reaction.state.phase === 'cue') {
				const elapsed = this.now - this.cueTime
				hand.set(0.47, 0.84, 1, this.calm ? 1 : mix(0.24, 1, ease(0, 0.225, elapsed)))
				motion = elapsed < 0.228 && !this.calm
			}
		}
		if (this.move === 'none' && !this.calm && ['peach', 'leap', 'dodge'].includes(this.view)) {
			const u = this.now - this.idleStart
			pose.idle = ease(0.09, 0.38, u) * (1 - ease(0.53, 0.95, u)) - 0.21 * ease(0.21, 0.32, u) * (1 - ease(0.32, 0.48, u))
			if (this.reaction.state.phase === 'done') {
				pose.groom = { reach: ease(0.03, 0.32, u) * (1 - ease(1.14, 1.48, u)), phase: 2 * Math.PI * 4.5 * u }
				motion = u < 1.51
			}
		}
		const old = this.rewind
		if (old) {
			const blend = this.calm ? 1 : ease(0, old.duration, this.now - old.start)
			if (blend === 1) this.rewind = undefined
			else {
				pose.ms = mix(old.pose.ms, pose.ms, blend)
				pose.ready = mix(old.pose.ready, pose.ready, blend)
				const turn = ease(-1.95, START_MS, pose.ms)
				pose.direction = {
					x: mix(old.pose.direction.x, pose.direction.x, turn),
					z: mix(old.pose.direction.z, pose.direction.z, turn),
				}
			}
		}
		this.lastPose = pose
		return { pose, motion }
	}
	private balancePoint() {
		const p = this.fly!.halteres[0].localToWorld(vec(0.135, 0.126, 0.147)).project(this.camera)
		return { x: ((1 + p.x) * this.width) / 2, y: ((1 - p.y) * this.height) / 2 }
	}
	private anchors() {
		if (!['leg', 'lift'].includes(this.firing)) return
		const css = this.canvas.parentElement!.style
		const portrait = this.width < this.height,
			small = this.height <= 510
		const point = (name: string, p: T.Vector3, u: number, v: number) => {
			const at = this.project(p),
				x = u * this.width,
				y = v * this.height
			const dx = at.x - x,
				dy = at.y - y
			css.setProperty('--' + name + '-x', x.toFixed(1) + 'px')
			css.setProperty('--' + name + '-y', y.toFixed(1) + 'px')
			css.setProperty('--' + name + '-line', Math.min(Math.hypot(dx, dy), this.height * 0.32).toFixed(1) + 'px')
			css.setProperty('--' + name + '-angle', Math.atan2(dy, dx).toFixed(4) + 'rad')
		}
		point('leg', this.fly!.joint(), portrait ? 0.658 : small ? 0.552 : 0.627, portrait ? 0.743 : small ? 0.75 : 0.761)
		point('lift', vec(0.0694, 0.091, 0.432), portrait ? 0.722 : small ? 0.471 : 0.448, portrait ? 0.381 : small ? 0.246 : 0.192)
	}
	private draw(dt: number) {
		if (!this.fly || !this.width || !this.height) return false
		const { fly, gl, scene, camera, atlas, circuit } = this
		const enterEye = this.view === 'eyes' || this.from.eyes > 0.5
		const duration = enterEye ? 1.59 : 1.22
		this.transition = this.calm ? 1 : clamp(this.transition + dt / duration)
		const t = ease(0, 1, this.transition)
		const target = destination(this.view)
		for (const key of Object.keys(target) as (keyof Frame)[]) this.image[key] = mix(this.from[key], target[key], t)
		const { pose, motion } = this.pose(dt)
		const f = this.image
		fly.wake.uniforms.pixels.value.set(this.canvas.width, this.canvas.height)
		fly.update(pose, contactHeight)
		const moving = this.move === 'swat' || this.move === 'dodge'
		const { azimuth, focus, going } = frameFly(
			fly,
			camera,
			this.canvas,
			this.light,
			f,
			pose,
			mix(this.prior.zoom, this.values.zoom, t),
			moving,
		)
		if (this.view === 'peach' && !this.values.swatted) {
			const point = this.project(vec(-0.15, 0.745, 0.3))
			const css = this.canvas.parentElement!.style
			css.setProperty('--hint-x', point.x.toFixed(1) + 'px')
			css.setProperty('--hint-y', point.y.toFixed(1) + 'px')
		}
		if (this.move === 'swat' && this.swatPoint) {
			const frame = this.light.uFraming.value
			frame.z = this.swatPoint.x * frame.x
			frame.w = this.swatPoint.y * frame.y
		}
		if (this.view === 'wings' && !this.values.missing) {
			const css = this.canvas.parentElement!.style,
				point = this.balancePoint()
			css.setProperty('--club-x', point.x.toFixed(1) + 'px')
			css.setProperty('--club-y', point.y.toFixed(1) + 'px')
			css.setProperty('--club-opacity', String(ease(0.85, 1, f.wings) * (1 - this.detached)))
		}
		if (!going && (this.view === 'peach' || this.view === 'leap' || this.view === 'dodge')) {
			this.grounded.set(0, 1.22, 0).project(camera)
			this.azimuth = azimuth
		}
		const visible = f.brain + f.signal
		const shade = ease(0.37, 0.96, visible)
		this.light.uFade.value = shade * (1 - f.signal * (0.52 + 0.054 * f.pull + 0.099 * f.release))
		const inside = this.lens.lookOut(ease(0.772, 0.98, f.eyes), this.facets)
		fly.root.visible = !inside && this.light.uFade.value < 1 && (pose.ms < 30 || !!pose.returnTo)
		this.fruit.visible = !inside && visible < 0.56 && f.eyes < 0.36 && f.wings < 0.59
		if (atlas) {
			atlas.mesh.visible = visible >= 0.56
			atlas.mesh.position.copy(headCentre).applyMatrix4(fly.head.matrixWorld)
			atlas.mesh.rotation.set(
				mix(this.prior.tilt, this.values.tilt, t) - 0.15 * (1 - visible),
				mix(this.prior.turn, this.values.turn, t) - Math.PI / 2 + 0.33 * (1 - visible),
				0.014,
				'YXZ',
			)
			if (f.signal > 0) atlas.mesh.quaternion.premultiply(fly.root.quaternion)
			const dim = this.triggered !== null ? 0.132 - 0.107 * f.pull : 0.54
			atlas.uniforms.alpha.value = ease(0.56, 0.93, visible) * mix(1, dim, f.signal)
			atlas.uniforms.pixels.value.set(this.canvas.width, this.canvas.height)
		}
		if (circuit) {
			circuit.mesh.visible = false
			if (f.signal && this.triggered !== null && this.values.spot) {
				circuit.mesh.matrix.copy(fly.root.matrixWorld)
				circuit.mesh.matrixWorldNeedsUpdate = true
				circuit.display(this.values.spot, this.now - this.triggered, f.signal, this.canvas.width, this.canvas.height)
				this.anchors()
			}
		}
		gl.info.reset()
		if (this.fruit.visible) this.shadow.draw(gl, scene)
		this.lens.draw(gl, scene, camera, focus, shade, 0.044 * f.leap, this.values.zoom)
		film({
			gl,
			camera,
			scene,
			pose,
			fly,
			atlas,
			circuit,
			view: this.view,
			delta: dt,
			layout: { ...f },
			phase: this.firing,
			trial: this.reaction.state,
		})
		if (this.first) {
			this.first = false
			this.events.ready()
		}
		return motion
	}
	private tick = (time: number) => {
		this.frame = 0
		if (!this.fly || !this.background || document.hidden || isWorldPaused()) return
		if (this.first && this.neural && (!this.atlas || (this.view === 'signal' && !this.circuit))) return
		const dt = this.last ? Math.min(0.25, Math.max(0, (time - this.last) * 0.001)) : 0.016
		this.now += dt
		this.last = time
		const motion = this.draw(dt)
		const active =
			this.move === 'swat' ||
			this.move === 'jump' ||
			this.move === 'dodge' ||
			(this.move === 'prepare' && this.now - this.began < 0.31)
		const idle =
			['peach', 'leap', 'dodge'].includes(this.view) && this.move === 'none' && !this.calm && this.now - this.idleStart < 1
		if (motion || active || this.rewind || this.transition < 1 || idle) this.invalidate()
		else this.last = 0
	}
	private invalidate = () => {
		if (!this.frame && !this.cancel.signal.aborted) this.frame = requestAnimationFrame(this.tick)
	}
	snapshot() {
		if (!this.fly || !this.background) return null
		this.draw(0)
		return this.canvas.toDataURL('image/jpeg', 0.92)
	}
	dispose() {
		this.cancel.abort()
		this.clearGesture()
		this.reaction.reset()
		this.observer.disconnect()
		this.unpause()
		this.unwatch()
		cancelAnimationFrame(this.frame)
		document.removeEventListener('visibilitychange', this.resume)
		const c = this.canvas
		c.removeEventListener('pointerdown', this.down)
		c.removeEventListener('pointermove', this.drag)
		c.removeEventListener('pointerup', this.up)
		c.removeEventListener('lostpointercapture', this.stop)
		c.removeEventListener('pointercancel', this.stop)
		c.removeEventListener('wheel', this.wheel)
		c.removeEventListener('keydown', this.key)
		window.removeEventListener('keydown', this.dodgeKey, true)
		this.light.uMap.value.dispose()
		dispose(this.scene)
		this.buzz.dispose()
		this.lens.dispose()
		this.shadow.dispose()
		this.gl.dispose()
	}
}
