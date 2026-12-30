import { describe, expect, it } from 'vitest'
import { CORE_SHARE, SLOW } from './airway'
import {
	command,
	compression,
	fuelSetting,
	IDLE,
	OUTSIDE,
	parcel,
	pitch,
	runUp,
	soak,
	wallTemperature,
	clothAngle,
} from './process'
import { AIR, DEFAULT_SETTINGS, DESIGN, engineCycle, mix, ROWS } from './model'
import { jetPopulation, SHEETS, hangingPoint } from './wake'

describe('a single pocket of core air', () => {
	it('preserves mass between every pair of stations including the fan', () => {
		expect(compression.length).toBe(ROWS.booster + ROWS.compressor + 2)
		const mass = (s: ReturnType<typeof parcel>) =>
			(s.pressure * Math.PI * s.diameter ** 3) / (6 * AIR.R * s.temperature)
		const first = parcel(0)
		for (let i = 1; i <= 140; i++) {
			const a = parcel((i - 1) / 140),
				b = parcel(i / 140)
			expect(b.temperature).toBeGreaterThan(a.temperature)
			expect(b.diameter).toBeLessThan(a.diameter)
			expect(mass(b)).toBeCloseTo(mass(first), 10)
		}
		const last = parcel(1)
		expect(last.pressure / first.pressure).toBeCloseTo(42, 8)
		expect(last.volume).toBeCloseTo(0.07615, 5)
		expect(last.diameter * 100).toBeCloseTo(10.2, 1)
		expect(last.temperature - 273.15).toBeCloseTo(648, 0)
	})
	it('stages fuel without inventing mass and accelerates the shaft', () => {
		let rpm = 0
		for (let i = 0; i <= 40; i++) {
			const power = i / 40
			const { pilot, inner, high, temperature } = fuelSetting(power)
			const model = engineCycle({ ...DEFAULT_SETTINGS, throttle: mix(0.32, 1, power) })
			expect(pilot + inner).toBeCloseTo(model.fuelFlow, 10)
			expect(temperature).toBe(model.burner.temperature)
			expect(pilot).toBeGreaterThan(0)
			expect(high).toBeGreaterThan(rpm)
			rpm = high
		}
		expect(fuelSetting(0).inner).toBe(0)
		expect(fuelSetting(1).inner).toBeGreaterThan(0)
	})
	it('bounds the adiabatic wall temperature by the two gas temperatures', () => {
		expect(wallTemperature(0)).toBe(DESIGN.burner.temperature)
		expect(wallTemperature(1)).toBeCloseTo(DESIGN.compressor.temperature)
		expect(wallTemperature(0.68)).toBeCloseTo(1180.28, 2)
		expect(wallTemperature(0.25)).toBeGreaterThan(wallTemperature(0.68))
		const held = soak(0, 0, 1, 0.37)
		expect(held.heat).toBeGreaterThan(0)
		expect(held.heat).toBeLessThan(held.cover)
		expect(soak(held.cover, held.heat, 1, 0.63).heat).toBeCloseTo(soak(0, 0, 1, 1).heat, 10)
		expect(soak(held.cover, held.heat, 0, 1.5).heat).toBeLessThan(0.02)
	})
	it('heats and cools through missed frames during a long press', () => {
		const edge = soak(0, 0, 1, 0.26)
		const gap = soak(edge.cover, edge.heat, 1, 0.94)
		const end = soak(gap.cover, gap.heat, 1, 0.36)
		expect(end.heat).toBeCloseTo(soak(0, 0, 1, 1.56).heat, 12)
		expect(end.heat).toBeGreaterThan(0.82)
		const cool = soak(end.cover, end.heat, 0, 1.32)
		let byFrame = end
		for (let i = 0; i < 132; i++) byFrame = soak(byFrame.cover, byFrame.heat, 0, 0.01)
		expect(cool.heat).toBeCloseTo(byFrame.heat, 12)
		expect(cool.heat).toBeLessThan(0.117)
	})
})
describe('two separate jets and the return to rest', () => {
	it('sets trace density by mass flux and length by time of flight', () => {
		const rate = SHEETS.map((sheet, i) => {
			const { count, lifetime, distance } = jetPopulation(i)
			expect(sheet.x).toBeGreaterThan(sheet.exit)
			expect(sheet.x - sheet.exit).toBeLessThan(0.68)
			expect(distance / lifetime).toBeCloseTo(sheet.speed / SLOW, 10)
			expect(Math.abs(count - sheet.flow * lifetime * 1.14)).toBeLessThan(1)
			return count / lifetime
		})
		const fuel = DESIGN.fuelFlow
		expect(Math.abs(rate[0] / rate[1] - DESIGN.bypassFlow / (DESIGN.coreFlow + fuel))).toBeLessThan(0.09)
		expect(OUTSIDE).toBeLessThan(1 - CORE_SHARE)
	})
	it('lifts equal lengths in different directions around fixed hems', () => {
		const [bypass, core] = SHEETS
		expect(clothAngle(bypass.share, 1)).toBeGreaterThan(Math.PI * 0.41)
		expect(clothAngle(core.share, 1)).toBeLessThan(Math.PI * 0.09)
		for (const sheet of SHEETS) {
			const base = hangingPoint(sheet, 0, 0.5, 0, 0)
			const bottom = hangingPoint(sheet, 1, 0.5, 0, 0)
			expect(hangingPoint(sheet, 0, 0.5, 1, 76)).toEqual(base)
			expect(bottom[1]).toBeCloseTo(base[1] - 1.231)
			expect(hangingPoint(sheet, 1, 0.5, 1, 0.62)[0]).toBeGreaterThan(bottom[0])
		}
	})
	it('crosses the speed of sound at the fan tip and winds down without a jump', () => {
		expect(command(0)).toBe(0)
		expect(command(0.01)).toBeGreaterThan(IDLE)
		expect(command(1)).toBe(1)
		expect(pitch(1).shaft).toBe(39.25)
		expect(pitch(1).passage).toBe(863.5)
		expect(pitch(IDLE).buzz).toBe(0)
		expect(pitch(1).mach).toBeGreaterThan(1)
		expect(pitch(1).buzz).toBe(1)
		let high = IDLE
		for (let i = 0; i < 120; i++) high = runUp(high, 1, 1 / 60)
		expect(high).toBeCloseTo(runUp(IDLE, 1, 2), 8)
		expect(high).toBeGreaterThan(0.98)
		let slow = high
		for (let i = 0; i < 320; i++) slow = runUp(slow, 0, 1 / 60)
		expect(slow).toBe(0)
	})
})
