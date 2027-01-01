import * as T from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { mergeOwned, radialGeometry } from '../repeated-geometry'
import { NUT_PITCH } from './layout'

const pi = Math.PI
export const pitch = .055
export const angle = (i: number) => .25 + pi / 5 + 2 * pi * i / 5

function circle(r: number, x = 0, y = 0) {
	const path = new T.Path()
	path.absarc(x, y, r, 0, 2 * pi, true)
	return path
}

export function flange() {
	const centre = new T.Shape()
	centre.absarc(0, 0, .083, 0, pi * 2, false)
	centre.holes.push(circle(.023))
	for (let i = 0; i < 5; i++) centre.holes.push(circle(.0117, pitch * Math.cos(angle(i)), pitch * Math.sin(angle(i))))
	const base = new T.ExtrudeGeometry(centre, {
		depth: .074, bevelSegments: 2, bevelSize: .0016, bevelThickness: .002, curveSegments: 12,
	}).translate(0, 0, -.01)
	const boss = new T.LatheGeometry([
		new T.Vector2(.023, .064), new T.Vector2(.023, .067), new T.Vector2(.025, .069),
		new T.Vector2(.032, .069), new T.Vector2(.036, .066), new T.Vector2(.037, .063),
	], 32).rotateX(pi / 2)
	return mergeOwned([base, boss.toNonIndexed()])
}

/** A turned seat under a six-sided, open-ended socket. The centre bore is
 * visible all the way through when the nut comes off the threaded stud. */
export function nut() {
	const shape = new T.Shape()
	for (let i = 0; i < 6; i++) {
		const x = Math.cos(pi * i / 3) * .0112, y = Math.sin(pi * i / 3) * .0112
		if (i) shape.lineTo(x, y)
		else shape.moveTo(x, y)
	}
	shape.closePath()
	shape.holes.push(circle(.0069))
	const hex = new T.ExtrudeGeometry(shape, {
		depth: .015, bevelSize: .00065, bevelSegments: 2, bevelThickness: .0011, curveSegments: 6,
	}).translate(0, 0, -.005)
	const foot = new T.LatheGeometry([
		new T.Vector2(.0065, -.01), new T.Vector2(.009, -.01), new T.Vector2(.0128, -.007),
		new T.Vector2(.0129, -.0058), new T.Vector2(.0117, -.0048), new T.Vector2(.00655, -.0048),
	], 20).rotateX(pi / 2)
	return mergeOwned([hex, foot.toNonIndexed()])
}

export function studs() {
	// Continue the five short stubs on the stationary brake hat to the
	// far side of the wheel flange. They stay behind with the rotor.
	const stud = new T.CylinderGeometry(.0059, .0061, .071, 12).rotateX(pi / 2).translate(0, 0, .052)
	const groove = new T.TorusGeometry(.00585, .00048, 4, 12)
	const shaft = mergeOwned([stud, ...Array.from({ length: 9 }, (_, i) => groove.clone().translate(0, 0, .071 + i * .00186))])
	return radialGeometry(shaft, 5, pitch).rotateZ(angle(0))
}

const byX = [0, 1, 2, 3, 4].sort((a,b) => Math.cos(angle(a)) - Math.cos(angle(b)))
const euler = new T.Euler(), matrix = new T.Matrix4(), rotation = new T.Quaternion(), p = new T.Vector3(), scale = new T.Vector3()
// The five little sockets stay at their machined size throughout. The
// stagger is in contact time, not size. Only the photograph straightens them.
const looseX = [-.098, -.054, .004, .059, .093]
const looseZ = [.022, -.037, -.014, .043, -.025]
export const taps = [.02, .147, .26, .09, .211]

