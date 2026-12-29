import * as T from 'three'
import { film } from '~/components/experiences/world-kit/film'
import { observeWorldReducedMotion, worldPrefersReducedMotion } from '~/lib/world-motion'
import { isWorldPaused, subscribeWorldPlayback } from '~/lib/world-playback'
import { clamp, ease, mix, TURN } from './model'
import { cardView, viewOf, cameraAt, moveCamera, CHAPTERS, type Chapter, type Shot } from './shot'
import { Surface, circular, delta, type Grab } from './grip'
import { Drive } from './drive'
import { type Moment } from './moment'
import { hoop, type Dot } from './drawing'
import { SWING } from './tension'
import { MachineSound } from './sounds'
import { Studio } from './studio'

type Transition = { start: Shot; angle: number; end: number; elapsed: number; duration: number; mix: boolean }
const tabletop = (step: Chapter) => CHAPTERS.indexOf(step) >= 4
const cursor: Record<Chapter, string> = {
	whole: 'default',
	dive: 'ns-resize',
	catch: 'ew-resize',
	cast: 'ew-resize',
	tension: 'default',
	unpick: 'default',
	draw: 'crosshair',
}

export class Workbench {
	private readonly abort = new AbortController()
	private readonly camera = new T.PerspectiveCamera()
	private readonly observer = new ResizeObserver(() => this.resize())
	private readonly studio = new Studio()
	private readonly gl: T.WebGLRenderer
	private readonly drive: Drive
	private readonly m: Moment
	private readonly surface: Surface
	readonly sound = new MachineSound()
	private readonly unsub: () => void
	private readonly unwatch: () => void
	private made = false
	private frame = 0
	private last = 0
	private notified = 0
	private heard?: number
	private lastSoundFrame = 0
	private transition?: Transition
	private grabbed?: Grab
	private size = { width: 1, height: 1 }
	private shot: Shot
	private shaft: number
	private blend = 1
	private pen?: Dot

	constructor(
		private readonly canvas: HTMLCanvasElement,
		initial: Moment,
		private readonly update: (m: Moment) => void,
	) {
		this.m = { ...initial, pattern: structuredClone(initial.pattern) }
		this.drive = new Drive(this.m, worldPrefersReducedMotion())
		this.shaft = this.m.angle
		this.shot = this.destination()
		this.surface = new Surface(canvas, this.camera)
		this.gl = new T.WebGLRenderer({ canvas, alpha: false, antialias: false, powerPreference: 'high-performance' })
		this.gl.setClearColor('#332111')
		this.gl.info.autoReset = false
		const { signal } = this.abort
		canvas.style.cursor = cursor[this.m.step]
		canvas.addEventListener('pointerdown', this.down, { signal })
		canvas.addEventListener('pointermove', this.move, { signal })
		canvas.addEventListener('pointerup', this.release, { signal })
		canvas.addEventListener('lostpointercapture', this.release, { signal })
		canvas.addEventListener('pointercancel', this.release, { signal })
		canvas.addEventListener('keydown', this.key, { signal })
		canvas.addEventListener('blur', this.endKeyboard, { signal })
		window.addEventListener('keydown', this.unlock, { signal, capture: true })
		window.addEventListener('pointerdown', this.unlock, { signal, capture: true })
		window.addEventListener('pagehide', this.sleep, { signal })
		window.addEventListener('pageshow', this.visible, { signal })
		document.addEventListener('visibilitychange', this.visible, { signal })
		this.unsub = subscribeWorldPlayback({ onPause: this.sleep, onResume: this.visible })
		this.unwatch = observeWorldReducedMotion(() => {
			this.drive.reduced = worldPrefersReducedMotion()
			if (this.drive.reduced) {
				this.transition = undefined
				this.drive.limitMotion()
				this.pen = undefined
				this.sound.hush()
			}
			this.publish()
			this.wake()
		})
		this.observer.observe(canvas)
	}

