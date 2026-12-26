import * as T from 'three'
import type { ElectricalKit, Pigment, XYZ } from './ElectricalMeshes'
import { AUXILIARY_TEARDOWN_GEOMETRY as A, CHASSIS_GEOMETRY as G, VEHICLE_SPEC as S } from './vehicle-spec'

import { ELECTRICAL_INSTALL as I } from './electrical-install'

const E = A.electrical
const toMM = (n: number) => n * 1000
const front = toMM(G.harnessFrontX),
	rear = toMM(G.harnessRearX)
const Y = toMM(G.harnessY),
	Z = toMM(G.harnessZ)
const halfPi = Math.PI / 2
const trunkR = toMM(G.wireRadius)
const branchR = toMM(G.branchRadius)
const sides = [-1, 1] as const

/** Cable approaches from -Z. The nose is at the module socket plane.
 * Strain relief, weather seal and secondary latch travel with the harness. */
function plug(k: ElectricalKit, at: XYZ, yaw: number, w: number, h: number, depth: number) {
	k.at(at, [0, yaw, 0], () => {
		const r = Math.min(w * 0.31, h * 0.47)
		k.box('teal', [0, 0, -1.4], [w - 1, h - 1, 3.2])
		k.box('case', [0, 0, -depth * 0.56], [w, h, depth * 0.9], 1.7)
		k.box('slate', [0, 0, -depth * 0.26], [w + 1, h + 1.2, 3])
		k.box('rubber', [0, 0, -depth], [w * 0.86, h * 0.93, 5.8])
		for (const s of sides) {
			k.box('slate', [s * w * 0.23, h * 0.5, -depth * 0.55], [w * 0.09, 4, depth * 0.65])
		}
		k.box('orange', [0, h * 0.5 + 2.2, -depth * 0.61], [w * 0.52, 2.6, depth * 0.32])
		k.cyl('rubber', [0, 0, -depth - 5], 'z', r, 11, 12, r * 1.18)
		for (const d of [5, 9]) k.cyl('slate', [0, 0, -depth - d], 'z', r + 0.55, 1.4, 12)
		k.box('void', [0, 0, 0.4], [w * 0.84, h * 0.72, 0.6])
		const pins = Math.max(3, Math.round(w / 7))
		for (let i = 0; i < pins; i++) {
			const x = ((i + 0.5) / pins - 0.5) * w * 0.83
			for (const s of sides) {
				k.box('zinc', [x, s * h * 0.16, 0.85], [2.4, 1.8, 0.4])
				k.box('void', [x, s * h * 0.16, 1.1], [1.4, 0.8, 0.3])
			}
		}
	})
}

/** Sleeved bundles with contrasting insulated tracers. Ties use the actual
 * curve tangent so they seat correctly even on the kick-up past the cowl. */
function trunk(k: ElectricalKit, path: XYZ[], radius: number, count: number) {
	const line = new T.CatmullRomCurve3(path.map((p) => new T.Vector3(...p)))
	const segments = Math.max(34, path.length * 8)
	k.add('loom', new T.TubeGeometry(line, segments, radius * 0.79, 10))
	const tracers: Pigment[] = ['orange', 'rubber', 'pale']
	const offset = new T.Vector3()
	for (let i = 0; i < tracers.length; i++) {
		const points: XYZ[] = []
		for (let j = 0; j <= segments; j++) {
			const t = j / segments,
				a = (i - 1) * 0.64
			const p = line.getPointAt(t),
				v = line.getTangentAt(t)
			offset.set(-v.z * Math.sin(a), Math.cos(a), v.x * Math.sin(a))
			p.addScaledVector(offset, radius * 0.82)
			points.push([p.x, p.y, p.z])
		}
		k.wire(tracers[i], points, radius * 0.19, segments, 6)
	}
	for (let i = 0; i <= count; i++) {
		const t = i / count
		const p = line.getPointAt(t)
		const q = new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), line.getTangentAt(t))
		const width = toMM(G.harnessClipWidth) * (i % 3 === 0 ? 1.7 : 0.8)
		const collar = new T.CylinderGeometry(radius * 1.09, radius * 1.09, width, 12)
		k.add('rubber', collar.applyQuaternion(q).translate(p.x, p.y, p.z))
		if (i % 3 === 0) {
			const strap = new T.CylinderGeometry(radius * 1.14, radius * 1.14, width * 0.48, 12)
			k.add('cast', strap.applyQuaternion(q).translate(p.x, p.y, p.z))
			k.box('slate', [p.x, p.y - radius, p.z], [16, 10, 13])
		}
	}
}

function lightBranch(k: ElectricalKit, s: number, dir: number) {
	const x = (dir === 1 ? toMM(E.lampFrontX) : toMM(E.lampRearX)) - dir * 44
	const y = toMM(E.lampY) + 6,
		z = s * (toMM(E.lampZ) + 106)
	const fromX = dir === 1 ? front : rear
	k.wire(
		'slate',
		[
			[fromX, Y, s * Z],
			[fromX + dir * 65, Y + 16, s * (Z + 25)],
			[x - dir * 80, y - 9, z - s * 15],
			[x - dir * 51, y, z],
			[x - dir * 28, y, z],
		],
		branchR * 1.23,
		20,
	)
	plug(k, [x, y, z], dir * halfPi, 25, 14, 23)
}

