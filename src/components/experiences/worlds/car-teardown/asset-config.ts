/** R2 keys are versioned per asset. The new coupe shares the original CAD
 * and decoders. For a local mirror see tools/README.md and both manifests. */
export const CAR_ASSET_BASE = (import.meta.env.VITE_CAR_ASSET_BASE || '/assets/car-teardown/v2').replace(/\/$/, '')
export const COUPE_ASSET_BASE = (import.meta.env.VITE_COUPE_ASSET_BASE || '/assets/car-teardown/v3').replace(/\/$/, '')
export const carAssetUrl = (file: string) => `${file === 'coupe.glb' ? COUPE_ASSET_BASE : CAR_ASSET_BASE}/${file}`
export const ASSET_INSTALL = {
	engineCenterX: 1.56,
	crankY: 0.305,
	sumpY: 0.08,
	cylinder1X: 1.704,
	cylinderSpacing: 0.096,
} as const
export type AssetProgress = {phase: 'body' | 'mechanisms'; loaded: number; total: number; ready: boolean; error?: string}

export const CAR_ASSET_BYTES: Record<string, number> = {
	'car.glb': 1845852,
	'coupe.glb': 1424568,
	'engine.glb': 685492,
}

// A truncated GLB can still parse its JSON, then fail much later inside the texture or Draco worker.
export function completeGlb(data: ArrayBuffer) {
	if (data.byteLength < 12) return false
	const header = new DataView(data)
	return header.getUint32(0, true) === 0x46546c67 && header.getUint32(4, true) === 2 && header.getUint32(8, true) === data.byteLength
}

type AssetStatus = 'idle' | 'loading' | 'ready' | 'failed'
export type AssetState = Record<AssetProgress['phase'], AssetStatus>
export const initialAssets: AssetState = { body: 'loading', mechanisms: 'idle' }

/** Body, environment and engine can settle in any order. A late chunk of a
 * sibling download must not remove the reload action after a failed request. */
export function trackAssets(state: AssetState, event: AssetProgress): AssetState {
	const phase = event.phase
	const next = event.error ? 'failed' : event.ready ? 'ready' : 'loading'
	if (state[phase] === next || state[phase] === 'failed' || (state[phase] === 'ready' && next === 'loading')) return state
	return { ...state, [phase]: next }
}
