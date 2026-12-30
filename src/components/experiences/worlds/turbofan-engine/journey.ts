import { readNumber, readOption, type ShareState } from '~/lib/share-state'
import { SHOTS, type Shot } from './framing'
import { clamp } from './model'

export type Moment = { shot: Shot; value: number | null }
const param: Record<Shot, string> = {
	fan: 'spun',
	split: 'dust',
	press: 'pack',
	fire: 'fuel',
	blade: 'block',
	wake: 'flow',
	throttle: 'lever',
}
export function limit(shot: Shot, value: number) {
	if (shot === 'split') return clamp(value, 0.012, 0.978)
	if (shot === 'fan' || shot === 'wake' || shot === 'blade') return +(value >= 0.5)
	return clamp(value)
}
export function arrived(state: Record<string, string>): Moment {
	const shot = readOption(state, 'breath', SHOTS, 'fan')
	const value = readNumber(state, param[shot], NaN)
	return { shot, value: Number.isFinite(value) ? limit(shot, value) : null }
}
export function publish({ shot, value }: Moment): ShareState {
	if (value === null) return { breath: shot }
	// Preserve the chosen branch even immediately below the splitter.
	const safe = shot === 'split' ? Math.floor(value * 1e5) / 1e5 : value
	return { breath: shot, [param[shot]]: safe }
}
