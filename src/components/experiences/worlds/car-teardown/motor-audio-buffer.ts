import { MOTOR_RATE, type MotorFrame } from './motor-audio-voice'

const RATE = MOTOR_RATE
const MEMORY = 4096
const SEAM = 72
const FLOOR = 960
export const HOLD = 0.18
export const DECAY = 0.011
export const RELEASE = 0.26
// Leave an extra 0.54 dB for device resampling and fractional boundaries.
export const MOTOR_LEVEL = 0.94

/** Repeated firings and gear mesh add considerably more energy than a
 * single latch. Keep the event clock and pitch, trim just the running rig. */
export function motorLevel({ view, rpm, slowdown }: MotorFrame) {
	if (!rpm) return MOTOR_LEVEL
	const speed = Math.min(1, rpm / slowdown / 1600)
	const idle = view === 'engine' || view === 'body' ? .21 : view === 'single' ? .42 : .5
	const slow = view === 'gearbox' || view === 'shaft' ? .95 : .58
	if (view === 'axle' || view === 'wheel' || view === 'brake' || view === 'bump' || view === 'overrun') return .72
	return slow + (idle - slow) * speed
}

/** Schedule in audio time, never DOM time. After an overdue callback the
 * previous packet's safety loop bridges the gap. Do not add the stalled wall
 * time to the next buffer or the sound would lag the picture after every cut. */
export function motorWindow(now: number, cursor: number, dt: number, overlap: number) {
	const lead = cursor - now
	const prefix = lead > 0.007 + overlap / RATE ? overlap : 0
	// Reserve room under the 76 ms ceiling for device-clock jitter. A
	// capped 60 ms frame needs less additional lead than a short frame.
	const lookahead = Math.max(0.01, Math.min(0.016, 0.07 - dt))
	const start = prefix ? cursor : Math.max(cursor, now + lookahead)
	const delay = start - now
	// Drain just 3 ms/s during ordinary recovery. At 3200 rpm that moves
	// the four-cylinder firing frequency from 106.7 Hz to at most 107 Hz.
	const seconds = Math.min(dt * (delay > 0.032 ? 0.997 : 1), Math.max(0, 0.076 - delay))
	return { start, prefix, seconds }
}

// A low-level filtered texture, with no impacts. Used only if the renderer
// misses a deadline while individual valve/gear events are being inspected.
function surface(noise: Float32Array, seed: number) {
	let v = 0
	for (let i = 0; i < noise.length; i++) {
		seed = (Math.imul(seed, 1664525) + 1013904223) | 0
		v += 0.24 * (seed / 2147483648 - v)
		noise[i] = v
	}
	return noise
}
const texture = surface(new Float32Array(FLOOR), 9485)

// A late frame cancels the remaining automation, never the past. Exponential
// targets resume from the current value, even halfway through a previous fade.
function cueMotorAir(gain: Pick<AudioParam, 'cancelScheduledValues' | 'setTargetAtTime'>, at: number, end: number, air: number) {
	gain.cancelScheduledValues(at)
	gain.setTargetAtTime(0, at, 0.002)
	gain.setTargetAtTime(Math.max(0.003, Math.min(0.045, air * 0.7)), end + HOLD - 0.02, 0.012)
	gain.setTargetAtTime(0, end + 0.96, 0.026)
}

/** One filtered noise source per running session. No recorded engine or
 * impact samples enter this path. The native audio clock covers shader
 * compilation even when no JS can run for nearly a second. */
