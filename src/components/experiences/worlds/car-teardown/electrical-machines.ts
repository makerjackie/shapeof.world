import type { ElectricalKit } from './ElectricalMeshes'
import { header } from './electrical-modules'
import { VEHICLE_SPEC as S } from './vehicle-spec'
import { ALTERNATOR_IN_ENGINE, ELECTRICAL_INSTALL as I, PINION_TOOTH as tooth } from './electrical-install'

const M = S.engine.geometry
const TAU = 2 * Math.PI

function radial(k: ElectricalKit, count: number, build: (i: number) => void, phase = 0) {
	for (let i = 0; i < count; i++) k.at([0, 0, 0], [(i * TAU) / count + phase, 0, 0], () => build(i))
}

/** Cut-through ventilation windows between the end-frame ribs expose the
 * copper end turns. The stator, rear regulator and bearing housing stay fixed. */
export function alternator(k: ElectricalKit) {
	const r = M.alternatorRadius * 1000,
		end = M.alternatorLength * 500
	k.cyl('graphite', [-3, 0, 0], 'x', r - 14, 64, 40)
	k.cyl('steel', [0, 0, 0], 'x', r - 1, 25, 48)
	for (let x = -10; x <= 10; x += 4) k.cyl('graphite', [x, 0, 0], 'x', r - 0.6, 1.3, 48)
	radial(k, 18, () => {
		for (const side of [-1, 1]) {
			const x = side * 12
			for (let i = 0; i < 3; i++) {
				const b = x + side * (9 + i * 3)
				k.wire(
					i === 1 ? 'brass' : 'copper',
					[
						[x, 41 + i, -5.5],
						[b - side * 4, 41 + i, -5.3],
						[b, 40 + i, 0],
						[b - side * 4, 41 + i, 5.3],
						[x, 41 + i, 5.5],
					],
					1.35,
					9,
					6,
				)
			}
		}
	})
	for (const s of [-1, 1]) {
		k.sleeve('cast', [s * 13, 0, 0], 'x', r, 43.5, 4, 48)
		k.sleeve('alloy', [s * 37.5, 0, 0], 'x', r, 44, 6, 48)
		radial(
			k,
			12,
			() => {
				k.box('cast', [s * 24.7, 47, 0], [24, 5.7, 6.5], 1.6)
			},
			(s * Math.PI) / 24,
		)
	}
	k.sleeve('cast', [42.5, 0, 0], 'x', 18, 7.2, 13, 36)
	k.sleeve('steel', [48.7, 0, 0], 'x', 14.7, 7.4, 2, 36)
	k.sleeve('zinc', [48.7, 0, 0], 'x', 7.5, 6.82, 4, 28)
	k.ring('alloy', [49.8, 0, 0], 'x', 11, 0.9)
	radial(
		k,
		12,
		(i) => {
			k.at([41.5, 31.2, 0], [0.15, 0, -0.21], () => k.box('alloy', [0, 0, 0], [6.4, 30.8, i % 3 === 0 ? 9 : 5.8], 1.5))
			if (i % 3 === 0) {
				k.cyl('cast', [40.2, 43.5, 0], 'x', 6.3, 8, 16)
				k.cyl('steel', [45, 43.5, 0], 'x', 4.6, 3.6, 6)
				k.cyl('graphite', [47, 43.5, 0], 'x', 2, 0.7, 6)
			}
		},
		Math.PI / 24,
	)
	// Pivot and tensioning eyes, with continuous through holes.
	for (const a of [0.57, 3.69])
		k.at([0, 0, 0], [a, 0, 0], () => {
			k.box('cast', [22, 51, 0], [30, 12.4, 18], 2.7)
			k.sleeve('alloy', [22, 63, 0], 'x', 11.7, 5.7, 34)
			k.sleeve('steel', [22, 63, 0], 'x', 5.75, 4.5, 35)
		})
	k.cyl('rubber', [-42.5, 0, 0], 'x', 43, 13, 36)
	k.cyl('case', [-end + 2, 0, 0], 'x', 39, 4, 36)
	radial(k, 18, () => k.box('slate', [-44, 42.4, 0], [10, 3, 3.7]))
	k.cyl('oxide', [-54, 20, 13], 'x', 9, 10)
	k.cyl('brass', [-62, 20, 13], 'x', 3.7, 13, 14)
	k.cyl('zinc', [-61, 20, 13], 'x', 6.8, 5, 6)
	k.at([-49, -12, -6], [0, -Math.PI / 2, 0], () => header(k, 23, 13, 15, 3, 1))
}

