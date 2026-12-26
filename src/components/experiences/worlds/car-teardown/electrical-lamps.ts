import * as T from 'three'
import type { ElectricalKit, Pigment, XYZ } from './ElectricalMeshes'
import { header } from './electrical-modules'
import { AUXILIARY_TEARDOWN_GEOMETRY as A } from './vehicle-spec'

const E = A.electrical
const [depth, height, span] = E.lampSize.map((v) => 1000 * v)
const face = depth / 2
const cover = E.lensDepth * 1000
// Local +X faces out through the lens, +Z is the fender end. The same
// mirrored casting works on either side, without reflecting individual LEDs.
const perimeter: [number, number][] = [
	[-148, 4],
	[-145, 16],
	[-130, 21],
	[-91, 27],
	[-29, 31],
	[46, 31],
	[109, 28],
	[143, 22],
	[149, 16],
	[145, 6],
	[123, -9],
	[89, -21],
	[46, -28],
	[-6, -31],
	[-78, -30],
	[-120, -25],
	[-140, -16],
]
const sweep = (z: number) => 13 * Math.pow(z / 150, 2) + (6 * z) / 150

function lensLayer(k: ElectricalKit, m: Pigment, x: number, thickness: number, scale: number, bevel: number, inset = 0) {
	const outline = new T.Shape(perimeter.map(([z, y]) => new T.Vector2((-z * scale * span) / 300, (y * scale * height) / 65)))
	outline.closePath()
	if (inset) {
		const aperture = new T.Path(perimeter.map(([z, y]) => new T.Vector2((-z * inset * span) / 300, (y * inset * height) / 65)).reverse())
		aperture.closePath()
		outline.holes.push(aperture)
	}
	const g = new T.ExtrudeGeometry(outline, {
		depth: thickness,
		bevelSegments: 2,
		bevelSize: bevel,
		bevelThickness: bevel,
	}).rotateY(Math.PI / 2)
	const p = g.attributes.position
	for (let i = 0; i < p.count; i++) p.setX(i, x + p.getX(i) - sweep(p.getZ(i)))
	g.computeVertexNormals()
	k.add(m, g)
}

function housing(k: ElectricalKit) {
	lensLayer(k, 'case', -21, 40, 0.93, 2.1)
	lensLayer(k, 'slate', 13, 7, 0.99, 1.25)
	lensLayer(k, 'rubber', 18, 5, 0.97, 1.2)
	lensLayer(k, 'void', 22.4, 1.6, 0.9, 0.6)
	lensLayer(k, 'graphite', 23, 18, 0.988, 0.65, 0.936)
	lensLayer(k, 'chrome', 40.5, 1, 0.995, 0.35, 0.932)
	for (const z of [-72, -6, 60]) {
		const x = -22 - sweep(z)
		k.cyl('rubber', [x, 0, z], 'x', 23, 14, 32)
		k.cyl('case', [x - 10, 0, z], 'x', 19.5, 9, 28)
		k.ring('slate', [x - 15, 0, z], 'x', 16, 1.25)
		for (let i = -2; i <= 2; i++) k.box('slate', [x - 15, 0, z + i * 5], [4, 22, 1.8])
	}
	k.at([-25, 6, 106], [0, -Math.PI / 2, 0], () => header(k, 25, 14, 19, 4))
	for (const z of [-106, 71]) {
		k.box('case', [-6, 29, z], [26, 6, 19], 2)
		k.box('case', [-22, 29, z], [9, 6, 15], 1.8)
		k.sleeve('slate', [-32, 29, z], 'y', 9.8, 4.5, 6)
		k.sleeve('zinc', [-32, 29, z], 'y', 4.6, 3.2, 6.6)
	}
}

// Light guides and individual dies model the unpowered optics. No animated
// signal or artificial illumination is inferred from the engine clock.
function guide(k: ElectricalKit, line: [number, number][], m: Pigment, width: number, offset = 0) {
	const points: XYZ[] = line.map(([z, y]) => [face - 3 + offset - sweep(z), y, z])
	k.wire(m, points, width, 38, 8)
}

