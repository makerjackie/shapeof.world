import * as T from 'three'
import { useEffect, useMemo, type RefObject } from 'react'
import { useFrame } from './animation'
import { transmissionPowerPath, type TransmissionState } from './transmission-model'
import { VEHICLE_SPEC as S } from './vehicle-spec'

const STEEL = S.materials.steel
const AMBER = new T.Color('#f58835')
const OVERRUN = new T.Color('#619fcd')
const RING = new T.Color('#4c7497')
const DRIVE_COLOR = new T.Color('#e9ab5f')
const SYNC_COLOR = new T.Color('#a78652')
const COOL_STEEL = new T.Color('#98a8b8')
const cache = new WeakMap<TransmissionState, ReadonlySet<string>>()
function pathFor(s: TransmissionState) {
	let path = cache.get(s)
	if (!path) {
		path = transmissionPowerPath(s)
		cache.set(s, path)
	}
	return path
}

export function useTorqueMaterial(id: string, stateRef: RefObject<TransmissionState>, bronze = false, vertexColors = false) {
	const material = useMemo(
		() =>
			new T.MeshStandardMaterial({
				...STEEL,
				vertexColors,
				color: bronze ? '#a48751' : STEEL.color,
				roughness: bronze ? 0.32 : 0.26,
			}),
		[bronze, vertexColors],
	)
	useEffect(() => () => material.dispose(), [material])
	useFrame(() => {
		const active = pathFor(stateRef.current).has(id)
		const braking = stateRef.current.engineAngle !== undefined
		material.emissive.copy(braking ? OVERRUN : AMBER)
		const intensity = braking ? .125 : vertexColors ? .27 : .36
		material.emissiveIntensity = active ? intensity * stateRef.current.clutchEngagement : 0
		const steel = id === 'final-drive-ring' ? RING : OVERRUN
		material.color.copy(active ? braking ? steel : DRIVE_COLOR : bronze ? SYNC_COLOR : COOL_STEEL)
		material.metalness = active ? 0.68 : 0.82
		material.roughness = active ? 0.28 : 0.36
	})
	return material
}
