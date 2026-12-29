import { worldPrefersReducedMotion } from '~/lib/world-motion'
import { clamp, dragPull, ease, focus } from './model'
import { startPose, type Pose } from './framing'
import { Workshop } from './Workshop'
import { WoodSound } from './sound'

type Point = { x: number; y: number }
type Move = { from: Pose; to: Pose; start: number; duration: number; keys: (keyof Pose)[] }
const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y)
const middle = (a: Point, b: Point) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 })
const take = (e: MouseEvent) => ({ x: e.clientX, y: e.clientY })

export class Hands {
	private view: Workshop
	private size: ResizeObserver
	private listeners = new AbortController()
	private points = new Map<number, Point>()
	private pose = startPose()
	private motion?: Move
	private raf = 0
	private sweepStart = 0
	private time = 0
	private separate = false
	private done = false
	private looking = focus(0)
	private gesture: 'pan' | 'lift' | 'turn' | null = null
	private closed = false
	sound = new WoodSound()

	constructor(
		private canvas: HTMLCanvasElement,
		private onChange: (view: ReturnType<typeof focus>, done: boolean) => void,
		failed: () => void,
	) {
		this.view = new Workshop(canvas)
		const title = canvas.parentElement?.querySelector<HTMLElement>('.wk-title')
		const tools = canvas.parentElement?.querySelector<HTMLElement>('.wk-tools')
		this.size = new ResizeObserver(() => {
			this.view.resize(
				canvas.clientWidth,
				canvas.clientHeight,
				title?.offsetHeight ? title.offsetTop + title.offsetHeight : 0,
				tools?.offsetTop ?? 0,
			)
			this.wake()
		})
		for (const el of [canvas, title, tools]) if (el) this.size.observe(el)
		const { signal } = this.listeners
		canvas.addEventListener('pointerdown', this.down, { signal })
		canvas.addEventListener('pointermove', this.drag, { signal })
		for (const type of ['pointerup', 'pointercancel', 'lostpointercapture'] as const)
			canvas.addEventListener(type, this.up, { signal })
		canvas.addEventListener('wheel', this.wheel, { passive: false, signal })
		canvas.addEventListener('contextmenu', (e) => e.preventDefault(), { signal })
		this.view
			.load()
			.then(() => {
				if (this.closed) return
				this.sweepStart = performance.now()
				this.wake()
			})
			.catch(() => {
				if (!this.closed) failed()
			})
	}

	private wake = () => {
		if (!this.raf && this.sweepStart && !this.closed) this.raf = requestAnimationFrame(this.draw)
	}
	private draw = (now: number) => {
		this.raf = 0
		const calm = worldPrefersReducedMotion()
		this.time = calm ? 4.6 : clamp((now - this.sweepStart) / 1000, 0, 4.6)
		if (this.motion) {
			const { from, to, start, duration, keys } = this.motion
			const f = calm ? 1 : ease((now - start) / duration)
			const before = this.pose.pull
			for (const key of keys) this.pose[key] = f === 1 ? to[key] : from[key] + f * (to[key] - from[key])
			if (f === 1) this.motion = undefined
			if (!calm) this.sound.seat(before, this.pose.pull)
		}
		this.view.draw(this.pose, this.time)
		this.canvas.toggleAttribute('data-ready', true)
		const fully = this.pose.pull === 1
		const view = focus(this.pose.pull)
		if (fully !== this.done || view !== this.looking) {
			this.done = fully
			this.looking = view
			this.onChange(view, fully)
		}
		if (this.time < 4.6 || this.motion) this.wake()
	}
	private glide(to: Pose, duration = 1040) {
		this.motion = {
			from: { ...this.pose },
			to,
			start: performance.now(),
			duration,
			keys: Object.keys(to) as (keyof Pose)[],
		}
		this.wake()
	}

