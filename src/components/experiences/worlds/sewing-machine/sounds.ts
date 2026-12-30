import { isWorldAudioMuted, isWorldPaused } from '~/lib/world-playback'
import { CATCH, CLOTH, DEG, LOW_EYE, POINT, TURN, clamp, needleRise } from './model'

function penetration() {
	let a = Math.PI,
		b = TURN
	for (let i = 0; i < 32; i++) {
		const mid = (a + b) / 2
		if (needleRise(mid) + LOW_EYE - POINT > CLOTH) a = mid
		else b = mid
	}
	return (a + b) * 0.5
}

// Each is a separate, short impulse. Only the cloth impact is placed at
// first penetration. The other contacts suggest play in an old mechanism.
const events = [
	[0, 'crank', 0.83],
	[CATCH, 'shuttle', 0.43],
	[139 * DEG, 'pawl', 0.47],
	[198 * DEG, 'shuttle', 0.65],
	[251 * DEG, 'crank', 0.51],
	[penetration(), 'cloth', 0.62],
	[323 * DEG, 'pawl', 0.34],
] as const
type Voice = (typeof events)[number][1]
type Impact = { voice: Voice; volume: number; when: number }
export function impacts(from: number, to: number) {
	if (!Number.isFinite(to) || !Number.isFinite(from) || from === to) return []
	if (Math.abs(to) > 1e10 || Math.abs(from) > 1e10) return []
	const ahead = to > from
	// A jump spanning many turns should not sound like a queued burst.
	from = to - clamp(to - from, -2 * TURN, 2 * TURN)
	const hits: Impact[] = []
	const first = Math.floor(Math.min(from, to) / TURN),
		last = Math.floor(Math.max(from, to) / TURN)
	for (let i = first; i <= last; i++) {
		for (const [phase, voice, volume] of events) {
			const angle = i * TURN + phase
			if (ahead ? angle > from && angle <= to : angle < from && angle >= to) {
				hits.push({ voice, volume, when: (angle - from) / (to - from) })
			}
		}
	}
	return ahead ? hits : hits.reverse()
}

// Short, non-periodic knocks. The contacts excite the same iron body
// and wooden bed, with a different amount of backlash in each joint.
const taps: Record<Voice, number[][]> = {
	crank: [
		[0, 1],
		[0.00331, 0.43],
		[0.00971, 0.29],
		[0.0128, 0.067],
	],
	shuttle: [
		[0, 0.72],
		[0.00184, 0.91],
		[0.00637, 0.56],
		[0.01174, 0.117],
		[0.015, 0.13],
	],
	pawl: [
		[0, 0.58],
		[0.00411, 1],
		[0.00584, 0.39],
		[0.01392, 0.212],
	],
	cloth: [
		[0, 0.84],
		[0.0058, 0.4],
	],
}

export function strike(voice: Voice, rate: number, variant = 0) {
	const cloth = voice === 'cloth',
		heavy = voice === 'crank',
		slide = voice === 'shuttle'
	const samples = new Float32Array(Math.ceil(rate * 0.139))
	let seed = (112457 + variant * 419 + voice.charCodeAt(1) * 71) >>> 0
	const rand = () => {
		seed = (Math.imul(1664525, seed) + 1013904223) >>> 0
		return seed / 2147483648 - 1
	}
	const body = cloth ? 0.67 : heavy ? 0.94 : slide ? 0.42 : 0.57
	const tick = cloth ? 0.055 : heavy ? 0.41 : slide ? 1.03 : 0.76
	const cut = (hz: number) => 1 - Math.exp((-TURN * hz) / rate)
	const dull = cut(cloth ? 339 : 493),
		mid = cut(cloth ? 1270 : 2057),
		top = cut(cloth ? 2100 : 6920)
	for (const [delay, gain] of taps[voice]) {
		const start = Math.floor(delay * rate * (1 + 0.052 * rand()))
		const power = gain * (0.944 + 0.056 * rand())
		let grain = 0,
			low = 0,
			band = 0
		const brittle = (cloth ? 0.013 : slide ? 0.00265 : 0.00198) * (1 + 0.254 * rand())
		const thump = heavy ? 0.0092 : 0.0061
		for (let i = start; i < samples.length; i++) {
			if (i - start > rate * 0.092) break
			const t = (i - start) / rate,
				noise = rand()
			grain += top * (noise - grain)
			band += mid * (grain - band)
			low += dull * (band - low)
			const impact = (grain - 0.84 * band) * tick * 1.072 * Math.exp(-t / brittle)
			const weight = (1.61 * low + 0.395 * band) * Math.exp(-t / (cloth ? 0.014 : thump))
			const frame = Math.sin(TURN * (135 + 131 * Math.exp(-t / 0.0042)) * t) * 0.42 * Math.exp(-t / 0.018)
			const edge =
				(0.151 * Math.sin(1541 * TURN * t) + 0.188 * Math.sin(2757 * TURN * t) + 0.163 * Math.sin(4139 * TURN * t)) *
				Math.exp(-t / 0.0076)
			const bed =
				(0.262 * Math.sin(274 * TURN * t) + 0.205 * Math.sin(659 * TURN * t) + 0.118 * Math.sin(1043 * TURN * t)) *
				Math.exp(-t / (heavy ? 0.013 : 0.0075))
			const ring = (0.176 * Math.sin(926 * TURN * t) + 0.086 * Math.sin(2872 * TURN * t)) * Math.exp(-t / 0.016)
			const chatter = (band - 0.6 * low) * 0.34 * Math.exp(-t / (slide ? 0.021 : 0.014))
			const drag = delay === 0 ? (low * 1.01 + band * 0.061) * clamp(t / 0.0041) * Math.exp(-t / (cloth ? 0.019 : 0.033)) : 0
			const hit = impact + body * (weight + frame + (cloth ? 0.24 : 1) * bed + drag) + tick * (edge + chatter + ring)
			samples[i] += power * hit * clamp(t / (cloth ? 0.00136 : 0.000109))
		}
	}
	// A few close, dark reflections from the tabletop and the casting.
	const drive = cloth ? 1.95 : voice === 'pawl' ? 1.25 : 0.831
	const delays = [0.00368, 0.01271, 0.02281].map(t => Math.floor(rate * t))
	for (let i = 0; i < samples.length; i++) {
		const raw =
			samples[i] +
			0.21 * (samples[i - delays[0]] ?? 0) -
			0.163 * (samples[i - delays[1]] ?? 0) +
			0.116 * (samples[i - delays[2]] ?? 0)
		samples[i] = Math.tanh(raw * drive) * 0.87 * clamp((0.139 - i / rate) * 166)
	}
	// Cancel the tiny offset of each one-shot before many are scheduled in
	// quick succession. Leave its onset and tail exactly at zero.
	const mean = samples.reduce((sum, value) => sum + value, 0) / (samples.length - 1)
	for (let i = 1; i < samples.length - 1; i++) samples[i] -= mean * (1 - Math.cos(TURN * i / (samples.length - 1)))
	return samples
}

