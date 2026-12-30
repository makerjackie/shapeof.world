import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import type { Part } from './assets'
import { insectMaterials, Kind } from './cuticle'
import { eyeBristles } from './eye'
import { EXPOSURE_HZ, makeWake, stroke, trailingEdge } from './wake'
import { bristles, generator } from './hairs'
import type { Light } from './light'
import { DOWNSTROKE_MS, ease, jump, mix, prepare, PUSH_MS, RAD, START_MS, wingPhase, type Direction } from './model'

const vec = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z)
const centre = vec(0.31, -0.21, 0)
const height = 1.293
const neck = vec(-0.567, -0.0305, 0)
export const eye = vec(-0.755, -0.04, 0.385)
export const headCentre = vec(-0.74, -0.044, 0)
const axisX = vec(1),
	axisY = vec(0, 1),
	axisZ = vec(0, 0, 1)
export type Pose = {
	direction: Direction
	ready: number // extent of the preparatory weight shift
	ms: number // biological milliseconds from lift-off
	idle: number // seconds of the small grooming movement
	returnTo?: T.Vector3 // approach for the next try, outside the measured jump
	landing?: number
	hover?: { phase: number; amount: number; hz: number; yaw: number; roll: number; detached: number }
	groom?: { reach: number; phase: number }
}

function tint(g: T.BufferGeometry, kind: number, fn?: (p: T.Vector3) => number) {
	const info = g.getAttribute('detail'),
		pos = g.getAttribute('position'),
		p = vec()
	for (let i = 0; i < info.count; i++) {
		info.setY(i, kind)
		if (fn) info.setZ(i, fn(p.fromBufferAttribute(pos, i)))
	}
	return g
}

function surfacePart({ name, geometry: g }: Part) {
	if (name.includes('black') || name.includes('bristle')) return tint(g, Kind.hair)
	if (name === 'head_red') return tint(g, Kind.eye)
	if (name === 'head_ocelli') return tint(g, Kind.ocelli)
	if (name === 'head') return tint(g, Kind.head)
	if (name === 'antenna') return tint(g, Kind.antenna)
	if (name === 'thorax') return tint(g, Kind.trunk)
	if (name === 'haltere') return tint(g, Kind.haltere)
	if (name.includes('lower')) return tint(g, Kind.belly)
	if (name.startsWith('abdomen')) {
		const segment = Number(name.split('_')[1] ?? 1)
		// Offset the stripe with the slope of this particular plate.
		const along = (p: T.Vector3) => p.x - p.y * (0.14 + 0.044 * segment)
		const pos = g.getAttribute('position'),
			p = vec()
		let low = Infinity,
			high = -Infinity
		for (let i = 0; i < pos.count; i++) {
			const x = along(p.fromBufferAttribute(pos, i))
			low = Math.min(x, low)
			high = Math.max(x, high)
		}
		return tint(g, Kind.abdomen, (p) => (along(p) - low) / (high - low) + 0.05 * Math.cos(8 * p.z))
	}
	return tint(g, Kind.mouth)
}

function bind(mesh: T.Object3D, q: T.Quaternion, origin: T.Vector3, destination: T.Vector3) {
	mesh.quaternion.copy(q)
	mesh.position.copy(origin).applyQuaternion(q).negate().add(destination)
}

function join(list: T.BufferGeometry[]) {
	const batch = mergeGeometries(list)
	list.forEach((g) => g.dispose())
	return batch
}

function mirror(source: T.BufferGeometry) {
	const g = source.clone().scale(1, 1, -1),
		index = g.index!.array
	for (let i = 0; i < index.length; i += 3) [index[i], index[i + 2]] = [index[i + 2], index[i]]
	return g
}