export function positionNuts(row: T.InstancedMesh, amount: number, turn = 0, tidy = 0, fall = 1) {
	const corner = row.name.includes('R-five') ? -1 : 1
	const back = row.name.includes('nutsR') ? -1 : 1
	for (let i = 0; i < 5; i++) {
		const j = byX.indexOf(i)
		const t = T.MathUtils.smoothstep(amount, ((i * 3) % 5) * .069, .72 + ((i * 3) % 5) * .07)
		const rolling = T.MathUtils.smoothstep(fall, .36 + taps[i], .72 + taps[i])
		const roll = (1 - rolling) * pi * corner
		const x = T.MathUtils.lerp(looseX[j] - .032 * (1 - rolling) * back, NUT_PITCH * (j - 2), tidy)
		const y = (1 - tidy) * (looseZ[j] * corner * back + .006 * Math.sin(i * 4 + corner + back))
		const height = Math.max(0, .037 * (1 - T.MathUtils.smoothstep(fall, .29, .36 + taps[i])))
		p.set(T.MathUtils.lerp(pitch * Math.cos(angle(i)), x, t),
			T.MathUtils.lerp(pitch * Math.sin(angle(i)), y, t),
			.018 * Math.sin(pi * t) + t * (height + .008 * Math.abs(Math.sin(roll))))
		const twist = t * (pi * 4 + (1 - tidy) * (.87*j - 1.9) - tidy * angle(i))
		rotation.setFromEuler(euler.set(0, roll, angle(i) + twist + turn, 'ZXY'))
		row.setMatrixAt(i, matrix.compose(p, rotation, scale.setScalar(1)))
	}
	row.instanceMatrix.needsUpdate = true
	row.boundingSphere = null
	row.boundingBox = null
}

export function brakeHat() {
	const shape = new T.Shape()
	shape.absarc(0,0,.081,0,pi*2,false)
	shape.holes.push(circle(.036))
	for (let i = 0; i < 5; i++) shape.holes.push(circle(.0082,pitch*Math.cos(angle(i)),pitch*Math.sin(angle(i))))
	const plate = new T.ExtrudeGeometry(shape,{ depth:.008, curveSegments:8, bevelSize:.0009, bevelSegments:1, bevelThickness:.001 })
	const flange = new T.LatheGeometry([ [.081,-.013],[.083,-.016],[.083,-.05],[.078,-.052],[.076,-.049],[.076,-.019] ]
		.map(([x,y]) => new T.Vector2(x,y)),36).rotateX(pi/2)
	return mergeOwned([plate.translate(0,0,-.022),flange.toNonIndexed()])
}

/** A folded edge follows the actual clipped paint seam, right around the
 * cheeks. Dark returns and the mounting tongues are visible from behind. */
export function moulding(paint: T.BufferGeometry, end: number) {
	const p = paint.attributes.position, ix = paint.index!.array
	const strips: number[] = []
	const a = new T.Vector3(), b = new T.Vector3()
	function onLine(v: T.Vector3) {
		const z = Math.abs(v.z)
		const h = end > 0 ? .551 : .682 - .036 * T.MathUtils.smoothstep(z, .34, .67) - .019 * T.MathUtils.smoothstep(z, .71, .93)
		return Math.abs(v.y - h) < .00032
	}
	function fold(v: T.Vector3, d: number, y: number): T.Vector3Tuple {
		const k = T.MathUtils.smoothstep(Math.abs(v.z), .65, .86)
		return [v.x - d * end * (1 - k), v.y - y, v.z - d * k * Math.sign(v.z)]
	}
	for (let i = 0; i < ix.length; i += 3) for (let j = 0; j < 3; j++) {
		a.fromBufferAttribute(p, ix[i + j])
		if (!onLine(a)) continue
		b.fromBufferAttribute(p, ix[i + (j + 1) % 3])
		if (!onLine(b)) continue
		let u = a.toArray(), v = b.toArray()
		for (const [d, h] of [[.003, .001], [.007, .004], [.032, .004], [.034, .009]]) {
			const x = fold(a, d, h), y = fold(b, d, h)
			strips.push(...u, ...v, ...x, ...x, ...v, ...y)
			u = x
			v = y
		}
	}
	const result = new T.BufferGeometry()
	result.setAttribute('position', new T.Float32BufferAttribute(strips, 3))
	result.computeVertexNormals()
	return result
}

export function box(x: number, y: number, z: number, r: number) {
	return new RoundedBoxGeometry(x, y, z, 1, r)
}

/** Four recessed lift pads. Their telescopic stems meet the underbody
 * crossmembers before a wheel can leave, never the hubs themselves. */
export function liftPads() {
	const plates: T.BufferGeometry[] = [], stems: T.BufferGeometry[] = [], feet: T.BufferGeometry[] = []
	for (const x of [-.82, .82]) for (const z of [-.69, .69]) {
		plates.push(box(.186, .031, .158, .009).translate(x, .146, z))
		stems.push(new T.CylinderGeometry(.042, .042, .145, 16).translate(x, .073, z))
		feet.push(new T.CylinderGeometry(.085, .136, .086, 12).translate(x, .043, z))
	}
	return { plates: mergeOwned(plates), stems: mergeOwned(stems), feet: mergeOwned(feet) }
}
