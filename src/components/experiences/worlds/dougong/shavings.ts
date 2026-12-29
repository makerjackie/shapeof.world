import { BufferGeometry, Float32BufferAttribute } from 'three'

/** A few offcuts from the plane, on the bench outside the bracket's
 * turning circle. One batch. The thin ribbon is curled around its width. */
export function shavings() {
	let seed = 71493
	const rand = () => (seed = Math.imul(seed, 16807) >>> 0) / 4294967296
	const xyz: number[] = [],
		uv: number[] = [],
		index: number[] = []

	function curl(x: number, z: number, angle: number, r: number, width: number, arc: number, tail = 0) {
		const ca = Math.cos(angle),
			sa = Math.sin(angle)
		const base = xyz.length / 3,
			steps = Math.ceil(arc * 7) + 4,
			rows = width > 16 ? 5 : 1
		let lowest = Infinity
		const shift = rand() * 8,
			drift = (rand() - 0.4) * 0.59
		for (let i = 0; i <= steps; i++) {
			const v = i / steps,
				roll = arc * (v - 0.14)
			for (let j = 0; j <= rows; j++) {
				const u = j / rows - 0.5
				const theta = roll + 0.124 * u + (i === 0 || i === steps ? (rand() - 0.5) * 0.265 : 0)
				const rho = r * (1 - 0.53 * v + 0.042 * Math.sin(theta * 3 + shift)) * (1 + 0.15 * u)
				const a = width * (u * (0.96 + 0.065 * rand()) + drift * v)
				const t = Math.min(theta, 0)
				const b = theta < 0 ? rho * t + tail * t : rho * Math.sin(theta)
				const y = theta < 0 ? -rho + t * t * r * 0.32 : -rho * Math.cos(theta)
				lowest = Math.min(lowest, y)
				xyz.push(x + ca * a + sa * b, y, z + sa * a - ca * b)
				uv.push(u * width + shift, v * arc * r)
				const k = xyz.length / 3 - 1
				if (i && j) index.push(k - rows - 2, k - 1, k, k - rows - 2, k, k - rows - 1)
			}
		}
		for (let i = 3 * base + 1; i < xyz.length; i += 3) xyz[i] += 0.35 - lowest
	}
	curl(-1460, 216, 1.05, 58, 88, 8.92, 71)
	curl(-1620, 370, 0.47, 43, 44, 6.9, 31)
	curl(-1230, 58, 0.74, 35, 64, 4.61, 48)
	curl(1030, -170, -0.78, 32, 55, 7.7)
	curl(1220, -83, -1, 17, 51, 3.1, 13)
	// Fine splinters and little curled ends, concentrated near the blade.
	for (let i = 0; i < 76; i++) {
		const left = rand() > 0.24
		const x = (left ? -1420 : 1100) + (rand() + rand() - 1) * (left ? 670 : 326)
		const z = (left ? 220 : -130) + (rand() - 0.5) * 576
		const r = rand() ** 3 * 10 + 2
		curl(x, z, rand() * 3.14, r, rand() * r + 2, 2.12 + rand() * 0.81, rand() ** 2 * 23)
	}
	const g = new BufferGeometry()
	g.setAttribute('position', new Float32BufferAttribute(xyz, 3))
	g.setAttribute('uv', new Float32BufferAttribute(uv, 2))
	g.setAttribute('wear', new Float32BufferAttribute(new Float32Array(xyz.length / 3), 1))
	g.setIndex(index)
	g.computeVertexNormals()
	return g
}
