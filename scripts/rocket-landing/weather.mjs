/**
 * node scripts/rocket-landing/weather.mjs
 * Seamless field of cumulus, cirrus and sunlight, used in perspective for the
 * down-looking shot and again along the limb. R = lower cloud cover, G = lit
 * fraction (including cast shadows), B = thin upper layer. No satellite data.
 */
import { execFileSync } from 'node:child_process'
const size = 912,
	area = size * size
const field = new Float32Array(area),
	output = Buffer.alloc(area * 3)
const random = new Float32Array(512 * 512)
let seed = 337
for (let i = 0; i < random.length; i++) {
	seed = (1664525 * seed + 1013904223) >>> 0
	random[i] = seed / 4294967296
}
const blend = (a, b, f) => a + (b - a) * f
const clamp = (x) => Math.max(0, Math.min(1, x))
const curve = (x) => x * x * (3 - 2 * x)
function value(x, y, n) {
	x = (x - Math.floor(x)) * n
	y = (y - Math.floor(y)) * n
	const a = x | 0,
		b = y | 0
	const i = (a + 1) % n & 511,
		j = ((b + 1) % n & 511) * 512
	const k = a & 511,
		l = (b & 511) * 512
	const t = curve(x - a),
		s = curve(y - b)
	return blend(blend(random[l + k], random[l + i], t), blend(random[j + k], random[j + i], t), s)
}
function octave(x, y, n, count, ratio = 0.59) {
	let amp = 1,
		sum = 0,
		weight = 0
	for (let i = 0; i < count; i++) {
		sum += value(x + 0.0625 * i, y + 0.15 * i, n) * amp
		n *= 2
		weight += amp
		amp *= ratio
	}
	return sum / weight
}
for (let y = 0; y < size; y++)
	for (let x = 0; x < size; x++) {
		const u = x / size,
			v = y / size
		const a = (octave(u, v, 4, 5) - 0.5) * 0.37
		const b = (octave(u + 0.6, v + 0.4, 5, 4) - 0.5) * 0.22
		const windX = u + 0.8 * a + 0.21 * b,
			windY = v + b - 0.34 * a
		const curl = octave(windX, windY, 12, 6) - 0.5
		const t = windX + 0.027 * curl,
			z = windY - 0.068 * curl
		const sheet = octave(t, z, 6, 8, 0.67)
		const cumul = octave(u + 0.19 * a, v + 0.22 * b, 52, 5, 0.85)
		const updraft = octave(u + 0.28, v + 0.5, 13, 7, 0.77)
		const cloud = sheet * 0.58 + cumul * 0.29 + updraft * 0.13
		const h = clamp((cloud - 0.48) * 7.2)
		field[y * size + x] = Math.sqrt(h) * (0.45 + 0.64 * cumul) * (0.8 + 0.32 * updraft)
		const veil = octave(windX + 0.028 * curl, windY * 4 - 0.14 * curl, 12, 6, 0.66)
		output[3 * (y * size + x) + 2] = Math.round(255 * curve(clamp(4 * (veil + b * 0.48 - 0.533))))
	}
function at(x, y) {
	return field[((y + size) % size) * size + ((x + size) % size)]
}
for (let y = 0; y < size; y++)
	for (let x = 0; x < size; x++) {
		const i = y * size + x,
			h = field[i]
		let occlusion = 0
		for (let d = 1; d <= 25; d += d < 8 ? 1 : 3) {
			const ahead = at(x + d, y - Math.round(0.63 * d))
			occlusion = Math.max(occlusion, ahead - h - 0.043 * d)
		}
		const slope = (at(x - 1, y + 1) - at(x + 1, y - 1)) * 0.96 + (at(x - 3, y + 2) - at(x + 3, y - 2)) * 0.42
		output[i * 3] = Math.round(255 * curve(clamp(h * 1.44)))
		output[i * 3 + 1] = Math.round(255 * clamp(0.6 + slope + 0.34 * h - 0.92 * occlusion))
	}
const input = Buffer.concat([Buffer.from(`P6\n${size} ${size}\n255\n`), output])
execFileSync(
	'cwebp',
	[
		'-quiet',
		'-m',
		'6',
		'-size',
		'219000',
		'-pass',
		'6',
		'-sharp_yuv',
		'-o',
		'src/components/experiences/worlds/rocket-landing/art/weather-data.webp',
		'--',
		'-',
	],
	{ input },
)