function sensor(k: ElectricalKit, station: XYZ, s: number, wire: Pigment) {
	const [x, y, z] = station
	const px = x - toMM(G.ecuSize[0]),
		py = Y * 0.9,
		pz = z * 0.3
	const [w, h, d] = G.connectorSize.map(toMM)
	k.wire(
		wire,
		[station, [x - 35, y + 4, z - s * 62], [px + 19, y + 10, z * 0.58], [px, py, pz + s * 76], [px, py, pz + s * d]],
		branchR * 1.3,
		21,
	)
	plug(k, [px, py, pz], s === 1 ? Math.PI : 0, w, h, d)
}

function engineLeads(k: ElectricalKit) {
	const [bx, by, bz] = S.electrical.batteryPosition.map(toMM)
	for (const s of sides) {
		const x = bx + s * 85,
			y = by + toMM(G.batterySize[1]) / 2 + 11
		k.wire(
			s > 0 ? 'red' : 'rubber',
			[
				[x, y, bz + 81],
				[x, y, bz + 99],
				[x + s * 18, y + 1, 675],
				[x + s * 44, 585, 692],
			],
			6.4,
			14,
			10,
		)
		k.cyl(s > 0 ? 'oxide' : 'case', [x, y, bz + 88], 'z', 7.6, 15, 12)
	}
	const [fx, fy, fz] = G.fusePosition.map(toMM)
	k.wire(
		'oxide',
		[
			[fx, 572, -663],
			[fx, fy - 12, -644],
			[fx - 16, fy - 16, fz - 55],
		],
		8.6,
	)
	k.cyl('rubber', [fx - 16, fy - 16, fz - 62], 'z', 11.4, 13)
	const [ex, ey, ez] = G.ecuPosition.map(toMM)
	for (const s of sides) {
		const x = ex + s * 38,
			y = ey - 1.5,
			z = ez + 75
		k.wire(
			'slate',
			[
				[ex, 536, Z],
				[x + s * 14, 550, 659],
				[x + s * 14, 640, 690],
				[x, y, z + 69],
				[x, y, z + 38],
			],
			10.2,
			22,
			9,
		)
		plug(k, [x, y, z], Math.PI, 68, 25, 37)
	}
	const junction = toMM(S.transmission.clutchX)
	const [first] = I.coils[0].center.map(toMM)
	const coilY = toMM(I.coilLoomY),
		coilZ = toMM(I.coilLoomZ)
	k.wire(
		'case',
		[
			[junction, Y, -Z],
			[junction + 12, 620, -404],
			[junction + 50, coilY - 8, -129],
			[junction + 120, coilY, coilZ],
			[first, coilY, coilZ],
		],
		6.3,
		36,
		10,
	)
	for (const coil of I.coils) {
		const [x, y, z] = coil.socket.map(toMM)
		k.cyl('rubber', [x, coilY, coilZ], 'x', 8.1, 14, 14)
		k.wire(
			'slate',
			[
				[x, coilY, coilZ],
				[x, y, z - 33],
				[x, y, z - 24],
			],
			4.6,
			8,
		)
		plug(k, [x, y, z], 0, 21, 12, 20)
	}
	const [ax, ay, az] = I.alternatorLug.map(toMM)
	k.wire(
		'oxide',
		[
			[junction, Y, -Z],
			[junction + 142, 533, -367],
			[ax - 146, ay + 14, az - 49],
			[ax - 72, ay, az],
			[ax, ay, az],
		],
		5.3,
		21,
	)
	k.cyl('red', [ax - 4, ay, az], 'x', 8.6, 14, 14)
	const [sx, sy, sz] = I.starterLug.map(toMM)
	k.wire(
		'oxide',
		[
			[junction, Y, Z],
			[junction - 26, 485, 350],
			[sx - 75, sy, sz + 19],
			[sx - 47, sy, sz],
			[sx, sy, sz],
		],
		6.5,
		25,
	)
	k.cyl('red', [sx - 9, sy, sz], 'x', 8, 17, 14)
}

export function harness(k: ElectricalKit) {
	for (const s of sides) {
		const engineBay: XYZ[] =
			s === 1
				? [
						[1926, 580, 673],
						[1879, 585, 692],
						[1621, 585, 692],
						[1460, 580, 613],
					]
				: [
						[1736, 577, -610],
						[1641, 572, -663],
						[1550, 572, -663],
						[1450, 572, -663],
					]
		const tank: XYZ = [toMM(S.engine.fuelTankPosition[0]), 496, s * Z]
		const mid: XYZ = [0, Y * 0.8, s * Z]
		trunk(
			k,
			[
				[front, Y, s * Z],
				...engineBay,
				[toMM(S.transmission.clutchX), Y, s * Z],
				[front * 0.6, Y, s * Z],
				[toMM(G.ecuPosition[0]), 536, s * Z],
				mid,
				tank,
				[rear * 0.65, Y * 0.9, s * Z],
				[rear, Y, s * Z],
			],
			trunkR,
			28,
		)
		sensor(k, mid, s, 'loom')
		sensor(k, tank, s, 'slate')
		for (const dir of sides) lightBranch(k, s, dir)
	}
	trunk(
		k,
		[
			[front * 0.6, Y, -Z],
			[front * 0.58, Y, 0],
			[front * 0.6, Y, Z],
		],
		trunkR,
		9,
	)
	engineLeads(k)
}