export function createMotorAir(c: AudioContext, output: AudioNode) {
	const buffer = c.createBuffer(2, RATE, RATE)
	for (let ch = 0; ch < 2; ch++) {
		const data = surface(buffer.getChannelData(ch), 8153 + ch * 239)
		for (let i = 0; i < SEAM; i++) {
			const j = data.length - 1 - i
			data[j] = data[0] + (data[j] - data[0]) * (i / SEAM)
		}
	}
	const fade = c.createGain()
	fade.gain.value = 0
	fade.connect(output)
	let node: AudioBufferSourceNode | undefined
	return {
		cue(at: number, end: number, air: number) {
			if (!node) {
				const source = c.createBufferSource()
				source.buffer = buffer
				source.loop = true
				source.connect(fade)
				source.onended = () => source.disconnect()
				source.start(at)
				node = source
			}
			cueMotorAir(fade.gain, at, end, air)
		},
		stop(when: number) {
			fade.gain.cancelScheduledValues(when)
			fade.gain.setValueAtTime(0, when)
			node?.stop(when)
			node = undefined
		},
	}
}

/** A short history of *actual synthesized PCM*. A timely next frame replaces
 * the tail before it is heard. At speed, repeat whole firing intervals through
 * a main-thread stall. At slow speed, sustain only air and tyre texture, never
 * invent a second spark, valve strike, shift or brake contact. */
export class MotorBuffer {
	private left = new Float32Array(MEMORY)
	private right = new Float32Array(MEMORY)
	private available = 0
	private previous?: MotorFrame

	prepare(f: MotorFrame, count: number) {
		const p = this.previous
		this.previous = f
		const displayRpm = f.rpm / f.slowdown
		const running = f.slowdown === 1 && displayRpm >= 460 && (f.view === 'engine' || f.view === 'body' || f.view === 'single')
		// A moving shell has one-off latch sounds even during full-speed
		// reassembly. Never feed these, or a previous speed, to the hold loop.
		const opening = p && p.view === f.view && (p.parts !== f.parts || p.explode !== f.explode)
		if (!p || p.view !== f.view || p.slowdown !== f.slowdown) this.available = 0
		this.available = running && !opening ? Math.min(MEMORY, this.available + count) : 0
		const period = (30 * RATE) / displayRpm
		const beats = Math.min(4, Math.floor(this.available / period))
		const loop = beats ? Math.round(period * beats) : FLOOR
		return { loop, repeat: beats > 0, bridge: beats ? 0 : SEAM }
	}

	/** Prefix samples are shared between successive packets. Crossfade their
	 * gains on the audio thread to avoid fractional device-sample boundaries. */
	finish(left: Float32Array, right: Float32Array, prefix: number, count: number, repeat: boolean, air: number) {
		this.write(left, this.left, prefix, count, repeat, air, 0)
		this.write(right, this.right, prefix, count, repeat, air, 317)
		return Math.min(SEAM, Math.floor(count / 2))
	}

	private write(data: Float32Array, history: Float32Array, prefix: number, count: number, repeat: boolean, air: number, offset: number) {
		const end = prefix + count
		const begin = end + (repeat ? 0 : SEAM)
		const loop = data.length - begin
		data.set(history.subarray(MEMORY - prefix), 0)
		history.copyWithin(0, count)
		history.set(data.subarray(prefix, end), MEMORY - count)
		const last = data[end - 1]
		if (repeat) {
			data.set(history.subarray(MEMORY - loop), begin)
			// The final sample is already identical on both sides of every
			// wrap. Remove only the discontinuity at the head of the loop.
			const step = last - data[begin]
			for (let i = 0; i < SEAM; i++) data[begin + i] = Math.max(-0.86, Math.min(0.86, data[begin + i] + step * (1 - i / SEAM)))
		} else {
			for (let i = 0; i < loop; i++) data[begin + i] = air * texture[(i + offset) % FLOOR]
			// Bridge the real signal to the quiet loop once. A loud last
			// sample (a spark or a shift) must never recur on later wraps.
			for (let i = 0; i < SEAM; i++) {
				const w = (i + 1) / SEAM
				data[end + i] = last + (data[begin] - last) * w
				const j = data.length - 1 - i
				data[j] = data[begin] + (data[j] - data[begin]) * w
			}
		}
	}
}
