import { useIgnition } from '~/components/cabinet/ignition'
import { sparkIntensity } from './model'
import { useCallback, useEffect, useRef, useState } from 'react'
import { useIncomingShareState } from '~/components/experiences/useShareableState'
import { haptic, markWorldContact } from '~/lib/app-bridge'
import { isWorldPaused } from '~/lib/world-playback'
import { useWorldReducedMotion, worldPrefersReducedMotion } from '~/lib/world-motion'
import { readDriveLink } from './share-pose'
import { useMechanisms } from './MechanismControls'
import { atCrank, scrubTransmission, sparkCue } from './driveline'
import { journey, setup, type Place, type Setup } from './journey'
import type { SystemId } from './parts'
import { WALK_END } from './force'
import { createBrakeState } from './brake-model'
import { Descent, readDescentView, type DescentView } from './descent'

type Update = Partial<Setup>
const ease = (t: number) => t * t * (3 - 2 * t)
/** Seconds for the unattended walk from the piston to the road. */
const WALK_SECONDS = 22
/** Rest at every stop, then move on to the next. Starts late so that the camera can arrive first. */
const stroll = (t: number) => {
	const w = Math.max(0, -0.4 + t * (WALK_END + 0.4)),
		stop = Math.floor(w)
	return stop + ease(Math.max(0, (w - stop - 0.6) / 0.4))
}

/** A direct visit and a history/step jump start from the same mechanical
 * configuration. Demo animations are interruptible, including halfway back. */
