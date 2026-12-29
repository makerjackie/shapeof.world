import { useEffect, useRef, type MutableRefObject } from 'react'
import { Plane, Raycaster, Vector2, Vector3 } from 'three'
import { useShareCapture } from '~/components/experiences/useShareableState'
import { useWorldReducedMotion } from '~/lib/world-motion'
import { isWorldPaused } from '~/lib/world-playback'
import { SEED, SLOW, seedShare } from './airway'
import { pose, between, type Pose, type Shot } from './framing'
import { DESIGN, clamp, smooth } from './model'
import { Studio } from './studio'
import { Rattle } from './rattle'

export type SceneHandle = { flick: () => void }
type Props = {
	shot: Shot
	source: number | null
	controls: MutableRefObject<SceneHandle | null>
	onSpin: () => void
	onTrace: (at: number) => void
	label: string
}

export function EngineScene(props: Props) {
	const mount = useRef<HTMLDivElement>(null)
	const live = useRef(props)
	live.current = props
	const calm = useWorldReducedMotion()
	const reduce = useRef(calm)
	reduce.current = calm
	const refresh = useRef<() => void>(() => {})
	const capture = useRef<() => string | null>(() => null)
	useShareCapture(() => capture.current())
	useEffect(() => {
		const host = mount.current!
		const room = new Studio(() => request())
		const rattle = new Rattle()
		const canvas = room.gl.domElement
		const fanPlane = new Plane(new Vector3(1, 0, 0), -0.79)
		const inletPlane = new Plane(new Vector3(0, 0, 1), -0.08)
		canvas.style.cursor = live.current.shot === 'wake' ? 'default' : 'grab'
		host.appendChild(canvas)
		let step = live.current.shot,
			at: Pose,
			from: Pose,
			goal: Pose
		let presentedAt = 0
		let elapsed = 2,
			frame = 0,
			last = 0,
			angle = 0,
			spin = reduce.current ? 0 : -0.38
		let held: number | null = null,
			initial = 0,
			previous = 0,
			previousTime = 0,
			travel = 0
		let source = live.current.source,
			recorded = 0
		const caster = new Raycaster(),
			pointer = new Vector2(),
			point = new Vector3()
		function request() {
			if (!frame && !document.hidden) frame = requestAnimationFrame(paint)
		}
		function endGrab() {
			if (held !== null && canvas.hasPointerCapture(held)) canvas.releasePointerCapture(held)
			held = null
			canvas.style.cursor = step === 'wake' ? 'default' : 'grab'
		}
		function fit() {
			const { clientWidth: w, clientHeight: h } = host
			if (!w || !h) return
			room.resize(w, h)
			at = from = goal = pose(step, w, h)
			elapsed = 2
			request()
		}
		function paint(now: number) {
			frame = 0
			if (!room.ready || !at || document.hidden || isWorldPaused()) return
			const dt = last ? clamp((now - last) * 0.001, 0, 0.05) : 0
			last = now
			if (step !== live.current.shot) {
				endGrab()
				rattle.quiet()
				from = at
				elapsed = 0
				step = live.current.shot
				canvas.style.cursor = step === 'wake' ? 'default' : 'grab'
				goal = pose(step, room.width, room.height)
				spin = step === 'fan' ? -0.24 : 0
			}
			if (reduce.current) elapsed = 2
			elapsed += dt
			at = elapsed < 1.32 ? between(from, goal, smooth(elapsed / 1.32)) : goal
			if ((step !== 'fan' || held === null) && !reduce.current) {
				if (step !== 'fan') angle -= (dt * DESIGN.lowRpm * Math.PI) / (30 * SLOW)
				else {
					angle += spin * dt
					spin = Math.sign(spin) * Math.max(0, Math.abs(spin) * Math.exp(-0.53 * dt) - 0.03 * dt)
				}
			}
			source = live.current.source
			if (step === 'fan') rattle.step(recorded, angle, spin)
			recorded = angle
			room.draw(at, reduce.current ? 0 : dt, angle, source)
			// The site confirms two nonblank frames before removing the poster.
			// Give its 64 ms probe a chance to sample even a fully static opening.
			if (!presentedAt) presentedAt = now
			if (
				now - presentedAt < 180 ||
				elapsed < 1.32 ||
				(!reduce.current && (step !== 'fan' || (held === null && spin !== 0)))
			)
				request()
			else last = 0
		}
		function hit(e: PointerEvent) {
			const box = canvas.getBoundingClientRect()
			pointer.set(((e.clientX - box.left) / box.width) * 2 - 1, 1 - ((e.clientY - box.top) / box.height) * 2)
			caster.setFromCamera(pointer, room.camera)
			const plane = step === 'fan' ? fanPlane : inletPlane
			return caster.ray.intersectPlane(plane, point)
		}
		function flick() {
			rattle.unlock()
			if (reduce.current) angle -= 0.44
			else spin = -1.54
			live.current.onSpin()
			request()
		}
		function mark(y: number) {
			live.current.onTrace(clamp(seedShare(y), 0.012, 0.978))
			request()
		}
		function down(e: PointerEvent) {
			if (!room.ready || step === 'wake' || e.button !== 0 || held !== null) return
			const position = hit(e)
			if (!position) return
			const { x, y, z } = position
			if (step === 'fan' && Math.hypot(y, z) > 1.77) return
			if (step === 'split' && (Math.abs(x - SEED) > 1.01 || y < -0.38 || y > 2.55)) return
			e.preventDefault()
			canvas.setPointerCapture((held = e.pointerId))
			canvas.style.cursor = 'grabbing'
			if (step === 'fan') {
				rattle.unlock()
				spin = 0
				initial = angle
				previous = Math.atan2(z, y)
				travel = 0
				previousTime = e.timeStamp
			} else mark(Math.max(0.1, y))
			request()
		}
		function move(e: PointerEvent) {
			if (!room.ready || step === 'wake') return
			const position = hit(e)
			if (!position) return
			const { x, y, z } = position
			if (held === null) {
				const over = step === 'fan' ? Math.hypot(y, z) < 1.77 : Math.abs(x - SEED) < 1.01 && y < 2.55 && y > -0.38
				canvas.style.cursor = over ? 'grab' : 'default'
			} else if (e.pointerId === held) {
				if (step === 'fan') {
					if (Math.hypot(y, z) < 0.12) return
					const next = Math.atan2(z, y),
						diff = next - previous
					const da = Math.atan2(Math.sin(diff), Math.cos(diff))
					travel += da
					angle = initial + travel
					const dt = Math.max(8, e.timeStamp - previousTime) * 0.001
					spin = 0.45 * spin + 0.55 * clamp(da / dt, -2.48, 2.48)
					previous = next
					previousTime = e.timeStamp
				} else mark(Math.max(0.1, y))
				request()
			}
		}
		function up(e: PointerEvent) {
			if (held !== e.pointerId) return
			endGrab()
			if (step === 'fan') {
				if (e.type === 'pointerup' && Math.abs(travel) < 0.036) flick()
				else {
					if (e.timeStamp - previousTime > 135 || reduce.current) spin = 0
					live.current.onSpin()
				}
			}
			request()
		}
		function visibility() {
			last = 0
			request()
		}
		const observer = new ResizeObserver(fit)
		observer.observe(host)
		fit()
		refresh.current = request
		capture.current = () => {
			if (!room.ready || !at) return null
			room.draw(at, 0, angle, source)
			return canvas.toDataURL('image/jpeg', 0.91)
		}
		live.current.controls.current = { flick }
		canvas.addEventListener('pointerdown', down)
		canvas.addEventListener('pointermove', move)
		canvas.addEventListener('pointerup', up)
		canvas.addEventListener('pointercancel', up)
		canvas.addEventListener('lostpointercapture', up)
		document.addEventListener('visibilitychange', visibility)
		return () => {
			observer.disconnect()
			endGrab()
			document.removeEventListener('visibilitychange', visibility)
			cancelAnimationFrame(frame)
			live.current.controls.current = null
			rattle.dispose()
			room.dispose()
		}
	}, [])
	useEffect(() => refresh.current(), [props.shot, props.source, calm])
	return <div className="tf-engine" ref={mount} role="img" aria-label={props.label} />
}
