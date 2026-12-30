import { describe, expect, it } from 'vitest'
import { decodeShareState, encodeShareState } from '~/lib/share-state'
import { CORE_SHARE } from './airway'
import { SHOTS } from './framing'
import { arrived, publish, type Moment } from './journey'

const roundTrip = (moment: Moment) => arrived(decodeShareState(encodeShareState(publish(moment))))
describe('the seven linked views', () => {
	it('starts at the intake for pre-cutaway links and unknown stages', () => {
		for (const params of ['', 'view:cutaway,stage:5,part:compressor,throttle:0.35', 'breath:unknown,pack:0.7'])
			expect(arrived(decodeShareState(params))).toEqual({ shot: 'fan', value: null })
	})
	it('distinguishes a demonstration that has not started from one that returned to zero', () => {
		for (const shot of SHOTS) {
			expect(roundTrip({ shot, value: null })).toEqual({ shot, value: null })
			for (const value of shot === 'split' ? [0.012, 0.047, 0.51, 0.978] : [0, 1]) {
				expect(roundTrip({ shot, value })).toEqual({ shot, value })
			}
		}
	})
	it('does not cross the divider when serializing a near-boundary drag', () => {
		for (const i of [-0.000001, 0, 0.000001]) {
			const value = CORE_SHARE + i
			const q = roundTrip({ shot: 'split', value }).value!
			expect(q < CORE_SHARE).toBe(value < CORE_SHARE)
			expect(Math.abs(value - q)).toBeLessThanOrEqual(0.000011)
		}
	})
	it('rejects invalid values and limits a valid one to the physical control', () => {
		expect(arrived({ breath: 'press', pack: 'NaN' }).value).toBeNull()
		expect(arrived({ breath: 'split', dust: '-99' }).value).toBe(0.012)
		expect(arrived({ breath: 'fire', fuel: '9' }).value).toBe(1)
		expect(arrived({ breath: 'wake', flow: '.66' }).value).toBe(1)
		expect(arrived({ breath: 'blade', block: '0.23' }).value).toBe(0)
		expect(arrived({ breath: 'throttle', lever: '-.1' }).value).toBe(0)
	})
})
