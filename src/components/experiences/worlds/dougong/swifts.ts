import { BufferGeometry, DoubleSide, DynamicDrawUsage, Float32BufferAttribute, Mesh, MeshBasicMaterial } from 'three'

const spacing = [-8140, 3810, 7860] as const

/** Tapered, sickle-shaped wings. The wrist trails the shoulder on the
 * upstroke. Each bird banks into its own path around the octagon. */
export class Swifts {
	private count = 65
	private attr = new Float32BufferAttribute(new Float32Array(this.count * 15 * 3), 3).setUsage(DynamicDrawUsage)
	mesh: Mesh<BufferGeometry, MeshBasicMaterial>
	constructor() {
		const g = new BufferGeometry(),
			index = []
		for (let k = 0; k < this.count; k++) {
			const l = k * 15
			index.push(
				l,
				l + 1,
				l + 2,
				l + 1,
				l + 2,
				l + 3,
				l + 3,
				l + 1,
				l + 4,
				l + 3,
				l + 2,
				l + 5,
				l,
				l + 2,
				l + 6,
				l + 6,
				l + 2,
				l + 3,
				l + 1,
				l + 3,
				l + 6,
				l + 6,
				l + 1,
				l,
			)
			for (let j = 0; j < 2; j++) {
				const root = l + 1 + j,
					w = l + 7 + 4 * j
				index.push(root, w, w + 1, root, w + 1, l + 3, w, w + 2, w + 1, w + 1, w + 2, w + 3)
			}
		}
		g.setIndex(index)
		g.setAttribute('position', this.attr)
		this.mesh = new Mesh(g, new MeshBasicMaterial({ color: 0x0a0807, side: DoubleSide }))
		this.mesh.frustumCulled = false
	}
	update(t: number, span: number) {
		for (let k = 0; k < this.count; k++) {
			const s = Math.sin(k * 475.716),
				r = Math.cos(k * 15.127),
				v = Math.sin(k * 779.06)
			// Several small flocks circle the court further out. Preserve a
			// similar apparent size across portrait and landscape framings.
			const outer = k >= 39,
				flock = Math.floor((k - 39) / 3)
			const arm = Math.sqrt((1.46 * span) ** 2 - 27850 ** 2)
			const radius = outer
				? arm - 27440 + 3940 * s + 2170 * r + 5300 * Math.sin(flock * 4.93 + t * 0.37)
				: k < 5
					? 57500 + s * 8380
					: 23370 + r * 5053 + s * 4180
			// Spread each trio across the sky. Its middle bird clears the
			// outline of the roof even in the still, reduced-motion view.
			const a = outer
				? 1.21 + (Math.PI * 2 * flock) / 9 + (7600 * (t - 4.6) + 3070 * s + spacing[k % 3]) / arm
				: (t * (7990 + r * 1630)) / radius + k * 2.408 + Math.sin(t * 0.45 + s * 17) * 0.05
			const u = Math.cos(a),
				w = Math.sin(a)
			const height = outer
				? 4880 + (arm - radius) * (27850 / arm + 0.051) + 2480 * v + 1320 * Math.sin(k * 13 + t)
				: 36900 + s * 12260 + v * 10637 + 1920 * Math.sin(t * 1.18 + k)
			const lean = (outer ? 0.91 : 0.51) * Math.cos(t * 1.63 + k * 8) + 0.22
			const f = t * (39 + s * 4) + k * 12,
				glide = Math.sin(t * 2.67 + k * 2.91) > 0.25 ? 0.14 : 1
			const flex = Math.sin(f) * glide
			const scale = 1 + 0.07 * r
			let i = k * 15
			const move = (x: number, z: number, y = 0) => {
				const a = x * Math.cos(lean) - y * Math.sin(lean),
					h = x * Math.sin(lean) + y * Math.cos(lean)
				this.attr.setXYZ(
					i++,
					(radius + scale * a) * u - scale * z * w,
					height + h * scale,
					(radius + scale * a) * w + scale * z * u,
				)
			}
			move(0, 90)
			move(-29, 34)
			move(29, 34)
			move(0, -64)
			move(-46, -145)
			move(46, -145)
			move(0, 33, 26)
			for (const b of [-1, 1]) {
				move(92 * b, 57, flex * 49)
				move(102 * b, -17, flex * 53)
				move(159 * b, 21, flex * 85)
				move((222 - 31 * Math.abs(flex)) * b, -82, flex * 107 + Math.sin(f - 0.54) * glide * 49)
			}
		}
		this.attr.needsUpdate = true
	}
}
