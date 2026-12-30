import * as T from 'three'
import { film } from '~/components/experiences/world-kit/film'
import { isWorldPaused, subscribeWorldPlayback } from '~/lib/world-playback'
import { observeWorldReducedMotion, worldPrefersReducedMotion } from '~/lib/world-motion'
import { dispose, loadFly } from './assets'
import { brain, type Brain } from './brain'
import { Buzz } from './buzz'
import { buildFly, eye, headCentre, type Fly, type Pose } from './fly'
import { Lens } from './lens'
import { lighting } from './light'
import {
	away,
	clamp,
	ease,
	jump,
	LAUNCH_SECONDS,
	mix,
	RETURN_SECONDS,
	START_MS,
	STOP_MS,
	TAKEOFF_SECONDS,
	type Direction,
	type View,
} from './model'
import { contactHeight, peach } from './peach'
import { Shadow } from './shadow'

const vec = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z)
const HEAD = new T.Vector3(-0.74, 1.249, 0)
const ARRIVAL = 1.22

/** Camera coordinates follow a single specimen, from the peach to the front of the head. */
export class Stage {
	private readonly gl: T.WebGLRenderer
	private readonly scene = new T.Scene()
	private readonly camera = new T.PerspectiveCamera(26, 1, 0.16, 40)
	private readonly light = lighting()
	private readonly shadow = new Shadow(this.light)
	private readonly fruit = peach(this.light)
	private readonly lens: Lens
	private readonly buzz: Buzz
	private fly?: Fly
	private atlas?: Brain
	private pending = false
	private readonly cancel = new AbortController()
	private readonly observer: ResizeObserver
	private readonly unpause: () => void
	private readonly unwatch: () => void
	private calm = worldPrefersReducedMotion()
	private view: View
	private width = 1
	private height = 1
	// Save the last grounded projection. A second gesture can begin with the
	// camera still following the previous leap, far above the contact point.
	private readonly grounded = vec()
	private azimuth = 0.48
	private zoom = 1
	private turn = 0
	private tilt = 0
	private now = 0
	private frame = 0
	private last = 0
	private leap = 0
	private reveal = 0
	private from = [0, 0]
	private transition = 1
	private gesture: { id: number; x: number; y: number; at: number } | null = null
	private move: 'none' | 'swat' | 'prepare' | 'jump' | 'rest' = 'none'
	private began = 0
	private shifted = 0
	private lastPose?: Pose
	private rewind?: { pose: Pose; start: number; duration: number }
	private direction: Direction = away(-1, 0, 0.48)
	private idleStart = 0
	private first = true
	private background = false

