import { useMemo, useRef } from 'react'
import { useFrame } from './animation'
import * as T from 'three'
import { createSectionRubber } from './CutWheel'
import { createRoadMaterial } from './RoadLab'
import { useOwnedGroup } from './resource-lifetime'
import { primeMaterials } from './prime-materials'
import type { Place } from './journey'

/** Keep the expensive road and gear programs linked as we cross the engine,
 * gearbox and road. No physical geometry is uploaded here. */
export function useRoadPrograms(place: Place) {
	const materials = useMemo(
		() => ({
			gear: new T.MeshStandardMaterial({ vertexColors: true }),
			road: createRoadMaterial(),
			rubber: createSectionRubber(),
			section: new T.MeshStandardMaterial({ side: T.DoubleSide }),
			caliper: new T.MeshStandardMaterial({ side: T.DoubleSide, clippingPlanes: [new T.Plane()] }),
		}),
		[],
	)
	useOwnedGroup(materials)
	const prepared = useRef(false)
	useFrame(({ gl, camera, scene }) => {
		if (prepared.current || !scene.environment || !['piston', 'bank', 'gear', 'shaft', 'diff', 'tyre', 'turn', 'brake'].includes(place)) return
		const form = new T.BufferGeometry()
		// Three enables flat shading for geometry without normals. The road,
		// gear, caliper and tyre are all smooth even when a face is planar.
		form.setAttribute('normal', new T.BufferAttribute(new Float32Array(0), 3))
		const samples = new T.Mesh(form, Object.values(materials))
		prepared.current = primeMaterials(gl, camera, scene, samples)
		form.dispose()
	}, 0.91)
}
