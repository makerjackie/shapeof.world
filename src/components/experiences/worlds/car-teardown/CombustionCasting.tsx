import { useOwnedGroup, useOwnedResource } from './resource-lifetime'
import { useEffect, useMemo } from 'react'
import * as T from 'three'
import { mergeOwned } from './repeated-geometry'
import { CYLINDERS, cylinderX, ENGINE_CENTER_X } from './engine-geometry'
import { GAS_ROOF } from './combustion-model'
import { FixtureMeshes, type Fittings } from './CombustionFittings'
import { relievedLiner } from './combustion-shaft'
import { VEHICLE_SPEC } from './vehicle-spec'

const R = VEHICLE_SPEC.engine.bore / 2
const LINER = 0.04745
const DECK = 0.26
const BASE = 0.058
const TAU = Math.PI * 2
/** The cut block is a plaster model: pale, matt and quiet, so only the parts that work look like metal. */
const PLASTER = '#d9d3c9'
const bronze = { color: '#b98a58', metalness: 0.7, roughness: 0.34 }
const recess = { color: '#a79f94', metalness: 0.05, roughness: 0.82 }
const brushed = { color: '#c4c3bf', metalness: 0.78, roughness: 0.32 }

/** Fine tool marks on the section faces. Use derivative filtering so distant
 * views retain a quiet satin finish, instead of a moiré pattern. */
function machinedFinish(color: string, liner: boolean) {
	const material = new T.MeshStandardMaterial({ color, roughness: liner ? 0.3 : 0.74, metalness: liner ? 0.8 : 0.04 })
	material.onBeforeCompile = (shader) => {
		shader.vertexShader =
			'varying vec3 localMetal;\n' +
			shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nlocalMetal = position;')
		shader.fragmentShader =
			'varying vec3 localMetal;\n' +
			shader.fragmentShader.replace(
				'#include <roughnessmap_fragment>',
				`#include <roughnessmap_fragment>
			float u = (localMetal.x ${liner ? '* .45' : ''} + localMetal.y) * ${liner ? '8350.' : '5100.'};
			float v = (localMetal.x - localMetal.y * .53) * 7400.;
			float trace = cos(u) * (1.0-smoothstep(.65,3.,fwidth(u)));
			trace += .55*cos(v) * (1.0-smoothstep(.65,3.,fwidth(v)));
			roughnessFactor = clamp(roughnessFactor + .054*trace,.16,.9);
			diffuseColor.rgb *= 1. + ${liner ? '.052' : '.018'}*trace;
			${
				liner
					? `
			float film = smoothstep(.223,.260,localMetal.y);
			film += .34*(1.-smoothstep(.058,.078,localMetal.y));
			diffuseColor.rgb *= mix(vec3(1.),vec3(.67,.535,.39),film);
			roughnessFactor += .076*film;`
					: `
			float inset = smoothstep(.002,.023,-localMetal.z);
			diffuseColor.rgb *= 1.-.2*inset;
			roughnessFactor += .064*inset;`
			}`,
			)
	}
	material.customProgramCacheKey = () => (liner ? 'car-section-hone' : 'car-section-mill')
	return material
}

function slot(shape: T.Shape, x: number, y: number, width: number, height: number) {
	const hole = new T.Path(),
		r = width / 2,
		h = Math.max(0, (height - width) / 2)
	hole.absarc(x, y + h, r, 0, Math.PI, false)
	hole.absarc(x, y - h, r, Math.PI, TAU, false)
	hole.closePath()
	shape.holes.push(hole)
}

function pocket(shape: T.Shape, x: number, y: number, r: number) {
	const hole = new T.Path()
	hole.absarc(x, y, r, 0, TAU, true)
	shape.holes.push(hole)
}

function casting(shape: T.Shape, depth: number, front = 0, bevel = 0.00052) {
	const geometry = new T.ExtrudeGeometry(shape, {
		curveSegments: 12,
		depth: depth - 2 * bevel,
		steps: 1,
		bevelEnabled: true,
		bevelThickness: bevel,
		bevelSize: bevel,
		bevelSegments: 2,
	})
	return geometry.translate(0, 0, front - depth + bevel)
}

