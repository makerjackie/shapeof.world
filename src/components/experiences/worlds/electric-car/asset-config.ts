import { loadVehicle } from '~/components/experiences/automotive/load'

const base = (import.meta.env.VITE_SEDAN_ASSET_BASE || '/assets/electric-car/v1').replace(/\/$/, '')
// Both cars use the same immutable Draco decoder already mirrored on R2.
const decoder = (import.meta.env.VITE_CAR_ASSET_BASE || '/assets/car-teardown/v2').replace(/\/$/, '') + '/decoders/draco/gltf/'
export const sedanURL = base + '/sedan.glb'
export const sedanBytes = 1466788

export async function loadSedan() {
	return (await loadVehicle(sedanURL, decoder)).scene
}
