// Impulse response of dry joints: rough shoulders touch first, then a
// second, broader impact seats the timber. Each excites damped, inharmonic
// modes of both the new piece and the work surface below.
export function knock(layer: number, rate: number) {
	const pin = [1, 5, 8].includes(layer),
		heavy = [2, 6, 7, 10, 11, 13, 15, 16].includes(layer)
	let seed = 16583 * layer
	const random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
	const count = Math.ceil(rate * 0.19)
	const signal = new Float32Array(count),
		hit = new Float32Array(count)
	const delay = 0.004 + 0.0015 * random(),
		rebound = delay + 0.008 + 0.013 * random()
	let smooth = 0,
		box = 0
	for (let i = 0; i < rate * 0.052; i++) {
		const t = i / rate,
			a = t - delay,
			b = t - rebound
		smooth += 0.49 * (random() * 2 - 1 - smooth)
		box += 0.18 * (smooth - box)
		const scrape = Math.exp(-t * 110) * 0.24
		const shock = (a < 0 ? 0 : Math.exp(-a * 310)) + (b < 0 ? 0 : 0.49 * Math.exp(-b * 350))
		hit[i] = (smooth - 0.54 * box) * (shock + scrape)
		signal[i] = 1.34 * hit[i]
	}
	function mode(hz: number, loss: number, level: number) {
		const w = (hz * 2 * Math.PI) / rate,
			decay = Math.exp(-loss / rate),
			g = Math.sin(w) * level * Math.sqrt(48000 / rate)
		const d1 = 2 * decay * Math.cos(w),
			d2 = decay * decay
		let u = 0,
			v = 0
		for (let i = 0; i < Math.min(count, Math.ceil((0.025 + 6 / loss) * rate)); i++) {
			const s = d1 * u - d2 * v + hit[i] * g
			signal[i] += s
			v = u
			u = s
		}
	}
	// The bench is shared across hits. Short stock and pins couple less to it.
	mode(118, 58, heavy ? 0.167 : 0.064)
	mode(184, 63, pin ? 0.027 : 0.081)
	mode(303, 94, heavy ? 0.114 : 0.068)
	for (let i = 0; i < 17; i++) {
		const hz = (pin ? 504 : heavy ? 182 : 270) * (1 + 0.261 * i ** 1.37) * (0.88 + random() * 0.24)
		mode(Math.min(0.44 * rate, hz), 147 + random() * 148 + hz * 0.016, (0.1 + 0.15 * random()) / (1 + hz * 0.00032))
	}
	let peak = 0
	for (const [ms, g] of [
		[6, 0.128],
		[13, 0.093],
		[21, 0.14],
		[32, 0.083],
		[42, 0.054],
		[61, 0.046],
	]) {
		const d = Math.floor((ms + random() * 2) * rate * 0.001)
		for (let i = d; i < count; i++) signal[i] += signal[i - d] * g
	}
	for (let i = 0; i < count; i++) peak = Math.max(peak, Math.abs(signal[i]))
	const gain = (pin ? 0.255 : heavy ? 0.49 : 0.454) / peak
	for (let i = 0; i < count; i++) signal[i] *= gain * Math.min(1, (count - i) / 256)
	return signal
}

// When the last arm bottoms out, the seated assembly and the heavy
// bench respond together. Add a short body resonance to the dry attack.
export function lastJoint(rate: number) {
	const dry = knock(7, rate)
	const count = Math.ceil(rate * 0.32)
	const out = new Float32Array(count)
	for (let i = 0; i < count; i++) {
		const t = Math.max(0, i / rate - 0.005)
		const w = t * Math.PI * 2
		const thunk =
			(1 - Math.exp(-t * 830)) *
			(0.229 * Math.sin(98 * w) * Math.exp(-24 * t) +
				0.166 * Math.sin(167 * w) * Math.exp(-36 * t) +
				0.075 * Math.sin(247 * w) * Math.exp(-64 * t))
		out[i] = 0.76 * Math.tanh(1.17 * (dry[i] ?? 0) + thunk) * Math.min(1, (count - i) / 384)
	}
	return out
}
