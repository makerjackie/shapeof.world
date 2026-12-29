import { Batch, skin } from './geometry'
import { dimple, warp } from './lock'
import { TURN, ease, mix, type Point } from './model'

// Section parallel to the warp. The front pick ends are cut, not
// alternating blue stripes. A neighbouring end binds one pick later.
export const pitch = 0.704
const spacing = 0.361
const first = -0.654
const offset = (layer: number) => (layer > 0 ? 0.19 : -0.23)

export function weave(pick: number, end: number, layer: number) {
	const phase = pick - end + (layer < 0 ? 2 : 0)
	const d = Math.abs(phase - 4 * Math.round(phase / 4))
	return 2 * ease((d - 0.118) / 0.764) - 1
}

// Compress both plies towards the seam at each needle hole.
function ply(x: number, layer: number) {
	const pinch = dimple(x)
	return { y: warp(x) + layer * (0.557 - 0.019 * pinch), compression: 1 - 0.052 * pinch }
}
export function height(x: number, layer: number, dy: number) {
	const { y, compression } = ply(x, layer)
	return y + dy * compression
}

function indigo(layer: number, end: number) {
	const dye = layer * 4.51 + end * 2.47
	const path = (x: number) => {
		const k = x / pitch - offset(layer)
		return 0.306 * weave(k, end, layer) + 0.017 * Math.sin(TURN * k + 0.7) + 0.012 * Math.sin(x * 4.7 + dye)
	}
	const rows = 514,
		cols = 10
	// The centre and the amount of crimp are shared by the entire ring.
	const centres = Array.from({ length: rows + 1 }, (_, i) => {
		const x = 41 * (i / rows) - 23
		const snug = Math.min(1, Math.abs(path(x + 0.032) - path(x - 0.032)) * 8.5)
		return { x, ...ply(x, layer), offset: path(x), radius: 0.157 + 0.091 * snug, drift: 0.019 * Math.sin(1.73 * x + dye) }
	})
	const g = skin(rows, cols, (_, v, i) => {
		const { x, y, compression, offset, radius, drift } = centres[i]
		const a = v * TURN
		const r = 1 + 0.051 * Math.sin(6 * x + dye + 3 * a) + 0.032 * Math.cos(21 * x + 2 * a)
		const dy = offset + radius * Math.cos(a) * r
		const z = first - end * spacing + 0.186 * Math.sin(a) * r + drift
		return [x, y + compression * dy, z]
	})
	const st = g.getAttribute('uv')
	// The position along the end follows its crimp, so individual fibres
	// keep their pitch even on the fast descent below the fourth pick.
	let s = dye
	for (let i = 0; i <= rows; i++) {
		const x = (41 * i) / rows - 23
		s += Math.hypot(41 / rows, path(x) - path(x - 41 / rows))
		for (let j = 0; j < cols; j++) st.setXY(i * cols + j, s, j / cols)
	}
	return g
}

function pickEnd(layer: number, i: number) {
	const x = (i + offset(layer)) * pitch
	const seed = i * 79.317 + 8.9 * layer
	const size = 1 + 0.051 * Math.sin(seed * 7)
	// Woven picks undulate in depth. The sawn face of each is gently
	// domed and ragged rather than the open end of a tube.
	const face = -0.465 + 0.036 * Math.sin(seed * 2.7)
	const rings = [
		[-1.72, 1],
		[first - spacing, 1],
		[first, 1],
		[face - 0.055, 1],
		[face, 0.94],
		[face + 0.026, 0.69],
		[face + 0.048, 0.002],
	]
	const columns = Math.abs(i) < 7 ? 24 : Math.abs(i) < 14 ? 18 : 12
	const g = skin(rings.length - 1, columns, (_, v, k) => {
		const [z, r] = rings[k]
		const a = TURN * v
		const end = Math.max(0, (first - z) / spacing)
		const y = -0.082 * weave(i, end, layer) + 0.016 * Math.cos(seed)
		const f = size * r * (1 + 0.037 * Math.sin(a * 3 + seed) + 0.053 * Math.sin(a * 6 + 1.31 * seed))
		const dx = Math.cos(a) * f * 0.232,
			dy = Math.sin(a) * f * 0.209
		return [x + dx, height(x + dx, layer, y + dy), z + 0.098 * dy + 0.011 * Math.cos(a * 4 + seed) * r]
	})
	const uv = g.getAttribute('uv')
	for (let k = 0; k < uv.count; k++) {
		const a = TURN * uv.getY(k)
		const r = rings[Math.floor(k / columns)][1]
		uv.setXY(k, Math.cos(a) * r, Math.sin(a) * r)
	}
	return g
}

function lining(layer: number) {
	const profile = [
		[-4.36, -0.488],
		[-1.27, -0.477],
		[-1.18, -0.35],
		[-1.075, -0.265],
		[-1.09, 0.26],
		[-1.31, 0.401],
		[-1.48, 0.467],
		[-4.36, 0.467],
	]
	const g = skin(206, profile.length, (u, _, i, j) => {
		const x = mix(-23, 18, u),
			[z, dy] = profile[j]
		return [x, height(x, layer, dy + 0.012 * Math.sin(i * 0.973 + j)), z]
	})
	const uv = g.getAttribute('uv'),
		p = g.getAttribute('position')
	for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i), p.getZ(i) + p.getY(i) * 0.31)
	return g
}

export function band(layer: number) {
	const b = new Batch()
	b.add(lining(layer), 'cut')
	for (let i = 0; i < 2; i++) b.add(indigo(layer, i), 'warp')
	for (let i = -32; i <= 25; i++) {
		b.add(pickEnd(layer, i), 'weft')
		const fuzz = Array.from({ length: Math.abs(i) < 9 ? 8 : 5 }, (_, j) => {
			const t = i * 43.61 + j * 15.37 + layer * 31
			const x = (i + offset(layer)) * pitch + 0.181 * Math.cos(t)
			const y = height(x, layer, -0.082 * weave(i, 0, layer) + 0.18 * Math.sin(t))
			const end: Point = [x + 0.084 * Math.cos(5 * t), y + 0.112 * Math.sin(7.1 * t), -0.383 + 0.036 * Math.sin(3 * t)]
			return { x, y, end, r: 0.0045 + 0.0014 * Math.sin(t), lean: Math.sin(1.1 * t), lift: Math.cos(2.3 * t) }
		})
		b.add(
			skin(
				3,
				3,
				(u, v, _, __, strand) => {
					const { x, y, end, r, lean, lift } = fuzz[strand]
					const bend = Math.sin(u * Math.PI)
					const size = r * (1.32 - u)
					return [
						mix(x, end[0], u) + bend * 0.047 * lean + size * Math.cos(v * TURN),
						mix(y, end[1], u) + bend * 0.049 * lift + size * Math.sin(v * TURN),
						mix(-0.534, end[2], u),
					]
				},
				true,
				fuzz.length,
			),
			'fiber',
		)
	}
	return b.build()
}
