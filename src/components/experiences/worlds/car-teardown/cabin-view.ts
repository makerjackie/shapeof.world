import { Vector3 } from 'three'
import type { Lens } from './camera-plan'

type Subject = {
	/** A real node to measure at the current assembly height. */
	node?: string
	/** Requested field of view in metres around the measured anchor. */
	span: [number, number]
	direction: [number, number, number]
	cut?: 'seats' | 'controls' | 'footwell' | 'floor'
}

const subjects: Partial<Record<string, Subject>> = {
	'body-underside': { node: 'Underpan', span: [4.35, 2.86], direction: [-.365, 2.48, 1], cut: 'floor' },
	'body-hood': { node: 'Hood', span: [2.71, 1.71], direction: [1.02, .926, 1] },
	'body-hatch': { node: 'Hatch', span: [2.21, 1.44], direction: [-1.22, .85, .94] },
	'body-roof': { node: 'Canopy', span: [3.45, 2.13], direction: [.64, .936, 1.26] },
	'body-wipers': { span: [1.41, .896], direction: [1.09, .71, .66] },
	'body-lamps': { span: [1.32, .873], direction: [1.06, .351, .972] },
	'body-cabin': { node: 'Cabin', span: [3.2, 1.82], direction: [.55, 1.08, 1], cut: 'seats' },
	'body-seats': { node: 'Seats', span: [2.62, 1.87], direction: [.42, 1.62, 1.02], cut: 'seats' },
	'body-steering-wheel': { node: 'Handwheel', span: [.79, .51], direction: [-1, .38, .51], cut: 'controls' },
	'body-dashboard': { node: 'Dashboard', span: [1.56, .969], direction: [-1, .42, .28], cut: 'controls' },
	'body-pedals': { node: 'BrakePedal', span: [.59, .398], direction: [-1, .52, .29], cut: 'footwell' },
	'body-doors': { span: [2.01, 1.33], direction: [.42, .22, 1] },
	'body-mirrors': { span: [.6, .44], direction: [-.63, .47, 1] },
	'body-glazing': { node: 'Windshield', span: [2.36, 1.45], direction: [1.03, .82, .57] },
}

export const bodySubject = (id: string | null | undefined) => id ? subjects[id] : undefined

/** Only remove whole attached meshes for the selected cabin card. Nothing
 * is translated to a fictitious position and a selected piece stays pickable. */
export function visibleInSection(selected: string | null | undefined, id: string | undefined, name: string, kind: string) {
	const cut = bodySubject(selected)?.cut
	if (!cut || id === selected) return true
	if (cut === 'floor') return name === 'Cell'
	if (name === 'Underpan') return true
	if (kind !== 'interior') return false
	// Keep the tunnel and both mats under the exposed controls.
	if (name === 'Cabin' || name === 'FloorMats') return true
	if (cut === 'footwell') return false
	if (cut === 'controls') return id === 'body-steering-wheel' || id === 'body-dashboard' || id === 'body-pedals'
	return name !== 'Cell'
}

/** The ordinary focus limits are fractions of the whole car. The real
 * steering wheel is only 34 cm wide and the pedals are smaller still. */
export function inspectionLens(id: string, world: Vector3, lens: Lens, aspect: number, room?: number): Lens | undefined {
	const item = bodySubject(id)
	if (!item) return
	const distance = Math.max(item.span[0] / (aspect * (room ? .89 : .6)), item.span[1] / (room ?? .56)) / .64984
	const offset = new Vector3(...item.direction).setLength(distance)
	if (id === 'body-lamps' && world.x < 0) offset.x *= -1
	if (!item.node && world.z < 0) offset.z *= -1
	return { ...lens, offset, target: world.clone() }
}