	async start() {
		await this.studio.load(this.abort.signal)
		if (this.abort.signal.aborted) return
		this.made = true
		this.resize()
		if (!document.hidden && !isWorldPaused()) this.draw(performance.now())
	}
	private get aspect() {
		return this.size.width / this.size.height
	}
	private resize() {
		if (this.abort.signal.aborted) return
		const width = this.canvas.clientWidth,
			height = this.canvas.clientHeight
		if (!width || !height) return
		this.size = { width, height }
		this.gl.setPixelRatio(Math.min(2, Math.max(1, window.devicePixelRatio), Math.sqrt(2600000 / (width * height))))
		this.gl.setSize(width, height, false)
		this.wake()
	}
	private destination() {
		const { step, t, focus } = this.m
		return viewOf(step, t, focus, this.size)
	}
	private publish() {
		this.notified = performance.now()
		const { pattern } = this.m
		this.update({
			...this.m,
			full: this.drive.work.full,
			pattern: { ratio: pattern.ratio, lines: pattern.lines.map(path => path.slice()) },
		})
	}
	go(step: Chapter) {
		if (!this.made || this.abort.signal.aborted) return
		const { m } = this
		this.drive.reduced = worldPrefersReducedMotion()
		if (m.step === step) {
			if (step === 'draw') return
			if (step === 'whole') return
		}
		this.drop()
		this.pen = undefined
		this.sound.hush()
		this.heard = undefined
		const dissolve = tabletop(m.step) || tabletop(step) || !!this.transition?.mix
		if (dissolve && !this.drive.reduced) {
			this.paint()
			this.studio.hold(this.gl)
		}
		const current = this.shot
		this.drive.enter(step, this.aspect)
		const samePose =
			!dissolve && Math.abs(this.shaft - m.angle) < 0.00001 && Math.abs(current.h - this.destination().h) < 0.00001
		this.transition =
			this.drive.reduced || samePose
				? undefined
				: {
						start: current,
						angle: this.shaft,
						end: m.angle,
						elapsed: 0,
						duration: dissolve ? 1.04 : step === 'dive' || step === 'whole' ? 1.38 : 1.02,
						mix: dissolve,
					}
		this.canvas.style.cursor = cursor[step]
		this.publish()
		this.wake()
	}
	show(replay = false) {
		this.drive.reduced = worldPrefersReducedMotion()
		this.drop()
		this.drive.show(this.aspect, replay)
		this.publish()
		this.wake()
	}
	pause() {
		if (!this.m.playing) return
		this.drive.stop()
		this.sound.hush()
		if (this.m.step === 'draw') this.endStroke()
		this.publish()
		this.wake()
	}
	undo(all = false) {
		this.drive.stop()
		this.grabbed = undefined
		this.pen = undefined
		this.drive.work.undo(all)
		this.sound.hush()
		this.publish()
		this.wake()
	}
	private snap() {
		if (!this.transition) return
		this.transition = undefined
		this.heard = undefined
		this.compose()
		this.paint()
	}
	private grabCursor(p: Dot) {
		switch (this.m.step) {
			case 'whole':
				return this.surface.rim(p).inside ? 'grab' : 'default'
			case 'tension':
				return this.surface.dial(p).inside ? 'grab' : 'default'
			case 'unpick':
				return this.studio.pair && this.surface.yarn(p, this.studio.pair).inside ? 'grab' : 'default'
			default:
				return cursor[this.m.step]
		}
	}
	private beginStroke(p: Dot) {
		if (this.drive.work.active) this.endStroke()
		this.drive.work.begin(p, this.aspect)
	}
	private endStroke() {
		this.m.angle = this.drive.work.end(this.m.angle, this.drive.reduced)
	}
	private down = (e: PointerEvent) => {
		if (!this.made || this.grabbed || e.button !== 0 || !e.isPrimary || isWorldPaused()) return
		this.snap()
		const { m, surface, drive } = this
		const at = surface.local(e)
		const d: Grab = { id: e.pointerId, start: at, at, before: m.t, radius: 0, angle: 0, accumulated: 0, row: 'chain' }
		switch (m.step) {
			case 'whole': {
				const rim = surface.rim(at)
				if (!rim.inside) return
				d.angle = rim.angle
				d.radius = rim.radius
				break
			}
			case 'tension': {
				const knob = surface.dial(at)
				if (!knob.inside) return
				if (!knob.linear) d.center = knob.center
				d.angle = knob.angle
				break
			}
			case 'unpick': {
				if (!this.studio.pair) return
				const end = surface.yarn(at, this.studio.pair)
				if (!end.inside) return
				m.row = d.row = end.next
				d.before = d.row === 'chain' ? m.t : m.other
				break
			}
			case 'draw': {
				const { w, d } = hoop(this.aspect)
				const point = surface.cloth(at, { width: w, depth: d }, true)
				if (!point || drive.work.full) return
				this.pen = undefined
				this.beginStroke(point)
				break
			}
		}
		this.canvas.setPointerCapture(e.pointerId)
		this.canvas.style.cursor = m.step === 'draw' ? 'crosshair' : 'grabbing'
		this.grabbed = d
		drive.stop()
		this.sound.hush()
		this.publish()
		this.wake()
	}
	private drag(e: PointerEvent, d: Grab) {
		const p = this.surface.local(e)
		const dx = p[0] - d.at[0],
			dy = p[1] - d.at[1]
		d.at = p
		const { surface, m, drive } = this
		const { width, height } = this.size
		switch (m.step) {
			case 'whole': {
				const rim = surface.rim(p)
				if (rim.radius > 7 && d.radius > 7) m.angle += delta(rim.angle, d.angle)
				d.angle = rim.angle
				d.radius = rim.radius
				break
			}
			case 'dive':
				drive.seek(m.t + dy / Math.min(323, height * 0.347))
				break
			case 'catch':
			case 'cast':
				drive.seek(m.t + dx / Math.min(434, width * 0.455))
				break
			case 'tension': {
				if (d.center) {
					const { angle, radius } = circular(p, d.center)
					if (radius > 8) d.accumulated += delta(angle, d.angle) / (2 * SWING)
					d.angle = angle
				} else d.accumulated += (dx - dy * 0.46) / Math.min(364, width * 0.46)
				d.accumulated = clamp(d.accumulated, -d.before, 1 - d.before)
				const value = d.before + d.accumulated
				drive.seek(Math.abs(value - 0.5) < 0.044 ? 0.5 : value)
				break
			}
			case 'unpick': {
				const x = p[0] - d.start[0],
					y = p[1] - d.start[1]
				const span = Math.min(133, width * 0.198)
				const out = Math.max(Math.hypot(x, y) / span, x / Math.max(19, Math.min(span, (width - d.start[0]) * 0.88)))
				drive.seek(d.before > 0.9 ? d.before + (x - Math.abs(y)) / span : d.before + out, d.row)
				if (d.row === 'chain') this.studio.pair?.pull(...surface.slide(d.start, p))
				break
			}
			case 'draw': {
				const dot = surface.cloth(p, drive.work.area(this.aspect))
				if (dot) m.angle += drive.work.move(dot, this.aspect)
				break
			}
		}
	}
	private move = (e: PointerEvent) => {
		if (!this.made || isWorldPaused()) return
		const d = this.grabbed
		if (!d) {
			if (!this.transition) this.canvas.style.cursor = this.grabCursor(this.surface.local(e))
			return
		}
		if (e.pointerId !== d.id) return
		if (this.m.step === 'draw' && e.getCoalescedEvents) {
			for (const pen of e.getCoalescedEvents()) this.drag(pen, d)
		}
		this.drag(e, d)
		this.wake()
	}
	private release = (e: PointerEvent) => {
		if (e.pointerId !== this.grabbed?.id) return
		if (e.type === 'pointerup') this.drag(e, this.grabbed)
		this.drop()
		this.canvas.style.cursor = this.grabCursor(this.surface.local(e))
		this.publish()
		this.wake()
	}
	private drop() {
		const d = this.grabbed
		this.grabbed = undefined
		if (!d) return
		if (this.canvas.hasPointerCapture(d.id)) this.canvas.releasePointerCapture(d.id)
		if (this.m.step === 'draw') this.endStroke()
		if (this.m.step === 'unpick') this.studio.pair?.letGo(this.drive.reduced)
		this.canvas.style.cursor = cursor[this.m.step]
	}
	private drawKey(key: string, amount: number) {
		const { drive, m } = this
		if (key === 'Backspace' || key === 'Delete') {
			this.undo(key === 'Delete')
			return
		}
		if (drive.work.full && !drive.work.active) return
		if (!this.pen) drive.work.refit(this.aspect)
		const pen = this.pen ?? [0.5, 0.5]
		if (key === 'Enter') {
			if (!this.pen || !drive.work.active) this.beginStroke(pen)
			else this.endStroke()
			this.pen = pen
			return
		}
		const dx = key === 'ArrowLeft' ? -amount : key === 'ArrowRight' ? amount : 0
		const dy = key === 'ArrowUp' ? -amount : key === 'ArrowDown' ? amount : 0
		this.pen = [clamp(pen[0] + dx), clamp(pen[1] + dy)]
		if (drive.work.active) m.angle += drive.work.move(this.pen, this.aspect)
		else {
			drive.work.cursor = this.pen
			drive.work.park = 0
		}
	}
	private endKeyboard = () => {
		if (!this.pen || this.m.step !== 'draw') return
		this.pen = undefined
		if (this.drive.work.active) this.endStroke()
		else {
			this.drive.work.cursor = undefined
			this.drive.work.park = 1
		}
		this.publish()
		this.wake()
	}
	private key = (e: KeyboardEvent) => {
		const key = e.key
		if (e.isComposing || e.metaKey || e.ctrlKey || e.altKey || this.grabbed || !this.made || isWorldPaused()) return
		const { m, drive } = this
		const arrow = ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(key)
		const needle = m.step === 'draw' && ['Backspace', 'Delete', 'Enter'].includes(key)
		if (!needle && !arrow && !['Home', 'End', 'Enter', 'r', 'R'].includes(key)) return
		e.preventDefault()
		if (e.repeat && !arrow) return
		this.snap()
		if (key === 'r' || key === 'R') {
			if (m.step !== 'draw') this.show(true)
			return
		}
		if (key === 'Enter' && m.step !== 'draw') {
			if (m.playing) this.pause()
			else this.show()
			return
		}
		const direction = key === 'ArrowLeft' || key === 'ArrowUp' ? -1 : 1
		drive.stop()
		if (m.step === 'draw') {
			if (arrow || needle) this.drawKey(key, e.shiftKey ? 0.012 : 0.039)
		} else if (m.step === 'whole') {
			if (arrow) m.angle += (direction * TURN) / (e.shiftKey ? 144 : 32)
			else m.angle = key === 'Home' ? 0 : Math.PI
		} else if (m.step === 'unpick' && (key === 'ArrowUp' || key === 'ArrowDown')) {
			m.row = key === 'ArrowUp' ? 'chain' : 'lock'
		} else {
			const amount = m.step === 'tension' ? 0.05 : m.step === 'unpick' ? 1 / 9 : 0.04
			const value = m.step === 'unpick' && m.row === 'lock' ? m.other : m.t
			drive.seek(key === 'Home' ? 0 : key === 'End' ? 1 : value + direction * (e.shiftKey ? 0.009 : amount), m.row)
		}
		this.publish()
		this.wake()
	}
	private compose() {
		const transition = this.transition
		this.shot = this.destination()
		this.shaft = this.m.angle
		this.blend = 1
		if (transition) {
			const { start, angle, end, elapsed, duration } = transition
			const t = clamp(elapsed / duration)
			if (transition.mix) this.blend = ease(t)
			else {
				this.shot = moveCamera(start, this.shot, ease(t))
				this.shaft = mix(angle, end, ease(t / 0.762))
			}
			if (t >= 1) this.transition = undefined
		}
	}
	private paint() {
		const { studio, gl, shot, shaft, drive, m, camera } = this
		const { step, t, other } = m
		cameraAt(camera, shot, this.size)
		studio.pose(shaft, shot.zoom, { step, t, bottom: other, tall: this.aspect < 0.9, aspect: this.aspect, work: drive.work })
		gl.info.reset()
		studio.render(gl, camera, shot.zoom, this.blend)
		film({
			angle: shaft,
			zoom: shot.zoom,
			shot,
			step,
			t,
			bottom: other,
			focus: m.focus,
			playing: m.playing,
			work: drive.work,
			row: m.row,
			transition: !!this.transition,
			camera,
			render: gl.info.render,
			scene: studio.scene,
			stage: studio,
			gl,
		})
	}
	capture() {
		if (!this.made || this.abort.signal.aborted) return null
		const { gl, studio, m, camera } = this
		// MomentCard uses a centred cover crop, with its own caption below.
		// Reframe the same physical pose to keep the whole seam in that crop.
		this.compose()
		const frame = cardView(m.step, m.t, m.focus, this.size)
		try {
			cameraAt(camera, frame, this.size)
			studio.render(gl, camera, frame.zoom)
			return this.canvas.toDataURL('image/jpeg', 0.94)
		} finally {
			this.paint()
		}
	}
	private unlock = (e: Event) => {
		if (e.isTrusted) this.sound.unlock()
	}
	private sleep = () => {
		this.drop()
		this.sound.sleep()
		this.heard = undefined
		cancelAnimationFrame(this.frame)
		this.frame = 0
	}
	private visible = () => {
		if (document.hidden || isWorldPaused()) this.sleep()
		else {
			this.sound.resume()
			this.wake()
		}
	}
	private wake = () => {
		if (this.abort.signal.aborted || !this.made || document.hidden || isWorldPaused() || this.frame) return
		this.last = performance.now()
		this.frame = requestAnimationFrame(this.draw)
	}
	private draw = (now: number) => {
		if (this.frame) cancelAnimationFrame(this.frame)
		this.frame = 0
		if (this.abort.signal.aborted || document.hidden || isWorldPaused()) return
		const dt = clamp((now - this.last) / 1000, 0, 0.06)
		this.last = now
		const settling = this.studio.pair?.settle(this.drive.reduced ? 1 : dt)
		const flight = this.transition
		if (flight) flight.elapsed += dt
		else this.drive.advance(dt, this.aspect)
		this.compose()
		if (!flight && this.heard != null && (this.m.step !== 'draw' || this.drive.work.active))
			this.sound.turn(this.heard, this.shaft, clamp((now - this.lastSoundFrame) / 1000, 1 / 140, 0.06))
		this.heard = this.shaft
		this.lastSoundFrame = now
		this.paint()
		const moving = this.drive.moving || !!this.transition || settling
		if (!moving || now - this.notified > 68) this.publish()
		if (moving) this.frame = requestAnimationFrame(this.draw)
	}
	dispose() {
		this.abort.abort()
		this.unsub()
		this.unwatch()
		this.observer.disconnect()
		cancelAnimationFrame(this.frame)
		this.sound.dispose()
		this.studio.dispose()
		this.gl.dispose()
	}
}
