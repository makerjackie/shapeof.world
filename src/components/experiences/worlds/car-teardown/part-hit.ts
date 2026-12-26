import type { Object3D, Vector3 } from 'three'

/** A bill-of-materials entry may describe four tyres or sixteen valves.
 * Only retain the picked mesh while inspecting it. Local coordinates keep
 * the pin attached when the user separates or assembles the mechanism.
 * Menu selections and restored links use the representative for the entry. */
export type PartHit = { object: Object3D; local: Vector3 }
export function partHit(object: Object3D, world: Vector3): PartHit {
	return { object, local: object.worldToLocal(world.clone()) }
}
export function resolveHit(hit: PartHit, out: Vector3) {
	return hit.object.localToWorld(out.copy(hit.local))
}

/** The four corners share a catalogue number. Use one stable instance for
 * menu and link targets before and after the car GLB replaces the fallback.
 * An actual pointer selection still follows its own local hit. */
export function wheelRepresentative(axle: 'front' | 'rear', side: -1 | 1) {
	return axle === 'front' && side === 1
}
