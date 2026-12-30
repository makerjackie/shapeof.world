import type { Shot } from './camera'
import {
	clamp,
	createDescent,
	EXAMPLE_MS,
	ignitionOffset,
	ignitionPosition,
	MAX_MS,
	smooth,
	timeRate,
	TURN_PREVIEW,
	type Chapter,
} from './descent'
import { Attitude, compareEntry, ENTRY_SECONDS, gridForecast, PULSE_RATE, START_ANGLE, TURN, type Side } from './passage'
import { attempt, trialSetup, TRIES } from './practice'
import type { Entry, Status } from './selection'
import { sound } from './sound'
import { createTheatre } from './theatre'
import { pinPath } from './trails'

type Gesture = { id: number; x: number; y: number; start: number; wasPlaying: boolean; moved: boolean }
const HOME_SECONDS = 9.6
const LAST_LINE = 0.645
const turnAngle = (x: number) => Math.atan2(Math.sin(x), Math.cos(x))

export function player(host: HTMLDivElement, pin: HTMLDivElement, initial: Entry, reduced: boolean, publish: (value: Status) => void) {
	const descent = createDescent()
	const heatTable = compareEntry(),
		forecast = gridForecast()
	const setups = new Map<number, ReturnType<typeof trialSetup>>()
	const setup = (n: number) => {
		if (!setups.has(n)) setups.set(n, trialSetup(n))
		return setups.get(n)!
	}
	let frame = 0,
		freed = false,
		last = 0
	const shell = host.closest('[data-panel-open]')
	const paused = () => document.hidden || shell?.getAttribute('data-panel-open') === 'true'
	const repaint = () => {
		if (!frame && !freed && !paused()) frame = requestAnimationFrame(tick)
	}
	const studio = createTheatre(host, descent, repaint, () => reduced)
	const audio = sound()
	let shot: Shot = { chapter: 'drop', run: descent.ideal, offset: 0, time: descent.start }
	let playing = false,
		shown = false,
		faster = false
	let transition = 1,
		stopAt = descent.end,
		lastPublish = 0,
		homeFrom = descent.end
	let caption: HTMLElement | null = null
	let drag: Gesture | null = null
	let animateFrom = 0,
		animateTo = 0,
		tween = 1
	let attitude = new Attitude(),
		autoBrake = Infinity
	let fin = 0,
		demonstrator = false,
		startedAt: number | null = null
	let width = host.clientWidth,
		height = host.clientHeight

	function status(): Status {
		const { run, chapter, offset, time, attempt: a } = shot
		const arrived = a && time >= a.time
		return {
			chapter,
			offset,
			shown: chapter === 'home' ? (shot.returnProgress ?? 1) >= LAST_LINE : shown,
			playing,
			ended: time >= stopAt,
			accelerated: faster,
			result: a ? (arrived ? a.outcome : undefined) : run.outcome,
			value: a ? (a.outcome === 'climb' ? a.clearance : a.speed) : (run.stop?.h ?? run.touchdown?.speed ?? 0),
			elapsed: chapter === 'drop' ? time - descent.start : time,
			angle: turnAngle(attitude.angle),
			spin: attitude.steps,
			braking: !!shot.braking,
			speed: shot.entry?.speed ?? 0,
			heat: shot.entry?.heat ?? 0,
			fin,
			miss: shot.fin?.miss ?? 0,
			trial: a?.trial ?? 1,
			ignition: a?.ignition ?? null,
			demonstrator,
		}
	}
	function sync() {
		audio.syncPause(!!paused(), shot.chapter, playing)
		publish(status())
		lastPublish = performance.now()
	}
	function placePin(u: number) {
		const { x, mid, reach } = pinPath(width, height)
		pin.style.transform = `translate3d(${x}px,${mid + reach * u}px,0)`
	}
	function select(ms: number, atContact: boolean) {
		const offset = clamp(Math.round(ms), -MAX_MS, MAX_MS)
		if (shot.offset !== offset) {
			shot.run = offset === 0 ? descent.ideal : descent.fly(offset)
			shot.offset = offset
		}
		const { run } = shot
		stopAt = run.outcomeTime + (run.stop ? TURN_PREVIEW : run.outcome === 'crash' ? 0.16 : 2.5)
		const approach = run.stop ? 0 : run.outcome === 'crash' ? 0.39 : 0.28
		shot.time = run.outcomeTime - (atContact ? approach : 1.38)
		if (reduced) shot.time = stopAt
	}
	function steer(u: number) {
		fin = clamp(u, -1, 1)
		shot.fin = forecast.estimate(fin)
	}
	function pulse(side: Side) {
		if (!attitude.fire(side)) return
		if (side < 0) {
			shot.leftAge = 0
			shot.leftAngle = turnAngle(attitude.angle)
		} else {
			shot.rightAge = 0
			shot.rightAngle = turnAngle(attitude.angle)
		}
		playing = true
	}
	function nozzle(side: Side) {
		if (shot.chapter !== 'flip') return
		shown = true
		autoBrake = Infinity
		transition = 1
		pulse(side)
		sync()
		repaint()
	}
	function spin(dt: number) {
		if (shot.time + dt >= autoBrake) {
			const first = autoBrake - shot.time
			attitude.advance(first)
			pulse(-1)
			autoBrake = Infinity
			dt -= first
			shot.time += first
		}
		attitude.advance(dt)
		shot.time += dt
		shot.angle = turnAngle(attitude.angle)
		shot.leftAge = (shot.leftAge ?? 1) + dt
		shot.rightAge = (shot.rightAge ?? 1) + dt
		playing = attitude.turning || Math.min(shot.leftAge, shot.rightAge) < 0.76
	}

	function entryBurn(enabled: boolean, elapsed?: number) {
		shot.braking = enabled
		stopAt = ENTRY_SECONDS
		shot.time = clamp(elapsed ?? (reduced ? stopAt : 0), 0, stopAt)
		playing = shot.time < stopAt && !reduced
		shot.entry = heatTable(enabled, shot.time)
	}
	function compare() {
		if (shot.chapter !== 'entry') return
		transition = 1
		shown = true
		entryBurn(!shot.braking)
		sync()
		repaint()
	}

	// Use wall time, including the fractional frame between a paint and a
	// press. Measured in the local visible tab, excluding any hidden interval.
	function trialClock(now: number) {
		if (startedAt === null) startedAt = now - shot.time * 1000
		return clamp((now - startedAt) / 1000, 0, stopAt)
	}
	function beginTrial(n: number, fireAt: number | null, elapsed: number, auto: boolean) {
		shot.attempt = attempt(setup(n), fireAt)
		stopAt = shot.attempt.end
		shot.time = clamp(elapsed, 0, stopAt)
		startedAt = null
		playing = auto && shot.time < stopAt
	}
	function ignite(now = performance.now()) {
		const a = shot.attempt
		if (!a || shot.chapter !== 'fire') return
		if (shot.time >= a.time) {
			const n = demonstrator ? a.trial : (a.trial % TRIES) + 1
			beginTrial(n, null, 0, true)
			shown = false
			demonstrator = false
			transition = 1
		} else if (!playing) {
			playing = true
			startedAt = null
		} else if (a.ignition === null) {
			const stamp = performance.now()
			if (!Number.isFinite(now) || now > stamp || now < stamp - 2000) now = stamp
			const when = transition < 1 ? 0 : trialClock(now)
			transition = 1
			beginTrial(a.trial, when, when, true)
			startedAt = now - when * 1000
			shown = true
		}
		sync()
		repaint()
	}

	function enter(chapter: Chapter, opening = false) {
		const since = shot.attempt?.outcome === 'landed' ? shot.time - shot.attempt.time : -1
		studio.begin()
		if (caption) {
			resizeObserver.unobserve(caption)
			caption = null
		}
		transition = reduced || opening ? 1 : 0
		tween = 1
		drag = null
		playing = shown = demonstrator = faster = false
		shot = { chapter, run: descent.ideal, offset: 0, time: 0 }
		const elapsed = opening ? initial.elapsed : -1
		switch (chapter) {
			case 'drop': {
				stopAt = descent.end
				shot.time = clamp(descent.start + (elapsed >= 0 ? elapsed : reduced ? 3.4 : 0), descent.start, stopAt)
				playing = elapsed < 0 && !reduced
				break
			}
			case 'flip': {
				attitude = new Attitude(opening ? initial.angle : START_ANGLE, opening && !reduced ? initial.spin : 0)
				autoBrake = Infinity
				shot.angle = attitude.angle
				shown = opening && (initial.pulsed || initial.spin !== 0)
				stopAt = Infinity
				playing = attitude.turning
				break
			}
			case 'entry': {
				entryBurn(opening ? initial.braking : true, elapsed >= 0 ? elapsed : undefined)
				shown = !shot.braking
				break
			}
			case 'steer': {
				steer(opening ? initial.fin : 0)
				stopAt = Infinity
				shown = fin !== 0
				break
			}
			case 'burn': {
				playing = !reduced
				select(opening ? initial.offset : -EXAMPLE_MS, false)
				placePin(ignitionPosition(shot.offset))
				break
			}
			case 'fire': {
				beginTrial(opening ? initial.trial : 1, opening ? initial.ignition : null, elapsed, !reduced)
				demonstrator = opening && initial.demonstrator
				shown = shot.attempt?.ignition != null || shot.time >= shot.attempt!.time
				break
			}
			case 'home': {
				// Continue a completed practice landing without a second impact.
				// Otherwise include the last second of the reference approach.
				homeFrom = descent.ideal.outcomeTime + (since >= 0 ? since : -1)
				stopAt = Math.max(homeFrom, descent.ideal.outcomeTime) + HOME_SECONDS
				shot.returnProgress = opening || reduced ? 1 : 0
				playing = shot.returnProgress === 0
				shot.time = playing ? homeFrom : stopAt
				break
			}
		}
		last = 0
		sync()
		repaint()
	}
	function moveTo(target: number) {
		playing = false
		shown = true
		transition = 1
		const burn = shot.chapter === 'burn'
		animateFrom = burn ? ignitionPosition(shot.offset) : fin
		animateTo = burn ? ignitionPosition(target) : target
		tween = reduced ? 1 : 0
		if (reduced) {
			if (burn) {
				select(target, true)
				placePin(animateTo)
			} else steer(target)
		}
		sync()
		repaint()
	}
	function show() {
		switch (shot.chapter) {
			case 'flip':
				if (reduced) {
					attitude = new Attitude(START_ANGLE + TURN)
					shot.angle = attitude.angle
					playing = false
				} else {
					pulse(1)
					autoBrake = shot.time + TURN / PULSE_RATE
				}
				break
			case 'entry':
				compare()
				return
			case 'steer':
				moveTo(forecast.aim)
				return
			case 'burn':
				moveTo(0)
				return
			case 'fire': {
				const trial = setup(shot.attempt!.trial)
				demonstrator = true
				beginTrial(trial.trial, trial.aim, Math.max(0, trial.aim - 1.36), !reduced)
				if (reduced) shot.time = stopAt
				break
			}
			default:
				return
		}
		shown = true
		transition = 1
		sync()
		repaint()
	}
	function cycle() {
		if (shot.chapter === 'steer') moveTo(Math.abs(shot.fin!.miss) < 14 ? 0 : forecast.aim)
		if (shot.chapter === 'burn') moveTo(shot.run.stop ? EXAMPLE_MS : shot.run.outcome === 'crash' ? 0 : -EXAMPLE_MS)
	}
	function advance(now: number, dt: number) {
		const { chapter, run } = shot
		let changed = false
		if (chapter === 'flip') spin(dt)
		else if (chapter === 'home') {
			const before = shot.returnProgress ?? 0
			shot.time = Math.min(stopAt, shot.time + dt)
			shot.returnProgress = (shot.time - homeFrom) / (stopAt - homeFrom)
			changed = before < LAST_LINE && shot.returnProgress >= LAST_LINE
			playing = shot.time < stopAt
		} else {
			const rate = chapter === 'drop' ? timeRate(run, shot.time) : 1
			const accelerated = rate > 1.01
			if (faster !== accelerated) {
				faster = accelerated
				changed = true
			}
			const prior = shot.time
			shot.time = chapter === 'fire' ? trialClock(now) : Math.min(shot.time + dt * rate, stopAt)
			if (chapter === 'entry') shot.entry = heatTable(!!shot.braking, shot.time)
			if (shot.attempt && prior < shot.attempt.time && shot.time >= shot.attempt.time) {
				changed = true
			}
			if (shot.time >= stopAt) playing = false
		}
		if (
			!playing ||
			changed ||
			((chapter === 'entry' || chapter === 'flip' || chapter === 'fire' || chapter === 'drop') && now - lastPublish >= 97)
		)
			sync()
	}
	function tick(now: number) {
		frame = 0
		const dt = last && host.dataset.ready ? clamp((now - last) / 1000, 0, 0.06) : 0
		last = now
		if (transition < 1) {
			transition = Math.min(1, transition + dt / 1.16)
		} else if (tween < 1) {
			tween = Math.min(1, tween + dt / 0.98)
			const u = animateFrom + (animateTo - animateFrom) * (0.5 - 0.5 * Math.cos(tween * Math.PI))
			if (shot.chapter === 'burn') {
				select(ignitionOffset(u), true)
				placePin(u)
				if (tween === 1) playing = !reduced
			} else steer(u)
			sync()
		} else if (playing && host.dataset.ready) advance(now, dt)
		// Measure after the new heading mounts. On short phones the two
		// lines of copy can occupy more than a third of the viewport.
		if (shot.chapter === 'drop' && !caption && host.dataset.scene === 'drop') {
			caption = host.parentElement?.querySelector<HTMLElement>('.rl-copy') ?? null
			if (caption) {
				resizeObserver.observe(caption)
				measureTitle()
			}
		}
		studio.draw(shot, transition)
		if (shot.chapter === 'steer') {
			const { x, y } = studio.grip
			pin.style.transform = `translate3d(${x}px,${y}px,0)`
		}
		pin.style.opacity = String(smooth(0.79, 1, transition))
		audio.update(shot, playing && transition === 1, smooth(0.05, 1, transition))
		if (playing || transition < 1 || tween < 1) repaint()
		else last = 0
	}
	function toggle(wasPlaying = playing) {
		if (shot.chapter !== 'drop') return
		if (shot.time >= descent.end) shot.time = descent.start
		playing = !wasPlaying
		sync()
		repaint()
	}
	function down(event: PointerEvent) {
		if (drag || event.button !== 0 || !event.isPrimary) return
		if (shot.chapter === 'flip' && transition > 0.99) {
			const rect = host.getBoundingClientRect()
			const [left, right] = studio.pods.map((p) => Math.hypot(p.x - event.clientX + rect.left, p.y - event.clientY + rect.top))
			if (Math.min(left, right) <= Math.max(25, height * 0.036)) nozzle(left < right ? -1 : 1)
			return
		}
		if (shot.chapter === 'fire') {
			if (!shot.attempt || shot.time < shot.attempt.time) ignite(event.timeStamp)
			return
		}
		if (!['drop', 'steer', 'burn'].includes(shot.chapter)) return
		transition = tween = 1
		const start = shot.chapter === 'drop' ? shot.time : shot.chapter === 'steer' ? fin : ignitionPosition(shot.offset)
		drag = { id: event.pointerId, x: event.clientX, y: event.clientY, start, wasPlaying: playing, moved: false }
		playing = false
		;(event.currentTarget as HTMLElement).setPointerCapture(event.pointerId)
		sync()
		repaint()
	}
	function move(event: PointerEvent) {
		if (!drag || drag.id !== event.pointerId) return
		const dx = event.clientX - drag.x,
			dy = event.clientY - drag.y
		if (!drag.moved && Math.hypot(dx, dy) < 3) return
		drag.moved = true
		if (shot.chapter === 'drop') {
			const delta = Math.abs(dx) >= Math.abs(dy) ? dx / width : dy / height
			shot.time = clamp(drag.start + delta * (descent.end - descent.start) * 1.25, descent.start, descent.end)
			faster = false
		} else if (shot.chapter === 'steer') {
			shown = true
			steer(drag.start + dx / Math.min(width * 0.396, height * 0.445))
		} else {
			shown = true
			const u = clamp(drag.start + dy / pinPath(width, height).reach, -1, 1)
			const offset = ignitionOffset(u)
			if (offset !== shot.offset) select(offset, true)
			placePin(u)
		}
		sync()
		repaint()
	}
	function up(event: PointerEvent) {
		if (!drag || drag.id !== event.pointerId) return
		const { wasPlaying, moved } = drag
		drag = null
		if (shot.chapter === 'drop') {
			if (!moved && event.type === 'pointerup') toggle(wasPlaying)
		} else if (!moved && event.type === 'pointerup' && event.currentTarget === pin) cycle()
		else if (shot.chapter === 'burn' && (moved || wasPlaying)) playing = !reduced
		sync()
		repaint()
	}

	function key(event: KeyboardEvent) {
		if (event.altKey || event.ctrlKey || event.metaKey || event.isComposing) return
		const horizontal = event.key === 'ArrowLeft' || event.key === 'ArrowRight'
		if (!horizontal && event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return
		if (horizontal && shot.chapter !== 'steer') return
		const dir = event.key === 'ArrowUp' || event.key === 'ArrowLeft' ? -1 : 1
		if (shot.chapter === 'burn') {
			shown = true
			tween = transition = 1
			const ms = shot.offset + dir * (event.shiftKey ? 1 : Math.abs(shot.offset) > 15 ? 10 : 2)
			select(ms, true)
			placePin(ignitionPosition(shot.offset))
			playing = !reduced
		} else if (shot.chapter === 'steer') {
			shown = true
			tween = transition = 1
			steer(fin + dir * (event.shiftKey ? 0.005 : 0.03))
		} else if (shot.chapter === 'drop') {
			playing = faster = false
			shot.time = clamp(shot.time + dir * 0.5, descent.start, descent.end)
		} else return
		event.preventDefault()
		sync()
		repaint()
	}
	function fireKey(e: KeyboardEvent) {
		if (shot.chapter !== 'fire' || e.key !== ' ' || e.defaultPrevented || e.repeat || e.altKey || e.ctrlKey || e.metaKey) return
		if (e.target instanceof Element && e.target.closest('button, a, input, textarea, [role=dialog]')) return
		if (document.querySelector('dialog[open]') || host.closest('[inert],[data-panel-open=true]')) return
		e.preventDefault()
		ignite(e.timeStamp)
	}
	function measureTitle() {
		const box = caption?.getBoundingClientRect()
		if (box && box.height > 0 && height > 0) shot.titleFloor = (box.bottom - host.getBoundingClientRect().top + 12) / height
	}
	function resize() {
		const w = host.clientWidth, h = host.clientHeight
		// A new line break in the caption only changes framing. Don't
		// reallocate the WebGL drawing buffer unless the host also changed.
		if (width !== w || height !== h) {
			width = w
			height = h
			studio.resize()
		}
		measureTitle()
		if (shot.chapter === 'burn') placePin(ignitionPosition(shot.offset))
		repaint()
	}
	function visibility() {
		last = 0
		startedAt = null
		audio.syncPause(!!paused(), shot.chapter, playing)
		if (paused()) {
			cancelAnimationFrame(frame)
			frame = 0
		} else repaint()
	}
	const resizeObserver = new ResizeObserver(resize)
	resizeObserver.observe(host)
	for (const el of [host, pin]) {
		el.addEventListener('pointerdown', down)
		el.addEventListener('pointermove', move)
		el.addEventListener('pointerup', up)
		el.addEventListener('pointercancel', up)
		el.addEventListener('keydown', key)
	}
	const overlays = new MutationObserver(repaint)
	if (shell) overlays.observe(shell, { attributes: true, attributeFilter: ['data-overlays-hidden'] })
	const panels = new MutationObserver(visibility)
	if (shell) panels.observe(shell, { attributes: true, attributeFilter: ['data-panel-open'] })
	document.addEventListener('visibilitychange', visibility)
	window.addEventListener('keydown', fireKey, true)
	enter(initial.chapter, true)
	return {
		enter,
		status,
		cycle,
		toggle,
		show,
		nozzle,
		compare,
		ignite,
		motion(calm: boolean) {
			if (calm === reduced) return
			reduced = calm
			if (!calm) return
			transition = tween = 1
			playing = faster = false
			if (shot.chapter === 'home') {
				shot.returnProgress = 1
				shot.time = stopAt
			}
			if (shot.chapter === 'fire' && shot.attempt?.ignition != null) shot.time = stopAt
			if (shot.chapter === 'entry') entryBurn(!!shot.braking)
			if (shot.chapter === 'flip') {
				autoBrake = Infinity
				attitude = new Attitude(shot.angle)
				shot.leftAge = shot.rightAge = 1
			}
			sync()
			repaint()
		},
		capture: () => studio.capture(shot, transition),
		dispose() {
			freed = true
			cancelAnimationFrame(frame)
			resizeObserver.disconnect()
			overlays.disconnect()
			panels.disconnect()
			document.removeEventListener('visibilitychange', visibility)
			window.removeEventListener('keydown', fireKey, true)
			for (const el of [host, pin]) {
				el.removeEventListener('pointerdown', down)
				el.removeEventListener('pointermove', move)
				el.removeEventListener('pointerup', up)
				el.removeEventListener('pointercancel', up)
				el.removeEventListener('keydown', key)
			}
			audio.dispose()
			studio.dispose()
		},
	}
}
