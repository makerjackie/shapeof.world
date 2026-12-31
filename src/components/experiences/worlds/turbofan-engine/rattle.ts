import { haptic, markWorldContact } from '~/lib/app-bridge'
import { SoundBank } from '~/lib/sound-bank'
import { recordings } from './recordings'
import { noiseBuffer } from '~/lib/ambient-audio'
import { getSiteBgmController } from '~/lib/site-bgm'
import { isWorldAudioBlocked, subscribeWorldAudio } from '~/lib/world-playback'
import { clamp, DESIGN, ROWS } from './model'
import { pitch } from './process'

/** A loose root settles as the rotor rolls round. The slight phase
 * offsets and resonances are sound design, not measured engine modes. */
export function seat(angle: number) {
	const turns = (angle * ROWS.fanBlades) / (Math.PI * 2)
	return Math.floor(turns + 0.5 + 0.12 * Math.sin(3 * angle) + 0.065 * Math.sin(17 * angle))
}

/** Two bands of turbulent air, the passing blades, shaft harmonics and
 * the rising HP whine. Every source stops when the lever is closed. */
export function engineAudio(c: BaseAudioContext) {
	const mix = c.createGain()
	mix.gain.value = 0
	const limiter = c.createWaveShaper()
	limiter.curve = Float32Array.from({ length: 1025 }, (_, i) => 0.19 * Math.tanh(6 * (i / 512 - 1)))
	mix.connect(limiter).connect(c.destination)
	const sources: AudioScheduledSourceNode[] = []
	const at = (p: AudioParam, target: number, lag = 0.043) => p.setTargetAtTime(target, c.currentTime, lag)
	const noise = noiseBuffer(c, 87345, 1)
	function air(type: BiquadFilterType, q: number, level: number, offset: number) {
		const src = c.createBufferSource(),
			filter = c.createBiquadFilter(),
			volume = c.createGain()
		src.buffer = noise
		src.loop = true
		filter.type = type
		filter.Q.value = q
		volume.gain.value = level
		src.connect(filter).connect(volume).connect(mix)
		src.start(0, offset)
		sources.push(src)
		return (frequency: number) => at(filter.frequency, frequency)
	}
	function tone(wave?: PeriodicWave) {
		const src = c.createOscillator(),
			level = c.createGain()
		if (wave) src.setPeriodicWave(wave)
		level.gain.value = 0
		src.connect(level).connect(mix)
		src.start()
		sources.push(src)
		return (freq: number, amplitude: number) => {
			at(src.frequency, Math.max(18, freq), 0.026)
			at(level.gain, amplitude)
		}
	}
	const wind = air('lowpass', 0.51, 0.89, 0.13)
	const exhaust = air('bandpass', 0.71, 0.295, 1.42)
	const real = new Float32Array(67),
		imag = new Float32Array(67)
	for (let i = 4; i < real.length; i++) {
		const a = (0.42 + 0.58 * Math.sin(i * 79.92) ** 2) / Math.sqrt(i)
		real[i] = a * Math.cos(i * i * 1.44)
		imag[i] = a * Math.sin(i * i * 1.44)
	}
	const blades = tone(),
		whine = tone(),
		low = tone(),
		buzz = tone(c.createPeriodicWave(real, imag))
	let previous = -1
	return {
		update: (drive: number) => {
			if (drive === previous) return
			previous = drive
			const { shaft, passage, buzz: shock } = pitch(drive)
			at(mix.gain, 0.313 * Math.sqrt(drive))
			wind(83 + drive * 411)
			exhaust(285 + drive ** 1.78 * 3100)
			blades(passage, 0.039 - 0.024 * drive)
			low(2 * shaft, 0.064)
			whine((DESIGN.highRpm / 60) * (0.46 + 0.54 * drive) * 9, 0.003 + 0.004 * drive)
			buzz(shaft, 0.135 * shock)
		},
		stop: (immediate = false) => {
			if (immediate) limiter.disconnect()
			else at(mix.gain, 0, 0.009)
			const end = c.currentTime + (immediate ? 0 : 0.055)
			for (const src of sources) src.stop(end)
			sources[0].onended = () => {
				mix.disconnect()
				limiter.disconnect()
			}
		},
	}
}

export class Rattle {
	private bank = new SoundBank(recordings, {}, 2)
	private touched = false
	private drive = 0
	private slowing = false
	private continuing = false
	private motor: ReturnType<typeof engineAudio> | null = null
	get started() {
		return !!this.context
	}
	run(drive: number) {
		const c = this.context
		if (!c || this.blocked() || c.state !== 'running') return
		if (this.motor && !this.slowing && this.drive > drive && this.drive > .05) {
			this.slowing = true
			this.bank.cancelShots()
			this.bank.play('down', 1 + .17 * this.drive)
		}
		if (drive > this.drive && this.slowing) {
			this.bank.cancelShots()
			this.slowing = false
		}
		this.drive = drive
		if (drive <= .009) {
			this.continuing = false
			this.motor?.stop()
			this.motor = null
			return
		}
		if (!this.motor) {
			this.motor = engineAudio(c)
			this.bank.cancelShots()
			// A mute or pause at cruise is not a second ignition.
			if (!this.continuing) this.bank.play('start', .78, 1, 0, 'event')
			this.continuing = false
		}
		this.motor.update(drive)
	}
	private context: AudioContext | null = null
	private last = -1
	private music = getSiteBgmController()
	private unwatch: () => void
	private playback: () => void
	private blocked = () => this.music.isMuted() || isWorldAudioBlocked() || document.hidden
	private sync = () => {
		if (this.music.isActive()) this.music.yieldPlayback()
		if (this.blocked()) this.quiet()
	}
	constructor() {
		this.sync()
		this.unwatch = this.music.subscribe(this.sync)
		this.playback = subscribeWorldAudio(this.sync)
		document.addEventListener('visibilitychange', this.sync)
	}
	unlock(spinningFan = false) {
		// The first loose blade will tick as soon as it changes seats.
		if (spinningFan) markWorldContact()
		this.touched = true
		if (this.blocked() || typeof AudioContext === 'undefined') return
		try {
			const c = (this.context ??= new AudioContext({ latencyHint: 'interactive' }))
			this.bank.open(c)
			if (c.state !== 'running') void c.resume().catch(() => {})
		} catch {
			/* The fan also works with no audio output. */
		}
	}
	step(before: number, angle: number, speed: number) {
		// The opening shot rolls by itself. Only send feedback after input, even while muted.
		if (!this.touched || seat(before) === seat(angle)) return
		haptic('tick', 0.3 + Math.abs(speed) / 5)
		const c = this.context
		if (!c || this.blocked() || c.state !== 'running') return
		if (c.currentTime - this.last < 0.044) return
		this.last = c.currentTime
		const v = clamp(Math.abs(speed) / 2.48)
		this.bank.play('blade', .86 - .10 * v, .87 + .22 * v)
	}
	quiet() {
		this.bank.stop()
		const blocked = this.blocked()
		this.continuing = blocked && (this.continuing || !!this.motor)
		this.motor?.stop(blocked)
		this.motor = null
		this.drive = 0
		this.slowing = false
	}
	dispose() {
		this.bank.close()
		this.unwatch()
		this.playback()
		document.removeEventListener('visibilitychange', this.sync)
		this.quiet()
		void this.context?.close().catch(() => {})
	}
}
