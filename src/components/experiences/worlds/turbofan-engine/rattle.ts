import { getSiteBgmController } from '~/lib/site-bgm'
import { isWorldAudioMuted, isWorldPaused, subscribeWorldPlayback } from '~/lib/world-playback'
import { clamp, ROWS } from './model'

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

export class Rattle {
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
