import { describe, expect, it } from 'vitest'
import { CAR, createCar, stepCar, storedEnergyWh, type CarState, type DriveInput } from './model'
import { electricalPhase, POLE_PAIRS, RATIO } from './edrive-kinematics'

function balance(s: CarState) {
	expect(s.current * s.voltage / 1000).toBeCloseTo(s.power, 9)
	expect(s.rpm * Math.PI / 30 * s.torque / 1000).toBeCloseTo(s.shaftKW, 9)
	expect(s.wheelKW + s.gearLossKW).toBeCloseTo(s.shaftKW, 9)
	expect(s.shaftKW + s.motorLossKW).toBeCloseTo(s.acKW, 9)
	expect(s.acKW + s.inverterLossKW).toBeCloseTo(s.dcKW, 9)
	expect(s.power + s.chargeKW + s.packLossKW).toBeCloseTo(s.wheelKW + s.lossKW + s.auxKW, 9)
	expect(s.lossKW).toBeGreaterThanOrEqual(0)
	expect(s.soc).toBeGreaterThanOrEqual(0)
	expect(s.soc).toBeLessThanOrEqual(1)
}

describe('Electric car • traction, load and shaft motion', () => {
	it('ties road distance, the two gear pairs and four electrical cycles to the same wheel angle', () => {
		expect(CAR.ratio).toBe(RATIO)
		expect(CAR.polePairs).toBe(POLE_PAIRS)
		const s = createCar({speedKmh: 72})
		stepCar(s, {cruiseKmh: 72}, 3)
		expect(s.distance).toBeCloseTo(60, 8)
		expect(s.wheelAngle * CAR.radius).toBeCloseTo(s.distance, 8)
		expect(s.motorAngle).toBeCloseTo(s.wheelAngle * RATIO, 8)
		expect(s.frequency).toBeCloseTo(s.rpm / 60 * POLE_PAIRS, 8)
		expect(Math.cos(s.phase)).toBeCloseTo(Math.cos(electricalPhase(s.motorAngle, s.torque)), 8)
		expect(s.power).toBeGreaterThan(s.wheelKW)
		balance(s)
	})

	it('holds speed on a grade by increasing torque, with greater demand under load', () => {
		const run = (grade: number, loadKg = 0) => stepCar(createCar({speedKmh: 60}), {cruiseKmh: 60, grade, loadKg}, 4)
		const flat = run(0), up = run(8), laden = run(8, 330), down = run(-8)
		expect(up.rpm).toBeCloseTo(flat.rpm, 7)
		expect(up.gradeKW).toBeCloseTo(1870 * 9.81 * Math.sin(Math.atan(.08)) * 60 / 3600, 6)
		expect(up.power).toBeGreaterThan(flat.power + 23)
		expect(up.torque).toBeGreaterThan(flat.torque)
		expect(laden.power).toBeGreaterThan(up.power)
		expect(down.torque).toBeLessThan(0)
		expect(down.power).toBeLessThan(0)
		for (const sample of [flat, up, laden, down]) balance(sample)
	})

	it('changes from torque-limited launch to power-limited traction and then governs speed', () => {
		const s = stepCar(createCar(), {throttle: 1}, 1)
		expect(s.torque).toBeCloseTo(CAR.peakNm)
		expect(s.speedKmh).toBeGreaterThan(10)
		balance(s)
		stepCar(s, {throttle: 1}, 7)
		expect(s.shaftKW).toBeCloseTo(CAR.peakKW)
		expect(s.torque).toBeLessThan(CAR.peakNm)
		expect(s.motorC).toBeGreaterThan(32)
		expect(s.packC).toBeGreaterThan(26)
		expect(s.cooling).toBeGreaterThan(.5)
		expect(s.coolingKW).toBeGreaterThan(0)
		balance(s)
		stepCar(s, {throttle: 1}, 45)
		expect(s.speedKmh).toBeCloseTo(CAR.maxKmh)
		balance(s)
	})

	it('brings a zero cruise request to a true stop without applying drive torque to creep', () => {
		for (const hz of [10, 60, 120]) {
			for (const grade of [-8, 0, 8]) {
				const s = createCar({speedKmh: 110})
				const input = {cruiseKmh: 0, grade, loadKg: 75}
				let peak = 0
				for (let i = 0; i < 12 * hz; i++) {
					stepCar(s, input, 1 / hz)
					peak = Math.max(peak, s.torque)
				}
				expect(peak).toBe(0)
				expect(s.speed).toBe(0)
				expect(s.torque).toBe(0)
				expect(s.rpm).toBe(0)
				expect(s.power).toBe(0)
				expect(s.recoveredWh).toBeGreaterThan(0)
				const atRest = s.distance
				stepCar(s, input, 1)
				expect(s.distance).toBe(atRest)
				expect(stepCar(s, {charging: true}, .1).charging).toBe(true)
				expect(stepCar(s, {cruiseKmh: 52}, 1).speed).toBeGreaterThan(0)
				balance(s)
			}
		}
	})

	it('holds a stopped car on steep hills, respects empty batteries and cools at rest', () => {
		const s = createCar({soc: 0, packC: 42, motorC: 80})
		stepCar(s, {throttle: 1, grade: 8}, 5)
		stepCar(s, {brake: 1, grade: -18}, 5)
		expect(s.distance).toBe(0)
		expect(s.power).toBe(0)
		expect(s.soc).toBe(0)
		expect(s.packC).toBeLessThan(42)
		expect(s.motorC).toBeLessThan(80)
	})
})