function projector(k: ElectricalKit, z: number, y: number, r: number) {
	const x = 23 - sweep(z)
	k.cyl('graphite', [x + 6, y, z], 'x', r, 14, 36)
	k.lathe(
		'chrome',
		[x, y, z],
		'x',
		[
			[r, 10],
			[r, 18],
			[r - 1, 20],
			[r - 3, 20.5],
			[r - 6, 17],
			[r - 10, 13],
			[0, 12],
		],
		40,
	)
	k.ring('alloy', [x + 19.7, y, z], 'x', r - 1, 1.3, 34)
	k.cyl('rubber', [x + 15, y, z], 'x', r * 0.69, 6, 32)
	k.lathe(
		'projector',
		[x, y, z],
		'x',
		[
			[r * 0.63, 17],
			[r * 0.62, 20],
			[r * 0.5, 23],
			[r * 0.32, 25],
			[0, 26.2],
		],
		36,
	)
	k.ring('pale', [x + 18, y, z], 'x', r * 0.66, 0.8, 30)
	for (let i = 0; i < 12; i++) {
		k.at([x + 14, y, z], [(i * Math.PI) / 6, 0, 0], () => k.box('steel', [0, r, 0], [5, 1.8, 3.4]))
	}
}

function indicator(k: ElectricalKit) {
	for (let i = 0; i < 6; i++) {
		const z = 79 + i * 9.4,
			y = -2 + i * 2.1
		k.at([37 - sweep(z), y, z], [0.19, 0.1, 0], () => {
			k.box('graphite', [-7, 0, 0], [15, 18, 9.7])
			k.box('orange', [0.7, 0, 0], [4, 15, 6.8], 1.4)
			k.box('yellow', [2.9, 0, 0], [1.1, 10, 2.2])
		})
	}
}

export function headlamp(k: ElectricalKit) {
	housing(k)
	projector(k, -68, -2, 21.4)
	projector(k, -9, -2.5, 22.8)
	// Faceted high-beam reflectors and their LED carriers.
	for (let i = 0; i < 3; i++) {
		const z = 27 + i * 16
		k.at([24 - sweep(z), -3 + i, z], [0, 0, 0], () => {
			k.box('steel', [5, 0, 0], [13, 33, 16], 2)
			k.box('chrome', [13, 0, 0], [4, 28, 13], 1.8)
			k.box('projector', [15, 0, 0], [1.8, 16, 10])
			k.box('ivory', [16.5, 0, 0], [2.3, 7, 6], 1)
		})
	}
	indicator(k)
	const brow: [number, number][] = [
		[-98, -21],
		[-124, -15],
		[-137, 5],
		[-115, 16],
		[-64, 22],
		[-9, 24],
		[41, 24],
		[86, 21],
		[119, 18],
		[136, 15],
	]
	guide(k, brow, 'chrome', 3.8, -2)
	guide(k, brow, 'ivory', 2.5, 0.9)
	guide(
		k,
		[
			[-89, -23],
			[-39, -25],
			[13, -25],
			[57, -20],
			[86, -14],
		],
		'alloy',
		1.7,
	)
	lensLayer(k, 'clear', 41, face + cover * 0.55 - 41, 0.959, 1.3)
}

export function taillamp(k: ElectricalKit) {
	housing(k)
	lensLayer(k, 'ruby', 23, 8, 0.905, 1.2)
	const upper: [number, number][] = [
		[-116, -16],
		[-134, -3],
		[-127, 12],
		[-87, 19],
		[0, 23],
		[69, 22],
		[130, 15],
	]
	const lower: [number, number][] = [
		[-115, -18],
		[-74, -23],
		[-13, -23],
		[43, -21],
		[84, -14],
	]
	for (const edge of [upper, lower]) {
		guide(k, edge, 'oxide', 5.2, -4)
		guide(k, edge, 'red', 3.8, 0)
	}
	for (let i = 0; i < 10; i++) {
		const z = -73 + i * 15
		k.at([38 - sweep(z), -1, z], [0.18, 0, 0], () => {
			k.box('oxide', [-4, 0, 0], [9, 26, 13.5], 1.9)
			for (const y of [-6, 6]) {
				k.box('red', [1, y, 0], [3.1, 9, 11], 1.3)
				k.box('ruby', [3, y, 0], [1.5, 5.4, 6.8], 0.6)
			}
		})
	}
	for (let i = 0; i < 4; i++) {
		const z = -114 + i * 8.5
		k.box('chrome', [35 - sweep(z), 0, z], [10, 20, 8])
		k.box('pale', [41 - sweep(z), 0, z], [4, 17, 5.5], 1.6)
	}
	indicator(k)
	lensLayer(k, 'rose', 41, face + cover * 0.26 - 41, 0.959, 1.3)
}