/** Same 78/38 pitch radii and five relief pockets as the CAD accessory.
 * The internal fan and the grooved pulley form one rotating group. */
export function alternatorPulley(k: ElectricalKit) {
	const radius = ALTERNATOR_IN_ENGINE.radius * 1000
	k.cyl('steel', [-9.5, 0, 0], 'x', 6.8, 39, 24)
	k.cyl('graphite', [-27.5, 0, 0], 'x', 33, 1.8, 32)
	radial(k, 11, () => k.at([-25, 26, 0], [0.3, 0, 0], () => k.box('steel', [0, 0, 0], [4, 15, 1.8])))
	k.cyl('graphite', [-1, 0, 0], 'x', radius - 2, 10.5, 48)
	const grooves: [number, number][] = [
		[radius - 4, -7],
		[radius, -7],
	]
	for (let i = 0; i < 5; i++) {
		const x = -7 + 2.8 * i
		grooves.push([radius - 1.8, x + 1.4], [radius, x + 2.8])
	}
	grooves.push([radius - 4, 7], [radius - 4, -7])
	k.lathe('steel', [0, 0, 0], 'x', grooves, 48)
	k.ring('alloy', [7.05, 0, 0], 'x', radius - 2, 0.72, 40)
	k.cyl('steel', [5, 0, 0], 'x', 12, 5)
	k.cyl('zinc', [8, 0, 0], 'x', 8, 5, 6)
	k.cyl('graphite', [10.4, 0, 0], 'x', 4.5, 1.7, 12)
	radial(k, 5, () => {
		k.cyl('rubber', [4.35, 22, 0], 'x', 5.7, 0.8)
		k.ring('steel', [4.75, 22, 0], 'x', 5.8, 0.7, 16)
	})
	k.box('orange', [4.6, -29, 0], [1, 6.4, 3])
}

export function starter(k: ElectricalKit) {
	const r = M.starterRadius * 1000,
		half = M.starterLength * 500
	k.cyl('graphite', [-9, 0, 0], 'x', r, 73, 40)
	k.cyl('cast', [-half + 4, 0, 0], 'x', r - 1, 10, 36)
	k.cyl('steel', [-half - 2, 0, 0], 'x', 19, 5, 30)
	k.cyl('alloy', [-half - 5, 0, 0], 'x', 11, 3, 24)
	for (const x of [-44, 23]) k.cyl('steel', [x, 0, 0], 'x', r + 1, 4.7, 36)
	k.cyl('cast', [34, 0, 0], 'x', r + 1, 19.5, 36, r - 6)
	k.cyl('alloy', [45.5, 0, 0], 'x', 35.5, 7, 40)
	k.cyl('steel', [49, 0, 0], 'x', 24, 4.5, 32)
	for (const s of [-1, 1]) {
		k.cyl('zinc', [-8, 0, s * 32.7], 'x', 2, 82, 10)
		k.cyl('steel', [-49, 0, s * 32.7], 'x', 4, 6, 6)
		k.box('cast', [44.5, 0, s * 34.5], [10, 14.5, 12], 2)
		k.sleeve('alloy', [44.5, 0, s * 45], 'x', 10, 4.3, 12)
	}
	// A stationary pinion in the dismantling view. No starter actuation is inferred.
	const width = M.flywheelThickness * 1000
	const x = (I.pinionX - I.starter[0]) * 1000
	k.cyl('steel', [x, 0, 0], 'x', 10, width + 9)
	k.cyl('graphite', [x, 0, 0], 'x', 18, width - 5, 36)
	radial(k, tooth.count, () => k.box('steel', [x, tooth.center * 1000, 0], [width - 6, tooth.height * 1000, tooth.width * 1000], 1.1))
	k.cyl('zinc', [x + width / 2, 0, 0], 'x', 13, 2.7)
	k.cyl('alloy', [x + width / 2 + 3, 0, 0], 'x', 8.5, 4, 16)
	k.box('cast', [27, 29, 0], [27, 23, 25], 4)
	k.box('case', [-13, 29, 0], [14, 12, 24], 2)
	k.cyl('zinc', [6, 46, 0], 'x', 17.4, 58, 28)
	k.cyl('cast', [34, 46, 0], 'x', 18.6, 9, 28)
	k.cyl('rubber', [-28, 46, 0], 'x', 16.4, 14, 28)
	for (const s of [-1, 1]) {
		const z = s * 8
		k.cyl(s > 0 ? 'oxide' : 'case', [-36, 46, z], 'x', 6.7, 6, 16)
		k.cyl('copper', [-43, 46, z], 'x', 3.4, 14, 12)
		k.cyl('brass', [-42, 46, z], 'x', 5.7, 5, 6)
	}
	k.wire(
		'copper',
		[
			[-45, 46, -8],
			[-54, 46, -8],
			[-60, 34, -10],
			[-56, 23, -11],
			[-49, 22, -11],
		],
		3.6,
	)
	k.cyl('rubber', [-53, 22, -11], 'x', 5.6, 7, 14)
}

