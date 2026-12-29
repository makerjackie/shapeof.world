import * as T from 'three'
import { film } from '~/components/experiences/world-kit/film'
import { worldPrefersReducedMotion } from '~/lib/world-motion'
import { APPROACH, CATCH, DEG, ENTERED, SHAFT, TURN, WHEEL_R, WHEEL_X, clamp, ease, mix } from './model'
import { Studio } from './studio'

const SPEED = TURN * 0.48
const AXIS = new T.Vector3(WHEEL_X, SHAFT, 0)
export type Detail = 'pierced' | 'loop' | 'caught'
type Grab = { id: number; x: number; last: number; radius: number }

export class Workbench {
	private disposed = false
	private readonly canvas: HTMLCanvasElement
	private readonly updateDetail: (value: Detail) => void
	private detail: Detail = 'pierced'
	private readonly playing: (value: boolean) => void
	private readonly data = new AbortController()
	private readonly camera = new T.PerspectiveCamera(29, 1, 1, 3300)
	private readonly studio = new Studio()
	private readonly observer = new ResizeObserver(() => this.resize())
	private readonly gl: T.WebGLRenderer
	private made = false
	private frame = 0
	private last = 0
	private angle = 3.5
	private target = false
	private zoom = 0
	private base = 0
	private offset = APPROACH
	private departure = 0
	private previous = 0
	private spinning = !worldPrefersReducedMotion()
	private playback: { t: number; from: number; replay: boolean } | null = null
	private grabbed: Grab | null = null
	private size = { width: 1, height: 1 }

	constructor(canvas: HTMLCanvasElement, updateDetail: (state: Detail) => void, playing: (state: boolean) => void) {
		this.canvas = canvas
		this.updateDetail = updateDetail
		this.playing = playing
		this.gl = new T.WebGLRenderer({ canvas, alpha: false, antialias: true, powerPreference: 'high-performance' })
		this.gl.setClearColor('#332111')
		this.gl.info.autoReset = false
		const { signal } = this.data
		canvas.addEventListener('pointerdown', this.down, { signal })
		canvas.addEventListener('pointermove', this.move, { signal })
		canvas.addEventListener('pointerup', this.release, { signal })
		canvas.addEventListener('lostpointercapture', this.release, { signal })
		canvas.addEventListener('pointercancel', this.release, { signal })
		document.addEventListener('visibilitychange', this.wake, { signal })
		this.observer.observe(canvas)
	}

	async start() {
		await this.studio.load(this.data.signal)
		if (this.disposed) return
		this.made = true
		this.resize()
		this.draw(performance.now())
	}
	private resize() {
		if (this.disposed) return
		const width = this.canvas.clientWidth,
			height = this.canvas.clientHeight
		if (!width || !height) return
		this.size = { width, height }
		this.gl.setPixelRatio(Math.min(2, Math.max(1, window.devicePixelRatio), Math.sqrt(2600000 / (width * height))))
		this.gl.setSize(width, height, false)
		this.wake()
	}

	private compose() {
		const { width, height } = this.size,
			aspect = width / height
		const tall = aspect < 0.9,
			low = height <= 510,
			camera = this.camera
		const q = ease(this.zoom)
		const h1 = Math.max(tall ? 655 : low ? 538 : 463, (tall ? 482 : 770) / aspect)
		const h2 = Math.max(tall ? 22 : low ? 18.35 : 16.25, (tall ? 10.2 : 18) / aspect)
		const heightMM = h1 * Math.pow(h2 / h1, q)
		const yaw = mix(tall ? 0.65 : 0.565, 2.32, ease((this.zoom - 0.36) / 0.625))
		const tilt = mix(tall ? 0.302 : 0.234, -0.073, ease((this.zoom - 0.4) / 0.59))
		const follow = 1 - (1 - q) ** 3.1
		const target = new T.Vector3(mix(128, 0.97, follow), mix(93, -5.98, follow), 0)
		camera.fov = mix(tall ? 28 : 21, 23.5, q)
		const dist = heightMM / (2 * Math.tan((camera.fov * Math.PI) / 360))
		camera.position.set(Math.sin(yaw) * Math.cos(tilt), Math.sin(tilt), Math.cos(yaw) * Math.cos(tilt))
		camera.position.multiplyScalar(dist).add(target)
		camera.lookAt(target)
		camera.near = dist * 0.035
		camera.far = dist * 4 + 930
		const sx = tall ? mix(0.467, 0.49, q) : mix(low ? 0.671 : 0.649, 0.601, q)
		const sy = tall ? mix(0.557, 0.566, q) : mix(low ? 0.47 : 0.462, low ? 0.461 : 0.479, q)
		camera.aspect = aspect
		camera.setViewOffset(width, height, width * (0.5 - sx), height * (0.5 - sy), width, height)
		camera.updateMatrixWorld()
	}

	go(below: boolean) {
		if (this.target === below) return
		this.target = below
		this.grabbed = null
		this.playback = null
		this.detail = 'pierced'
		this.spinning = !below && !worldPrefersReducedMotion()
		this.playing(this.spinning)
		this.canvas.style.cursor = below ? 'ew-resize' : 'default'
		this.previous = this.angle
		this.departure = this.zoom
		if (below) {
			// Keep the turn count. Even if the move is interrupted there is no
			// reset of the seam, hook or needle when the projection changes.
			const turns = (this.angle - APPROACH) / TURN
			this.base = (this.zoom < 0.28 ? Math.ceil(turns) : Math.round(turns)) * TURN
			this.offset = APPROACH
		}
		if (worldPrefersReducedMotion()) {
			this.zoom = below ? 1 : 0
			if (below) this.angle = this.base + APPROACH
		}
		this.wake()
	}

