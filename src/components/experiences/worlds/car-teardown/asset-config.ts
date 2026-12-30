/** R2 keys are versioned per asset. The new coupe shares the original CAD
 * and decoders. For a local mirror see tools/README.md and both manifests. */
export const CAR_ASSET_BASE = (import.meta.env.VITE_CAR_ASSET_BASE || '/assets/car-teardown/v2').replace(/\/$/, '')
export const COUPE_ASSET_BASE = (import.meta.env.VITE_COUPE_ASSET_BASE || '/assets/car-teardown/v4').replace(/\/$/, '')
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
	'coupe.glb': 1730392,
	'engine.glb': 685492,
}

export { completeGlb } from '~/components/experiences/automotive/load'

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
