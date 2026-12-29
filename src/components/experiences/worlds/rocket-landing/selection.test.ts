import { describe, expect, it } from 'vitest'
import { decodeShareState, encodeShareState } from '~/lib/share-state'
import { CHAPTERS, EXAMPLE_MS, MAX_MS } from './descent'
import { START_ANGLE } from './passage'
import { publishMoment, restore, type Status } from './selection'

const stable: Status = {
	chapter: 'drop',
	angle: START_ANGLE,
	spin: 0,
	braking: true,
	fin: 0,
	trial: 1,
	ignition: null,
	shown: true,
	playing: false,
	elapsed: 3.025,
	ended: false,
	accelerated: false,
	offset: 0,
	speed: 0,
	heat: 0,
	miss: 0,
	value: 0,
	demonstrator: false,
}
describe('links to an experiment', () => {
	it('opens legacy cameras and clocks on the falling shot', () => {
		expect(restore(decodeShareState('cam:deck,ph:entry,t:438,elapsed:12,play:old,loop:1'))).toEqual(restore({}))
		expect(restore({ scene: 'fold', ms: '45', elapsed: '9' })).toMatchObject({ chapter: 'drop', elapsed: -1, offset: -EXAMPLE_MS })
	})
	it('clamps the incoming controls, including a corrupted clock', () => {
		const parsed = restore({
			scene: 'fire',
			trial: '9900',
			elapsed: 'NaN',
			fire: '-4',
			fin: '10000',
			ms: '-1000',
			spin: '-8',
			angle: 'Infinity',
		})
		expect(parsed).toMatchObject({ trial: 4, ignition: null, elapsed: -1, fin: 1, angle: START_ANGLE, spin: -3, offset: -MAX_MS })
	})
	it.each([...CHAPTERS])('reaches %s through the site link format', (chapter) => {
		const ui = {
			...stable,
			chapter,
			offset: 115,
			angle: 0.742,
			spin: -1,
			braking: false,
			fin: 0.47144,
			trial: 3,
			ignition: 3.62491,
			elapsed: 8.795,
		}
		const shared = restore(decodeShareState(encodeShareState(publishMoment(ui))))
		expect(shared.chapter).toBe(chapter)
		if (chapter === 'drop') expect(shared.elapsed).toBe(ui.elapsed)
		if (chapter === 'flip') expect(shared).toMatchObject({ angle: ui.angle, spin: ui.spin, pulsed: ui.shown })
		if (chapter === 'entry') expect(shared).toMatchObject({ elapsed: ui.elapsed, braking: false })
		if (chapter === 'steer') expect(shared.fin).toBe(ui.fin)
		if (chapter === 'burn') expect(shared.offset).toBe(ui.offset)
		if (chapter === 'fire') expect(shared).toMatchObject({ trial: ui.trial, ignition: ui.ignition, elapsed: ui.elapsed })
	})
})
