import { describe, expect, it } from 'vitest'
import { atCrank, crankPhase, revsForRoad, scrubTransmission, straightAxle, torqueFactor } from './driveline'
import { advanceTransmission } from './transmission-model'
import { advanceBrake, createBrakeState } from './brake-model'
import { createSteeringState } from './steering-model'
import { gears, journey, places, publishSetup, restoreSetup, sequence, setup, systemAt, systems } from './journey'
import { WALK_END } from './force'
import { decodeShareState, encodeShareState } from '~/lib/share-state'
import { VEHICLE_SPEC as S } from './vehicle-spec'

describe('coupled clock and numerical experiments', () => {
	it('applies each turn to every shaft, including neutral, reverse, fractional shifts and scrubs', () => {
		let state = atCrank(1, 670, 2400)
		for (const gear of gears) {
			for (let i = 0; i < 35; i++) {
				state = advanceTransmission(state, { dt: 0.023, requestedGear: gear, rpm: 2400, slowdown: 40 })
				const axle = straightAxle(createSteeringState(), state)
				expect(axle.wheelAngles.rearRight).toBe(state.wheelAngle)
				expect(axle.drivePinionAngle).toBe(state.outputAngle)
				expect(axle.drivePinionRpm).toBeCloseTo(state.outputRpm, 10)
			}
			const before = state
			state = scrubTransmission(state, 720)
			expect(crankPhase(state)).toBeCloseTo(crankPhase(before), 9)
			expect(state.inputAngle - before.inputAngle).toBeCloseTo(Math.PI * 4, 10)
			expect(state.wheelAngle - before.wheelAngle).toBeCloseTo(
				gear === 'N' ? 0 : ((Math.PI * 4) / torqueFactor(gear)) * (gear === 'R' ? -1 : 1),
				10,
			)
			state = scrubTransmission(state, -720)
			expect(state.outputAngle).toBeCloseTo(before.outputAngle, 10)
		}
	})
	it('returns 2.414× wheel rpm and reciprocal torque at the same crank speed', () => {
		const a = atCrank(1, 0, 800),
			b = atCrank(3, 0, 800)
		expect(a.wheelRpm).toBeCloseTo(56.754, 3)
		expect(b.wheelRpm).toBeCloseTo(137.021, 3)
		expect(b.wheelRpm / a.wheelRpm).toBeCloseTo(2.414, 3)
		expect(torqueFactor(1) * a.wheelRpm).toBeCloseTo(torqueFactor(3) * b.wheelRpm, 9)
		expect(revsForRoad(116.445, 4)).toBeCloseTo(3000, 1)
	})
	it('does not count initial coasting toward braking distance or integrate while paused', () => {
		for (const step of [1 / 120, 1 / 30, 0.06])
			for (const [force, distance] of [
				[100, 15.59],
				[300, 6.29],
			]) {
				let state = createBrakeState(40)
				const input = { dt: step, slowdown: 2, paused: false, pedalForceN: 0, speedKmh: 40, restartToken: 0 }
				state = advanceBrake(state, { ...input, dt: 12 })
				expect(state.distanceM).toBe(0)
				for (let i = 0; i < 1200; i++) state = advanceBrake(state, { ...input, pedalForceN: force })
				expect(state.speedKmh).toBe(0)
				expect(state.distanceM).toBeCloseTo(distance, 2)
				expect(advanceBrake(state, { ...input, paused: true }).distanceM).toBe(state.distanceM)
				expect(advanceBrake(state, { ...input, restartToken: 1 }).distanceM).toBe(0)
			}
	})
	it('keeps a rolling tyre stationary at the contact point', () => {
		const radius = S.wheels.radius
		const drive = atCrank(3, 0, 2400)
		const omegaZ = (-drive.wheelRpm * Math.PI) / 30
		expect(drive.speedKmh / 3.6 - omegaZ * -radius).toBeCloseTo(0, 10)
	})
})

describe('guided and freely selected views', () => {
	it('round trips all chapters, arbitrary fractional explosions and the paused crank', () => {
		for (const id of places) {
			const s = { ...setup(id), crank: 691.35, paused: true, shown: !!journey[id].after }
			if (id === 'workshop') s.parts = 0.38
			if (id === 'layers') s.explode = 0.68
			const packed = encodeShareState(publishSetup(s))
			expect(packed).toBeTruthy()
			const restored = restoreSetup(new URLSearchParams(), decodeShareState(packed))
			expect(restored).toEqual(s)
		}
		for (const sys of systems) {
			const s = setup('workshop', sys)
			expect(systemAt(restoreSetup(new URLSearchParams(), decodeShareState(encodeShareState(publishSetup(s)))))).toBe(sys)
		}
	})
	it('keeps the place on the walk, and opens links from before it existed on the whole line', () => {
		const open = (fields: Record<string, string>) => restoreSetup(new URLSearchParams(), fields)
		const midway = { ...setup('shaft'), walk: 3.4 }
		expect(open(decodeShareState(encodeShareState(publishSetup(midway)))).walk).toBe(3.4)
		expect(open({ step: 'shaft' }).walk).toBe(WALK_END)
		expect(open({ step: 'shaft', walk: '99' }).walk).toBe(WALK_END)
		expect(open({ step: 'gear', walk: '3' }).walk).toBe(0)
	})
	it('still opens the engine bay from an old link although the tour no longer stops there', () => {
		expect(sequence).not.toContain('bay')
		expect(restoreSetup(new URLSearchParams(), { step: 'bay' }).place).toBe('bay')
	})
	it('honours old URLs and never combines untrusted systems, gears or parts', () => {
		expect(restoreSetup(new URLSearchParams('system=steering&view=differential'), {}).place).toBe('diff')
		expect(restoreSetup(new URLSearchParams('system=powertrain&view=section'), {}).place).toBe('piston')
		const s = restoreSetup(new URLSearchParams(), {
			step: 'workshop',
			sys: 'toString',
			gear: '6',
			slow: 'nan',
			part: '<img>',
			rpm: 'Infinity',
			asm: 'rack',
			vspd: '120',
		})
		expect(s).toMatchObject({ bench: 'powertrain', gear: 1, slow: 40, part: '', assembly: '', vspd: 80, rpm: 1200 })
	})
})