	toggle() {
		this.spinning = !this.spinning
		this.playing(this.spinning)
		this.wake()
	}

	show() {
		if (this.playback) return
		const replay = this.offset >= CATCH
		if (worldPrefersReducedMotion()) {
			this.offset = replay ? APPROACH : ENTERED
			this.angle = this.base + this.offset
		} else {
			this.playback = { t: 0, from: this.offset, replay }
		}
		this.wake()
	}

	// Intersection with the real plane of the rim, not the screen-space
	// bounding circle. A complete circuit moves every crank by exactly 2π.
	private wheelAt(e: PointerEvent) {
		const r = this.canvas.getBoundingClientRect()
		const v = new T.Vector3(((e.clientX - r.left) / r.width) * 2 - 1, 1 - ((e.clientY - r.top) / r.height) * 2, 0.25)
		v.unproject(this.camera).sub(this.camera.position)
		v.multiplyScalar((AXIS.x + 4 - this.camera.position.x) / v.x)
			.add(this.camera.position)
			.sub(AXIS)
		return { a: Math.atan2(v.z, v.y), radius: Math.hypot(v.y, v.z) }
	}
	private down = (e: PointerEvent) => {
		if (!this.made || this.grabbed || e.button !== 0 || !e.isPrimary) return
		if (!this.target && this.zoom > 0) return
		const { a, radius } = this.target ? { a: 0, radius: 0 } : this.wheelAt(e)
		if (!this.target && radius > WHEEL_R * 1.21) return
		this.canvas.setPointerCapture(e.pointerId)
		this.canvas.style.cursor = 'grabbing'
		this.spinning = false
		this.playing(false)
		this.playback = null
		this.grabbed = { id: e.pointerId, x: e.clientX, last: a, radius }
		this.wake()
	}
	private move = (e: PointerEvent) => {
		const d = this.grabbed
		if (!d) {
			if (this.made && !this.target) this.canvas.style.cursor = this.wheelAt(e).radius < WHEEL_R * 1.21 ? 'grab' : 'default'
			return
		}
		if (d.id !== e.pointerId) return
		if (this.target) {
			const step = (e.clientX - d.x) / Math.min(380, this.size.width * 0.397)
			d.x = e.clientX
			this.offset = clamp(this.offset + step * (ENTERED - APPROACH), APPROACH, ENTERED)
			if (this.zoom === 1) this.angle = this.base + this.offset
		} else {
			const { a, radius } = this.wheelAt(e)
			if (radius > 7 && d.radius > 7) this.angle += Math.atan2(Math.sin(a - d.last), Math.cos(a - d.last))
			d.last = a
			d.radius = radius
		}
		this.wake()
	}
	private release = (e: PointerEvent) => {
		if (this.grabbed?.id !== e.pointerId) return
		this.grabbed = null
		this.canvas.style.cursor = this.target ? 'ew-resize' : 'grab'
	}
	private wake = () => {
		if (this.disposed || !this.made || document.hidden || this.frame) return
		this.last = performance.now()
		this.frame = requestAnimationFrame(this.draw)
	}
	private draw = (now: number) => {
		if (this.frame) cancelAnimationFrame(this.frame)
		this.frame = 0
		if (this.disposed || document.hidden) return
		const dt = clamp((now - this.last) / 1000, 0, 0.06)
		this.last = now
		const end = this.target ? 1 : 0
		if (this.zoom !== end) {
			this.zoom = clamp(this.zoom + ((this.target ? 1 : -1) * dt) / 1.48)
			if (this.target) {
				const t = (this.zoom - this.departure) / (1 - this.departure)
				this.angle = mix(this.previous, this.base + this.offset, ease(t / 0.64))
			} else if (this.spinning) this.angle += SPEED * dt * ease(1 - this.zoom / 0.57)
		} else if (this.target && this.playback) {
			const run = this.playback
			run.t += dt
			// A replay backs the actual linkage up to the start. A half-finished
			// drag instead continues from the visitor's chosen wheel position.
			const rewind = run.replay ? 0.8 : 0
			if (run.t < rewind) {
				this.offset = mix(run.from, APPROACH, ease(run.t / rewind))
			} else {
				const from = run.replay ? APPROACH : run.from
				const duration = 1.08 + (0.98 * (ENTERED - from)) / (ENTERED - APPROACH)
				const t = clamp((run.t - rewind) / duration)
				this.offset = mix(from, ENTERED, ease(t + 0.145 * Math.sin(t * Math.PI)))
				if (t === 1) this.playback = null
			}
			this.angle = this.base + this.offset
		} else if (this.spinning) this.angle += dt * SPEED
		if (this.target) {
			const detail = this.offset >= CATCH ? 'caught' : this.offset > 7 * DEG ? 'loop' : 'pierced'
			if (detail !== this.detail) this.updateDetail(detail)
			this.detail = detail
		}
		this.compose()
		this.studio.pose(this.angle, this.zoom)
		this.gl.info.reset()
		this.studio.render(this.gl, this.camera, this.zoom)
		film({
			angle: this.angle,
			zoom: this.zoom,
			camera: this.camera,
			render: this.gl.info.render,
			scene: this.studio.scene,
			stage: this.studio,
			gl: this.gl,
		})
		if (this.spinning || this.zoom !== end || this.playback) this.frame = requestAnimationFrame(this.draw)
	}

	dispose() {
		this.disposed = true
		this.data.abort()
		this.observer.disconnect()
		cancelAnimationFrame(this.frame)
		this.studio.dispose()
		this.gl.dispose()
	}
}
