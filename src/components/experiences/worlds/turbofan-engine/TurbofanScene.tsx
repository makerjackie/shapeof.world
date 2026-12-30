import { useEffect, useRef, type MutableRefObject } from 'react'
import { Plane, Raycaster, Vector2, Vector3 } from 'three'
import { useShareCapture } from '~/components/experiences/useShareableState'
import { useWorldReducedMotion } from '~/lib/world-motion'
import { isWorldPaused, subscribeWorldPlayback } from '~/lib/world-playback'
import { SLOW } from './airway'
import { pose, between, inlet, atInlet, fromInlet, parcelAt, type Pose } from './framing'
import { DESIGN, clamp, mix, smooth } from './model'
import { command, IDLE, runUp, soak } from './process'
import { limit, type Moment } from './journey'
import { Studio, type Motion } from './studio'
import { Rattle } from './rattle'
import { leverPath } from './throttle'

export type SceneHandle = { act: () => void }
type Props = {
	moment: Moment
	epoch: number
	controls: MutableRefObject<SceneHandle | null>
	onInput: (next: Moment) => void
	label: string
	scalar: boolean
	valueText?: string
}
const MOVE = 1.32
export function EngineScene(props: Props) {
	const mount = useRef<HTMLDivElement>(null)
	const focus = useRef<HTMLDivElement>(null)
	const live = useRef(props)
	live.current = props
	const calm = useWorldReducedMotion()
	const reduce = useRef(calm)
	reduce.current = calm
	const refresh = useRef<() => void>(() => {})
	const capture = useRef<() => string | null>(() => null)
	useShareCapture(() => capture.current())
	useEffect(() => {
		const host = mount.current!,
			target = focus.current!,
			room = new Studio(() => request()),
			sound = new Rattle()
		const canvas = room.gl.domElement
		host.appendChild(canvas)
		let { shot, value } = live.current.moment,
			epoch = live.current.epoch
		let at: Pose,
			from: Pose,
			goal: Pose,
			elapsed = MOVE,
			presentedAt = 0
		let focusSignature = ''
		let frame = 0,
			last = 0,
			angle = 0,
			spin = reduce.current ? 0 : -0.38
		let held: number | null = null,
			previous = 0,
			previousTime = 0,
			travel = 0,
			startTime = 0,
			prior = 0
		let fuel = 0,
			cover = 0,
			heat = 0,
			flow = 0,
			drive = 0,
			retreat = 0,
			tail = 0
		let thermalAt = 0
		let automatic = -1
		let previousMotion: Motion | null = null
		const caster = new Raycaster(),
			pointer = new Vector2(),
			point = new Vector3(),
			start = new Vector2()
		const fanPlane = new Plane(new Vector3(1, 0, 0), -0.79),
			section = new Plane(new Vector3(0, 0, 1), -0.08)
		const pos = new Vector2()
		function init() {
			automatic = -1
			spin = reduce.current ? 0 : shot === 'fan' && value === 1 ? -1.54 : -0.38
			fuel = shot === 'fire' ? (value ?? 0) : 0
			heat = cover = shot === 'blade' ? (value ?? 0) : 0
			thermalAt = 0
			flow = shot === 'wake' ? (value ?? 0) : 0
			drive = shot === 'throttle' ? (value === null ? IDLE : command(value)) : 0
			retreat = +(shot === 'throttle' && value === 0)
			tail = 0
			canvas.style.cursor = propsCursor()
		}
		init()
		function request() {
			if (!frame && !document.hidden) frame = requestAnimationFrame(paint)
		}
		function propsCursor() {
			return shot === 'blade' || shot === 'wake' || shot === 'fire' ? 'pointer' : 'grab'
		}
		function endGrab() {
			const id = held
			held = null
			if (id !== null && canvas.hasPointerCapture(id)) canvas.releasePointerCapture(id)
			canvas.style.cursor = propsCursor()
		}
		let words: HTMLElement | null = null
		function measure() {
			if (!words) return
			room.titleEdge.set(words.offsetLeft + words.offsetWidth, words.offsetTop + words.offsetHeight)
			request()
		}
		function watchWords() {
			titles.disconnect()
			words = host.parentElement?.querySelector<HTMLElement>('.tf-words') ?? null
			if (words) titles.observe(words)
			measure()
		}
		function fit() {
			const { clientWidth: w, clientHeight: h } = host
			if (!w || !h) return
			room.resize(w, h)
			measure()
			at = from = goal = pose(shot, w, h)
			elapsed = MOVE
			request()
		}
		// The capped frame step is for the camera and spinning parts. A hold
		// lasts from one input event to the next, even if a frame is missed.
		function sampleMetal() {
			const now = performance.now()
			const target = value ?? 0
			if (reduce.current) cover = heat = target
			else if (thermalAt) {
				const state = soak(cover, heat, target, (now - thermalAt) / 1000)
				cover = state.cover
				heat = state.heat
			}
			thermalAt = now
		}
		function set(n: number) {
			const v = limit(shot, n)
			if (v !== value) {
				if (shot === 'blade') sampleMetal()
				value = v
				live.current.onInput({ shot, value })
			}
			request()
		}
		function act() {
			sound.unlock(shot === 'fan' && !reduce.current)
			automatic = -1
			if (shot === 'fan') {
				if (reduce.current) angle -= 0.44
				else spin = -1.54
				set(1)
			} else if (shot === 'split') set(value !== null && value < 0.1 ? 0.57 : 0.047)
			else if (shot === 'press' || shot === 'throttle') {
				if (value !== null && value > 0.05) set(0)
				else if (reduce.current) set(1)
				else {
					automatic = 0
					set(0.01)
				}
			} else set((value ?? 0) > 0.5 ? 0 : 1)
		}
		function runDemo(dt: number) {
			if (automatic < 0) return
			automatic += dt
			if (reduce.current) {
				set(1)
				automatic = -1
				return
			}
			if (shot === 'press') {
				set(0.01 + 0.99 * smooth(automatic / 1.41))
				if (automatic >= 1.41) automatic = -1
			} else if (shot === 'throttle') {
				set((0.01 + 0.99 * smooth(automatic / 1.52)) * (1 - smooth((automatic - 3.36) / 1.55)))
				if (automatic >= 4.91) automatic = -1
			}
		}
		function motion(): Motion {
			const leaving = elapsed < MOVE ? previousMotion : null
			return {
				source: shot === 'split' ? value : (leaving?.source ?? null),
				pack: shot === 'press' ? (value ?? 0) : (leaving?.pack ?? 0),
				fuel: shot === 'fire' ? fuel : (leaving?.fuel ?? 0),
				cover: shot === 'blade' ? cover : (leaving?.cover ?? 0),
				heat: shot === 'blade' ? heat : (leaving?.heat ?? 0),
				flow: shot === 'wake' ? flow : (leaving?.flow ?? 0),
				drive,
				lever: shot === 'throttle' ? (value ?? 0) : (leaving?.lever ?? 0),
			}
		}
		function draw(dt: number) {
			const p = retreat > 0 ? between(at, pose('fan', room.width, room.height), smooth(retreat)) : at
			room.draw(p, dt, angle, motion(), shot, value)
			placeFocus(p)
		}
		function paint(now: number) {
			frame = 0
			if (!room.ready || !at || document.hidden || isWorldPaused()) return
			const dt = last ? clamp((now - last) * 0.001, 0, 0.05) : 0
			last = now
			if (epoch !== live.current.epoch) {
				endGrab()
				sound.quiet()
				previousMotion = motion()
				from = retreat ? between(at, pose('fan', room.width, room.height), smooth(retreat)) : at
				epoch = live.current.epoch
				watchWords()
				shot = live.current.moment.shot
				value = live.current.moment.value
				init()
				elapsed = 0
				goal = pose(shot, room.width, room.height)
			}
			const reduced = reduce.current
			elapsed = reduced ? MOVE : elapsed + dt
			at = elapsed < MOVE ? between(from, goal, smooth(elapsed / MOVE)) : goal
			runDemo(dt)
			const before = angle
			const approach = (from: number, to: number, speed: number) =>
				reduced ? to : mix(from, to, 1 - Math.exp(-speed * dt))
			if (shot === 'fire') fuel = approach(fuel, value ?? 0, 7.8)
			if (shot === 'blade') sampleMetal()
			if (shot === 'wake') flow = approach(flow, value ?? 0, 4)
			if (shot === 'throttle') {
				const desired = value === null ? IDLE : command(value)
				drive = reduced ? desired : runUp(drive, desired, dt)
				if (value === 0) {
					if (reduced) retreat = 1
					else if (drive < 0.16) retreat = Math.min(1, retreat + dt / 1.32)
				} else if (retreat > 0) retreat = reduced ? 0 : Math.max(0, retreat - dt / 0.92)
				// Rotor speed is represented by the shutter in the last shot.
				// At shutdown it drops below the speed at which the roots can rattle.
				if (drive > 0.1) tail = -1.54
				else tail = Math.min(0, tail + dt * 0.49)
				const omega = -((drive * DESIGN.lowRpm * Math.PI) / 30)
				const velocity = omega + tail * (1 - smooth(drive / 0.1))
				if (!reduced) angle += dt * velocity
				if (at.throttle > 0.48 || retreat > 0) sound.run(drive)
				if (drive < 0.009) sound.step(before, angle, velocity)
			} else if (shot === 'fan') {
				if (!reduced && held === null) {
					angle += spin * dt
					spin = Math.sign(spin) * Math.max(0, Math.abs(spin) * Math.exp(-0.53 * dt) - 0.03 * dt)
				}
				sound.step(before, angle, spin)
			} else if (!reduced) angle -= (dt * DESIGN.lowRpm * Math.PI) / (30 * SLOW)
			draw(reduced ? 0 : dt)
			if (!presentedAt) presentedAt = now
			const moving =
				shot === 'fan'
					? held === null && spin !== 0
					: shot === 'throttle'
						? value !== 0 || drive > 0 || tail !== 0 || retreat < 1
						: shot === 'blade'
							? (value ?? 0) < 0.5 || heat < 0.999 || cover < 0.999
							: shot === 'wake'
								? flow > 0.0001 || (value ?? 0) > 0
								: true
			if (now - presentedAt < 180 || elapsed < MOVE || (!reduced && moving)) request()
			else last = 0
		}

		function hit(e: PointerEvent) {
			const box = canvas.getBoundingClientRect()
			pos.set(e.clientX - box.left, e.clientY - box.top)
			pointer.set((pos.x / box.width) * 2 - 1, 1 - (pos.y / box.height) * 2)
			caster.setFromCamera(pointer, room.camera)
			return caster.ray.intersectPlane(shot === 'fan' ? fanPlane : section, point)
		}
		function project(p: Vector3) {
			p.project(room.camera)
			return new Vector2(((1 + p.x) * room.width) / 2, ((1 - p.y) * room.height) / 2)
		}
		// The keyboard ring follows the same physical target as a pointer.
		// The stage remains free for direct drag gestures.
		function placeFocus(p: Pose) {
			const w = room.width,
				h = room.height
			const key = [shot, value, w, h, p.aim, p.centerX, p.distance].join('/')
			if (key === focusSignature) return
			focusSignature = key
			let px = new Vector2(w * p.centerX, h * p.centerY)
			let span = Math.max(48, Math.min(w, h) * 0.164)
			if (shot === 'press') {
				px = project(parcelAt(value ?? 0))
				span = Math.max(43, ((0.49 - 0.25 * (value ?? 0)) * p.lens) / p.distance)
			} else if (shot === 'split') {
				px = project(atInlet(value ?? 0.28, p.close))
				span = Math.max(45, (0.47 * p.lens) / p.distance)
			} else if (shot === 'throttle' && retreat < 1) {
				const path = leverPath(w, h)
				px.set(path.x, mix(path.down, path.up, value ?? 0))
				span = path.width
			} else if (shot === 'fire') {
				px = project(new Vector3(3.565, 0.411, 0))
				span = Math.max(44, (0.136 * p.lens) / p.distance)
			} else if (shot === 'wake') px = project(new Vector3(4.87, 0.418, 1.146))
			else if (shot === 'blade') px = project(new Vector3(4.034, 0.63, 0.166))
			const tall = shot === 'throttle' && retreat < 1 ? Math.max(40, span * 0.38) : span
			target.style.width = span + 'px'
			target.style.height = tall + 'px'
			target.style.transform = 'translate(' + (px.x - span / 2) + 'px,' + (px.y - tall / 2) + 'px)'
		}
		function nearestOrb() {
			let d = Infinity,
				best = 0
			for (let i = 0; i <= 96; i++) {
				const at = project(parcelAt(i / 96)).distanceToSquared(pos)
				if (at < d) {
					d = at
					best = i / 96
				}
			}
			return { best, d: Math.sqrt(d) }
		}
		function within(p: Vector3 | null) {
			if (shot === 'fan') return !!p && Math.hypot(p.y, p.z) < 1.77
			if (shot === 'split')
				return !!p && Math.abs(p.x - inlet(at.close).x) < (at.close > 0.5 ? 0.62 : 1.12) && p.y < 2.4 && p.y > -0.39
			if (shot === 'press') return nearestOrb().d < Math.max(65, Math.min(room.width, room.height) * 0.2)
			if (shot === 'throttle') {
				const lever = leverPath(room.width, room.height)
				return (
					Math.abs(lever.x - pos.x) < Math.max(56, lever.width * 0.75) &&
					pos.y > lever.up - 48 &&
					pos.y < lever.down + 54
				)
			}
			const dx = ((pos.x - at.centerX * room.width) * at.distance) / at.lens
			const dy = ((pos.y - at.centerY * room.height) * at.distance) / at.lens
			if (shot === 'fire') return Math.hypot(dx, dy) < 0.711
			if (shot === 'blade') return Math.abs(dx) < 0.6 && Math.abs(dy) < 0.68
			return Math.abs(dx) < 2.34 && Math.abs(dy) < 1.7
		}
		function mark(y: number) {
			set(fromInlet(y, at.close))
		}
		function throttle() {
			const range = leverPath(room.width, room.height)
			const t = (range.down - pos.y) / (range.down - range.up)
			if (value === null && t < 0.04) return
			set(t < 0.04 ? 0 : t)
		}
		function down(e: PointerEvent) {
			if (!room.ready || e.button !== 0 || held !== null || !at) return
			const p = hit(e)
			if (!within(p)) return
			e.preventDefault()
			target.focus({ preventScroll: true })
			sound.unlock()
			automatic = -1
			canvas.setPointerCapture((held = e.pointerId))
			start.copy(pos)
			travel = 0
			prior = value ?? 0
			previousTime = startTime = e.timeStamp
			canvas.style.cursor = 'grabbing'
			if (shot === 'fan' && p) {
				spin = 0
				previous = Math.atan2(p.z, p.y)
			} else if (shot === 'split' && p) mark(p.y)
			else if (shot === 'press') set(nearestOrb().best)
			else if (shot === 'blade' || shot === 'wake') set(prior > 0.5 ? 0 : 1)
			else if (shot === 'fire') set(prior > 0.5 ? 0 : 1)
			else if (shot === 'throttle') {
				const range = leverPath(room.width, room.height)
				if (Math.abs(pos.y - mix(range.down, range.up, prior)) > 25) throttle()
			}
			request()
		}
		function move(e: PointerEvent) {
			if (!room.ready || !at) return
			const p = hit(e)
			if (held === null) {
				canvas.style.cursor = within(p) ? propsCursor() : 'default'
				return
			}
			if (e.pointerId !== held) return
			if (shot === 'fan' && p) {
				if (Math.hypot(p.y, p.z) < 0.12) return
				const next = Math.atan2(p.z, p.y),
					diff = next - previous,
					da = Math.atan2(Math.sin(diff), Math.cos(diff))
				travel += Math.abs(da)
				const old = angle
				angle += da
				const dt = Math.max(8, e.timeStamp - previousTime) * 0.001
				spin = 0.45 * spin + 0.55 * clamp(da / dt, -2.48, 2.48)
				sound.step(old, angle, spin)
				previous = next
				previousTime = e.timeStamp
				set(1)
			} else if (shot === 'split' && p) mark(p.y)
			else if (shot === 'press') set(nearestOrb().best)
			else if (shot === 'throttle') throttle()
			else if (shot === 'fire' && start.distanceTo(pos) > 6)
				set(prior + ((pos.x - start.x + start.y - pos.y) / Math.min(room.width, room.height)) * 2.5)
			request()
		}
		function up(e: PointerEvent) {
			if (held !== e.pointerId) return
			endGrab()
			if (shot === 'fan') {
				if (e.type === 'pointerup' && travel < 0.036) act()
				else {
					if (e.timeStamp - previousTime > 135 || reduce.current) spin = 0
					set(1)
				}
			} else if (shot === 'blade' && (e.type !== 'pointerup' || e.timeStamp - startTime > 260)) set(0)
			else if (shot === 'press' && start.distanceTo(pos) < 5 && Math.abs(prior - (value ?? 0)) < 0.065) {
				if (prior < 0.05) act()
				else if (prior > 0.95) set(0)
			} else if (shot === 'throttle' && start.distanceTo(pos) < 5 && value === null) act()
			request()
		}
		function key(e: KeyboardEvent) {
			if (e.altKey || e.ctrlKey || e.metaKey || e.isComposing || isWorldPaused()) return
			const plus = e.key === 'ArrowRight' || e.key === 'ArrowUp'
			const minus = e.key === 'ArrowLeft' || e.key === 'ArrowDown'
			const jump = e.key === 'Home' || e.key === 'End'
			if (!plus && !minus && !jump && e.key !== 'Enter' && e.key !== ' ') return
			e.preventDefault()
			if ((e.key === ' ' || e.key === 'Enter') && e.repeat) return
			endGrab()
			sound.unlock()
			automatic = -1
			if (plus || minus || jump) {
				if (shot === 'fan') {
					if (reduce.current) angle += (plus ? -1 : 1) * 0.44
					else spin = plus ? -1.54 : 1.54
					set(1)
				} else {
					const delta = shot === 'wake' || shot === 'blade' ? 1 : shot === 'split' ? 0.05 : 0.1
					const at = value ?? (shot === 'split' ? 0.28 : 0)
					const target = jump ? +(e.key === 'End') : at + (plus ? delta : -delta)
					set(Math.round(target * 10000) / 10000)
				}
			} else act()
		}
		function suspend() {
			if (held !== null && shot === 'blade') set(0)
			thermalAt = 0
			endGrab()
			sound.quiet()
		}
		function visibility() {
			last = 0
			thermalAt = 0
			if (document.hidden) suspend()
			else request()
		}
		function unlock() {
			if (live.current.moment.shot === 'throttle' || !sound.started) sound.unlock()
			if (reduce.current && shot === 'throttle') request()
		}
		const titles = new ResizeObserver(measure)
		watchWords()
		const observer = new ResizeObserver(fit)
		observer.observe(host)
		fit()
		refresh.current = request
		capture.current = () => {
			if (!room.ready || !at) return null
			draw(0)
			return canvas.toDataURL('image/jpeg', 0.91)
		}
		live.current.controls.current = { act }
		const playback = subscribeWorldPlayback({
			onResume: visibility,
			onPause: suspend,
		})
		canvas.addEventListener('pointerdown', down)
		canvas.addEventListener('pointermove', move)
		canvas.addEventListener('pointerup', up)
		canvas.addEventListener('pointercancel', up)
		canvas.addEventListener('lostpointercapture', up)
		host.addEventListener('keydown', key)
		document.addEventListener('pointerup', unlock, true)
		document.addEventListener('keydown', unlock, true)
		document.addEventListener('click', unlock)
		document.addEventListener('visibilitychange', visibility)
		return () => {
			observer.disconnect()
			titles.disconnect()
			endGrab()
			playback()
			document.removeEventListener('visibilitychange', visibility)
			document.removeEventListener('pointerup', unlock, true)
			document.removeEventListener('keydown', unlock, true)
			document.removeEventListener('click', unlock)
			host.removeEventListener('keydown', key)
			cancelAnimationFrame(frame)
			live.current.controls.current = null
			sound.dispose()
			room.dispose()
		}
	}, [])
	useEffect(() => refresh.current(), [props.epoch, calm])
	const v = props.moment.value ?? (props.moment.shot === 'split' ? 0.28 : 0)
	return (
		<div className="tf-engine" ref={mount}>
			<div
				className="tf-focus"
				ref={focus}
				role={props.scalar ? 'slider' : 'button'}
				tabIndex={0}
				aria-label={props.label}
				aria-valuemin={props.scalar ? 0 : undefined}
				aria-valuemax={props.scalar ? 100 : undefined}
				aria-valuenow={props.scalar ? Math.round(100 * v) : undefined}
				aria-valuetext={props.scalar ? props.valueText : undefined}
				aria-orientation={props.scalar && props.moment.shot !== 'press' ? 'vertical' : undefined}
				aria-pressed={!props.scalar && props.moment.shot !== 'fan' ? v > 0.5 : undefined}
			/>
		</div>
	)
}
