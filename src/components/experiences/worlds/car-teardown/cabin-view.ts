import { Vector3 } from 'three'
import type { Lens } from './camera-plan'

type Subject = {
	/** A real node to measure at the current assembly height. */
	node?: string
	/** Requested field of view in metres around the measured anchor. */
	span: [number, number]
	direction: [number, number, number]
	cut?: 'seats' | 'controls' | 'footwell'
}

const subjects: Partial<Record<string, Subject>> = {
	'body-cabin': { node: 'InteriorMid', span: [3.2, 1.82], direction: [.55, 1.08, 1], cut: 'seats' },
	'body-seats': { node: 'InteriorSeatsColor1', span: [3.08, 2.12], direction: [.42, 1.62, 1.02], cut: 'seats' },
	'body-steering-wheel': { node: 'InteriorSteeringWheel02', span: [.79, .51], direction: [-1, .38, .51], cut: 'controls' },
	'body-dashboard': { node: 'InteriorSteeringDash', span: [1.88, 1.04], direction: [-1, .42, .28], cut: 'controls' },
	'body-pedals': { node: 'InteriorPedalBrake', span: [.57, .5], direction: [-1, .34, .39], cut: 'footwell' },
	'body-doors': { span: [2.01, 1.33], direction: [.42, .22, 1] },
	'body-mirrors': { span: [.6, .44], direction: [-.63, .47, 1] },
	'body-glazing': { node: 'BodyWindshield', span: [2.36, 1.45], direction: [1.03, .82, .57] },
}

export const bodySubject = (id: string | null | undefined) => id ? subjects[id] : undefined

/** Only remove whole attached meshes for the selected cabin card. Nothing
 * is translated to a fictitious position and a selected piece stays pickable. */
export function visibleInSection(selected: string | null | undefined, id: string | undefined, name: string, kind: string) {
	const cut = bodySubject(selected)?.cut
	if (!cut || id === selected) return true
	if (kind !== 'interior') return false
	// The mats are three separate patches of rubber. Keep the original
	// continuous floor beneath them and the mounting trim above the pedals.
	if (name === 'InteriorFloor' || name === 'InteriorFloormats') return true
	if (cut === 'footwell') return name === 'InteriorSteeringBase'
	if (cut === 'controls') return id === 'body-steering-wheel' || id === 'body-dashboard' || id === 'body-pedals'
	return !['InteriorCage', 'InteriorPillar'].includes(name)
}

/** The ordinary focus limits are fractions of the whole car. The real
 * steering wheel is only 34 cm wide and the pedals are smaller still. */
export function inspectionLens(id: string, world: Vector3, lens: Lens, aspect: number, room?: number): Lens | undefined {
	const item = bodySubject(id)
	if (!item) return
	const distance = Math.max(item.span[0] / (aspect * (room ? .89 : .6)), item.span[1] / (room ?? .56)) / .64984
	const offset = new Vector3(...item.direction).setLength(distance)
	if (!item.node && world.z < 0) offset.z *= -1
	return { ...lens, offset, target: world.clone() }
}