function linerGeometry() {
	const wall = new T.Shape()
	// Half annulus, including both sawn edges and a machined inner surface.
	wall.absarc(0, 0, LINER - 0.00015, 0, Math.PI, false)
	wall.absarc(0, 0, R + 0.00015, Math.PI, 0, true)
	wall.closePath()
	return new T.ExtrudeGeometry(wall, {
		depth: DECK - BASE - 0.0003,
		steps: 1,
		curveSegments: 48,
		bevelThickness: 0.00015,
		bevelSize: 0.00015,
		bevelSegments: 2,
		bevelEnabled: true,
	})
		.rotateX(-Math.PI / 2)
		.translate(0, BASE + 0.00015, 0)
}

// These display sections follow the actual CAD bore, liner, head, wrist-pin,
// crank and valve coordinates. Jacket channels and port bends are illustrative.
function blockProfile(cut: boolean) {
	const shell = new T.Shape()
	const x = LINER + 0.00055
	const radius = Math.hypot(x, 0.071)
	const start = Math.atan2(0.071, x)
	shell.moveTo(x, DECK - 0.0005)
	shell.lineTo(x, 0.071)
	shell.absarc(0, 0, radius, start, Math.PI - start, true)
	shell.lineTo(-x, DECK - 0.0005)
	shell.lineTo(-0.121, DECK - 0.0005)
	shell.lineTo(-0.121, 0.245)
	shell.lineTo(-0.103, 0.237)
	shell.lineTo(-0.092, 0.196)
	shell.lineTo(-0.092, 0.137)
	shell.lineTo(-0.112, 0.077)
	shell.lineTo(-0.112, -0.048)
	shell.quadraticCurveTo(-0.111, -0.109, -0.073, -0.112)
	shell.lineTo(0.073, -0.112)
	shell.quadraticCurveTo(0.111, -0.109, 0.112, -0.048)
	shell.lineTo(0.112, 0.077)
	shell.lineTo(0.092, 0.137)
	shell.lineTo(0.092, 0.196)
	shell.lineTo(0.103, 0.237)
	shell.lineTo(0.121, 0.245)
	shell.lineTo(0.121, DECK - 0.0005)
	shell.closePath()
	if (cut) {
		for (const side of [-1, 1]) {
			slot(shell, side * 0.0615, 0.166, 0.016, 0.162)
			slot(shell, side * 0.08, 0.169, 0.011, 0.116)
			slot(shell, side * 0.095, 0.05, 0.013, 0.076)
			slot(shell, side * 0.076, -0.076, 0.012, 0.035)
			for (const [u, y, r] of [
				[0.09, 0.244, 0.006],
				[0.076, 0.09, 0.005],
				[0.099, -0.033, 0.006],
				[0.053, -0.09, 0.004],
			])
				pocket(shell, u * side, y, r)
		}
		pocket(shell, 0, -0.097, 0.0045)
	}
	return shell
}

function headProfile() {
	const outer = new T.Shape()
	outer.moveTo(0.035, 0.269)
	outer.lineTo(0.0445, 0.262)
	outer.lineTo(0.115, 0.262)
	outer.lineTo(0.115, 0.283)
	outer.bezierCurveTo(0.079, 0.283, 0.042, 0.285, 0.035, 0.269)
	outer.closePath()
	for (const x of [0.06, 0.074, 0.088]) pocket(outer, x, 0.2715, 0.0034)
	const upper = new T.Shape()
	upper.moveTo(0.028, 0.299)
	upper.bezierCurveTo(0.048, 0.31, 0.075, 0.309, 0.115, 0.309)
	upper.lineTo(0.115, 0.346)
	upper.lineTo(0.106, 0.357)
	upper.lineTo(0.055, 0.357)
	upper.lineTo(0.047, 0.338)
	upper.lineTo(0.036, 0.329)
	upper.lineTo(0.036, 0.306)
	upper.lineTo(0.028, 0.306)
	upper.closePath()
	for (const x of [0.065, 0.082, 0.099]) slot(upper, x, 0.332, 0.011, 0.029)
	const socket = new T.Shape()
	socket.moveTo(0.0054, GAS_ROOF + 0.00055)
	socket.lineTo(0.0119, 0.2698)
	socket.quadraticCurveTo(0.015, 0.28, 0.0125, 0.286)
	socket.lineTo(0.0145, 0.299)
	socket.lineTo(0.0145, 0.305)
	socket.lineTo(0.009, 0.305)
	socket.lineTo(0.008, 0.298)
	socket.lineTo(0.008, 0.28)
	socket.lineTo(0.0054, 0.28)
	socket.closePath()
	return mergeOwned([casting(outer, 0.038), casting(upper, 0.038), casting(socket, 0.038)])
}