export function useDrive() {
	const incoming = useIncomingShareState()
	const reduced = useWorldReducedMotion()
	const [initial] = useState(() => {
		const query = new URLSearchParams(typeof window === 'undefined' ? '' : location.search)
		return readDriveLink(incoming, query, worldPrefersReducedMotion())
	})
	const { capture } = initial
	const [s, set] = useState(initial.s)
	const [cut, setCut] = useState(0)
	const [descentView, inspectDescent] = useState<DescentView | undefined>(() =>
		initial.s.place === 'descent' ? readDescentView(initial.source) : undefined,
	)
	const [descent, setDescent] = useState(() => initial.s.place === 'descent' ? new Descent(initial.source) : undefined)
	const requestedShot = useRef(0),
		previous = useRef<Setup>(s)
	const [restart, setRestart] = useState(0)
	const m = useMechanisms(s, restart, initial.pose)
	const angleRef = useRef(s.crank),
		unwrappedAngleRef = useRef((initial.pose.drive.inputAngle * 180) / Math.PI)
	const ignition = useIgnition(s.place === 'spark' && !capture, angleRef)
	const transmissionRef = useRef(initial.pose.drive)
	const pausedRef = useRef(s.paused),
		interactionRef = useRef(false),
		walkRef = useRef(s.walk)
	const animation = useRef(0),
		latest = useRef(s)
	const moving = useRef<(keyof Setup)[]>([])
	latest.current = s
	const cancel = useCallback(() => {
		cancelAnimationFrame(animation.current)
		animation.current = 0
		moving.current = []
	}, [])
	useEffect(() => cancel, [cancel])
	useEffect(() => {
		if (!reduced) return
		cancel()
		pausedRef.current = true
		set((old) => ({ ...old, paused: true, crank: angleRef.current }))
	}, [reduced, cancel])
	const animate = useCallback(
		(seconds: number, value: (t: number) => Update, pace = ease) => {
			cancel()
			if (reduced || capture || pausedRef.current) {
				set((old) => ({ ...old, ...value(1) }))
				return
			}
			moving.current = Object.keys(value(0)) as (keyof Setup)[]
			let progress = 0,
				last = 0
			const draw = (now: number) => {
				const elapsed = last ? Math.min(0.14, (now - last) / 1000) : 0
				last = now
				if (pausedRef.current || isWorldPaused() || document.hidden) {
					animation.current = requestAnimationFrame(draw)
					return
				}
				progress += elapsed / seconds
				const patch = value(pace(Math.min(1, progress)))
				set((old) => ({ ...old, ...patch }))
				animation.current = progress < 1 ? requestAnimationFrame(draw) : 0
				if (!animation.current) moving.current = []
			}
			animation.current = requestAnimationFrame(draw)
		},
		[reduced, capture, cancel],
	)

	const enter = useCallback(
		(place: Place, bench: SystemId = 'powertrain', assembly = '', reset = false, view?: DescentView) => {
			cancel()
			const before = latest.current,
				next = setup(place, bench)
			const leaveBench = place === 'free' && before.place === 'workshop'
			previous.current = before
			next.assembly = assembly
			next.paused ||= reduced || capture
			const replay = place === 'descent' ? new Descent(initial.s.place === 'descent' ? initial.source : {}, false) : undefined
			if (replay && view === 'energy') {
				replay.seek(replay.end)
				next.shown = true
			}
			setDescent(replay)
			inspectDescent(view)
			if (!reset && place === 'gear' && before.place === 'bank') next.crank = angleRef.current
			if (!reset && place === 'brake' && before.place === 'turn') {
				next.wheel = before.wheel
				next.sspd = before.sspd
			}
			if (!reset && place === 'spark' && before.place === 'layers') Object.assign(next, sparkCue(next.rpm))
			if (!reset && ((place === 'piston' && before.place === 'spark') || (place === 'bank' && before.place === 'piston'))) {
				next.rpm = before.rpm
				next.slow = before.place === 'spark' ? Math.max(40, Math.min(100, before.slow / 2)) : before.slow
			}
			if (!reset && place === 'shaft' && before.place === 'gear' && typeof before.gear === 'number') next.gear = before.gear
			if (!reset && (place === 'diff' || place === 'tyre') && before.place === 'shaft') {
				const speed = transmissionRef.current.speedKmh
				if (speed > 0) next.sspd = Math.min(place === 'tyre' ? 60 : 15, speed)
			}
			if (!reset && place === 'tyre' && before.place === 'diff') next.sspd = before.sspd
			if (!reset && place === 'turn' && before.place === 'tyre') next.sspd = Math.min(15, before.sspd)
			if (place === 'spark' && next.paused) next.crank = 18
			// On the way out the line stays as it was until the camera has left.
			if (place === 'shaft') walkRef.current = next.walk
			if (place === 'workshop' && bench === 'brakes') next.bspd = 0
			if (place === 'workshop' && bench === 'steering') next.wheel = 180
			if (!reset && !next.paused) {
				if (place === 'layers') next.explode = 0
				if (place === 'workshop') next.parts = 0
				if (place === 'restore' || leaveBench) next.explode = 1
			}
			// Carry the running shaft through matching cuts. A fresh ignition shot
			// is cued near BDC so the first spark lands just after the dolly in.
			const carry =
				!reset &&
				!next.paused &&
				((place === 'piston' && before.place === 'spark') ||
					(place === 'bank' && before.place === 'piston') ||
					(place === 'shaft' && before.place === 'gear') ||
					(place === 'diff' && before.place === 'shaft'))
			if (!carry) {
				transmissionRef.current = atCrank(next.gear, next.crank, next.rpm)
				angleRef.current = unwrappedAngleRef.current = next.crank
			}
			pausedRef.current = next.paused
			interactionRef.current = false
			if (place === 'brake' || place === 'spring' || place === 'workshop') {
				m.brakeRef.current = createBrakeState(next.bspd)
				setRestart((n) => n + 1)
			}
			setCut(++requestedShot.current)
			latest.current = next
			set(next)
			if (reset || next.paused) return
			// The first moving fastener supplies the click and haptic on the next frame.
			if (place === 'layers' || place === 'restore' || place === 'workshop') markWorldContact()
			if (place === 'layers') animate(1.6, (t) => ({ explode: t }), (t) => t)
			if (place === 'restore' || leaveBench) animate(leaveBench ? 1.36 : 1.6, (t) => ({ explode: 1 - t }), (t) => t)
			if (place === 'workshop') animate(1.6, (t) => ({ parts: t }))
		},
		[animate, cancel, capture, reduced, m.brakeRef, initial],
	)

	const update = useCallback(
		(patch: Update, experiment = false) => {
			// Taking over a parameter cancels its demonstration. Pausing it, changing
			// the playback ratio or opening a part card must preserve the trajectory.
			if (moving.current.some((key) => key in patch)) cancel()
			const old = latest.current
			if (old.place === 'spark') ignition(patch, sparkIntensity(patch.crank ?? 0, old.rpm))
			if (patch.gear !== undefined && patch.gear !== old.gear) haptic('tap')
			if (patch.crank !== undefined) {
				const angle = patch.crank
				transmissionRef.current = scrubTransmission(transmissionRef.current, angle - angleRef.current)
				unwrappedAngleRef.current += angle - angleRef.current
				angleRef.current = angle
				patch.paused = true
			}
			if (patch.paused !== undefined) {
				pausedRef.current = patch.paused
				if (patch.paused && patch.crank === undefined) patch.crank = angleRef.current
			}
			if (patch.gear !== undefined && pausedRef.current) transmissionRef.current = atCrank(patch.gear, unwrappedAngleRef.current, old.rpm)
			if (experiment && journey[old.place].after) patch.shown = true
			set((prev) => ({ ...prev, ...patch }))
		},
		[cancel, ignition],
	)

	const show = useCallback(() => {
		const now = latest.current
		if (now.place === 'descent' && descent) {
			descent.seek(reduced ? descent.end : 0)
			update({ shown: true, paused: reduced })
			return
		}
		update({ shown: true, paused: reduced })
		if (now.place === 'bay') animate(1.45, (t) => ({ rpm: Math.round(800 + 2400 * t) }))
		if (now.place === 'gear') update({ gear: 3, shown: true })
		if (now.place === 'diff') animate(1.3, (t) => ({ wheel: Math.round(540 * t) }))
		if (now.place === 'brake') update({ pedal: 300, shown: true })
	}, [animate, reduced, update, descent])
	// One stop per experiment. A reader who has already shifted or braked owns the controls.
	// Direct visits must keep their saved positions, even if the link is still playing.
	useEffect(() => {
		if (!cut || reduced || capture || s.paused || s.shown || (s.place !== 'gear' && s.place !== 'brake')) return
		const demo = window.setTimeout(() => {
			if (!interactionRef.current && !document.hidden && !isWorldPaused() && requestedShot.current === cut) show()
		}, 1950)
		return () => window.clearTimeout(demo)
	}, [cut, reduced, capture, s.place, s.paused, s.shown, show])
	const finishDescent = useCallback(() => {
		if (latest.current.place === 'descent') update({ paused: true }, true)
	}, [update])
	const seekDescent = (seconds: number) => {
		descent?.seek(seconds)
		finishDescent()
	}
	const play = () => {
		if (descent?.ended) descent.seek(0)
		update({ paused: !s.paused }, !!descent)
	}
	const replay = useCallback(() => {
		const old = latest.current
		if (old.place === 'brake' || old.place === 'spring') {
			setRestart((n) => n + 1)
			update({ paused: false, ...(old.place === 'brake' && !old.pedal ? { shown: false } : {}) })
			return
		}
		if (old.place === 'shaft') {
			if (reduced) return update({ walk: 0 })
			update({ paused: false, walk: 0 })
			animate(WALK_SECONDS, (t) => ({ walk: stroll(t) }), (t) => t)
			return
		}
		if (old.place === 'spark') {
			update({ crank: 670, slow: sparkCue(old.rpm).slow })
			update({ paused: false })
		}
	}, [update, animate, reduced])
	const separate = useCallback(() => {
		const old = latest.current
		const key = old.place === 'workshop' ? 'parts' : 'explode'
		const amount = old[key],
			target = amount > 0.5 ? 0 : 1
		animate(1.5, (t) => ({ [key]: amount + (target - amount) * t }))
	}, [animate])
	return {
		s,
		cut,
		source: initial.source,
		previous: previous.current.place,
		departure: previous.current,
		requestedShot,
		m,
		descent,
		descentView,
		inspectDescent,
		seekDescent,
		finishDescent,
		play,
		capture,
		reduced,
		enter,
		update,
		show,
		replay,
		separate,
		cancel,
		pausedRef,
		angleRef,
		unwrappedAngleRef,
		transmissionRef,
		interactionRef,
		walkRef,
	}
}
export type Drive = ReturnType<typeof useDrive>