export function ignitionCoil(k: ElectricalKit) {
	const h = M.coilHeight * 1000
	const y = I.coilBank[1] * 1000 - h / 2
	const lower = I.bootEndY * 1000 - y
	const socketZ = I.coils[0].socket[2] * 1000
	k.box('case', [0, h / 2, 0], [36, h, 39], 4.5)
	k.box('rubber', [0, h - 3, 0], [36.8, 5, 39.8], 2)
	k.box('slate', [0, h, 0], [32, 3, 34], 1.4)
	k.box('rubber', [0, h + 1.7, 0], [20, 1, 24], 0.45)
	k.at([0, h / 2, socketZ + 16], [0, Math.PI, 0], () => header(k, 21, 12, 16, 4, 1))
	k.box('case', [-19, 6, 0], [9, 9, 15], 1.8)
	k.sleeve('case', [-28, 6, 0], 'y', 8.5, 4.8, 10)
	k.sleeve('zinc', [-28, 6, 0], 'y', 4.9, 3.2, 11)
	k.cyl('rubber', [0, -4.5, 0], 'y', 9.1, 11, 28)
	k.cyl('steel', [0, 1.5, 0], 'y', 12.6, 2, 28)
	k.cyl('graphite', [0, -12.5, 0], 'y', 8, 30, 24, 9)
	k.cyl('zinc', [0, -25.5, 0], 'y', 8.8, 4, 24)
	// Match the installed well: the long insulator passes through the
	// 9.6 mm bore radius and surrounds the spark-plug contact at its end.
	k.cyl('rubber', [0, lower + 73.5, 0], 'y', 8.2, 11, 24)
	k.cyl('case', [0, lower + 65.5, 0], 'y', 6.8, 5, 24, 8.2)
	k.cyl('graphite', [0, lower + 41.5, 0], 'y', 6.8, 43, 24)
	k.sleeve('rubber', [0, lower + 10, 0], 'y', 7.8, 5.5, 20)
	k.cyl('brass', [0, lower + 12, 0], 'y', 3.2, 16, 16)
	k.sleeve('brass', [0, lower + 2.5, 0], 'y', 4, 3.25, 5, 16)
	k.ring('zinc', [0, lower + 3, 0], 'y', 7.6, 0.9, 18)
	for (const dy of [7, 11, 15, 70, 74]) k.ring('case', [0, lower + dy, 0], 'y', 7.9, 0.85, 18)
}