function mirror(source: T.BufferGeometry) {
	const reflected = source.clone().scale(-1, 1, 1)
	// Reflections reverse triangle winding. Reorder each unindexed triangle.
	for (const attribute of Object.values(reflected.attributes)) {
		const values = attribute.array,
			k = attribute.itemSize
		for (let i = 0; i < values.length; i += 3 * k)
			for (let j = 0; j < k; j++) {
				const a = values[i + j]
				values[i + j] = values[i + k + j]
				values[i + k + j] = a
			}
	}
	return mergeOwned([source, reflected])
}

// A concave half-port joins the valve throat to the manifold. Material
// shading follows the curved wall while the stream remains in front of it.
function halfPort() {
	const path = new T.CatmullRomCurve3([
		new T.Vector3(0.023, 0.271, -0.017),
		new T.Vector3(0.023, 0.279, -0.017),
		new T.Vector3(0.028, 0.289, -0.017),
		new T.Vector3(0.049, 0.2935, -0.017),
		new T.Vector3(0.08, 0.296, -0.017),
		new T.Vector3(0.115, 0.296, -0.017),
	])
	const geometry = new T.BufferGeometry()
	const vertices: number[] = [],
		indices: number[] = []
	const steps = 32,
		sides = 16
	for (let i = 0; i <= steps; i++) {
		const t = i / steps,
			point = path.getPoint(t),
			direction = path.getTangent(t)
		const r = 0.0103 + 0.00295 * T.MathUtils.smoothstep(t, 0.15, 0.68)
		for (let j = 0; j <= sides; j++) {
			const a = (Math.PI * j) / sides
			vertices.push(point.x - direction.y * r * Math.cos(a), point.y + direction.x * r * Math.cos(a), point.z - r * Math.sin(a))
			if (i && j) {
				const k = i * (sides + 1) + j
				indices.push(k, k - 1, k - sides - 1, k - 1, k - sides - 2, k - sides - 1)
			}
		}
	}
	geometry.setAttribute('position', new T.Float32BufferAttribute(vertices, 3))
	geometry.setIndex(indices)
	geometry.computeVertexNormals()
	return geometry
}

function valveSeat() {
	const bevel = [
		[0.0101, 0.2733],
		[0.0114, 0.2707],
		[0.0123, 0.2707],
		[0.011, 0.2737],
		[0.0101, 0.2733],
	]
	return new T.LatheGeometry(
		bevel.map(([r, y]) => new T.Vector2(r, y)),
		28,
		Math.PI / 2,
		Math.PI,
	)
}

function blockFasteners() {
	const parts: T.BufferGeometry[] = []
	for (const side of [-1, 1])
		for (const [x, y] of [
			[0.09, 0.244],
			[0.099, -0.033],
		]) {
			parts.push(new T.CylinderGeometry(0.0048, 0.0048, 0.005, 6).rotateX(Math.PI / 2).translate(x * side, y, 0.0008))
			parts.push(new T.TorusGeometry(0.0051, 0.00055, 6, 24).translate(x * side, y, -0.0008))
		}
	return mergeOwned(parts)
}

