import { haptic } from '~/lib/app-bridge'
import { getSiteBgmController } from '~/lib/site-bgm'
import { ignitionArrival, soundField } from './acoustics'
import type { Shot } from './camera'

type Field = ReturnType<typeof soundField>

// All voices are filtered air. Slow, incommensurate variations in gain
// break up the swell. Short resonant bursts are cooled metal and impact.
function mix(ctx: AudioContext) {
	const bus = ctx.createGain()
	bus.gain.value = 0
	bus.connect(ctx.destination)
	const noise = ctx.createBuffer(1, Math.round(ctx.sampleRate * 6.13), ctx.sampleRate)
	const data = noise.getChannelData(0)
	let seed = 48737867
	for (let i = 0; i < data.length; i++) {
		seed = (Math.imul(1664525, seed) + 1013904223) >>> 0
		data[i] = seed / 2147483648 - 1
	}
	let channel = 0
	function parameter(p: AudioParam, value: number, t = 0.045) {
		p.setTargetAtTime(value, ctx.currentTime, t)
	}
	function band(hz: number, q: number, wave = 0, intensity = 0.42) {
		const wind = ctx.createBufferSource()
		const filter = ctx.createBiquadFilter()
		const gain = ctx.createGain()
		gain.gain.value = 0
		filter.type = 'bandpass'
		filter.frequency.value = hz
		filter.Q.value = q
		wind.buffer = noise
		wind.loop = true
		wind.playbackRate.value = 1 + 0.00341 * channel
		wind.connect(filter).connect(gain)
		if (wave) {
			const tide = ctx.createOscillator(),
				depth = ctx.createGain(),
				mod = ctx.createGain()
			tide.frequency.value = wave
			depth.gain.value = intensity
			tide.connect(depth).connect(mod.gain)
			gain.connect(mod).connect(bus)
			tide.start()
		} else gain.connect(bus)
		wind.start(0, (++channel * 0.791) % 6)
		let value = -1,
			frequency = hz
		return (amount: number, pitch = hz) => {
			if (amount !== value) {
				parameter(gain.gain, amount, amount > value ? 0.035 : 0.024)
				value = amount
			}
			if (pitch !== frequency) parameter(filter.frequency, (frequency = pitch), 0.063)
		}
	}
	const swell = band(342, 0.66, 0.196, 0.629),
		foam = band(1893, 0.61, 0.284, 0.61)
	const wind = band(216, 0.486, 0.39, 0.139),
		whistle = band(944, 1.326)
	const pressure = band(71, 0.82, 6.87, 0.111),
		roar = band(138, 0.55, 10.2, 0.137),
		jet = band(804, 0.83, 4.23, 0.168)
	const wash = band(2674, 0.59, 0.78)
	const floor = band(96, 1.42),
		crack = band(679, 1.18)
	const clicks = new Set<AudioBufferSourceNode>()
	function silenceClicks() {
		for (const source of clicks) source.stop()
		clicks.clear()
	}
	function cooling() {
		// Cooling joints click with two or three short, inharmonic resonances.
		for (const [delay, f] of [
			[0.51, 1160],
			[1.846, 743],
			[4.73, 1870],
		]) {
			const when = ctx.currentTime + delay
			for (const k of [1, 2.19, 3.31]) {
				const gain = ctx.createGain(),
					shell = ctx.createBiquadFilter(),
					source = ctx.createBufferSource()
				shell.type = 'bandpass'
				shell.frequency.value = f * k
				shell.Q.value = 35 + k * 6
				source.buffer = noise
				gain.gain.value = 0.0
				gain.gain.setValueAtTime(0.001, when)
				gain.gain.linearRampToValueAtTime(0.52 / k, when + 0.0027)
				gain.gain.exponentialRampToValueAtTime(0.0001, when + 0.18 / k)
				source.connect(shell).connect(gain).connect(bus)
				clicks.add(source)
				source.onended = () => clicks.delete(source)
				source.start(when, k * 0.93, 0.235)
			}
		}
	}
	return {
		volume: (level: number) => parameter(bus.gain, level, 0.012),
		cooling,
		silenceClicks,
		update({ sea, pass, wind: air, motor, rush, impact, water, fire }: Field) {
			swell(0.218 * sea + 0.356 * water)
			foam(0.049 * sea + 0.125 * water)
			wind(0.334 * air + 0.934 * pass, 176 + 142 * air + 176 * pass)
			whistle(0.096 * air + 0.32 * pass, 704 + 833 * pass)
			pressure(2.25 * motor + 0.573 * pass, 64 + 15 * rush)
			roar(0.917 * motor + 0.34 * fire, 151 - 24 * motor)
			jet(0.243 * motor + 0.091 * fire)
			wash(0.148 * rush + 0.095 * water)
			floor(2.6 * impact)
			crack(0.47 * impact)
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
	function listen() {
		if (disposed) return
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
				if (last) voices.update(last)
			}
			voices?.volume(0.71)
			if (ctx && ctx.state !== 'running') void ctx.resume().catch(() => {})
		} catch {
			// Audio hardware can be unavailable independently of WebGL.
		}
	}
	const unsubscribe = site.subscribe(listen)
	const events = ['pointerdown', 'keydown', 'touchend'] as const
	for (const event of events) window.addEventListener(event, listen, { capture: true, passive: true })
	document.addEventListener('visibilitychange', listen)
	// Try on entry for browsers with audio permission. A suspended context
	// is unlocked by the first actual interaction on stricter browsers.
	listen()
	return {
		pause(next: boolean) {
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
			voices?.update(last)
			if (last.impact > 0.2 && !struck) haptic('thud')
			else if (playing && shot.chapter === 'fire' && last.motor > 0.15) haptic('rumble', last.motor)
			struck = last.impact > 0.2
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
			if (ctx) void ctx.close().catch(() => {})
		},
	}
}
