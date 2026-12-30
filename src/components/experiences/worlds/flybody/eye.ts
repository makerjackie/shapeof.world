import * as T from 'three'
import { Hairs } from './hairs'

// Equal-area azimuthal projection on each cornea. Offsets and radii are a
// fit to the two flybody surfaces in mm. The spacing controls the lens count.
const centre = [-0.747, -0.04, 0.2] as const
const radii = [0.2, 0.265, 0.224] as const
const spacing = 0.01884
const uv = [0.21 / spacing, 0.254 / spacing] as const
const row = Math.sqrt(0.75)
export const EYE_UV = /* glsl */ `
  vec3 centre=vec3(${centre[0]},${centre[1]},sign(vLocal.z)*${centre[2]});
  vec3 t=normalize((vLocal-centre)/vec3(${radii.join(',')}));
  vec2 uv=t.xy*vec2(${uv.join(',')})*sqrt(2./(1.+abs(t.z)));
`

// At every other corner of a hexagon there is a sensory bristle. Shared
// corners appear once. Barycentric inversion keeps the roots on the mesh.
export function lensSites(g: T.BufferGeometry, corners: boolean, visit: (p: T.Vector3, n: T.Vector3) => void) {
	const pos = g.getAttribute('position'),
		norm = g.getAttribute('normal'),
		ix = g.index!
	const xy = Array.from({ length: pos.count }, (_, i) => {
		const x = (pos.getX(i) - centre[0]) / radii[0],
			y = (pos.getY(i) - centre[1]) / radii[1]
		const z = (Math.abs(pos.getZ(i)) - centre[2]) / radii[2]
		const d = Math.hypot(x, y, z),
			s = Math.sqrt(2 / (1 + Math.abs(z) / d)) / d
		return new T.Vector2(x * s * uv[0], y * s * uv[1])
	})
	const used = new Set<number>(),
		v = new T.Vector3()
	const shift = corners ? 1 / Math.sqrt(3) : 0
	for (let i = 0; i < ix.count; i += 3) {
		const a = xy[ix.getX(i)],
			b = xy[ix.getX(i + 1)],
			c = xy[ix.getX(i + 2)]
		const ax = b.x - a.x,
			ay = b.y - a.y,
			bx = c.x - a.x,
			by = c.y - a.y
		const det = ax * by - bx * ay,
			sign = Math.sign(pos.getZ(ix.getX(i)))
		if (det * sign <= 1e-9) continue
		for (let j = Math.ceil((Math.min(a.y, b.y, c.y) - shift) / row); j * row + shift <= Math.max(a.y, b.y, c.y); j++) {
			const step = (j & 1) * 0.5
			for (let k = Math.ceil(Math.min(a.x, b.x, c.x) - step); k + step <= Math.max(a.x, b.x, c.x); k++) {
				const x = k + step - a.x,
					y = j * row + shift - a.y
				const u = (x * by - y * bx) / det,
					w = (ax * y - ay * x) / det
				if (u < 0 || w < 0 || u + w > 1) continue
				const key = sign * 16384 + j * 128 + k
				if (used.has(key)) continue
				used.add(key)
				const p = new T.Vector3(),
					n = new T.Vector3()
				for (let l = 0; l < 3; l++) {
					const index = ix.getX(i + l),
						weight = l === 0 ? 1 - u - w : l === 1 ? u : w
					p.addScaledVector(v.fromBufferAttribute(pos, index), weight)
					n.addScaledVector(v.fromBufferAttribute(norm, index), weight)
				}
				visit(p, n.normalize())
			}
		}
	}
}

export function eyeBristles(g: T.BufferGeometry, random: () => number) {
	const hairs = new Hairs()
	lensSites(g, true, (p, n) => {
		hairs.grow(p, n.multiplyScalar(0.011 + random() * 0.009), new T.Vector3(0.0016, 0.0012, 0), 0.00059, random() * 0.74)
	})
	return hairs.mesh()
}