function SingleCasting({ finish }: { finish: T.Material }) {
	const parts = useMemo(
		() => ({
			block: casting(blockProfile(true), 0.042),
			back: casting(blockProfile(false), 0.005, -0.042),
			head: mirror(headProfile()),
			bolts: blockFasteners(),
			port: halfPort(),
			seat: valveSeat(),
		}),
		[],
	)
	useOwnedGroup(parts)
	return (
		<group>
			<group userData={{ teardownId: 'engine-block' }}>
				<mesh geometry={parts.block} material={finish} receiveShadow />
				<mesh geometry={parts.back}>
					<meshStandardMaterial {...recess} />
				</mesh>
				<mesh geometry={parts.bolts}>
					<meshStandardMaterial {...brushed} />
				</mesh>
				{[-1, 1].map((side) => (
					<mesh key={side} position={[side * 0.09, 0.244, 0.00345]} rotation-x={Math.PI / 2}>
						<cylinderGeometry args={[0.0026, 0.0026, 0.0004, 6]} />
						<meshStandardMaterial {...recess} />
					</mesh>
				))}
			</group>
			<group userData={{ teardownId: 'cylinder-head' }}>
				<mesh geometry={parts.head} material={finish} receiveShadow />
				<mesh position={[0, 0.312, -0.03]}>
					<boxGeometry args={[0.086, 0.021, 0.01]} />
					<meshStandardMaterial {...brushed} />
				</mesh>
				<mesh position={[0, 0.273, 0]}>
					<cylinderGeometry args={[0.0064, 0.0064, 0.013, 32, 1, true, Math.PI / 2, Math.PI]} />
					<meshStandardMaterial {...bronze} side={T.DoubleSide} />
				</mesh>
				<mesh position={[0, 0.333, 0]}>
					<cylinderGeometry args={[0.007, 0.0076, 0.045, 24]} />
					<meshStandardMaterial color="#2b2926" roughness={0.52} />
				</mesh>
				<mesh position={[0, 0.311, 0]}>
					<cylinderGeometry args={[0.0087, 0.0087, 0.0055, 24]} />
					<meshStandardMaterial {...bronze} />
				</mesh>
				<mesh position={[0, 0.3095, -0.044]}>
					<boxGeometry args={[0.229, 0.094, 0.009]} />
					<meshStandardMaterial {...recess} />
				</mesh>
				{[-1, 1].map((side) => (
					<group key={side}>
						<mesh position={[side * 0.023, 0.301, -0.017]}>
							<cylinderGeometry args={[0.0052, 0.0045, 0.02, 24]} />
							<meshStandardMaterial {...bronze} />
						</mesh>
						<mesh geometry={parts.seat} position={[side * 0.023, 0, -0.017]}>
							<meshStandardMaterial {...brushed} side={T.DoubleSide} />
						</mesh>
						<mesh scale-x={side} geometry={parts.port}>
							<meshStandardMaterial color={side > 0 ? '#95918d' : '#b48b72'} roughness={0.7} metalness={0.08} side={T.DoubleSide} />
						</mesh>
					</group>
				))}
			</group>
			<group userData={{ teardownId: 'head-gasket' }}>
				{[-1, 1].map((side) => (
					<mesh key={side} position={[side * 0.079, 0.26075, -0.02]}>
						<boxGeometry args={[0.069, 0.0015, 0.041]} />
						<meshStandardMaterial {...bronze} />
					</mesh>
				))}
			</group>
		</group>
	)
}

function bankCheeks() {
	const cheek = new T.Shape()
	cheek.moveTo(0.1925, 0.26)
	cheek.lineTo(0.227, 0.26)
	cheek.lineTo(0.227, 0.05)
	cheek.lineTo(0.218, 0.042)
	cheek.lineTo(0.198, 0.042)
	cheek.lineTo(0.1925, 0.058)
	cheek.closePath()
	slot(cheek, 0.2095, 0.146, 0.014, 0.141)
	for (const y of [0.06, 0.235]) pocket(cheek, 0.2095, y, 0.006)
	return mirror(casting(cheek, 0.071))
}

const camStations = [-0.205, -0.096, 0, 0.096, 0.205]
const bankCentres = CYLINDERS.map((c) => cylinderX(c) - ENGINE_CENTER_X)

