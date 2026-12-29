import { readBoolean, readNumber, readOption, type ShareState } from '~/lib/share-state'

import { CHAPTERS, EXAMPLE_MS, MAX_MS, type Chapter } from './descent'
import { START_ANGLE } from './passage'
import { TRIES, type Result } from './practice'

export type Status = {
	chapter: Chapter
	shown: boolean
	playing: boolean
	ended: boolean
	accelerated: boolean
	elapsed: number
	offset: number
	value: number
	result?: Result
	angle: number
	spin: number
	braking: boolean
	speed: number
	heat: number
	fin: number
	miss: number
	trial: number
	ignition: number | null
	demonstrator: boolean
}

// Links from the former dashboard had no scene. In particular a stray
// legacy flight clock must never skip the new opening shot.
export function restore(source: Record<string, string>) {
	const named = readOption(source, 'scene', ['', ...CHAPTERS], '')
	const chapter = named || 'drop'
	const input: Record<string, string> = named ? source : {}
	const number = (key: string, fallback: number, min: number, max: number) => readNumber(input, key, fallback, { min, max })
	const ignition = number('fire', -1, -1, 6)
	return {
		chapter,
		offset: Math.round(number('ms', -EXAMPLE_MS, -MAX_MS, MAX_MS)),
		elapsed: number('elapsed', -1, -1, 40),
		angle: number('angle', START_ANGLE, -Math.PI, Math.PI),
		spin: Math.round(number('spin', 0, -3, 3)),
		pulsed: readBoolean(input, 'jet', false),
		braking: readBoolean(input, 'brake', true),
		fin: number('fin', 0, -1, 1),
		trial: Math.round(number('trial', 1, 1, TRIES)),
		ignition: ignition < 0 ? null : ignition,
		demonstrator: readBoolean(input, 'demo', false),
	}
}
export type Entry = ReturnType<typeof restore>

export function publishMoment(ui: Status): ShareState {
	const scene = ui.chapter
	switch (scene) {
		case 'drop':
			return { scene, elapsed: ui.elapsed }
		case 'flip':
			return { scene, angle: ui.angle, spin: ui.spin, jet: ui.shown }
		case 'entry':
			return { scene, brake: ui.braking, elapsed: ui.elapsed }
		case 'steer':
			return { scene, fin: ui.fin }
		case 'burn':
			return { scene, ms: ui.offset }
		case 'fire':
			return { scene, trial: ui.trial, fire: ui.ignition ?? -1, elapsed: ui.elapsed, demo: ui.demonstrator }
		case 'home':
			return { scene }
	}
}