	constructor(
		private canvas: HTMLCanvasElement,
		view: View,
		private ready: () => void,
		private tried: () => void,
		private fail: (e: unknown) => void,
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
		this.buzz = new Buzz()
		this.scene.add(this.lens.room, this.fruit)
		this.view = view
		this.leap = Number(view === 'leap')
		if (view === 'brain') this.fetchBrain()
		this.observer = new ResizeObserver(this.resize)
		this.observer.observe(canvas)
		this.resize()
		this.unwatch = observeWorldReducedMotion(this.motion)
		this.unpause = subscribeWorldPlayback({ onPause: this.buzz.hush, onResume: this.resume })
		document.addEventListener('visibilitychange', this.resume)
		canvas.addEventListener('pointerdown', this.down)
		canvas.addEventListener('pointermove', this.drag)
		canvas.addEventListener('pointerup', this.up)
		canvas.addEventListener('lostpointercapture', this.stop)
		canvas.addEventListener('pointercancel', this.stop)
		canvas.addEventListener('wheel', this.wheel, { passive: false })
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
		if (!this.cancel.signal.aborted) this.fail(e)
	}
	private fetchBrain() {
		if (this.pending || this.atlas) return
		this.pending = true
		brain(this.cancel.signal)
			.then((atlas) => {
				if (this.cancel.signal.aborted) {
					dispose(atlas.mesh)
					return
				}
				this.atlas = atlas
				this.scene.add(atlas.mesh)
				if (this.view === 'brain') {
					if (this.first) this.reveal = 1
					else this.travel()
				}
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
	private resume = () => {
		if (document.hidden) this.buzz.hush()
		this.last = 0
		this.invalidate()
	}
	private motion = () => {
		this.calm = worldPrefersReducedMotion()
		this.invalidate()
	}

	private travel() {
		this.from = [this.leap, this.reveal]
		this.transition = 0
		this.invalidate()
	}
	private resetPose(duration: number) {
		if (this.lastPose && this.lastPose.ms > START_MS && !this.lastPose.returnTo) {
			// The swat continues off-screen. Rewind only the measured part of it.
			this.rewind = { pose: { ...this.lastPose, ms: Math.min(10, this.lastPose.ms) }, start: this.now, duration }
		}
	}
	go(view: View) {
		this.buzz.hush()
		this.resetPose(0.69)
		this.gesture = null
		this.view = view
		this.move = 'none'
		this.zoom = 1
		this.turn = this.tilt = 0
		this.direction = away(-1, 0, this.azimuth)
		this.idleStart = this.now
		if (view === 'brain') this.fetchBrain()
		this.travel()
	}
	private aim(x: number, y: number) {
		const r = this.canvas.getBoundingClientRect()
		const centre = this.grounded
		const dx = (x - r.left) / r.width - (1 + centre.x) / 2
		const dy = (((y - r.top) / r.height - (1 - centre.y) / 2) * r.height) / r.width
		this.direction = away(dx, dy * 0.8, this.azimuth)
		this.invalidate()
	}
	private down = (e: PointerEvent) => {
		if (!e.isPrimary || e.button !== 0 || !this.fly || this.move === 'swat') return
		this.canvas.setPointerCapture(e.pointerId)
		this.gesture = { id: e.pointerId, x: e.clientX, y: e.clientY, at: this.turn }
		if (this.view === 'brain') return
		if (this.view === 'leap') {
			this.resetPose(0.35)
			this.move = 'prepare'
			this.began = this.now
			this.aim(e.clientX, e.clientY)
		} else {
			this.aim(e.clientX, e.clientY)
			this.demonstrate()
		}
	}
	private drag = (e: PointerEvent) => {
		const g = this.gesture
		if (g?.id !== e.pointerId) return
		if (this.view === 'brain') {
			this.turn = g.at + ((e.clientX - g.x) * 4.1) / this.width
			this.tilt = T.MathUtils.clamp(this.tilt + ((e.clientY - g.y) * 2.4) / this.height, -0.96, 0.96)
			g.y = e.clientY
			this.invalidate()
		} else if (this.view === 'leap') this.aim(e.clientX, e.clientY)
	}
	private up = (e: PointerEvent) => {
		if (this.gesture?.id !== e.pointerId) return
		this.gesture = null
		if (this.view === 'leap') this.demonstrate()
	}
	private stop = (e: PointerEvent) => {
		if (this.gesture?.id !== e.pointerId) return
		this.gesture = null
		if (this.move === 'prepare') this.move = 'none'
		this.invalidate()
	}
	private wheel = (e: WheelEvent) => {
		if (e.ctrlKey || e.metaKey) return
		e.preventDefault()
		this.zoom = T.MathUtils.clamp(this.zoom * Math.exp(-e.deltaY * 0.0015), 1, this.view === 'brain' ? 2.5 : 3.8)
		this.invalidate()
	}
	demonstrate() {
		if (this.view === 'brain' || this.move === 'swat') return
		if (this.move !== 'prepare') this.resetPose(0.35)
		this.shifted = this.move === 'prepare' ? ease(0, 0.29, this.now - this.began) : 0
		this.move = this.view === 'peach' ? 'swat' : 'jump'
		this.began = this.now
		this.zoom = 1
		const pan = this.direction.x * Math.cos(this.azimuth) + this.direction.z * Math.sin(this.azimuth)
		this.buzz.play(this.view === 'leap', pan, this.calm)
		this.tried()
		this.invalidate()
	}

	private pose(): Pose {
		const t = this.now - this.began
		const pose: Pose = { direction: this.direction, ready: 0, ms: START_MS, idle: 0 }
		const hand = this.light.uHand.value
		hand.set(this.direction.x, this.direction.z, 0, 0)
		if (this.move === 'swat') {
			// Only the take-off is timed. The fly coming back is a narrative reset.
			const end = this.calm ? 0.42 : RETURN_SECONDS
			if (t < end) {
				hand.z = ease(0, 0.065, t) * (1 - ease(0.34, this.calm ? 0.42 : 0.65, t))
				hand.w = ease(0, 0.395, t)
				pose.ready = ease(0.03, 0.197, t)
				if (t < 0.46) pose.ms = Math.max(START_MS, 1000 * (t - LAUNCH_SECONDS))
				else {
					const arrive = ease(0.46, end, t),
						wave = Math.sin(Math.PI * arrive)
					pose.ms = 15 + (t - 0.46) * 1000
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
		if (this.view === 'leap') {
			hand.z = 0.96 * this.leap
			hand.w = 0.28
			if (this.move === 'prepare') {
				pose.ready = ease(0, 0.29, t)
				hand.w = 0.397
			} else if (this.move === 'jump' || this.move === 'rest') {
				const shift = 0.38 * (1 - this.shifted)
				pose.ready = mix(this.shifted, 1, ease(0, shift || 0.001, t))
				pose.ms = clamp((t - shift) / TAKEOFF_SECONDS) * (STOP_MS - START_MS) + START_MS
				hand.w = 0.397 + ease(START_MS, STOP_MS, pose.ms) * 0.328
				if (pose.ms >= STOP_MS - 0.0001) this.move = 'rest'
			}
		}
		if (this.move === 'none' && !this.calm && this.reveal === 0) {
			const u = this.now - this.idleStart
			pose.idle = ease(0.09, 0.38, u) * (1 - ease(0.53, 0.95, u)) - 0.21 * ease(0.21, 0.32, u) * (1 - ease(0.32, 0.48, u))
		}
		const old = this.rewind
		if (old) {
			const blend = this.calm ? 1 : ease(0, old.duration, this.now - old.start)
			if (blend === 1) this.rewind = undefined
			else {
				pose.ms = mix(old.pose.ms, pose.ms, blend)
				pose.ready = mix(old.pose.ready, pose.ready, blend)
				// Keep the mirrored roll and yaw stable until the feet touch down.
				const turn = ease(-1.95, START_MS, pose.ms)
				pose.direction = {
					x: mix(old.pose.direction.x, pose.direction.x, turn),
					z: mix(old.pose.direction.z, pose.direction.z, turn),
				}
			}
		}
		this.lastPose = pose
		return pose
	}

	private compose(pose: Pose) {
		const fly = this.fly!,
			cam = this.camera
		const w = this.width,
			h = this.height,
			aspect = w / h
		const portrait = aspect < 0.9 || (w <= 720 && h > w),
			low = h <= 510
		const leap = this.leap,
			show = this.reveal
		const j = jump(pose.ms),
			going = ease(-1.7, STOP_MS, pose.ms) * leap
		const orbit = going * (0.132 - 0.32 * pose.direction.x)
		const startAngle = mix(portrait ? 0.766 : 0.498, portrait ? 0.67 : 0.46, leap)
		const azimuth = mix(startAngle + orbit, Math.PI * 0.5, show)
		const elevation = mix(
			mix(portrait ? 0.308 : 0.199, portrait ? 0.33 : 0.298, leap) - (portrait ? 0.196 : 0.199) * going,
			0.014,
			show,
		)
		const look = vec(-Math.sin(azimuth) * Math.cos(elevation), Math.sin(elevation), Math.cos(azimuth) * Math.cos(elevation))
		const target = vec(mix(portrait ? 0.42 : 0.51, portrait ? 0.426 : 0.23, leap), mix(0.914, 1.046, leap), 0)
		target.x += pose.direction.x * j.travel * 0.475 * leap
		target.y += j.rise * 1.112 * leap
		target.z += pose.direction.z * j.travel * 0.475 * leap
		target.lerp(HEAD, show)
		const focal = eye.clone().applyMatrix4(fly.head.matrixWorld)
		target.lerp(focal, (1 - 1 / (this.zoom * this.zoom)) * (1 - show))
		const frameWidth = portrait ? mix(4.31, 4.71, leap) : Math.max(mix(6.71, 7.24, leap), (low ? 3.986 : 3.76) * aspect)
		const brainWidth = portrait ? 0.844 : Math.max(1.122, aspect * 0.687)
		const width =
			(frameWidth * Math.pow(brainWidth / frameWidth, show) * (1 + going * (portrait ? 0.418 : low ? 0.485 : 0.411))) /
			this.zoom
		const distance = mix(12.6, 4.62, show)
		// Follow a little more across a narrow frame as the wings spread.
		const acrossFrame = pose.direction.x * Math.cos(startAngle) + pose.direction.z * Math.sin(startAngle)
		const follow = 0.046 * acrossFrame * ease(0.34, 1, going)
		const shiftForEye = 0.12 * ease(1.65, 3.8, this.zoom)
		const x = portrait
			? 0.499 - 0.025 * leap - (0.062 + 0.019 * pose.direction.x) * going - follow
			: mix(mix(0.638, 0.56, leap) - going * 0.041 + shiftForEye, 0.59, show)
		const y = portrait ? (h < 710 ? 0.581 : 0.548) : mix(low ? 0.462 : 0.451, 0.485, show)
		cam.fov = (2 * Math.atan((0.5 * width) / (distance * aspect)) * 180) / Math.PI
		cam.position.copy(target).addScaledVector(look, distance)
		cam.lookAt(target)
		cam.setViewOffset(w, h, (0.5 - x) * w, (0.5 - y) * h, w, h)
		cam.updateMatrixWorld()
		if (going === 0 && show === 0) {
			this.grounded.set(0, 1.22, 0).project(cam)
			this.azimuth = azimuth
		}
		// Project the path over the spot where the fly was standing. As the
		// camera follows the jump the palm continues down onto that same spot.
		const anchor = vec(0, 0.865, 0).project(cam)
		const cw = this.canvas.width,
			ch = this.canvas.height
		this.light.uFraming.value.set(cw, ch, (1 + anchor.x) * 0.5 * cw, (1 + anchor.y) * 0.5 * ch)
		const hand = this.light.uHand.value
		const across = hand.x * Math.cos(azimuth) + hand.y * Math.sin(azimuth)
		const vertical = hand.x * Math.sin(azimuth) - hand.y * Math.cos(azimuth)
		const towards = vec(across, mix(-0.87 + 0.47 * vertical, vertical - 0.23, this.leap)).normalize()
		hand.x = towards.x
		hand.y = towards.y
		const missing = this.move === 'swat' ? ease(1, 8, pose.ms) * (1 - (pose.landing ?? 0)) : 0
		const focus = mix(-focal.applyMatrix4(cam.matrixWorldInverse).z + 0.23, distance, Math.max(show, missing))
		return focus
	}

	private draw(dt: number) {
		if (!this.fly || !this.width || !this.height) return
		const { fly, gl, scene, camera, atlas } = this
		this.transition = clamp(this.transition + dt / ARRIVAL)
		const t = this.calm ? 1 : ease(0, 1, this.transition)
		this.leap = mix(this.from[0], Number(this.view === 'leap'), t)
		this.reveal = mix(this.from[1], Number(this.view === 'brain' && !!atlas), t)
		const pose = this.pose()
		fly.update(pose, contactHeight)
		const focus = this.compose(pose)
		const shade = ease(0.37, 0.96, this.reveal)
		this.light.uFade.value = shade
		fly.root.visible = shade < 1 && (pose.ms < 30 || !!pose.returnTo)
		this.fruit.visible = this.reveal < 0.56
		if (atlas) {
			atlas.mesh.visible = this.reveal >= 0.56
			atlas.mesh.position.copy(headCentre).applyMatrix4(fly.head.matrixWorld)
			atlas.mesh.rotation.set(
				this.tilt - 0.15 * (1 - this.reveal),
				this.turn - Math.PI / 2 + 0.33 * (1 - this.reveal),
				0.014,
				'YXZ',
			)
			atlas.uniforms.alpha.value = ease(0.56, 0.93, this.reveal)
			atlas.uniforms.pixels.value.set(this.canvas.width, this.canvas.height)
		}
		gl.info.reset()
		if (this.fruit.visible) this.shadow.draw(gl, scene)
		this.lens.draw(gl, scene, camera, focus, shade, 0.044 * this.leap, this.zoom)
		film({ gl, camera, scene, pose, fly, atlas, view: this.view, delta: dt })
		if (this.first) {
			this.first = false
			this.ready()
		}
	}

	private tick = (time: number) => {
		this.frame = 0
		if (!this.fly || !this.background || document.hidden || isWorldPaused()) return
		const dt = this.last ? Math.min(0.068, (time - this.last) * 0.001) : 0.016
		this.now += dt
		this.last = time
		this.draw(dt)
		const idle = this.now - this.idleStart
		const active = this.move === 'swat' || this.move === 'jump' || (this.move === 'prepare' && this.now - this.began < 0.31)
		const breathing = this.view !== 'brain' && this.move === 'none' && !this.calm
		if (active || this.rewind || this.transition < 1 || (breathing && idle < 1)) this.invalidate()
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
		this.light.uMap.value.dispose()
		dispose(this.scene)
		this.buzz.dispose()
		this.lens.dispose()
		this.shadow.dispose()
		this.gl.dispose()
	}
}