// The gasket follows four open bores. A straight box across the bank
// would pass through the combustion volumes and the electrodes.
function bankGasket() {
	const sheet = new T.Shape()
	sheet.moveTo(-0.217, 0.051)
	sheet.lineTo(-0.217, 0)
	for (const x of [...bankCentres].sort((a, b) => a - b)) {
		sheet.lineTo(x - R, 0)
		sheet.absarc(x, 0, R, Math.PI, 0, true)
	}
	sheet.lineTo(0.217, 0)
	sheet.lineTo(0.217, 0.051)
	sheet.closePath()
	return new T.ExtrudeGeometry(sheet, { depth: 0.0015, bevelEnabled: false, curveSegments: 22 }).rotateX(-Math.PI / 2).translate(0, DECK, 0)
}

// Sections through the five bearing bridges show the support behind the
// moving lobes. The cam journals pass through actual holes in the bridge.
function bearingBridge() {
	const arch = new T.Shape()
	arch.moveTo(-0.049, 0.337)
	arch.lineTo(0.049, 0.337)
	arch.lineTo(0.049, 0.363)
	arch.lineTo(0.038, 0.363)
	arch.quadraticCurveTo(0.023, 0.383, 0.008, 0.363)
	arch.lineTo(-0.008, 0.363)
	arch.quadraticCurveTo(-0.023, 0.383, -0.038, 0.363)
	arch.lineTo(-0.049, 0.363)
	arch.closePath()
	for (const z of [-0.023, 0.023]) pocket(arch, z, 0.355, 0.0098)
	return casting(arch, 0.017, 0.0085, 0.0004)
}

function bankHead() {
	const column = new T.Shape()
	column.moveTo(-0.003, 0.262)
	column.lineTo(0.003, 0.262)
	column.lineTo(0.014, 0.27)
	column.lineTo(0.012, 0.297)
	column.lineTo(0.009, 0.304)
	column.lineTo(0.009, 0.337)
	column.lineTo(-0.009, 0.337)
	column.lineTo(-0.009, 0.304)
	column.lineTo(-0.012, 0.297)
	column.lineTo(-0.014, 0.27)
	column.closePath()
	slot(column, 0, 0.284, 0.009, 0.024)
	const base = casting(column, 0.082, 0.029)
	const bearing = bearingBridge().rotateY(Math.PI / 2)
	const parts = camStations.flatMap((x) => [base.clone().translate(x, 0, 0), bearing.clone().translate(x, 0, 0)])
	base.dispose()
	bearing.dispose()
	return mergeOwned(parts)
}

function bankFixtures(p: Fittings) {
	for (const x of camStations) {
		for (const side of [-1, 1]) {
			p.cap('steel', [x, 0.363, side * 0.043], 'y', 0.005, 0.005, 6)
			p.ring('steel', [x + 0.0087, 0.355, side * 0.023], 'x', 0.0108, 0.0014)
		}
		p.cap('steel', [x, 0.318, 0.03], 'z', 0.0052, 0.0035, 6)
		p.ring('alloy', [x, 0.318, 0.03], 'z', 0.006, 0.0006)
	}
	for (const x of bankCentres) {
		// The cable boot is centred between the two camshafts. Its lip
		// supports the plug while leaving the lower insulator visible.
		p.cap('boot', [x, 0.321, 0], 'y', 0.0076, 0.022)
		p.ring('bronze', [x, 0.311, 0], 'y', 0.0078, 0.0011)
		p.span('boot', [x, 0.33, 0], [x, 0.334, -0.056], 0.0048)
		p.cap('steel', [x, 0.282, 0], 'y', 0.0077, 0.006, 6)
		for (const dx of [-0.017, 0.017]) for (const side of [-1, 1]) p.cap('bronze', [x + dx, 0.296, side * 0.023], 'y', 0.0052, 0.011)
	}
	for (const side of [-1, 1])
		for (const y of [0.06, 0.235]) {
			p.cap('steel', [side * 0.2095, y, 0], 'z', 0.0055, 0.004, 6)
			p.ring('alloy', [side * 0.2095, y, 0], 'z', 0.0056, 0.0006)
		}
}

