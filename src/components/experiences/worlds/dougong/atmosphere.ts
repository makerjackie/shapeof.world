import type { Chapter } from './story'

export const spaceFor = (chapter: Chapter) => (chapter === 'tower' ? 'bells' : chapter === 'reach' ? 'rain' : 'shop')
export type Space = ReturnType<typeof spaceFor>
const rate = 24000
export const sampleRate = rate
/** Synthetic location sound. Nothing runs on the page timer. All of the
 * transients and their tails live in the same, suspendable audio graph. */
export function background(space: Space) {
	let seed = 249765
	const rnd = () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296
	const seconds = space === 'rain' ? 9 : 18
	const samples = new Float32Array(rate * seconds)
	let low = 0,
		mid = 0,
		high = 0
	for (let i = 0; i < samples.length; i++) {
		const noise = rnd() + rnd() - 1
		low += 0.023 * (noise - low)
		mid += 0.134 * (noise - mid)
		high += 0.52 * (noise - high)
		samples[i] = space === 'rain' ? 0.088 * low + 0.043 * mid + 0.022 * high : 0.023 * low + 0.004 * mid
	}
	const paint = (at: number, len: number, fn: (s: number, f: number) => number) => {
		const start = Math.round(at * rate)
		for (let j = 0; j < len * rate; j++) {
			const i = (start + j) % samples.length
			samples[i] += fn(j / rate, j / (len * rate))
		}
	}
	const wave = (x: number) => Math.sin(x * 2 * Math.PI)
	if (space === 'shop') {
		for (const at of [0.77, 1.82, 3.08, 7.1, 8.35, 12.44, 13.66, 14.84]) {
			const length = 0.48 + rnd() * 0.27
			let n = 0,
				b = 0
			paint(at, length, (t, f) => {
				n += 0.39 * (rnd() * 2 - 1 - n)
				b += 0.08 * (n - b)
				const rake = 1 + 0.22 * wave(59 * t - 17 * t * t) + 0.11 * wave(186 * t)
				const g = Math.sin(Math.PI * f) ** 1.15
				return (0.021 * n + 0.074 * b) * g * rake * (0.47 + 0.53 * Math.sin(f * 2.77))
			})
			paint(at + length + 0.018, 0.19, (t) => rnd() * 0.014 * wave(123 * t) * Math.exp(-54 * t))
		}
	} else if (space === 'rain') {
		// A diffuse bed of rain, short splashes against stone, and the
		// lower, hollow impact of the larger drops coming off the roof.
		// Reuse impulse responses instead of building thousands of filters
		// at the moment the visitor drags the eave.
		const drops = Array.from({ length: 76 }, (_, j) => {
			const big = j < 14
			const time = big ? 0.046 : 0.007 + rnd() * 0.011
			const impulse = new Float32Array(Math.floor(time * rate))
			const w = ((big ? 413 + 903 * rnd() : 1609 + 5271 * rnd()) * 2 * Math.PI) / rate
			const speed = big ? 0.31 : 0.47 + rnd() * 0.48
			let a = 0,
				b = 0
			for (let k = 0; k < impulse.length; k++) {
				const f = k / impulse.length,
					t = k / rate
				a += speed * (rnd() + rnd() - 1 - a)
				b += 0.149 * (a - b)
				const clay = Math.sin(k * w) + 0.58 * Math.sin(k * w * 2.519)
				const puff = big ? 0.91 * a + 0.408 * b : 1.23 * a - 0.8 * b
				impulse[k] = (1 - Math.exp(-t * 6390)) * Math.exp(-f * 6.41) * (puff + clay * (big ? 0.234 : 0.071))
			}
			return impulse
		})
		for (let i = 0; i < 6300; i++) {
			const a = Math.floor(rnd() * samples.length)
			const hit = drops[i < 136 ? Math.floor(rnd() * 14) : 14 + Math.floor(rnd() * 62)]
			const vol = (i < 136 ? 0.027 : 0.014) + rnd() ** 4 * 0.042
			for (let k = 0; k < hit.length; k++) samples[(a + k) % samples.length] += hit[k] * vol
		}
	} else {
		for (const [at, strength] of [
			[0.52, 0.87],
			[0.896, 0.24],
			[2.04, 0.34],
			[6.34, 0.67],
			[11.66, 0.183],
			[12.37, 0.68],
			[12.793, 0.38],
		]) {
			const g = strength * (0.79 + 0.25 * rnd())
			paint(at, 0.053, (t) => g * (rnd() - 0.5) * 0.045 * Math.exp(-t * 151))
			strike(samples, rate, at, g)
		}
		for (const at of [2.56, 2.836, 3.21, 7.9, 8.27, 9.03, 14.87, 15.06, 15.32, 16.47]) {
			const len = 0.16 + rnd() * 0.225,
				hz = 2050 + rnd() * 1010
			let phase = 0
			paint(at, len, (t, f) => {
				phase += (hz + 728 * Math.sin(f * 4.2) - f * 705 + 88 * wave(t * 61) + 74 * (rnd() - 0.5)) / rate
				return (
					0.014 *
					(wave(phase) + 0.31 * wave(phase * 2.007)) *
					Math.sin(f * Math.PI) ** 1.46 *
					(0.73 + 0.27 * wave(t * 27))
				)
			})
		}
	}
	// Smooth the loop seam without quieting the middle of a gust.
	const taper = Math.round(rate * 0.003)
	for (let j = 0; j < taper; j++) {
		const f = j / taper
		samples[j] *= f
		samples[samples.length - j - 1] *= f
	}
	return samples
}

// A wind-driven clapper. Each inharmonic mode beats against a
// slightly detuned companion; a quiet second hit follows the first.
function strike(samples: Float32Array, rate: number, at: number, g: number) {
	const mode = (at: number, frequency: number, loss: number, gain: number) => {
		const start = Math.floor(at * rate)
		const decay = Math.exp(-loss / rate)
		const w = (2 * Math.PI * frequency) / rate
		const feed = 2 * decay * Math.cos(w),
			feedback = decay * decay
		let a = Math.sin(w) * gain,
			b = 0
		const n = Math.min(samples.length - start, Math.floor(rate * Math.min(5, 7 / loss)))
		for (let j = 0; j < n; j++) {
			samples[start + j] += a * Math.min(1, j / 35)
			const next = feed * a - feedback * b
			b = a
			a = next
		}
	}
	for (const [hz, damping, weight] of [
		[441, 1.67, 0.36],
		[808, 1.81, 0.72],
		[1318, 2.23, 0.51],
		[2049, 2.8, 0.41],
		[2836, 3.4, 0.38],
		[3721, 4.9, 0.22],
		[5324, 10, 0.19],
	]) {
		const gain = 0.018 * g * weight
		mode(at, hz, damping, gain)
		mode(at + 0.001, hz + 1.5 + hz * 0.003, damping * 0.91, gain * 0.69)
		mode(at + 0.088, hz, damping * 0.8, gain * 0.16)
	}
}

// The clapper settles once after the visitor lets go of the tower.
export function bell(rate: number) {
	const samples = new Float32Array(Math.ceil(rate * 2.75))
	strike(samples, rate, 0.037, 0.89)
	for (let i = samples.length - 1; i >= samples.length - 8192 && i >= 0; i--)
		samples[i] *= (samples.length - i) / 8192
	return samples
}
