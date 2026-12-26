import { describe, expect, it } from 'vitest'
import { encodeShareState, decodeShareState } from '~/lib/share-state'
import { extraPose, poseFromLink, readDriveLink, type Pose } from './share-pose'
import { systems, setup, publishSetup, restoreSetup, type Setup } from './journey'
import { teardownParts } from './teardown-registry'
import { ASSEMBLIES, assemblyFor, benchParts, hasOverview } from './subassemblies'
import { advanceBrake } from './brake-model'
import { advanceSuspension } from './suspension-model'
import { advanceTransmission } from './transmission-model'
import { advanceSteering } from './steering-model'
import { crankPhase } from './driveline'
import { TRANSMISSION_GEOMETRY as G } from './vehicle-spec'

function reopen(s: Setup, p: Pose) {
	const packed = encodeShareState({ ...publishSetup(s), ...extraPose(s, p) })
	expect(packed).toBeTruthy()
	const data = decodeShareState(packed)
	return poseFromLink(restoreSetup(new URLSearchParams(), data), data)
}

describe('sharing an instant on the bench', () => {
	it('restores an explicit zero at top dead centre ahead of query settings', () => {
		const link = decodeShareState('step:spark,paused:1,crank:0')
		const { s, pose } = readDriveLink(link, new URLSearchParams('crank=718'), false)
		expect(s).toMatchObject({ place: 'spark', paused: true, crank: 0 })
		expect(pose.drive.inputAngle).toBe(0)
	})
	it('chooses a visible flame only when the shared still has no usable angle', () => {
		for (const crank of ['', ' ', 'NaN', 'Infinity', 'n/a']) {
			const fields = { step: 'spark', crank }
			expect(readDriveLink(fields, new URLSearchParams(), true).s.crank).toBe(18)
			expect(readDriveLink(fields, new URLSearchParams('crank=704'), true).s.crank).toBe(704)
		}
		expect(readDriveLink({ step: 'spark' }, new URLSearchParams(), false).s.crank).toBe(setup('spark').crank)
	})
	it('retains a turn through unequal wheel arcs', () => {
		const s = { ...setup('turn'), paused: true, wheel: 475 }
		const p = poseFromLink(s, {})
		p.steer = advanceSteering(p.steer, { dt: 11, slowdown: 1, speedKmh: s.sspd, wheelAngle: s.wheel, paused: false })
		const a = reopen(s, p).steer.wheelAngles
		expect(a.frontLeft).toBeCloseTo(p.steer.wheelAngles.frontLeft, 4)
		expect(a.rearRight).toBeCloseTo(p.steer.wheelAngles.rearRight, 4)
		expect(a.frontLeft).not.toEqual(a.frontRight)
	})
	it('keeps measured brake distance even after the pedal is released', () => {
		const s = { ...setup('brake'), paused: true }
		const p = poseFromLink(s, {})
		const step = { dt: 0.25, slowdown: 1, speedKmh: s.bspd, pedalForceN: 220, paused: false, restartToken: 0 }
		p.brake = advanceBrake(advanceBrake(p.brake, step), { ...step, pedalForceN: 0 })
		const a = reopen(s, p).brake
		expect(a.braking).toBe(true)
		expect(a.distanceM).toBeCloseTo(p.brake.distanceM, 4)
		expect(a.speedMps).toBeCloseTo(p.brake.speedMps, 4)
		expect(a.wheelAngle).toBeCloseTo(p.brake.wheelAngle, 4)
		expect(a.pressureBar).toBe(p.brake.pressureBar)
		expect(a.speedKmh).toBeLessThan(s.bspd)
	})
	it('reintegrates suspension from the same fixed sample after wheel lift', () => {
		const s = { ...setup('spring'), paused: true, vspd: 57, bump: 0.082 }
		const p = poseFromLink(s, {})
		advanceSuspension(p.spring, { dt: 1.3, slowdown: 1, damping: s.damp, bumpHeight: s.bump, speedKmh: s.vspd })
		const a = reopen(s, p).spring
		expect(a.stepCount).toBeGreaterThan(480)
		expect(a.front).toEqual(p.spring.front)
		expect(a.rear).toEqual(p.spring.rear)
		expect(a.history).toEqual(p.spring.history)
	})
	it.each([0.08, 0.27, 0.52, 0.78, 0.94])('retains the sleeve position at fraction %d of a shift', (fraction) => {
		const s: Setup = { ...setup('gear'), gear: 1, paused: true, crank: 385 }
		const p = poseFromLink(s, {})
		const step = { rpm: s.rpm, slowdown: 1, dt: 1.4, requestedGear: s.gear }
		p.drive = advanceTransmission(p.drive, step)
		s.gear = 3
		p.drive = advanceTransmission(p.drive, { ...step, dt: G.shiftDuration * fraction, requestedGear: s.gear })
		s.crank = crankPhase(p.drive)
		const a = reopen(s, p).drive
		expect(a.gear).toBe(p.drive.gear)
		expect(a.shiftPhase).toBe(p.drive.shiftPhase)
		expect(a.inputAngle).toBeCloseTo(p.drive.inputAngle, 4)
		expect(a.outputAngle).toBeCloseTo(p.drive.outputAngle, 4)
		expect(a.clutchEngagement).toBeCloseTo(p.drive.clutchEngagement, 4)
		expect(a.sleevePositions).toEqual(p.drive.sleevePositions)
	})
	it('never lets a part from another shot hide the main heading', () => {
		const query = new URLSearchParams('sys=brakes&part=brake-hub&asm=hydraulics')
		expect(restoreSetup(query, { step: 'brake' })).toMatchObject({ part: '', assembly: '' })
		expect(restoreSetup(query, { step: 'workshop' })).toMatchObject({ part: '', assembly: 'hydraulics' })
		expect(restoreSetup(new URLSearchParams('sys=brakes&part=brake-hub'), { step: 'workshop' })).toMatchObject({
			part: 'brake-hub',
			assembly: 'brake-front',
		})
	})
})

describe('workshop access', () => {
	it('can select every registered card in a visible list and reopen it at its assembly', () => {
		const seen = new Set<string>()
		for (const sys of systems) {
			const views = ASSEMBLIES.filter((a) => a.system === sys).map((a) => String(a.id))
			if (!views.length) views.push('')
			if (hasOverview(sys)) views.push('all')
			const ids = new Set<string>()
			for (const view of views) {
				const parts = benchParts(sys, assemblyFor(sys, view))
				expect(parts.length).toBeGreaterThan(0)
				for (const p of parts) {
					ids.add(p.id)
					seen.add(p.id)
					const s = { ...setup('workshop', sys), assembly: view, part: p.id }
					const data = decodeShareState(encodeShareState(publishSetup(s)))
					expect(restoreSetup(new URLSearchParams(), data)).toMatchObject({ part: p.id, assembly: view })
					const legacy = restoreSetup(new URLSearchParams('system=' + sys + '&parts=1&part=' + p.id), {})
					expect(benchParts(sys, assemblyFor(sys, legacy.assembly)).some((x) => x.id === p.id)).toBe(true)
				}
			}
			expect([...ids].sort()).toEqual(
				teardownParts(sys)
					.map((p) => p.id)
					.sort(),
			)
		}
		expect(seen.size).toBe(106)
	})
	it('restores the belt phase of the alternator across whole crank cycles', () => {
		const s = { ...setup('bay'), paused: true }
		const p = poseFromLink(s, {})
		p.drive.inputAngle += 4 * Math.PI * 13
		expect(reopen(s, p).drive.inputAngle).toBeCloseTo(p.drive.inputAngle, 7)
	})
})
