import * as T from 'three'

/**
 * A photographer's set for metal, painted straight into an environment map: warm grey paper all
 * round, one very large softbox overhead, a tall strip on either side and black flags beside the
 * strips. The boxes draw the long highlights on paint and chrome; the flags give every bright
 * edge a dark neighbour, so steel still reads against pale paper. Nothing is downloaded.
 */
const WIDTH = 512
const HEIGHT = 256
const RAD = Math.PI / 180

type Light = { az: number; el: number; w: number; h: number; soft: number; rgb: readonly [number, number, number] }
/** Azimuth 0 looks along +X (the nose of the car), 90 along +Z (the side towards the visitor). Degrees. */
const strips: readonly Light[] = [
	// Flags first, lights over them.
	{ az: 196, el: 24, w: 46, h: 40, soft: 9, rgb: [0.05, 0.047, 0.044] },
	{ az: -52, el: 22, w: 40, h: 36, soft: 9, rgb: [0.06, 0.056, 0.052] },
	{ az: 88, el: 13, w: 62, h: 13, soft: 7, rgb: [0.13, 0.122, 0.114] },
	{ az: 205, el: 30, w: 13, h: 30, soft: 3, rgb: [5.2, 5.1, 5] },
	{ az: -46, el: 28, w: 11, h: 28, soft: 3, rgb: [4.2, 4.15, 4.1] },
	// One long light on the visitor's side. It runs along the shoulder of the car as a single clean line.
	{ az: 88, el: 31, w: 66, h: 6, soft: 2, rgb: [4.4, 4.3, 4.15] },
]
const paper = [0.5, 0.475, 0.445] as const
const smooth = (a: number, b: number, x: number) => {
	const t = Math.min(1, Math.max(0, (x - a) / (b - a)))
	return t * t * (3 - 2 * t)
}

/** Radiance arriving from one direction. Exported so a test can hold the set to its own description. */
export function studioRadiance(x: number, y: number, z: number, out: [number, number, number] = [0, 0, 0]) {
	const up = smooth(0.02, 0.75, y)
	const down = smooth(0, -0.6, y)
	for (let i = 0; i < 3; i++) out[i] = paper[i] * (1 - 0.68 * up) * (1 - 0.34 * down)
	const azimuth = Math.atan2(z, x) / RAD
	const elevation = Math.asin(Math.max(-1, Math.min(1, y))) / RAD
	for (const s of strips) {
		const da = Math.abs(((azimuth - s.az + 540) % 360) - 180)
		const de = Math.abs(elevation - s.el)
		const a = (1 - smooth(s.w - s.soft, s.w + s.soft, da)) * (1 - smooth(s.h - s.soft, s.h + s.soft, de))
		if (a > 0) for (let i = 0; i < 3; i++) out[i] += (s.rgb[i] - out[i]) * a
	}
	// The overhead box: 4.6 × 1.9 m of cloth, two metres above the floor, longer than the car is wide.
	if (y > 0.05) {
		const px = (x / y) * 2,
			pz = (z / y) * 2 - 0.35
		const a = (1 - smooth(2.05, 2.5, Math.abs(px))) * (1 - smooth(0.78, 1.12, Math.abs(pz)))
		const cloth = 4.6 - 1.1 * smooth(0, 1.1, Math.abs(pz))
		if (a > 0) for (let i = 0; i < 3; i++) out[i] += (cloth * (i === 2 ? 0.95 : i === 1 ? 0.985 : 1) - out[i]) * a
	}
	return out
}

export function createStudioEnvironment() {
	const data = new Uint16Array(WIDTH * HEIGHT * 4)
	const rgb: [number, number, number] = [0, 0, 0]
	const one = T.DataUtils.toHalfFloat(1)
	for (let j = 0; j < HEIGHT; j++) {
		const el = ((j + 0.5) / HEIGHT - 0.5) * Math.PI
		const y = Math.sin(el),
			r = Math.cos(el)
		for (let i = 0; i < WIDTH; i++) {
			// Same mapping as Three's equirectUv: u = atan(z, x) / 2π + 0.5.
			const az = ((i + 0.5) / WIDTH - 0.5) * 2 * Math.PI
			studioRadiance(Math.cos(az) * r, y, Math.sin(az) * r, rgb)
			const k = (j * WIDTH + i) * 4
			for (let c = 0; c < 3; c++) data[k + c] = T.DataUtils.toHalfFloat(rgb[c])
			data[k + 3] = one
		}
	}
	const texture = new T.DataTexture(data, WIDTH, HEIGHT, T.RGBAFormat, T.HalfFloatType)
	texture.mapping = T.EquirectangularReflectionMapping
	texture.colorSpace = T.LinearSRGBColorSpace
	texture.minFilter = texture.magFilter = T.LinearFilter
	texture.wrapS = T.RepeatWrapping
	texture.needsUpdate = true
	return texture
}
