import { retain } from './resource-lifetime'
import { memo, useLayoutEffect, useMemo } from 'react'
import * as T from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { mergeOwned } from './repeated-geometry'

const finishes = {
	polymer: { metalness: 0.07, roughness: 0.5 },
	metal: { metalness: 0.74, roughness: 0.34 },
	optics: { metalness: 0.61, roughness: 0.16 },
	glass: { metalness: 0.15, roughness: 0.1, transparent: true, opacity: 0.23, depthWrite: false },
}
const pigments = {
	void: ['polymer', '#090e12'],
	rubber: ['polymer', '#1a2126'],
	case: ['polymer', '#313c44'],
	slate: ['polymer', '#51606e'],
	loom: ['polymer', '#667782'],
	pale: ['polymer', '#b5c1c9'],
	ivory: ['polymer', '#e3e0c6'],
	red: ['polymer', '#d63224'],
	oxide: ['polymer', '#8e291e'],
	orange: ['polymer', '#ea8427'],
	yellow: ['polymer', '#ffc944'],
	green: ['polymer', '#38a87d'],
	teal: ['polymer', '#1a7180'],
	blue: ['polymer', '#237abc'],
	cast: ['metal', '#8b989f'],
	alloy: ['metal', '#b7c4ca'],
	steel: ['metal', '#61727c'],
	graphite: ['metal', '#3d4851'],
	zinc: ['metal', '#bba681'],
	copper: ['metal', '#d37638'],
	brass: ['metal', '#dfa55b'],
	chrome: ['optics', '#d6e0e2'],
	projector: ['optics', '#6285a6'],
	ruby: ['optics', '#ae1017'],
	clear: ['glass', '#9ec5dc'],
	rose: ['glass', '#fb2426'],
} as const

type Finish = keyof typeof finishes
export type Pigment = keyof typeof pigments
export type XYZ = [number, number, number]
type Axis = 'x' | 'y' | 'z'
const directions = { x: new T.Vector3(1, 0, 0), y: new T.Vector3(0, 1, 0), z: new T.Vector3(0, 0, 1) }
const turn = (from: Axis, to: Axis) => new T.Quaternion().setFromUnitVectors(directions[from], directions[to])

/** Local shop dimensions in mm. A rigid unit keeps one draw per finish,
 * independent of its clip, pin, winding or fuse count. Never batch through
 * a movable shaft, a teardown boundary or a separately identifiable part. */
export class ElectricalKit {
	private batches = new Map<Finish, T.BufferGeometry[]>()
	private placement = new T.Matrix4()

	at(position: XYZ, rotation: XYZ, build: () => void) {
		const prev = this.placement
		this.placement = prev.clone().multiply(new T.Matrix4().makeRotationFromEuler(new T.Euler(...rotation)).setPosition(...position))
		build()
		this.placement = prev
	}
	add(pigment: Pigment, g: T.BufferGeometry) {
		const [finish, hex] = pigments[pigment]
		const color = new T.Color(hex)
		const n = g.attributes.position.count
		const colors = new Float32Array(n * 3)
		for (let i = 0; i < n; i++) color.toArray(colors, 3 * i)
		g.deleteAttribute('uv')
		g.setAttribute('color', new T.BufferAttribute(colors, 3))
		if (!g.index) g.setIndex(Array.from({ length: n }, (_, i) => i))
		g.applyMatrix4(this.placement)
		const pieces = this.batches.get(finish) ?? []
		pieces.push(g)
		this.batches.set(finish, pieces)
	}
	box(m: Pigment, p: XYZ, size: XYZ, bevel = 0) {
		const g = bevel ? new RoundedBoxGeometry(...size, 1, bevel) : new T.BoxGeometry(...size)
		this.add(m, g.translate(...p))
	}
	cyl(m: Pigment, p: XYZ, axis: Axis, radius: number, length: number, n = 20, tip = radius) {
		const g = new T.CylinderGeometry(tip, radius, length, n)
		this.add(m, g.applyQuaternion(turn('y', axis)).translate(...p))
	}
	ring(m: Pigment, p: XYZ, axis: Axis, radius: number, wire: number, n = 26) {
		const g = new T.TorusGeometry(radius, wire, 6, n)
		this.add(m, g.applyQuaternion(turn('z', axis)).translate(...p))
	}
	lathe(m: Pigment, p: XYZ, axis: Axis, profile: [number, number][], n = 32) {
		const g = new T.LatheGeometry(
			profile.map(([r, h]) => new T.Vector2(r, h)),
			n,
		)
		this.add(m, g.applyQuaternion(turn('y', axis)).translate(...p))
	}
	sleeve(m: Pigment, p: XYZ, axis: Axis, outer: number, inner: number, length: number, n = 24) {
		const d = length / 2
		this.lathe(
			m,
			p,
			axis,
			[
				[outer, -d],
				[outer, d],
				[inner, d],
				[inner, -d],
				[outer, -d],
			],
			n,
		)
	}
	wire(m: Pigment, path: XYZ[], radius: number, segments = 16, sides = 7) {
		const curve = new T.CatmullRomCurve3(path.map((p) => new T.Vector3(...p)))
		this.add(m, new T.TubeGeometry(curve, segments, radius, sides))
	}
	bake() {
		return Array.from(this.batches, ([finish, pieces]) => ({
			finish,
			geometry: mergeOwned(pieces).scale(0.001, 0.001, 0.001),
		}))
	}
}

export type MakePart = (kit: ElectricalKit) => void

export function useElectricalMeshes(make: MakePart) {
	const batches = useMemo(() => {
		const kit = new ElectricalKit()
		make(kit)
		return kit.bake()
	}, [make])
	useLayoutEffect(() => retain(batches, (items) => items.forEach((b) => b.geometry.dispose())), [batches])
	return batches
}

export const BakedPart = memo(function BakedPart({ batches }: { batches: ReturnType<typeof useElectricalMeshes> }) {
	return (
		<>
			{batches.map(({ finish, geometry }) => (
				<mesh key={finish} geometry={geometry}>
					<meshStandardMaterial vertexColors {...finishes[finish]} />
				</mesh>
			))}
		</>
	)
})

export const ElectricalMeshes = memo(function ElectricalMeshes({ make }: { make: MakePart }) {
	const batches = useElectricalMeshes(make)
	return <BakedPart batches={batches} />
})
