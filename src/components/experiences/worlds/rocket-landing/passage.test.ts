import { describe, expect, it } from 'vitest'

import { engineMassFlow, MERLIN_PROPULSION } from './flight-model'
import {
	Attitude,
	compareEntry,
	DRIFT,
	ENTRY_SECONDS,
	gridForecast,
	heatingIndex,
	MAX_FIN,
	PULSE_RATE,
	PULSE_TIME,
	START_ANGLE,
	TURN,
} from './passage'

describe('cold gas in free rotation', () => {
	it('integrates a finite impulse and coasts without losing angular momentum', () => {
		const r = new Attitude()
		r.fire(1)
		expect(r.rate).toBe(0)
		r.advance(PULSE_TIME / 2)
		expect(r.rate).toBeCloseTo(PULSE_RATE / 2, 12)
		r.advance(PULSE_TIME / 2)
		expect(r.angle - START_ANGLE).toBeCloseTo((PULSE_RATE * PULSE_TIME) / 2, 12)
		r.advance(41)
		expect(r.turning).toBe(true)
		expect(r.rate).toBe(PULSE_RATE)
		expect(r.angle - START_ANGLE).toBeCloseTo(PULSE_RATE * (41 + PULSE_TIME / 2), 10)
	})
	it.each([0.001, 0.07, 0.18, TURN / PULSE_RATE, 12])('stops only after an opposite impulse, separated by %f s', (delay) => {
		const r = new Attitude()
		r.fire(-1)
		r.advance(delay)
		r.fire(1)
		r.advance(0.36)
		expect(r.turning).toBe(false)
		expect(r.rate).toBe(0)
		expect(r.angle).toBeCloseTo(START_ANGLE - PULSE_RATE * delay, 11)
		const end = r.angle
		r.advance(16)
		expect(r.angle).toBe(end)
	})
	it('adds impulses and accepts the reverse command even at the input limit', () => {
		const r = new Attitude()
		for (let i = 0; i < 3; i++) expect(r.fire(1)).toBe(true)
		expect(r.fire(1)).toBe(false)
		r.advance(0.31)
		expect(r.rate).toBeCloseTo(3 * PULSE_RATE)
		for (let i = 0; i < 3; i++) expect(r.fire(-1)).toBe(true)
		r.advance(1)
		expect(r.rate).toBe(0)
	})
})

describe('the same entry at matched altitudes', () => {
	const path = compareEntry()
	it('starts from the same state and normalizes to the unpowered end point', () => {
		expect(path(false, 0)).toEqual(path(true, 0))
		expect(path(false, 0).h).toBeCloseTo(45596.53, 2)
		expect(path(false, ENTRY_SECONDS).heat).toBeCloseTo(1, 12)
		expect(path(false, ENTRY_SECONDS + 1)).toEqual(path(false, ENTRY_SECONDS))
	})
	it('resolves a speed and a heating index, never a material temperature', () => {
		const burn = path(true, ENTRY_SECONDS),
			free = path(false, ENTRY_SECONDS)
		expect(free.h).toBe(38000)
		expect(burn.h).toBe(free.h)
		expect(free.speed).toBeCloseTo(1152.33, 2)
		expect(burn.speed).toBeCloseTo(496.29, 2)
		expect(burn.t).toBeGreaterThan(free.t)
		expect(burn.heat).toBeCloseTo(0.079886, 5)
		expect(burn.heat).toBeCloseTo((burn.speed / free.speed) ** 3, 12)
		expect(free.mass - burn.mass).toBeCloseTo(burn.t * 3 * engineMassFlow(MERLIN_PROPULSION, 1), 4)
	})
	it('aligns by altitude through the full replay and scales with the cube of speed', () => {
		for (let t = 0; t <= ENTRY_SECONDS; t += 0.125) {
			const a = path(true, t),
				b = path(false, t)
			expect(a.h).toBe(b.h)
			expect(a.speed).toBeLessThanOrEqual(b.speed)
			expect(a.ratio).toBeCloseTo((a.speed / b.speed) ** 3, 10)
			expect(heatingIndex(a.h, -2 * a.speed)).toBeCloseTo(8 * heatingIndex(a.h, a.speed), 5)
		}
	})
})

describe('grid-fin prediction', () => {
	const { estimate, aim, altitude } = gridForecast()
	it('keeps a neutral fin on the uncorrected path', () => {
		expect(altitude).toBeCloseTo(9347, 0)
		expect(estimate(0)).toEqual({ angle: 0, lean: 0, miss: -DRIFT, v: 0 })
		expect(estimate(2)).toEqual(estimate(1))
		expect(estimate(1).angle).toBe(MAX_FIN)
	})
	it('sweeps continuously past the ship and solves for the hit', () => {
		let prev = -Infinity
		for (let i = -40; i <= 40; i++) {
			const result = estimate(i / 40)
			expect(result.miss).toBeGreaterThan(prev)
			expect(result.lean).toBeCloseTo(-estimate(-i / 40).lean, 10)
			expect(result.miss + estimate(-i / 40).miss).toBeCloseTo(-2 * DRIFT, 7)
			prev = result.miss
		}
		expect(estimate(aim).miss).toBeCloseTo(0, 4)
		expect((estimate(aim).angle * 180) / Math.PI).toBeCloseTo(12.73, 2)
		expect(estimate(0.48).miss).toBeLessThan(14)
	})
})
