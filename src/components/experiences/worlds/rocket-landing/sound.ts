import { SoundBank } from '~/lib/sound-bank'
import { recordings } from './recordings'
import { haptic } from '~/lib/app-bridge'
import { getSiteBgmController } from '~/lib/site-bgm'
import { ignitionArrival, soundField } from './acoustics'
import type { Shot } from './camera'

type Field = ReturnType<typeof soundField>

function mix(ctx: AudioContext) {
	const clips = new SoundBank(recordings)
	let audible = false
	return {
		open: () => clips.open(ctx),
		close: () => clips.close(),
		volume(level: number) {
			audible = level > 0
			if (!audible) clips.stop()
		},
		touch(impact: number) {
			if (audible) clips.play('touch', Math.min(1.06, .77 + .39 * impact), 1, 0, 'event')
		},
		cooling() {
			// Schedule only the three individual joints. A jump back to flight
			// or a pause discards every contact still on the audio clock.
			if (!audible) return
			for (const wait of [.51, 1.846, 4.73]) clips.play('tick', .51, 1, wait)
		},
		silenceClicks: () => clips.cancelShots(),
		update({ sea, pass, wind, motor, rush, water, fire }: Field) {
			if (!audible) return
			const air = wind ** 1.85
			const jet = motor + .14 * rush + .28 * fire
			const power = Math.min(1.36, Math.hypot(1.16 * air, 1.31 * pass, 1.04 * jet, .41 * sea + .29 * water))
			clips.bed('plume', power, .79 + .21 * Math.min(1, air + motor + pass), 4800 + 10100 * power)
		},
	}
}

export function sound() {
	const site = getSiteBgmController()
	let ctx: AudioContext | undefined, voices: ReturnType<typeof mix> | undefined
	let current: Shot['run'] | Shot['attempt']
	let arrival = Infinity,
		home = false,
		struck = false
	let last: Field | undefined
	let disposed = false,
		paused = false
	let touched = false
	function listen(event?: Event) {
		if (event?.isTrusted && event.type !== 'visibilitychange') touched = true
		if (disposed || !touched) return
		if (site.isMuted() || document.hidden || paused) {
			voices?.volume(0)
			if (site.isMuted()) voices?.silenceClicks()
			if (ctx?.state === 'running') void ctx.suspend().catch(() => {})
			return
		}
		try {
			if (!ctx && typeof AudioContext !== 'undefined') {
				ctx = new AudioContext({ latencyHint: 'interactive' })
				voices = mix(ctx)
			}
			if (touched) voices?.open()
			voices?.volume(1)
			if (last) voices?.update(last)
			if (ctx && ctx.state !== 'running') void ctx.resume().catch(() => {})
		} catch {
			// Audio hardware can be unavailable independently of WebGL.
		}
	}
	const unsubscribe = site.subscribe(listen)
	const events = ['pointerdown', 'keydown', 'touchend'] as const
	for (const event of events) window.addEventListener(event, listen, { capture: true, passive: true })
	document.addEventListener('visibilitychange', listen)
	return {
		syncPause(covered: boolean, chapter: Shot['chapter'], playing: boolean) {
			// Holding the opening shot or pressing Space also stops the sea.
			// At the end of the landing the waves are part of the live scene.
			const next = covered || (chapter === 'drop' && !playing)
			if (next === paused) return
			paused = next
			listen()
		},
		update(shot: Shot, playing: boolean, fade: number) {
			const flight = shot.attempt ?? shot.run
			if (flight !== current) {
				current = flight
				arrival = ignitionArrival(shot)
			}
			last = soundField(shot, playing, arrival)
			if (fade < 1) {
				for (const channel of Object.keys(last) as Array<keyof Field>) {
					if (channel !== 'sea' || shot.chapter !== 'home') last[channel] *= fade
				}
			}
			if (last.impact > 0.2 && !struck) haptic('thud')
			else if (playing && shot.chapter === 'fire' && last.motor > 0.15) haptic('rumble', last.motor)
			if (last.impact > 0.2 && !struck) voices?.touch(last.impact)
			struck = last.impact > 0.2
			voices?.update(last)
			if (shot.chapter !== 'home' || shot.time < shot.run.outcomeTime) {
				if (home) voices?.silenceClicks()
				home = false
			} else if (fade === 1 && !home) {
				if (!site.isMuted()) voices?.cooling()
				home = true
			}
		},
		dispose() {
			disposed = true
			unsubscribe()
			document.removeEventListener('visibilitychange', listen)
			for (const event of events) window.removeEventListener(event, listen, true)
			voices?.close()
			if (ctx) void ctx.close().catch(() => {})
		},
	}
}