function wing(parts: Part[], materials: ReturnType<typeof insectMaterials>) {
	const root = new T.Group()
	const hinge = parts[0].at,
		tip = vec()
	for (const { geometry: g, name } of parts) {
		const skin = name.endsWith('membrane')
		const p = g.getAttribute('position')
		if (skin) {
			// The source wing has two skins almost coincident. Keep only its upper surface.
			const ix = g.index!,
				top: number[] = [],
				a = vec(),
				b = vec(),
				c = vec()
			for (let i = 0; i < ix.count; i += 3) {
				a.fromBufferAttribute(p, ix.getX(i))
				b.fromBufferAttribute(p, ix.getX(i + 1)).sub(a)
				c.fromBufferAttribute(p, ix.getX(i + 2)).sub(a)
				if (b.cross(c).y > 0) top.push(ix.getX(i), ix.getX(i + 1), ix.getX(i + 2))
			}
			g.setIndex(top)
		}
		for (let i = 0; i < p.count; i++) {
			const span = p.getZ(i) - hinge.z,
				chord = p.getX(i) - hinge.x
			const camber = 0.055 * Math.sin(chord * 3.4) * Math.sin(span * 1.23)
			p.setY(i, p.getY(i) + camber + 0.008 * Math.sin(17 * chord + span * 3) * Math.sin(span * 1.2))
		}
		if (skin) {
			const a = vec()
			for (let i = 0; i < p.count; i++) {
				a.fromBufferAttribute(p, i).sub(hinge)
				if (a.lengthSq() > tip.lengthSq()) tip.copy(a)
			}
		}
		g.computeVertexNormals()
		const piece = new T.Mesh(tint(g, Kind.vein), skin ? materials.membrane : materials.shell)
		piece.position.copy(hinge).negate()
		if (skin) piece.renderOrder = 2
		root.add(piece)
	}
	const pair = [root, root.clone()]
	const wings = new T.Group()
	for (let i = 0; i < 2; i++) {
		const mount = new T.Group()
		mount.scale.z = i === 0 ? 1 : -1
		pair[i].position.copy(hinge)
		mount.add(pair[i])
		wings.add(mount)
	}
	const membrane = parts.find((part) => part.name.endsWith('membrane'))!.geometry
	const wake = makeWake(hinge, tip, trailingEdge(membrane.getAttribute('position'), hinge))
	root.parent!.add(wake.mesh)
	return {
		wings,
		wake,
		set(ms: number, idle: number, landing: number, attitude: T.Quaternion, hover?: Pose['hover']) {
			// Short-mode take-off. Partial lift, tuck against the abdomen, deploy in air.
			// The blend from the folded position to a wingbeat is illustrative.
			const lift = ease(START_MS, DOWNSTROKE_MS, ms) * (1 - ease(DOWNSTROKE_MS, -0.14, ms))
			const phase = hover?.phase ?? wingPhase(ms)
			const deploy = Math.max(hover?.amount ?? 0, ease(0.05, 2.75, ms) * (1 - landing))
			wake.update(phase, hover?.amount ?? 0, hover?.hz ?? 0, attitude)
			pair.forEach((side, i) => {
				const resting = 0.066 + i * 0.072 + idle * 0.026 + lift * 0.136
				const spread = 1.399 - idle * 0.029 - lift * 0.109
				side.visible = (hover?.hz ?? 0) < EXPOSURE_HZ
				const q = stroke(phase, deploy, resting, spread, 0.305 - i * 0.206)
				side.quaternion.copy(q)
			})
		},
	}
}

function segmentMesh(part: Part, next: T.Vector3, index: number, material: T.Material, random: () => number) {
	const { geometry: g, at } = part
	const direction = next.clone().sub(at),
		length = direction.length()
	direction.normalize()
	tint(g, index >= 3 ? Kind.foot : Kind.leg, (p) => {
		const r = p.sub(at).dot(direction) / length
		return Math.min(1, (index === 7 ? 0.64 : 0.07 * index) + 0.48 * ease(0.69, 1, r) + 0.3 * ease(0.15, 0, r))
	})
	const hair = index === 0 || index === 7 ? null : bristles(g, index === 1 ? 'femur' : index === 2 ? 'tibia' : 'foot', random)
	return { mesh: new T.Mesh(hair ? join([g, hair]) : g, material), direction, length, at }
}
type Link = ReturnType<typeof segmentMesh>

/** Two-bone solve. Both segment lengths come from the original joint anchors. */
function knee(hip: T.Vector3, ankle: T.Vector3, pole: T.Vector3, femur: number, tibia: number) {
	const axis = ankle.clone().sub(hip),
		d = Math.max(0.001, axis.length())
	axis.normalize()
	const along = Math.min(femur, (d * d + femur * femur - tibia * tibia) / (2 * d))
	const across = Math.sqrt(Math.max(0, femur * femur - along * along))
	pole.addScaledVector(axis, -pole.dot(axis)).normalize()
	return hip.clone().addScaledVector(axis, along).addScaledVector(pole, across)
}

