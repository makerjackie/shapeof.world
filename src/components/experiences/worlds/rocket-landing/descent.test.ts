import { describe, expect, it } from 'vitest'

import { createDescent, FLOW, ignitionOffset, ignitionPosition, MAX_MS, plumeShape, sample, timeRate } from './descent'
import { RETURNING_STAGE, stepVertical } from './flight-model'
import { burnEvent, minimumThrustToWeight } from './landing-burn'
import { BOOSTER_LENGTH, footDrop } from './rocket-geometry'
import { EARTH, LANDING, STAGE1 } from './vehicle-spec'

const flight = createDescent()
const { early, late, ideal, moment } = flight

describe('one centre engine, fixed flow', () => {
	it('cannot balance the returning stage even at minimum throttle', () => {
		for (const run of [flight.fly(-MAX_MS), ideal, flight.fly(MAX_MS)]) {
			for (const p of run.burnTrace().filter((_, i) => i % 10 === 0)) {
				expect(minimumThrustToWeight(RETURNING_STAGE, p.m, 1, p.h)).toBeGreaterThan(1)
				expect(p.m).toBeGreaterThan(STAGE1.dryMass)
			}
		}
	})

	it('stops above the deck, then gains altitude with thrust still on', () => {
		expect(early.outcome).toBe('climb')
		expect(early.stop!.h).toBeCloseTo(14.14, 2)
		const up = sample(early, early.outcomeTime + 1)
		expect(up.h).toBeGreaterThan(early.stop!.h)
		expect(up.v).toBeGreaterThan(0)
		expect(up.firing).toBe(true)
	})

	it('touches before stopping when lit 0.1 s too late', () => {
		expect(late.outcome).toBe('crash')
		expect(late.touchdown!.speed).toBeCloseTo(17.49, 2)
		expect(late.touchdown!.speed).toBeGreaterThan(LANDING.safeTouchdownSpeed)
	})

	it('brackets the zero and reproduces near-zero contact speed at millisecond resolution', () => {
		expect(moment.altitude).toBeCloseTo(4917, 0)
		expect(moment.speed).toBeCloseTo(333, 0)
		expect(moment.best).toBeGreaterThan(ideal.setup.referenceIgnition + 0.2)
		expect(ideal.outcome).toBe('landed')
		expect(ideal.touchdown!.speed).toBeLessThan(0.001)
		expect(ideal.pointAt(ideal.outcomeTime - 0.04).h).toBeLessThan(0.1)
		expect(sample(ideal, ideal.outcomeTime).height).toBeCloseTo(footDrop(1))
		expect(BOOSTER_LENGTH + footDrop(1)).toBeCloseTo(160 * 0.3048, 1)
	})

	it('gets the same verdict by forward integration on each side of the computed window', () => {
		const lo = (moment.early - moment.best) * 1000,
			hi = (moment.late - moment.best) * 1000
		expect(flight.fly(Math.floor(lo) - 1).outcome).toBe('climb')
		expect(flight.fly(Math.ceil(lo) + 1).outcome).toBe('landed')
		expect(flight.fly(Math.floor(hi) - 1).outcome).toBe('landed')
		expect(flight.fly(Math.ceil(hi) + 1).outcome).toBe('crash')
	})

	it('uses the solved instant and burns the expected mass', () => {
		const start = ideal.ignitionState!
		const end = ideal.pointAt(ideal.outcomeTime)
		expect(ideal.ignition).toBe(moment.best)
		expect(ideal.outcomeTime - ideal.ignition).toBeCloseTo(30.39, 2)
		expect(start.m / 1000).toBeCloseTo(33.35, 2)
		expect(end.m / 1000).toBeCloseTo(27.07, 2)
		expect(minimumThrustToWeight(RETURNING_STAGE, start.m, 1, start.h)).toBeCloseTo(1.57, 2)
		expect(minimumThrustToWeight(RETURNING_STAGE, end.m)).toBeCloseTo(1.81, 2)
	})

	it('checks contact speed after a short engine-off fall on the early edge', () => {
		expect(flight.fly(-4).outcome).toBe('climb')
		const marginal = flight.fly(-3)
		expect(marginal.outcome).toBe('landed')
		expect(marginal.cutoff!.state.h).toBeGreaterThan(0.4)
		const fall = marginal.pointAt(marginal.outcomeTime - 0.1)
		expect(fall.h).toBeGreaterThan(0)
		expect(fall.v).toBeLessThan(0)
		expect(fall.firing).toBe(false)
		expect(marginal.touchdown!.speed ** 2).toBeCloseTo(2 * EARTH.g0 * marginal.cutoff!.state.h, 8)
		for (let ms = -3; ms <= 2; ms++) {
			const run = flight.fly(ms)
			expect(run.outcome).toBe('landed')
			expect(run.touchdown!.speed).toBeLessThanOrEqual(LANDING.safeTouchdownSpeed)
		}
		expect(flight.fly(3).outcome).toBe('crash')
	})

	it('detects contact even when the feet are above the deck at both ends of a step', () => {
		const initial = { h: 0.0001, v: -0.1, m: 27_070 }
		const command = { engines: 1, throttle: FLOW }
		const dt = 0.02
		const after = stepVertical(initial, dt, command, RETURNING_STAGE)
		expect(after.h).toBeGreaterThan(0)
		expect(after.v).toBeGreaterThan(0)
		const event = burnEvent(initial, after, dt, command, RETURNING_STAGE)!
		expect(event.stopped).toBe(false)
		expect(event.time).toBeGreaterThan(0)
		expect(event.time).toBeLessThan(dt / 2)
		expect(event.state.h).toBe(0)
		expect(event.state.v).toBeLessThan(0)
	})

	it('has a monotone, reversible drag range with no dead ends', () => {
		for (let ms = -MAX_MS; ms <= MAX_MS; ms++) expect(ignitionOffset(ignitionPosition(ms))).toBe(ms)
		expect(ignitionOffset(-3)).toBe(-MAX_MS)
		expect(ignitionOffset(3)).toBe(MAX_MS)
		expect(ignitionOffset(0)).toBe(0)
	})

	it('shows coast, ignition and touchdown at normal speed, with pressure-sensitive exhaust', () => {
		expect(sample(ideal, flight.start).firing).toBe(false)
		expect(sample(ideal, ideal.ignition + 0.01).firing).toBe(true)
		expect(sample(ideal, flight.end).firing).toBe(false)
		expect(timeRate(ideal, ideal.ignition)).toBe(1)
		expect(timeRate(ideal, ideal.outcomeTime)).toBe(1)
		expect(plumeShape(5000).width).toBeGreaterThan(plumeShape(0).width)
		expect(plumeShape(5000).brightness).toBeLessThan(plumeShape(0).brightness)
	})
})
