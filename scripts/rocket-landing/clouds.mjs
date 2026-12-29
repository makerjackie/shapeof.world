/**
 * node scripts/rocket-landing/clouds.mjs
 *
 * A low cumulus bank viewed broadside, backlit by a low sun. Pre-integrate
 * the light through the density field in two sweeps. Store opacity, direct
 * scattering and skylight separately so the layers can recede into sea mist
 * at different ranges. Units for the density field are arbitrary.
 */
import { execFileSync } from 'node:child_process'

const width = 2048,
	height = 272,
	depth = 112
const size = width * height
const rand = new Float32Array(128 ** 3)
let seed = 152
for (let i = 0; i < rand.length; i++) {
	seed = (Math.imul(1664525, seed) + 1013904223) | 0
	rand[i] = (seed >>> 0) / 4294967296
}
const mix = (a, b, k) => a + (b - a) * k
const clamp = (x) => Math.max(0, Math.min(1, x))
const smooth = (x) => x * x * (3 - 2 * x)
function noise(x, y, z) {
	const u = Math.floor(x),
		v = Math.floor(y),
		w = Math.floor(z)
	const x0 = u & 127,
		x1 = (u + 1) & 127,
		y0 = (v & 127) * 128,
		y1 = ((v + 1) & 127) * 128
	const row0 = (w & 127) * 16384,
		row1 = ((w + 1) & 127) * 16384
	const a = smooth(x - u),
		b = smooth(y - v),
		c = smooth(z - w)
	return mix(
		mix(mix(rand[row0 + y0 + x0], rand[row0 + y0 + x1], a), mix(rand[row0 + y1 + x0], rand[row0 + y1 + x1], a), b),
		mix(mix(rand[row1 + y0 + x0], rand[row1 + y0 + x1], a), mix(rand[row1 + y1 + x0], rand[row1 + y1 + x1], a), b),
		c,
	)
}
const heightOf = (x) => noise(x * 0.0036, 7.4, 39) * 0.76 + noise(x * 0.008, 22, 0) * 0.24
function water(x, y, z, base) {
	const height = (y - 56) / 180
	const edge = (z - 56) / 48
	const wide = noise(x * 0.0072, y * 0.012, z * 0.017)
	const nx = x + wide * 37
	const ny = y + noise(y * 0.024, z * 0.024, x * 0.023) * 11
	const big = noise(nx * 0.015, ny * 0.017, z * 0.0323)
	const curl = Math.abs(noise(nx * 0.031, ny * 0.049, z * 0.057) - 0.5)
	const detail = noise(nx * 0.062, ny * 0.077, z * 0.083)
	const fine = noise(x * 0.138, y * 0.17, z * 0.252)
	const broken = noise(x * 0.355, y * 0.327, z * 0.615)
	const vapor = (big - 0.5) * 0.37 + (0.25 - curl) * 0.32 + (detail - 0.5) * 0.153 + (fine - 0.5) * 0.086 + (broken - 0.5) * 0.064
	const billow = 0.65 * (wide - 0.5) + vapor + 0.72 * (base - 0.5)
	const weight = 0.48 * Math.max(0, height) ** 1.45 + 1.45 * Math.max(0, -height) + 0.28 * edge * edge
	return smooth(clamp((billow - weight + 0.12) * 4.1)) * 0.45
}

// The sun enters at the back of the volume. Its rays climb 0.30 voxel
// per depth slice. Bilinear transport softens the penumbra in thick clouds.
const transmitted = new Float32Array(size).fill(1)
const ambient = new Float32Array(size)
const opacity = new Float32Array(size)
const direct = new Float32Array(size)
const bases = Array.from({ length: width }, (_, x) => heightOf(x))
for (let z = 0; z < depth; z++) {
	for (let x = 0; x < width; x++) {
		let skylight = 1
		for (let y = height - 1; y >= 0; y--) {
			const i = y * width + x
			const d = water(x, y, z, bases[x])
			const incident = transmitted[i]
			const a = 1 - Math.exp(-d)
			opacity[i] += a * (1 - opacity[i])
			direct[i] = mix(direct[i], Math.sqrt(incident), a)
			ambient[i] = mix(ambient[i], 0.15 + skylight * 0.85, a)
			transmitted[i] = incident * (1 - a)
			skylight *= Math.exp(-d * 0.21)
		}
	}
	for (let i = 0; i < size - width; i++) transmitted[i] = mix(transmitted[i], transmitted[i + width], 0.3)
}
const pixels = Buffer.alloc(3 * size)
const dimensions = 'P6\n' + width + ' ' + height + '\n255\n'
for (let y = 0; y < height; y++)
	for (let x = 0; x < width; x++) {
		const i = y * width + x
		const j = 3 * ((height - 1 - y) * width + x)
		const edge = smooth(clamp(Math.min(x, width - x) / 80)) * smooth(clamp(Math.min(y, height - y) / 25))
		pixels[j] = Math.round(255 * opacity[i] * edge)
		pixels[j + 1] = Math.round(255 * direct[i] * edge)
		pixels[j + 2] = Math.round(255 * ambient[i] * edge)
	}
execFileSync(
	'cwebp',
	[
		'-quiet',
		'-m',
		'6',
		'-q',
		'92',
		'-sharp_yuv',
		'-o',
		'src/components/experiences/worlds/rocket-landing/art/cloud-data.webp',
		'--',
		'-',
	],
	{ input: Buffer.concat([Buffer.from(dimensions), pixels]) },
)
