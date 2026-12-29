import * as T from 'three'
import { useEffect, useMemo, type RefObject } from 'react'
import { useFrame } from './animation'
import { transmissionPowerPath, type TransmissionState } from './transmission-model'
import { VEHICLE_SPEC as S } from './vehicle-spec'
import { carryForce, REACH } from './force'

const STEEL = S.materials.steel
const SYNC_COLOR = '#a98d5f'
const COOL_STEEL = '#a9abad'
const cache = new WeakMap<TransmissionState, ReadonlySet<string>>()
function pathFor(s: TransmissionState) {
	let path = cache.get(s)
	if (!path) {
		path = transmissionPowerPath(s)
		cache.set(s, path)
	}
	return path
}

/** Steel until this part joins the working path, then red (see force.ts). */
export function useTorqueMaterial(id: string, stateRef: RefObject<TransmissionState>, bronze = false, vertexColors = false) {
	const { material, load } = useMemo(() => {
		const material = new T.MeshStandardMaterial({
			...STEEL,
			vertexColors,
			color: bronze ? SYNC_COLOR : COOL_STEEL,
			metalness: 0.88,
			roughness: bronze ? 0.32 : 0.3,
		})
		const half = id.startsWith('halfshaft')
		const load = carryForce(material, half ? { base: REACH.axle(0), outward: true, soft: 0.09 } : { base: REACH.line(0), axis: [-1, 0, 0], soft: 0.07 })
		load.value = 0
		return { material, load }
	}, [id, bronze, vertexColors])
	useEffect(() => () => material.dispose(), [material])
	useFrame((_, delta) => {
		const state = stateRef.current
		const target = pathFor(state).has(id) ? state.clutchEngagement : 0
		load.value += (target - load.value) * Math.min(1, delta * 14)
	})
	return material
}
