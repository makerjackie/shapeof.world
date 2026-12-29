import * as T from 'three'
import { Batch, skin, surface } from './geometry'
import { CLOTH, TURN, ease, mix } from './model'
import { hoop, onCloth, printSize, stitches, sizeOf, type Darning, type Dot } from './drawing'

function fabric(w: number, d: number) {
	const b = new Batch()
	// A rolled edge and a few small travelling wrinkles outside the work area.
	const edge = (x: number, z: number) => {
		const u = ease((Math.abs(x) - w * 0.5) / 11),
			v = ease((Math.abs(z) - d * 0.5) / 10)
		return [
			x + u * (1.11 * Math.cos(z * 0.102) + 0.38 * Math.sin(z * 0.197)),
			CLOTH + (u + v) * (0.68 + 0.48 * Math.sin(0.198 * z + 0.183 * x) + 0.31 * Math.sin(0.415 * x - 0.211 * z)),
			z + v * (1.32 * Math.cos(0.081 * x) - 0.548 * Math.cos(0.189 * x)),
		] as [number, number, number]
	}
	const at = (u: number, v: number) => edge((v - 0.5) * (w + 21), (u - 0.5) * (d + 22))
	const top = skin(85, 112, (u, v) => at(u, v), false)
	const uv = top.getAttribute('uv'),
		pos = top.getAttribute('position')
	for (let i = 0; i < pos.count; i++) uv.setXY(i, pos.getX(i) * 1.15, pos.getZ(i) * 1.15)
	b.add(top, 'denim')
	const lip = [
		[0, 0],
		[0.27, -0.19],
		[0.37, -0.64],
		[0.21, -1.05],
		[-0.17, -1.097],
	]
	for (const i of [0, 1])
		for (const side of [false, true]) {
			const s = i * 2 - 1
			const cut = (t: number) => at(side ? t : i, side ? i : t)
			b.add(
				skin(
					side ? 85 : 112,
					4,
					(u, _, __, j) => {
						const [x, y, z] = cut(u),
							[amount, depth] = lip[j]
						return [x + (side ? s * amount : 0), y + depth, z + (side ? 0 : s * amount)]
					},
					false,
				),
				'selvage',
			)
			for (let f = 0; f < 137; f++) {
				const [x, y, z] = cut((f + 0.45) / 137),
					k = 0.61 + 0.48 * Math.cos(13 * f + 0.84)
				b.wire(
					[
						[x, y - 0.184, z],
						[x + s * (side ? k : 0.33 * k), y - 0.536, z + s * (side ? 0.277 * k : k)],
					],
					0.065,
					'fiber',
					3,
					1,
				)
			}
		}
	return b.build()
}
// One small crown per stitch. The ends penetrate the cotton beyond the
// lit, twisted part, so sharp changes of pen direction do not leave gaps.
function head() {
	const g = skin(7, 6, (u, v) => {
		const h = 0.823 * Math.sin(Math.PI * u) ** 0.47 - 0.467
		const r = 0.486 - 0.055 * Math.cos(3 * (TURN * v - 6.12 * u))
		return [u, h + r * Math.cos(TURN * v), r * Math.sin(TURN * v)]
	})
	const uv = g.getAttribute('uv')
	for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) * 3.6)
	return surface(g, 'upper')
}

export class Embroidery extends T.Group {
	private readonly cloth: T.Mesh
	private readonly marks: T.InstancedMesh
	private readonly canvas = new T.Group()
	private area = { w: 0, d: 0 }
	private mark = new T.Object3D()
	constructor(mat: T.Material) {
		super()
		this.add(new T.Mesh(surface(new T.PlaneGeometry(903, 765).rotateX(-Math.PI / 2), 'oak'), mat))
		this.cloth = new T.Mesh(new T.BufferGeometry(), mat)
		this.marks = new T.InstancedMesh(head(), mat, 900)
		this.marks.frustumCulled = false
		this.marks.instanceMatrix.setUsage(T.DynamicDrawUsage)
		this.canvas.add(this.cloth, this.marks)
		this.add(this.canvas)
	}
	pose(aspect: number, work: Darning, head: T.Group) {
		const size = hoop(aspect)
		if (Math.abs(size.w - this.area.w) + Math.abs(size.d - this.area.d) > 0.001) {
			this.cloth.geometry.dispose()
			this.cloth.geometry = fabric(size.w, size.d)
			this.area = size
		}
		const { width, depth } = printSize(aspect, work.pattern.ratio)
		let count = 0
		const add = (a: Dot, b: Dot) => {
			if (count >= this.marks.instanceMatrix.count) return
			this.mark.scale.x = Math.max(0.175, sizeOf(a, b))
			this.mark.rotation.y = -Math.atan2(b[1] - a[1], b[0] - a[0])
			this.mark.position.set(a[0], CLOTH, a[1])
			this.mark.updateMatrix()
			this.marks.setMatrixAt(count++, this.mark.matrix)
		}
		const lines = work.pattern.lines
		for (const path of lines) {
			const pts = stitches(path.map(dot => onCloth(dot, width, depth)))
			if (pts.length === 1) add(pts[0], pts[0])
			for (let j = 1; j < pts.length; j++) add(pts[j - 1], pts[j])
		}
		this.marks.count = count
		this.marks.instanceMatrix.needsUpdate = true
		const last = work.cursor ?? lines.at(-1)?.at(-1)
		const [x, z] = last ? onCloth(last, width, depth) : [0, 0]
		const park = last ? ease((work.park - 0.24) / 0.76) : 1
		// Track the material in the camera. A small part of its turn is visible
		// on screen, the rest appears as the head moving around the stitch.
		// The pivot itself stays pinned under the drawing finger.
		const theta = work.rotation * (1 - park) * 0.236
		this.canvas.rotation.y = theta
		this.canvas.position.set(x - x * Math.cos(theta) - z * Math.sin(theta), 0, z + x * Math.sin(theta) - z * Math.cos(theta))
		head.rotation.y = -(1 - park) * work.rotation + 0.116
		head.position.set(
			mix(x, size.w * (lines.length ? 0.347 : 0.256), park),
			0,
			mix(z, -size.d * (lines.length ? 0.433 : 0.071), park),
		)
	}
}
