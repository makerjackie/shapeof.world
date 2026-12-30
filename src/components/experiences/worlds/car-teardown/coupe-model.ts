import * as T from 'three'
import { carFinish } from '~/components/experiences/automotive/finish'

export const coupePaint = '#b61019'
export type Finishes = Record<string, T.MeshStandardMaterial>

/** Each mounted view owns its materials. Draco buffers are shared across
 * the full car, the moving rigs and the individual part inspections. */
export function finishCoupe(root: T.Object3D, finishes: Finishes, planes?: T.Plane[]) {
	root.traverse((m) => {
		if (!(m instanceof T.Mesh)) return
		const id = m.material.name
		const material = (finishes[id] ??= carFinish(id, coupePaint))
		material.name = id
		material.vertexColors = !!m.geometry.getAttribute('color')
		if (planes) {
			material.clippingPlanes = planes
			material.clipShadows = true
		}
		m.material = material
		m.castShadow = !material.transparent
		m.receiveShadow = !material.transparent
	})
}
