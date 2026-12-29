import { retain } from './resource-lifetime'
import { memo, useLayoutEffect, useMemo } from 'react'
import * as T from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { mergeOwned } from './repeated-geometry'

export type Point = [number, number, number]
const finish = {
	plaster: { color: '#d9d3c9', metalness: 0, roughness: 0.92 },
	rubber: { color: '#1d1c1b', metalness: 0.05, roughness: 0.6 },
	boot: { color: '#393734', metalness: 0.21, roughness: 0.54 },
	cover: { color: '#423f3c', metalness: 0.58, roughness: 0.4 },
	steel: { color: '#787470', metalness: 0.78, roughness: 0.39 },
	cast: { color: '#97938f', metalness: 0.68, roughness: 0.46 },
	alloy: { color: '#c9c8c6', metalness: 0.84, roughness: 0.28 },
	bronze: { color: '#b17c48', metalness: 0.71, roughness: 0.33 },
	heat: { color: '#a29888', metalness: 0.81, roughness: 0.39 },
	amber: { color: '#d8932c', metalness: 0.15, roughness: 0.43 },
	porcelain: { color: '#bcc0b2', metalness: 0.03, roughness: 0.48 },
	coolant: { color: '#605d59', metalness: 0.12, roughness: 0.35 },
}
type Finish = keyof typeof finish
type Axis = 'x' | 'y' | 'z'
const unitY = new T.Vector3(0, 1, 0)
const unitZ = new T.Vector3(0, 0, 1)
const direction = { x: new T.Vector3(1, 0, 0), y: unitY, z: unitZ }
const turn = (from: T.Vector3, to: T.Vector3) => new T.Quaternion().setFromUnitVectors(from, to)

/** Bake fittings that share both a rigid parent and a finish. This keeps a
 * rail with many fasteners and crimp rings down to a few draw calls. */
export class Fittings {
	private groups = new Map<Finish, T.BufferGeometry[]>()
	add(material: Finish, geometry: T.BufferGeometry) {
		// Extrusions and radiused boxes have unshared vertices. Keep the other
		// indexed parts compact without dropping their face normals.
		if (!geometry.index) geometry.setIndex(Array.from({ length: geometry.attributes.position.count }, (_, i) => i))
		const pieces = this.groups.get(material) ?? []
		pieces.push(geometry)
		this.groups.set(material, pieces)
	}
	box(m: Finish, center: Point, span: Point, radius = 0) {
		const g = radius ? new RoundedBoxGeometry(...span, 1, radius) : new T.BoxGeometry(...span)
		this.add(m, g.translate(...center))
	}
	cap(m: Finish, center: Point, axis: Axis, radius: number, length: number, sides = 18) {
		const g = new T.CylinderGeometry(radius, radius, length, sides)
		this.add(m, g.applyQuaternion(turn(unitY, direction[axis])).translate(...center))
	}
	ring(m: Finish, center: Point, axis: Axis, radius: number, thickness: number, segments = 24) {
		const g = new T.TorusGeometry(radius, thickness, 6, segments)
		this.add(m, g.applyQuaternion(turn(unitZ, direction[axis])).translate(...center))
	}
	span(m: Finish, a: Point, b: Point, radius: number, sides = 14) {
		const start = new T.Vector3(...a),
			end = new T.Vector3(...b)
		const center = start.clone().lerp(end, 0.5)
		const g = new T.CylinderGeometry(radius, radius, start.distanceTo(end), sides)
		this.add(m, g.applyQuaternion(turn(unitY, end.sub(start).normalize())).translate(center.x, center.y, center.z))
	}
	hose(m: Finish, path: Point[], radius: number, ribs = 0, segments = 24) {
		const line = new T.CatmullRomCurve3(path.map((p) => new T.Vector3(...p)))
		const sides = radius > 0.015 ? 18 : 9
		this.add(m, new T.TubeGeometry(line, segments, radius, sides, false))
		if (!ribs) return
		const thickness = Math.min(radius * 0.14, line.getLength() / (ribs * 3.7))
		for (let i = 0; i < ribs; i++) {
			const t = 0.08 + (0.84 * (i + 0.5)) / ribs
			const p = line.getPointAt(t)
			const g = new T.TorusGeometry(radius, thickness, 5, sides)
			this.add(m, g.applyQuaternion(turn(unitZ, line.getTangentAt(t))).translate(p.x, p.y, p.z))
		}
	}
	bake() {
		return Array.from(this.groups, ([material, pieces]) => ({ material, geometry: mergeOwned(pieces) }))
	}
}

export const FixtureMeshes = memo(function FixtureMeshes({ make }: { make: (parts: Fittings) => void }) {
	const batches = useMemo(() => {
		const pieces = new Fittings()
		make(pieces)
		return pieces.bake()
	}, [make])
	useLayoutEffect(() => retain(batches, (items) => items.forEach((b) => b.geometry.dispose())), [batches])
	return (
		<>
			{batches.map(({ material, geometry }) => (
				<mesh key={material} name={material} geometry={geometry}>
					<meshStandardMaterial {...finish[material]} />
				</mesh>
			))}
		</>
	)
})