describe('Electric car • regeneration and brake blending', () => {
	it('reverses torque and power, never the direction of rotation', () => {
		const s = createCar({speedKmh: 80})
		const start = s.storedWh
		stepCar(s, {}, 2)
		expect(s.speedKmh).toBeLessThan(80)
		expect(s.rpm).toBeGreaterThan(0)
		expect(s.torque).toBeLessThan(0)
		expect(s.current).toBeLessThan(0)
		expect(s.frictionKW).toBe(0)
		expect(s.regenKW).toBeLessThan(-s.wheelKW)
		expect(s.regenKW).toBeGreaterThan(0)
		expect(s.recoveredWh).toBeCloseTo(s.storedWh - start, 8)
		expect(Math.cos(s.phase)).toBeCloseTo(Math.cos(electricalPhase(s.motorAngle, s.torque)), 8)
		balance(s)
	})

	it('turns excess braking demand into heat, including when a cold or full pack blocks charging', () => {
		const stop = (soc: number, packC = 26) => stepCar(createCar({soc, packC, speedKmh: 108}), {brake: 1}, 1)
		const mid = stop(.56), full = stop(1), cold = stop(.56, -15)
		expect(mid.frictionKW).toBeGreaterThan(0)
		expect(mid.regenKW).toBeGreaterThan(0)
		expect(mid.regenKW).toBeLessThan(CAR.regenKW)
		for (const s of [full, cold]) {
			expect(s.speedKmh).toBeCloseTo(mid.speedKmh)
			expect(s.frictionKW).toBeGreaterThan(mid.frictionKW)
			expect(s.brakeC).toBeGreaterThan(mid.brakeC)
			expect(s.regenKW).toBe(0)
			expect(s.recoveredWh).toBe(0)
			balance(s)
		}
	})

	it('switches to friction at walking speed and cannot harvest energy at rest', () => {
		const s = stepCar(createCar({speedKmh: 2}), {brake: 1}, .005)
		expect(s.frictionKW).toBeGreaterThan(0)
		expect(s.regenKW).toBe(0)
		stepCar(s, {brake: 1}, 1)
		expect(s.speed).toBe(0)
		expect(s.rpm).toBe(0)
		expect(s.frictionKW).toBe(0)
		expect(s.recoveredWh).toBe(0)
	})

	it('uses less than the original kinetic energy even after the entire stop', () => {
		const s = createCar({speedKmh: 90})
		const energyWh = .5 * s.mass * s.speed ** 2 / 3600
		stepCar(s, {}, 24)
		expect(s.speed).toBe(0)
		expect(s.recoveredWh).toBeGreaterThan(.45 * energyWh)
		expect(s.recoveredWh).toBeLessThan(energyWh)
		expect(s.chargedWh).toBe(0)
	})
})

describe('Electric car • DC port, heat and energy accounting', () => {
	it('interlocks the port, bypasses the inverter, tapers near full and stops charging', () => {
		const moving = stepCar(createCar({speedKmh: 35}), {charging: true}, .1)
		expect(moving.chargeKW).toBe(0)
		const s = createCar({soc: .6})
		const initialWh = s.storedWh
		const charge = {charging: true, throttle: 1}
		stepCar(s, charge, 10)
		expect(s.speed).toBe(0)
		expect(s.chargeKW).toBe(CAR.dcMaxKW)
		expect(s.dcKW).toBe(0)
		expect(s.power).toBeLessThan(0)
		expect(s.packLossKW).toBeGreaterThan(0)
		expect(s.packC).toBeGreaterThan(26)
		balance(s)
		stepCar(s, charge, 550)
		expect(s.soc).toBeGreaterThan(.8)
		expect(s.chargeKW).toBeLessThan(CAR.dcMaxKW)
		expect(s.chargeKW).toBeGreaterThan(0)
		balance(s)
		stepCar(s, charge, 4800)
		expect(s.soc).toBeCloseTo(1, 10)
		expect(s.power).toBe(0)
		expect(s.charging).toBe(false)
		expect(s.recoveredWh).toBe(0)
		expect(s.chargedWh + initialWh).toBeCloseTo(storedEnergyWh(1), 6)
		expect(storedEnergyWh(1)).toBeCloseTo(75124.8, 5)
	})

	it('keeps the same net energy ledger and braking distance across display frame rates', () => {
		const run = (hz: number) => {
			const s = createCar({speedKmh: 52})
			const start = s.storedWh
			const cycle: [DriveInput, number][] = [
				[{throttle: .85, grade: 6}, 6], [{}, 4], [{brake: .81}, 7], [{charging: true}, 15],
			]
			for (const [input, duration] of cycle) {
				for (let i = 0; i < duration * hz; i++) stepCar(s, input, 1 / hz)
				balance(s)
			}
			expect(s.consumedWh).toBeGreaterThan(s.recoveredWh)
			expect(s.chargedWh).toBeGreaterThan(0)
			expect(s.storedWh).toBeCloseTo(start + s.chargedWh + s.recoveredWh - s.consumedWh, 7)
			return s
		}
		const a = run(30), b = run(120)
		expect(Math.abs(a.distance - b.distance)).toBeLessThan(.08)
		expect(Math.abs(a.storedWh - b.storedWh)).toBeLessThan(.15)
	})
})
