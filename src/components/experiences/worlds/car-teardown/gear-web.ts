import * as T from 'three'
import { createInvoluteGearGeometry, gearDimensions, type GearParameters } from './gear-geometry'
import { mergeOwned } from './repeated-geometry'
import { TRANSMISSION_GEOMETRY as G } from './vehicle-spec'

type Blank = GearParameters & { shaft: 'input' | 'layshaft' | 'free' | 'idler' }
const tau = Math.PI * 2

/** The small pinions keep a full web. Larger wheels have a relieved blank
 * with a solid boss under the dog ring. The bore, teeth, face width and
 * normal pitch are unchanged. These are illustrative machining allowances. */
export function gearBlank(node: Blank) {
	const { rootRadius } = gearDimensions(node)
	const dogs = node.shaft === 'free' || node.shaft === 'input'
	const hub = dogs ? G.dogRadius + 0.0009 : G.gearBore + 0.0028
	const rim = rootRadius - Math.max(0.0031, rootRadius * 0.135)
	const space = rim - hub
	const lightened = space > 0.0071
	const count = !lightened ? 0 : node.teeth >= 32 ? 8 : 6
	const radius = lightened ? Math.min(space * 0.32, 0.00565) : 0
	const orbit = (rim + hub) / 2
	const depth = G.gearWidth * (lightened ? 0.49 : 0.71)
	return { hub, rim, count, radius, orbit, depth, recessed: space > 0.0034 }
}

/** Vertex luminance keeps the machining readable when the torque colour
 * changes. Use the same attribute on every mesh sharing this material. */
export function finishGear(geometry: T.BufferGeometry, face = 1, wall = face) {
	const n = geometry.getAttribute('normal')
	const values = new Uint8Array(n.count * 3)
	for (let i = 0; i < n.count; i++) {
		const k = wall + (face - wall) * Math.abs(n.getX(i))
		const value = Math.round(255 * k)
		values[i * 3] = values[i * 3 + 1] = values[i * 3 + 2] = value
	}
	geometry.setAttribute('color', new T.BufferAttribute(values, 3, true))
	return geometry
}

function turned(profile: [number, number][], segments: number) {
	const lathe = new T.LatheGeometry(
		profile.map(([r, x]) => new T.Vector2(r, x)),
		segments,
	)
	const geometry = lathe.rotateZ(-Math.PI / 2).toNonIndexed()
	lathe.dispose()
	return geometry
}

function relievedWeb(b: ReturnType<typeof gearBlank>, detail: number) {
	// Pockets are actual through holes. Keep them axial, separate from
	// the helical sweep so the bores do not twist with the flanks.
	const shape = new T.Shape()
	const circle = (path: T.Path, r: number, sign: number) => {
		const n = detail < 6 ? 36 : 64
		path.moveTo(r, 0)
		for (let i = 1; i < n; i++) path.lineTo(r * Math.cos((tau * i) / n), sign * r * Math.sin((tau * i) / n))
		path.closePath()
	}
	circle(shape, b.rim + 0.00019, 1)
	const bore = new T.Path()
	circle(bore, b.hub - 0.00018, -1)
	shape.holes.push(bore)
	for (let i = 0; i < b.count; i++) {
		const a = (tau * i) / b.count
		const oil = new T.Path()
		oil.absarc(Math.cos(a) * b.orbit, Math.sin(a) * b.orbit, b.radius, 0, tau, true)
		shape.holes.push(oil)
	}
	return new T.ExtrudeGeometry(shape, {
		depth: b.depth,
		steps: 1,
		curveSegments: detail < 6 ? 5 : 9,
		bevelEnabled: true,
		bevelSegments: 1,
		bevelThickness: 0.00032,
		bevelSize: 0.00028,
	})
		.translate(0, 0, -b.depth / 2)
		.rotateY(Math.PI / 2)
}

export function machinedGear(node: Blank, detail = 12) {
	const b = gearBlank(node)
	const blank = createInvoluteGearGeometry(node, G.gearWidth, b.recessed ? b.rim : G.gearBore, detail).rotateY(Math.PI / 2)
	const ring = finishGear(blank, 0.81, 1)
	if (!b.recessed) return ring
	const half = G.gearWidth / 2,
		edge = 0.0005
	const boss = turned(
		[
			[b.hub - edge, -half],
			[b.hub, -half + edge],
			[b.hub, half - edge],
			[b.hub - edge, half],
			[G.gearBore, half],
			[G.gearBore, -half],
			[b.hub - edge, -half],
		],
		detail < 6 ? 32 : 56,
	)
	const web = relievedWeb(b, detail)
	const merged = mergeOwned([ring, finishGear(boss, 0.98, 0.78), finishGear(web, 0.54, 0.28)])
	merged.computeBoundingBox()
	merged.computeBoundingSphere()
	return merged
}