export class MachineSound {
	private ctx?: AudioContext
	private muted = true
	private clips = new Map<string, AudioBuffer>()
	private live = new Set<AudioBufferSourceNode>()
	private previous = -1

	private silent() {
		return this.muted || document.hidden || isWorldPaused() || isWorldAudioMuted()
	}
	unlock = () => {
		if (this.silent() || typeof AudioContext === 'undefined') return
		try {
			this.ctx ??= new AudioContext({ latencyHint: 'interactive' })
			if (this.ctx.state !== 'running') void this.ctx.resume().catch(() => {})
		} catch {
			/* Continue silently on browsers without an audio output. */
		}
	}
	setMuted(next: boolean) {
		this.muted = next
		if (next) this.sleep()
	}
	hush() {
		this.previous = -1
		for (const sound of this.live) {
			sound.onended = null
			sound.stop()
			sound.disconnect()
		}
		this.live.clear()
	}
	sleep() {
		this.hush()
		if (this.ctx) void this.ctx.suspend().catch(() => {})
	}
	resume() {
		if (this.ctx && !this.silent()) this.unlock()
	}
	turn(from: number, to: number, dt: number) {
		const ctx = this.ctx
		if (this.silent() || !ctx || ctx.state !== 'running' || from === to) return
		const rate = Math.abs(to - from) / (Math.max(dt, 0.009) * TURN)
		const power = (0.097 + 0.099 * Math.min(1, Math.sqrt(rate))) / Math.sqrt(Math.max(1, 0.076 * rate))
		for (const { voice, volume, when } of impacts(from, to)) {
			const time = ctx.currentTime + Math.min(0.027, dt) * when
			// Contacts closer than ~3 ms merge into the same knock at speed.
			if (time - this.previous < 0.0027 || this.live.size >= 28) continue
			this.previous = time
			const variant = Math.floor(Math.random() * 3)
			const key = voice + variant
			let buffer = this.clips.get(key)
			if (!buffer) {
				const wave = strike(voice, ctx.sampleRate, variant)
				buffer = ctx.createBuffer(1, wave.length, ctx.sampleRate)
				buffer.getChannelData(0).set(wave)
				this.clips.set(key, buffer)
			}
			const sound = ctx.createBufferSource(),
				amp = ctx.createGain()
			sound.buffer = buffer
			sound.playbackRate.value = 0.976 + 0.047 * Math.random() + 0.038 * Math.min(1, rate * 0.16)
			amp.gain.value = volume * power * (0.92 + 0.16 * Math.random())
			sound.connect(amp)
			amp.connect(ctx.destination)
			this.live.add(sound)
			sound.onended = () => {
				this.live.delete(sound)
				sound.disconnect()
				amp.disconnect()
			}
			sound.start(time)
		}
	}
	dispose() {
		this.hush()
		void this.ctx?.close().catch(() => {})
		this.ctx = undefined
		this.clips.clear()
	}
}