// Keep the front half of the five main-bearing saddles open so the
// travelling crankpins and counterweights remain visible.
function mainSaddles(p: Fittings) {
	const section = new T.Shape()
	section.moveTo(0, 0.02565)
	section.absarc(0, 0, 0.02565, Math.PI / 2, -Math.PI / 2, true)
	section.lineTo(0, -0.037)
	section.lineTo(0.038, -0.037)
	section.lineTo(0.054, -0.006)
	section.lineTo(0.079, 0.033)
	section.lineTo(0.079, 0.06)
	section.lineTo(0.063, 0.064)
	section.lineTo(0, 0.064)
	section.closePath()
	for (const x of [-0.192, -0.096, 0, 0.096, 0.192]) {
		p.add(
			'steel',
			casting(section, 0.014, 0.007, 0.00045)
				.rotateY(Math.PI / 2)
				.translate(x, 0, 0),
		)
		p.cap('alloy', [x, 0.045, 0.001], 'z', 0.0046, 0.003, 6)
		p.cap('steel', [x, 0.045, 0.003], 'z', 0.002, 0.001, 6)
		p.add(
			'bronze',
			new T.TorusGeometry(0.0264, 0.00075, 6, 30, Math.PI)
				.rotateZ(-Math.PI / 2)
				.rotateY(Math.PI / 2)
				.translate(x + 0.0071, 0, 0),
		)
	}
}

function BankCasting({ finish }: { finish: T.Material }) {
	const parts = useMemo(() => ({ cheeks: bankCheeks(), gasket: bankGasket(), head: bankHead() }), [])
	useOwnedGroup(parts)
	return (
		<group>
			<group userData={{ teardownId: 'engine-block' }}>
				<mesh geometry={parts.cheeks} material={finish} receiveShadow />
				<mesh position={[0, 0.151, -0.077]}>
					<boxGeometry args={[0.45, 0.218, 0.012]} />
					<meshStandardMaterial {...recess} />
				</mesh>
			</group>
			<group userData={{ teardownId: 'main-bearing-caps' }}>
				<FixtureMeshes make={mainSaddles} />
			</group>
			<mesh geometry={parts.gasket} userData={{ teardownId: 'head-gasket' }}>
				<meshStandardMaterial {...bronze} />
			</mesh>
			<group userData={{ teardownId: 'cylinder-head' }}>
				<mesh geometry={parts.head} material={finish} />
				<FixtureMeshes make={bankFixtures} />
				<mesh position={[0, 0.299, -0.061]}>
					<boxGeometry args={[0.446, 0.075, 0.018]} />
					<meshStandardMaterial {...recess} />
				</mesh>
				<mesh position={[0, 0.302, 0]}>
					<boxGeometry args={[0.447, 0.006, 0.031]} />
					<meshStandardMaterial {...brushed} />
				</mesh>
			</group>
		</group>
	)
}

export function CombustionCasting({ single }: { single: boolean }) {
	const finish = useMemo(() => machinedFinish(PLASTER, false), [])
	const hone = useMemo(() => machinedFinish('#c3c3c0', true), [])
	const liner = useMemo(() => {
		const source = linerGeometry()
		const result = relievedLiner(source, single)
		source.dispose()
		return result
	}, [single])
	const edge = useMemo(() => new T.TorusGeometry(0.046, 0.00067, 6, 60, Math.PI).rotateX(-Math.PI / 2).translate(0, DECK, 0), [])
	useOwnedResource(liner)
	useEffect(
		() => () => {
			finish.dispose()
			hone.dispose()
			edge.dispose()
		},
		[finish, hone, edge],
	)
	return (
		<group name={single ? 'transverse-section' : 'longitudinal-section'}>
			{single ? <SingleCasting finish={finish} /> : <BankCasting finish={finish} />}
			<group userData={{ teardownId: 'engine-block' }}>
				{(single ? [0] : bankCentres).map((x) => (
					<group key={x} position-x={x}>
						<mesh geometry={liner} material={hone} receiveShadow />
						<mesh geometry={edge}>
							<meshStandardMaterial {...bronze} />
						</mesh>
					</group>
				))}
			</group>
		</group>
	)
}