	enter(separate: boolean) {
		this.separate = separate
		const { yaw, tilt } = this.pose
		this.glide({ ...startPose(), yaw, tilt, chapter: Number(separate) })
	}
	reset() {
		const to = startPose()
		to.yaw += Math.round((this.pose.yaw - to.yaw) / (2 * Math.PI)) * 2 * Math.PI
		this.glide({ ...to, chapter: Number(this.separate) })
	}
	reveal() {
		this.glide({ ...this.pose, chapter: 1, x: 0, y: 0, zoom: 1, pull: 1 }, 1550)
	}

	// A gesture always takes over from the current frame, even halfway
	// through a camera move. Nothing springs back on pointerup.
	private grab() {
		const slide = this.motion
		if (!slide) return
		// Keep only the framing change between chapters. The hand now owns
		// rotation, magnification and the open joint.
		slide.keys = this.separate ? ['chapter'] : ['chapter', 'pull']
		if (slide.keys.every((k) => this.pose[k] === slide.to[k])) this.motion = undefined
	}
	private down = (e: PointerEvent) => {
		if (this.points.size >= 2) return
		this.grab()
		this.sound.wake()
		this.canvas.setPointerCapture(e.pointerId)
		this.points.set(e.pointerId, take(e))
		this.canvas.toggleAttribute('data-held', true)
		this.gesture = e.shiftKey || e.button === 2 ? 'pan' : null
		this.wake()
	}
	private up = (e: PointerEvent) => {
		if (!this.points.delete(e.pointerId)) return
		this.gesture = this.points.size ? 'pan' : null
		this.canvas.toggleAttribute('data-held', this.points.size > 0)
	}
	private drag = (e: PointerEvent) => {
		const a = this.points.get(e.pointerId)
		if (!a) return
		const b = take(e)
		const other = [...this.points.values()].find((v) => v !== a)
		const dx = b.x - a.x,
			dy = b.y - a.y
		const { clientWidth: w, clientHeight: h } = this.canvas
		if (other) {
			this.zoom(distance(b, other) / Math.max(1, distance(a, other)), middle(a, other), middle(b, other))
		} else {
			if (!this.gesture) {
				if (Math.hypot(dx, dy) < 2) return
				this.gesture = this.separate && Math.abs(dy) >= Math.abs(dx) ? 'lift' : 'turn'
			}
			if (this.gesture === 'pan') this.zoom(1, a, b)
			else if (this.gesture === 'turn') {
				const unit = Math.PI / Math.min(w * 0.86, h * 0.8)
				this.pose.yaw += dx * unit
				if (!this.separate) this.pose.tilt = clamp(this.pose.tilt + dy * unit * 0.75, 0.046, 1.08)
			} else {
				const before = this.pose.pull
				this.pose.pull = dragPull(before, dy, h)
				if (this.pose.pull < before) this.sound.seat(before, this.pose.pull)
			}
		}
		this.points.set(e.pointerId, b)
		this.wake()
	}
	private zoom(factor: number, from: Point, to: Point) {
		const rect = this.canvas.getBoundingClientRect()
		const { pose, view } = this
		const z = clamp(pose.zoom * factor, 1, 6)
		const scale = z / pose.zoom
		const bound = 0.59 * (z - 1)
		pose.x = clamp(
			pose.x * scale + (1 - scale) * ((from.x - rect.left) / rect.width - view.pivot.x) + (to.x - from.x) / rect.width,
			-bound,
			bound,
		)
		pose.y = clamp(
			pose.y * scale + (1 - scale) * ((from.y - rect.top) / rect.height - view.pivot.y) + (to.y - from.y) / rect.height,
			-bound,
			bound,
		)
		pose.zoom = z
	}
	private wheel = (e: WheelEvent) => {
		e.preventDefault()
		this.grab()
		const step = e.deltaMode ? 18 : e.ctrlKey ? 5 : 1
		this.zoom(Math.exp(-e.deltaY * step * 0.0018), take(e), take(e))
		this.wake()
	}
	photo() {
		if (!this.sweepStart) return null
		this.view.draw(this.pose, this.time)
		return this.view.photo()
	}
	dispose() {
		this.closed = true
		this.listeners.abort()
		this.size.disconnect()
		cancelAnimationFrame(this.raf)
		this.sound.close()
		this.view.dispose()
	}
}
