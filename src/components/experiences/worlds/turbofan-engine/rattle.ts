import { getSiteBgmController } from '~/lib/site-bgm'
import { isWorldAudioMuted, isWorldPaused, subscribeWorldPlayback } from '~/lib/world-playback'
import { clamp, DESIGN, ROWS } from './model'
import { pitch } from './process'

/** A loose root settles as the rotor rolls round. The slight phase
 * offsets and resonances are sound design, not measured engine modes. */
export function seat(angle: number) {
	const turns = (angle * ROWS.fanBlades) / (Math.PI * 2)
	return Math.floor(turns + 0.5 + 0.12 * Math.sin(3 * angle) + 0.065 * Math.sin(17 * angle))
}

export function imprint(out: Float32Array, rate: number, variant: number) {
	let random = 9121 + variant * 17
	const modes = [
		[148, 0.026, 0.3],
		[369, 0.069, 0.24],
		[817, 0.094, 0.26],
		[1339, 0.082, 0.41],
		[2253, 0.055, 0.21],
		[3889, 0.021, 0.18],
	]
	const bounce = 0.014 + variant * 0.0061
	for (let i = 0; i < out.length; i++) {
		const t = i / rate
		random = (Math.imul(random, 1664525) + 1013904223) >>> 0
		const noise = random / 2147483648 - 1
		let s = noise * (0.78 * Math.exp(-t / 0.0023) + 0.166 * Math.exp(-t / 0.009))
		for (const [freq, decay, amp] of modes) {
			const omega = 2 * Math.PI * freq * (1 + 0.048 * Math.sin(freq * variant))
			s += amp * Math.sin(t * omega) * Math.exp(-t / decay)
		}
		// Two contacts close together, then the faint reflection from the wall.
		const early = i - Math.floor(rate * bounce)
		const late = i - Math.floor(rate * 0.086)
		const gain = clamp(t / 0.00042) * clamp((out.length - i) / (0.023 * rate))
		out[i] = clamp(
			gain * (s * 0.094 + (early > 0 ? out[early] * 0.29 : 0) + (late > 0 ? out[late] * 0.15 : 0)),
			-0.118,
			0.118,
		)
	}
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
	const noise = c.createBuffer(1, c.sampleRate * 3, c.sampleRate),
		data = noise.getChannelData(0)
	let state = 87345
	for (let i = 0; i < data.length; i++) {
		state = (1664525 * state + 1013904223) >>> 0
		data[i] = state / 2147483648 - 1
	}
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
			at(mix.gain, 0.59 * Math.sqrt(drive))
			wind(83 + drive * 411)
			exhaust(285 + drive ** 1.78 * 3100)
			blades(passage, 0.039 - 0.024 * drive)
			low(2 * shaft, 0.064)
			whine((DESIGN.highRpm / 60) * (0.46 + 0.54 * drive) * 9, 0.009 + 0.013 * drive)
			buzz(shaft, 0.135 * shock)
		},
		stop: () => {
			at(mix.gain, 0, 0.009)
			const end = c.currentTime + 0.055
			for (const src of sources) src.stop(end)
			sources[0].onended = () => {
				mix.disconnect()
				limiter.disconnect()
			}
		},
	}
}

export class Rattle {
	private motor: ReturnType<typeof engineAudio> | null = null
	get started() {
		return !!this.context
	}
	run(drive: number) {
		const c = this.context
		if (!c || this.blocked() || c.state !== 'running' || drive <= 0.009) {
			this.motor?.stop()
			this.motor = null
			return
		}
		if (!this.motor) this.motor = engineAudio(c)
		this.motor.update(drive)
	}
	private context: AudioContext | null = null
	private samples = new Map<number, AudioBuffer>()
	private notes = new Set<AudioBufferSourceNode>()
	private last = -1
	private music = getSiteBgmController()
	private unwatch: () => void
	private playback: () => void
	private blocked = () => this.music.isMuted() || isWorldAudioMuted() || isWorldPaused() || document.hidden
	private sync = () => {
		if (this.music.isActive()) this.music.yieldPlayback()
		if (this.blocked()) this.quiet()
	}
	constructor() {
		this.sync()
		this.unwatch = this.music.subscribe(this.sync)
		this.playback = subscribeWorldPlayback({ onPause: this.sync })
		document.addEventListener('visibilitychange', this.sync)
	}
	unlock() {
		if (this.blocked() || typeof AudioContext === 'undefined') return
		try {
			const c = (this.context ??= new AudioContext({ latencyHint: 'interactive' }))
			if (c.state !== 'running') void c.resume().catch(() => {})
		} catch {
			/* The fan also works with no audio output. */
		}
	}
	step(before: number, angle: number, speed: number) {
		const c = this.context
		if (!c || this.blocked() || c.state !== 'running' || seat(before) === seat(angle)) return
		if (c.currentTime - this.last < 0.044 || this.notes.size >= 3) return
		this.last = c.currentTime
		const blade = Math.abs(seat(angle))
		const voice = (blade * 7 + Math.floor(blade / 4)) % 5
		let sample = this.samples.get(voice)
		if (!sample) {
			sample = c.createBuffer(1, Math.ceil(c.sampleRate * 0.313), c.sampleRate)
			imprint(sample.getChannelData(0), c.sampleRate, voice)
			this.samples.set(voice, sample)
		}
		const note = c.createBufferSource(),
			volume = c.createGain()
		note.buffer = sample
		const v = clamp(Math.abs(speed) / 2.48)
		note.playbackRate.value = 0.827 + 0.32 * v + 0.065 * Math.sin(blade * 39.13)
		volume.gain.value = (0.35 + 0.58 * Math.sqrt(v)) * (0.74 + 0.22 * Math.sin(blade * 7.34))
		note.connect(volume).connect(c.destination)
		this.notes.add(note)
		note.onended = () => {
			this.notes.delete(note)
			note.disconnect()
			volume.disconnect()
		}
		note.start()
	}
	quiet() {
		this.motor?.stop()
		this.motor = null
		for (const n of this.notes) {
			n.stop()
			n.disconnect()
		}
		this.notes.clear()
	}
	dispose() {
		this.unwatch()
		this.playback()
		document.removeEventListener('visibilitychange', this.sync)
		this.quiet()
		void this.context?.close().catch(() => {})
		this.samples.clear()
	}
}
