import { readNumber, readBoolean, readOption, readPattern, type ShareState } from '~/lib/share-state'
import { SCENES, type Trial, type View } from './model'

export type Sight = 'fly' | 'human'
// The hit point is only needed as the pulse leaves a clicked facet.
// A shared link restores the completed route with its normalised coordinates.
export type Spot = { side: 1 | -1; x: number; y: number; origin?: [number, number, number] }
export type Settings = {
	view: View
	swatted: boolean
	held: number | null
	spin: number
	result: number | null
	sight: Sight
	speed: number
	missing: boolean
	zoom: number
	turn: number
	tilt: number
	angle: number | null
	spot: Spot | null
}
export function restore(source: Record<string, string>): Settings {
	// A legacy atlas, replay or invalid chapter brings no valid parameters.
	const chapter = readOption<View | ''>(source, 'macro', SCENES, '')
	if (!chapter) source = {}
	const view = chapter || 'peach'
	const range = (name: string, def = 0, min = -1, max = 1) => readNumber(source, name, def, { min, max })
	const held = view === 'wings' ? range('phase', -1, 0, 1) : -1
	const missing = view === 'wings' && readBoolean(source, 'missing', false)
	const angle = view === 'leap' ? range('angle', NaN, -Math.PI, Math.PI) : NaN
	const eye = view === 'signal' ? readOption(source, 'eye', ['1', '-1'], '') : ''
	const spot: Spot | null = eye ? { side: eye === '1' ? 1 : -1, x: range('x'), y: range('y') } : null
	return {
		view,
		swatted: view === 'peach' && readBoolean(source, 'swat', false),
		held: held < 0 ? null : held,
		result: view === 'dodge' ? Number(readPattern(source, 'best', /^[1-9]\d{0,5}$/, '')) || null : null,
		sight: view === 'eyes' ? readOption(source, 'sight', ['fly', 'human'], 'human') : 'human',
		speed: view === 'wings' ? Math.round(range('speed', 12, 0, 100)) : 12,
		missing,
		spin: held >= 0 && missing ? range('spin', 1.04, -Math.PI, Math.PI) : 0,
		zoom: ['peach', 'leap', 'brain'].includes(view) ? range('zoom', 1, 1, view === 'brain' ? 2.5 : 3.8) : 1,
		turn: view === 'brain' ? range('turn', 0, -Math.PI * 2, Math.PI * 2) : 0,
		tilt: view === 'brain' ? range('tilt', 0, -0.96, 0.96) : 0,
		angle: Number.isFinite(angle) ? angle : null,
		spot,
	}
}
export function share(v: Settings, trial?: Trial): ShareState {
	const info: ShareState = { macro: v.view }
	if (v.swatted) info.swat = true
	if (v.view === 'eyes') info.sight = v.sight
	if (v.view === 'leap' && v.angle !== null) info.angle = v.angle
	if (v.view === 'wings') {
		info.speed = v.speed
		info.missing = v.missing
		if (v.held !== null) {
			info.phase = v.held
			if (v.missing) info.spin = v.spin
		}
	}
	if (v.view === 'brain') Object.assign(info, { turn: v.turn % (2 * Math.PI), tilt: v.tilt })
	if (v.view === 'signal' && v.spot) Object.assign(info, { eye: v.spot.side, x: v.spot.x, y: v.spot.y })
	if (v.zoom !== 1 && ['brain', 'leap', 'peach'].includes(v.view)) info.zoom = v.zoom
	// Share just the displayed time. No partial attempts or armed timers.
	if (v.view === 'dodge') {
		const best = trial?.phase === 'done' ? Math.min(...trial.scores) : v.result
		if (best) info.best = best
	}
	return info
}
