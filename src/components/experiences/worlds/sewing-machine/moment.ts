import { readNumber, readOption, readBoolean, readPattern, type ShareState } from '~/lib/share-state'
import { CATCH, ENTERED, TURN, clamp, ease, mix, wrap } from './model'
import { CHAPTERS, shaftPosition, type Chapter } from './shot'
import { pack, decodeDrawing, type Dot, type Pattern } from './drawing'
import type { Row } from './unpick'

export type Moment = {
	step: Chapter
	t: number
	other: number
	angle: number
	playing: boolean
	focus: number
	full?: boolean
	cue?: 'wheel' | 'draw'
	poised?: boolean
	adjusted?: boolean
	prompt?: Dot
	row: Row
	pattern: Pattern
}

const unit = { min: 0, max: 1 }
export const UNDER = ['dive', 'catch', 'cast']
export const CLOSE_AT = CATCH / ENTERED
export const CAUGHT_AT = (CATCH + (ENTERED - CATCH) * 0.454) / ENTERED
export const INITIAL_TENSION = 0.5
// A half turn straddling bottom dead centre places the point clear
// of the denim both before and after the single penetration.
export const START_ANGLE = TURN * 0.75

export function unpack(incoming: Record<string, string>) {
	let data = ''
	for (let i = 0; i < 9; i++) {
		const part = readPattern(incoming, 'p' + i, /^[a-zA-Z0-9_.-]{1,60}$/, '')
		if (!part) continue
		if (data.length !== 60 * i) return []
		data += part
	}
	return decodeDrawing(data)
}

export function restore(incoming: Record<string, string>, reduced: boolean): Moment {
	const selected = readOption<Chapter | ''>(incoming, 'step', CHAPTERS, '')
	const step = selected || 'whole'
	const t = readNumber(incoming, 't', step === 'tension' ? INITIAL_TENSION : 0, unit)
	const other = step === 'unpick' ? readNumber(incoming, 'b', 0, unit) : 0
	const ratio = readNumber(incoming, 'r', 0, { min: 0.25, max: 3 })
	const pattern = {
		ratio: ratio || 1,
		lines: step === 'draw' ? unpack(incoming) : [],
	}
	const focus = readNumber(incoming, 'f', 1, unit)
	const angle = UNDER.includes(step)
		? shaftPosition(step, t)
		: readNumber(incoming, 'a', step === 'whole' ? START_ANGLE : 4.42, { min: -10000 * TURN, max: 10000 * TURN })
	const cue = !selected && !reduced ? 'wheel' : step === 'draw' && !ratio && !pattern.lines.length ? 'draw' : undefined
	const poised = step === 'draw' && !!pattern.lines.length && readBoolean(incoming, 'hold', false)
	const adjusted = step === 'tension' && readNumber(incoming, 't', -1, unit) >= 0
	return { step, t, other, angle, playing: false, focus, pattern, row: 'chain', cue, poised, adjusted }
}

export function publish(m: Moment): ShareState {
	const { step, t, angle, pattern } = m
	if (step === 'whole') return { step, a: angle }
	if (step === 'draw')
		return { step, r: pattern.ratio, a: wrap(angle), ...(m.poised ? { hold: true } : {}), ...pack(pattern.lines) }
	if (step === 'unpick') return { step, t, b: m.other }
	if (step === 'catch') return { step, t, f: m.focus }
	return { step, t }
}
export function shown(m: Moment) {
	switch (m.step) {
		case 'whole':
			return true
		case 'catch':
			return m.t >= CAUGHT_AT
		case 'tension':
			return !!m.adjusted && Math.abs(m.t - 0.5) < 0.055
		case 'unpick':
			return m.t > 0.996 && m.other > 0.81
		case 'draw':
			return m.pattern.lines.some(s => s.length > 1)
		default:
			return m.t >= 0.995
	}
}

// Give the release and the upward pull enough time to read. The shaft
// still turns monotonically; everything else follows it, in either direction.
export function wind(f: number) {
	const p = clamp(f)
	const u = p - 0.634 * (p - 0.421) * Math.exp(-(((p - 0.421) / 0.101) ** 2)) * ease(p / 0.2) * ease((1 - p) / 0.2)
	const q = u - (0.156 * Math.sin(Math.PI * 2 * u)) / (2 * Math.PI)
	return mix(q, 1 - (1 - q) ** 1.76, 0.518)
}
export function balanceAt(f: number, from: number) {
	const first = from > 0.6 ? 0 : 1
	if (f < 0.25) return mix(from, first, ease(f / 0.244))
	if (f < 0.711) return mix(first, 1 - first, ease((f - 0.3) / 0.394))
	return mix(1 - first, 0.5, ease((f - 0.756) / 0.244))
}