function leg(parts: Part[], index: number, material: T.Material, random: () => number) {
	const root = new T.Group()
	const partsForLeg = parts.filter((p) => p.name.endsWith('_T' + (index + 1)))
	const tip = [vec(-0.939, -1.309, 0.9), vec(-0.264, -1.31, 1.725), vec(1.902, -1.311, 1.105)][index]
	const links = partsForLeg.map((p, i) => segmentMesh(p, partsForLeg[i + 1]?.at ?? tip, i, material, random))
	links.forEach((l) => root.add(l.mesh))
	const mirrored = root.clone()
	mirrored.scale.z = -1
	const mounts = [root, mirrored]
	const restX = [-1.37, 0.24, 1.935][index],
		restZ = [0.75, 1.37, 1.01][index]
	const lastFoot = [vec(), vec()],
		nearKnee = vec()
	const pole = [vec(-1, 0.98, 0.44), vec(-0.18, 1, 0.93), vec(0.87, 1, 0.46)][index]
	const footAngle = [-0.9, -0.085, 0.89][index]
	const direction = vec(footAngle, 0, Math.sqrt(1 - footAngle * footAngle))
	const padAngles = [0, 0, 0, 0.85, 0.54, 0.3, 0.19, 0.115]
	function set(side: number, origin: T.Vector3, inv: T.Quaternion, pose: Pose, contact: (x: number, z: number) => number) {
		const sign = side === 0 ? 1 : -1,
			{ direction: dir, ready, ms } = pose
		const letGo = index === 1 ? 0 : index === 0 ? -1.95 : -1.37
		const air = Math.max(pose.hover?.amount ?? 0, ease(letGo, letGo + 3.27, ms) * (1 - (pose.landing ?? 0)))
		const shift = prepare(dir, ready)
		const adjust = index === 1 ? ease(side ? 0.27 : 0, side ? 1 : 0.78, ready) : 0
		const x =
			restX +
			(index === 1 ? prepare(dir, adjust).feetX : shift.bodyX * 0.33) +
			sign * (index === 0 ? 0.088 : index === 1 ? 0.11 : 0.115)
		const z = restZ * sign
		const stepping = index === 1 ? Math.sin(Math.PI * adjust) * Math.abs(dir.x) * 0.113 : 0
		const world = lastFoot[side].set(x, contact(x, z) + 0.009 + stepping, z)
		const toe = world.clone().sub(origin).applyQuaternion(inv)
		toe.z *= sign
		const tuck = Math.max(pose.hover?.amount ?? 0, ease(0.14, 3.1, ms))
		const inAir = vec(
			restX + (index === 1 ? 0.24 : 0.19),
			-height - (index === 1 ? 0.39 : 0.19) + tuck * (index === 1 ? 0.89 : 0.66),
			restZ * (0.84 - 0.14 * tuck),
		)
		toe.lerp(inAir, air)
		const rub = index === 0 && pose.groom ? pose.groom.reach : 0
		const strokeY = Math.sin(pose.groom?.phase ?? 0) * sign
		if (rub) toe.lerp(vec(-1.19 + 0.043 * strokeY, -0.63 + 0.118 * strokeY, 0.022), rub)
		const pads = direction
			.clone()
			.lerp(vec(-0.64, 0, -0.768), rub)
			.normalize()
		const joints = [links[0].at, links[1].at.clone(), vec(), vec(), vec(), vec(), vec(), vec(), toe]
		for (let k = 7; k >= 3; k--) {
			const angle = mix(padAngles[k] + air * 0.25, 0.26 - 0.25 * strokeY, rub)
			joints[k].copy(joints[k + 1]).addScaledVector(pads, -links[k].length * Math.cos(angle))
			joints[k].y += links[k].length * Math.sin(angle)
		}
		const extend = index === 1 ? ease(-PUSH_MS, 0.4, ms) * (1 - (pose.landing ?? 0)) : 0
		const down = vec(0.025, -1, 0.12).multiplyScalar(links[0].length).add(joints[0])
		joints[1].lerp(down, extend).sub(joints[0]).setLength(links[0].length).add(joints[0])
		// A released foot trails only as far as its femur and tibia can reach.
		const offset = joints[3].clone().sub(joints[1])
		const excess = offset.length() - links[1].length - links[2].length
		if (excess > 0) {
			offset.setLength(excess)
			for (let i = 3; i <= 8; i++) joints[i].sub(offset)
		}
		joints[2] = knee(joints[1], joints[3], pole.clone(), links[1].length, links[2].length)
		if (side === 0) nearKnee.copy(joints[2])
		for (let i = 0; i < links.length; i++) placeLink(mounts[side].children[i], links[i], joints[i], joints[i + 1])
		if (air > 0 || excess > 0 || rub > 0)
			world
				.copy(toe)
				.multiply(vec(1, 1, sign))
				.applyQuaternion(inv.clone().invert())
				.add(origin)
		return world
	}
	return { mounts, set, nearKnee }
}

function placeLink(mesh: T.Object3D, link: Link, from: T.Vector3, to: T.Vector3) {
	const q = new T.Quaternion().setFromUnitVectors(link.direction, to.clone().sub(from).normalize())
	bind(mesh, q, link.at, from)
}

