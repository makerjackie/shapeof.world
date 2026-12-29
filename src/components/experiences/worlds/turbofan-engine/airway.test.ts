import { describe, expect, it } from 'vitest'
import {
	CASE,
	CORE_EXIT,
	CORE_SHARE,
	DIVIDER,
	DUCT,
	INNER,
	OUTER,
	OUTER_COWL,
	SEED,
	SLOW,
	flowAt,
	radius,
	seedRadius,
	seedShare,
	streamRadius,
	travel,
	walls,
} from './airway'
import { tracerCounts } from './dust'
import { DESIGN, FAN_RADIUS, LENGTH } from './model'

describe('flow tubes cut through the same annuli as the model', () => {
	it('fits a 128-inch fan and leaves clearance for the blade tips and the hot section', () => {
		expect(2 * FAN_RADIUS).toBeCloseTo(3.2512)
		expect(INNER.at(-1)![0]).toBe(LENGTH)
		for (let x = 0.62; x < 1.2; x += 0.01) expect(radius(DUCT, x)).toBeGreaterThan(FAN_RADIUS)
		for (let x = DIVIDER + 0.005; x < CORE_EXIT; x += 0.005) {
			expect(radius(CASE, x)).toBeGreaterThan(radius(OUTER, x))
			expect(radius(OUTER, x)).toBeGreaterThan(radius(INNER, x))
			expect(radius(DUCT, x)).toBeGreaterThan(radius(CASE, x))
			expect(radius(OUTER_COWL, x)).toBeGreaterThan(radius(DUCT, x))
		}
	})
	it('allocates equal areas per unit mass at entry, then separates right at the lip', () => {
		expect(CORE_SHARE).toBeCloseTo(0.1, 10)
		const [a, b] = walls(SEED, true),
			[c, d] = walls(SEED, false)
		expect(b).toBeCloseTo(c, 10)
		expect((b * b - a * a) / (d * d - a * a)).toBeCloseTo(0.1, 10)
		expect(streamRadius(a, b, 0.5)).toBeCloseTo(seedRadius(0.05))
		expect(streamRadius(c, d, 0.5)).toBeCloseTo(seedRadius(0.55))
		expect(seedShare(seedRadius(0.19))).toBeCloseTo(0.19)
		expect(walls(DIVIDER, true)[1]).toBe(walls(DIVIDER, false)[0])
		expect(walls(DIVIDER + 0.05, true)[1]).toBeLessThan(walls(DIVIDER + 0.05, false)[0])
	})
	it('conserves mass along both ducts, including the fuel added in the burner', () => {
		for (const core of [true, false]) {
			const { times, dx, sections } = travel(core)
			expect(sections[0].mass).toBeCloseTo(core ? DESIGN.coreFlow : DESIGN.bypassFlow, 7)
			expect(sections.at(-1)!.mass).toBeCloseTo(core ? DESIGN.coreFlow + DESIGN.fuelFlow : DESIGN.bypassFlow, 7)
			sections.forEach(({ area, speed, density, mass }, i) => {
				expect((density * area * speed) / mass).toBeCloseTo(1, 6)
				expect(speed).toBeGreaterThan(0)
				if (i) expect(times[i] - times[i - 1]).toBeCloseTo(dx * SLOW * 0.5 * (1 / speed + 1 / sections[i - 1].speed), 8)
			})
		}
		expect(flowAt(SEED, true).speed).toBeCloseTo(flowAt(SEED, false).speed)
	})
})

describe('transport of visible tracers', () => {
	it('divides the inlet emission rate, independently of transit time', () => {
		const t1 = travel(true).duration,
			t2 = travel(false).duration
		const [inCount, outCount] = tracerCounts(t1, t2)
		const flux = inCount / t1 + outCount / t2
		expect(inCount / t1 / flux).toBeCloseTo(CORE_SHARE, 3)
		expect(outCount / t2 / (inCount / t1)).toBeCloseTo(9, 1)
		expect(inCount / (outCount + inCount)).toBeGreaterThan(CORE_SHARE)
	})
})
