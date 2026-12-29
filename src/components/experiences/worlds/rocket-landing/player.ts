import type { Shot } from './camera'
import {
	clamp,
	createDescent,
	EXAMPLE_MS,
	ignitionOffset,
	ignitionPosition,
	MAX_MS,
	timeRate,
	TURN_PREVIEW,
	type Chapter,
	type Flight,
} from './descent'
import { createTheatre } from './theatre'
import { pinPath } from './trails'

export type Status = {
	chapter: Chapter
	offset: number
	shown: boolean
	playing: boolean
	ended: boolean
	accelerated: boolean
	result?: Flight['outcome']
	value: number
	elapsed: number
}

type Gesture = { id: number; x: number; y: number; start: number; wasPlaying: boolean; moved: boolean }
export type Entry = { chapter: Chapter; offset: number; elapsed: number }

export function player(
	host: HTMLDivElement,
	pin: HTMLDivElement,
	initial: Entry,
	reduced: boolean,
	publish: (value: Status) => void,
) {
	const descent = createDescent()
	let frame = 0,
		freed = false,
		last = 0
	const repaint = () => {
		if (!frame && !freed) frame = requestAnimationFrame(tick)
	}
	const studio = createTheatre(host, descent, repaint)
	const shot: Shot = { chapter: 'drop', run: descent.ideal, offset: 0, time: descent.start }
	let playing = false,
		shown = false,
		faster = false
	let transition = 1,
		stopAt = descent.end
	let drag: Gesture | null = null
	let animateFrom = 0,
		animateTo = 0,
		tween = 1

	function sync() {
		const { run, chapter, offset, time } = shot
		publish({
			chapter,
			offset,
			shown,
			playing,
			ended: time >= stopAt,
			accelerated: faster,
			result: run.outcome,
			value: run.stop?.h ?? run.touchdown?.speed ?? 0,
			elapsed: time - descent.start,
		})
	}
	function placePin(u: number) {
		const { x, mid, reach } = pinPath(host.clientWidth, host.clientHeight)
		pin.style.transform = `translate3d(${x}px,${mid + reach * u}px,0)`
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
			select(ignitionOffset(u), true)
			placePin(u)
			if (tween === 1) release()
		} else if (playing) {
			const rate = shot.chapter === 'drop' ? timeRate(shot.run, shot.time) : 1
			shot.time = Math.min(shot.time + dt * rate, stopAt)
			if (faster !== rate > 1.01) {
				faster = rate > 1.01
				sync()
			}
			if (shot.time >= stopAt) {
				playing = false
				sync()
			}
		}
		studio.draw(shot, transition)
		if (playing || transition < 1 || tween < 1) repaint()
		else last = 0
	}

	function select(ms: number, atContact: boolean) {
		const offset = clamp(Math.round(ms), -MAX_MS, MAX_MS)
		if (shot.offset !== offset) {
			shot.run = offset === 0 ? descent.ideal : descent.fly(offset)
			shot.offset = offset
		}
		const { run } = shot
		stopAt = run.outcomeTime + (run.stop ? TURN_PREVIEW : run.outcome === 'crash' ? 0.16 : 2.5)
		// While dragging, hold the early case at the turn and leave enough
		// approach in the late case for the impact speed to read on release.
		const approach = run.stop ? 0 : run.outcome === 'crash' ? 0.39 : 0.28
		shot.time = run.outcomeTime - (atContact ? approach : 1.38)
		if (reduced) shot.time = stopAt
		sync()
	}
	function enter(chapter: Chapter, opening = false) {
		studio.begin()
		transition = reduced || opening ? 1 : 0
		tween = 1
		drag = null
		shown = false
		faster = false
		playing = !reduced && chapter !== 'home'
		shot.chapter = chapter
		shot.run = descent.ideal
		shot.offset = 0
		if (chapter === 'burn') {
			select(opening ? initial.offset : -EXAMPLE_MS, false)
			placePin(ignitionPosition(shot.offset))
		} else {
			stopAt = descent.end
			const elapsed = opening && initial.elapsed >= 0 ? initial.elapsed : reduced ? 2.65 : 0
			shot.time = chapter === 'home' ? descent.end : clamp(descent.start + elapsed, descent.start, descent.end)
			if (opening && initial.elapsed >= 0) playing = false
		}
		sync()
		repaint()
	}
	function release() {
		playing = !reduced
		sync()
		repaint()
	}
	function moveTo(offset: number) {
		playing = false
		shown = true
		transition = 1
		animateFrom = ignitionPosition(shot.offset)
		animateTo = ignitionPosition(offset)
		tween = reduced ? 1 : 0
		if (reduced) {
			select(offset, true)
			placePin(animateTo)
		}
		sync()
		repaint()
	}

	function down(event: PointerEvent) {
		if (drag || event.button !== 0 || !event.isPrimary || shot.chapter === 'home') return
		transition = 1
		tween = 1
		const start = shot.chapter === 'drop' ? shot.time : ignitionPosition(shot.offset)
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
			const delta = Math.abs(dx) >= Math.abs(dy) ? dx / host.clientWidth : dy / host.clientHeight
			shot.time = clamp(drag.start + delta * (descent.end - descent.start) * 1.25, descent.start, descent.end)
			faster = false
			sync()
		} else {
			shown = true
			const u = clamp(drag.start + dy / pinPath(host.clientWidth, host.clientHeight).reach, -1, 1)
			const offset = ignitionOffset(u)
			if (offset !== shot.offset) select(offset, true)
			placePin(u)
		}
		repaint()
	}
	function up(event: PointerEvent) {
		if (!drag || drag.id !== event.pointerId) return
		const { wasPlaying, moved } = drag
		drag = null
		if (shot.chapter === 'drop') {
			if (!moved && event.type === 'pointerup') toggle(wasPlaying)
			else sync()
		} else if (moved) release()
		else if (event.currentTarget === pin) cycle()
		else if (wasPlaying) release()
		repaint()
	}
	function toggle(wasPlaying = playing) {
		if (shot.time >= descent.end) shot.time = descent.start
		playing = !wasPlaying
		sync()
		repaint()
	}
	function cycle() {
		moveTo(shot.run.stop ? EXAMPLE_MS : shot.run.outcome === 'crash' ? 0 : -EXAMPLE_MS)
	}
	function key(event: KeyboardEvent) {
		if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return
		if (shot.chapter === 'home') return
		event.preventDefault()
		const dir = event.key === 'ArrowUp' ? -1 : 1
		if (shot.chapter === 'burn') {
			shown = true
			tween = transition = 1
			const ms = shot.offset + dir * (event.shiftKey ? 1 : Math.abs(shot.offset) > 15 ? 10 : 2)
			select(ms, true)
			placePin(ignitionPosition(shot.offset))
			release()
		} else {
			playing = faster = false
			shot.time = clamp(shot.time + dir * 0.5, descent.start, descent.end)
			sync()
			repaint()
		}
	}
	function resize() {
		studio.resize()
		placePin(ignitionPosition(shot.offset))
		repaint()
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
	enter(initial.chapter, true)
	return {
		enter,
		cycle,
		toggle,
		show: () => moveTo(0),
		motion(calm: boolean) {
			reduced = calm
			if (!calm) return
			transition = tween = 1
			playing = faster = false
			sync()
			repaint()
		},
		capture: () => studio.capture(shot, transition),
		dispose() {
			freed = true
			cancelAnimationFrame(frame)
			resizeObserver.disconnect()
			for (const el of [host, pin]) {
				el.removeEventListener('pointerdown', down)
				el.removeEventListener('pointermove', move)
				el.removeEventListener('pointerup', up)
				el.removeEventListener('pointercancel', up)
				el.removeEventListener('keydown', key)
			}
			studio.dispose()
		},
	}
}