export function buildFly(parts: Part[], light: Light) {
	const random = generator(2061),
		root = new T.Group(),
		materials = insectMaterials(light)
	const body: T.BufferGeometry[] = [],
		face: T.BufferGeometry[] = []
	for (const part of parts) {
		const name = part.name
		if (name.includes('_T') || name.startsWith('wing') || name === 'haltere') continue
		if (name.startsWith('antenna')) {
			// Keep the arista clear of the eye in the opening three-quarter view.
			const p = part.at
			part.geometry.translate(-p.x, -p.y, -p.z).rotateY(-0.49).rotateX(-0.15).translate(p.x, p.y, p.z)
		}
		const g = surfacePart(part)
		const batch = /^(thorax|abdomen)/.test(name) ? body : face
		batch.push(g)
		if (/^(antenna|labrum)/.test(name)) batch.push(mirror(g))
		if (name === 'head_red') face.push(eyeBristles(g, generator(936)))
		if (name === 'thorax') body.push(bristles(g, 'thorax', random))
		if (/^abdomen_[2-7]$/.test(name)) body.push(bristles(g, 'abdomen', random))
	}
	const head = new T.Mesh(join(face), materials.shell),
		trunk = new T.Mesh(join(body), materials.shell)
	const club = parts.find((p) => p.name === 'haltere')!
	const stalk = surfacePart(club).translate(-club.at.x, -club.at.y, -club.at.z)
	const halteres = [new T.Mesh(stalk, materials.shell), new T.Mesh(stalk, materials.shell)]
	halteres[1].scale.z = -1
	trunk.add(...halteres)
	const pair = wing(
		parts.filter((p) => p.name.startsWith('wing')),
		materials,
	)
	const legs = [0, 1, 2].map((i) => leg(parts, i, materials.shell, random))
	root.add(trunk, head, pair.wings, ...legs.flatMap((l) => l.mounts))

	function update(pose: Pose, contact: (x: number, z: number) => number) {
		const { direction, ready, ms } = pose
		const j = jump(ms),
			shift = prepare(direction, ready),
			landing = pose.landing ?? 0
		const twitch = pose.idle
		// The published average normalises the sign of roll and yaw. Mirror
		// these angles for the opposite escape, keeping the measured magnitude.
		const side = direction.x >= 0 ? 1 : -1
		root.rotation.set(
			(j.roll * side - 0.06 * direction.z * ready) * (1 - landing),
			j.yaw * side * (1 - landing),
			0.025 - j.pitch * (1 - landing),
			'YZX',
		)
		root.position.set(
			shift.bodyX + direction.x * j.travel,
			height + j.rise - 0.038 * ready,
			shift.bodyZ + direction.z * j.travel,
		)
		// The measured trace ends 10 ms into flight. Carry its tangent just
		// past the frame, then cut off rendering until the illustrative return.
		if (ms > 10 && !pose.returnTo) {
			const dt = ms - 10
			root.position.addScaledVector(vec(direction.x * 0.325, 0.27, direction.z * 0.325), dt)
		}
		root.position.add(centre).sub(centre.clone().applyQuaternion(root.quaternion))
		if (pose.returnTo) root.position.copy(pose.returnTo).addScaledVector(axisY, height)
		light.uBody.value.copy(root.position)
		const hover = pose.hover
		if (hover) {
			const u = hover.amount
			root.position.y += u * 2.35
			root.rotation.set(hover.roll * u, hover.yaw * u, mix(0.025, -0.57, u), 'YZX')
		}
		halteres.forEach((clubMesh, i) => {
			const sign = i === 0 ? 1 : -1,
				remove = i === 0 ? (hover?.detached ?? 0) : 0
			clubMesh.visible = remove < 0.995
			clubMesh.position.copy(club.at)
			clubMesh.position.z *= sign
			clubMesh.position.addScaledVector(vec(0.25, 0.45, 0.71), remove)
			const beat = hover && hover.hz < EXPOSURE_HZ ? -Math.cos(hover.phase * Math.PI * 2) * 0.8 * hover.amount : 0
			clubMesh.rotation.z = beat
		})
		const q = new T.Quaternion().setFromEuler(new T.Euler(0, 4 * RAD * twitch, 7 * RAD * twitch))
		bind(head, q, neck, neck)
		const inv = root.quaternion.clone().invert()
		legs.forEach((l, i) => {
			for (let s = 0; s < 2; s++) light.uTips.value[i * 2 + s].copy(l.set(s, root.position, inv, pose, contact))
		})
		pair.set(ms, twitch, landing, root.quaternion, pose.hover)
		root.updateMatrixWorld(true)
	}
	return { root, head, update, halteres, wake: pair.wake, joint: () => legs[1].nearKnee.clone() }
}
export type Fly = ReturnType<typeof buildFly>
