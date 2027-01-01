import { describe, expect, it } from 'vitest'
import { balanceWh, driveLink, HILL, HZ, readInputs } from '~/lib/drive-compare'
import { decodeShareState, encodeShareState, SHARE_STATE_PARAM } from '~/lib/share-state'
import { press } from '~/components/experiences/world-kit/steps'
import { clutchCutoff, compareBrakes, Descent, descentPose, readDescentView, views } from './descent'
import { journey, offersDemo, restoreSetup, route, sequence } from './journey'
import { finalDriveRatio } from './model'
import { VEHICLE_SPEC as S } from './vehicle-spec'

describe('same-hill gasoline playback', () => {
	it('only reopens one of the four supported inspection views', () => {
		for (const look of views) {
			expect(readDescentView(decodeShareState(encodeShareState({ look })))).toBe(look)
		}
		for (const look of ['', 'ENGINE', 'engine/axle', 'constructor', 'disc '.repeat(30)]) {
			expect(readDescentView({ look })).toBeUndefined()
		}
		expect(readDescentView({})).toBeUndefined()
	})

	it('keeps the EV reference at the chosen instant without changing any combustion motion', () => {
		for (const p of ['0', '0x27-42', '26', '98x9-26', '16']) {
			const a = new Descent({ p }), b = new Descent({ p, near: '1' })
			expect(a.near).toBe(false)
			expect(b.near).toBe(true)
			expect(a.run.last.metres).toBe(b.run.last.metres)
			for (const at of [b.run.peak.time, b.end * .5, b.end]) {
				a.seek(at)
				b.seek(at)
				expect(b.frame.ice).toEqual(a.frame.ice)
				expect(b.frame.recoveredWh).toBeLessThanOrEqual(a.frame.recoveredWh)
				const { heatGapWh, electricWorkWh } = compareBrakes(b.frame)
				expect(heatGapWh).toBeCloseTo(electricWorkWh - b.frame.ice.engineWh, 8)
				const incoming = decodeShareState(encodeShareState({ p, near: true, at: b.frame.time }))
				const restored = new Descent(incoming)
				expect(restored.frame).toEqual(b.frame)
				expect(restored.ended).toBe(b.ended)
				const shared = new Descent(decodeShareState(encodeShareState(b.share(true,1))))
				expect(shared.near).toBe(true)
				expect(shared.frame).toEqual(b.frame)
			}
		}
	})

	it('offers a clutch comparison only on adjacent moving ticks at the same positive demand', () => {
		for (const p of ['0', '2', '100x4-0', '0x100-100']) {
			expect(new Descent({ p }).cutoff, p).toBeUndefined()
		}
		for (const p of ['100', '0x27-42', '0x15-38x8-0x6-56']) {
			const replay = new Descent({ p })
			const { before, after } = replay.cutoff!
			expect(after.time - before.time).toBeCloseTo(1 / HZ, 10)
			expect(after.pedal).toBe(before.pedal)
			expect(after.brakeN).toBe(before.brakeN)
			expect(before.ice.rpm).toBeGreaterThanOrEqual(800)
			expect(after.ice.rpm).toBe(0)
			const a = descentPose(before), b = descentPose(after)
			expect(b.drive.outputRpm).toBeGreaterThan(0)
			expect(b.drive.outputRpm).toBeLessThan(800)
			expect(b.brake.pressureBar).toBeGreaterThan(a.brake.pressureBar)
			expect(after.ice.frictionN).toBe(after.brakeN)
			expect(clutchCutoff([before, { ...after, pedal: after.pedal - .02 }])).toBeUndefined()
			for (const f of [before, after, before]) {
				replay.seek(f.time)
				expect(replay.frame).toBe(f)
				const packed = encodeShareState(replay.share(true, 1, 'engine'))
				const restored = new Descent(decodeShareState(packed))
				expect(restored.frame.time).toBe(f.time)
				expect(restored.pose).toEqual(replay.pose)
			}
		}
	})

	it('separates the disc heat difference from energy stored in the EV', () => {
		for (const p of ['0', '100', '0x27-42', '0x19-70x4-0x5-56']) {
			const { frames, last } = new Descent({ p }).run
			for (const frame of frames.filter((_, i) => i % HZ === 0).concat(last)) {
				const { heatGapWh, electricWorkWh } = compareBrakes(frame)
				expect(heatGapWh).toBeCloseTo(electricWorkWh - frame.ice.engineWh, 6)
				expect(heatGapWh).toBeCloseTo(frame.ice.frictionWh - frame.frictionWh, 8)
			}
			if (p === '0') expect(compareBrakes(last).heatGapWh).toBe(0)
			if (p === '0x27-42') {
				expect(compareBrakes(last).heatGapWh).toBeGreaterThan(0)
				expect(Math.abs(compareBrakes(last).heatGapWh - last.recoveredWh)).toBeGreaterThan(1)
			}
		}
	})

	it('drives the cutaway from road travel, including release, reapplication and clutch opening', () => {
		const { run } = new Descent({ p: '0x15-38x8-0x6-56' })
		let coupled = 0, coasting = 0, low = 0
		for (const [i, frame] of run.frames.entries()) {
			const { drive, steering, brake } = descentPose(frame)
			expect(Math.abs(balanceWh(frame).combustionError)).toBeLessThan(1e-6)
			expect(drive.speedKmh).toBeCloseTo(frame.speedKmh, 9)
			expect(drive.gear).toBe(4)
			expect(drive.outputAngle).toBeCloseTo(frame.metres / S.wheels.radius * finalDriveRatio(), 9)
			expect(steering.carrierAngle).toBeCloseTo(frame.metres / S.wheels.radius, 9)
			expect(steering.planetSpinAngle).toBe(0)
			expect(steering.planetSpinRpm).toBe(0)
			expect(steering.carrierRpm).toBeCloseTo(drive.wheelRpm, 9)
			expect(steering.drivePinionRpm).toBeCloseTo(drive.outputRpm, 9)
			expect(brake.wheelAngle).toBe(steering.wheelAngles.frontRight)
			expect(brake.request).toBe(frame.pedal)
			expect(brake.totalTorqueNm / S.wheels.radius).toBeCloseTo(frame.ice.frictionN, 6)
			expect(brake.discC).toBe(frame.ice.brakeC)
			expect(frame.ice.engineN + frame.ice.frictionN).toBeCloseTo(frame.brakeN, 8)
			if (frame.ice.engaged) {
				expect(frame.ice.rpm).toBeCloseTo(drive.inputRpm, 9)
				expect(drive.clutchEngagement).toBe(1)
				coupled++
			} else {
				expect(frame.ice.rpm).toBe(0)
				expect(drive.clutchEngagement).toBe(0)
				if (frame.ice.frictionN > 0) low++
				else coasting++
			}
			if (i === 0) continue
			const prior = run.frames[i - 1]
			const rotation = (frame.metres - prior.metres) * finalDriveRatio() / S.wheels.radius
			expect(frame.ice.crankAngle - prior.ice.crankAngle).toBeCloseTo(prior.ice.engaged ? rotation : 0, 9)
		}
		expect(Math.min(coupled, coasting, low)).toBeGreaterThan(0)
	})

	it('moves smoothly inside one solver tick and rewinds heat, pressure and unwrapped phase together', () => {
		const replay = new Descent({})
		const peak = replay.run.peak
		replay.seek(peak.time)
		const a = replay.pose
		replay.seek(peak.time + 1e-6)
		expect(replay.pose.angle).toBeGreaterThan(a.angle)
		replay.seek(peak.time + .5 / HZ)
		const middle = replay.pose
		replay.seek(peak.time + 1 / HZ)
		expect(middle.angle).toBeGreaterThan(a.angle)
		expect(middle.angle).toBeLessThan(replay.pose.angle)
		expect(middle.drive.inputAngle - a.drive.inputAngle).toBeCloseTo((middle.angle - a.angle) * Math.PI / 180, 10)
		expect(middle.brake.discC!).toBeGreaterThan(a.brake.discC!)
		replay.seek(replay.end)
		const finish = replay.pose
		expect(finish.drive.wheelRpm).toBe(0)
		expect(finish.brake.discC!).toBeGreaterThan(23)
		replay.seek(0)
		expect(replay.pose.brake.discC).toBe(23)
		expect(replay.pose.brake.pressureBar).toBe(0)
		replay.seek(peak.time)
		expect(replay.pose).toEqual(a)
		replay.seek(replay.end)
		expect(replay.pose).toEqual(finish)
	})

	it('reopens at the selected instant using only bounded input, without trusting forged output', () => {
		for (const p of ['0', '100', '0x27-42', '0x42-94', '0x3-20x18-0x5-62']) {
			const replay = new Descent({ p })
			const link = driveLink('car-teardown', 'zh', replay.input)
			const url = new URL(link, 'http://localhost')
			const incoming = decodeShareState(url.searchParams.get(SHARE_STATE_PARAM))
			expect(incoming.step).toBe('descent')
			expect(readInputs(incoming)).toEqual(replay.input)
			for (const at of [0, replay.run.peak.time, replay.end]) {
				replay.seek(at)
				const packed = encodeShareState(replay.share(true, 10, 'disc'))
				expect(packed.length).toBeGreaterThan(0)
				expect(packed.length).toBeLessThan(240)
				const args = { ...decodeShareState(packed), gear: 'R', wh: '1e6', measured: '9000', rotor: 'NaN' }
				const restored = new Descent(args)
				expect(restoreSetup(new URLSearchParams(), args)).toMatchObject({ place: 'descent', gear: 4, paused: true, shown: true, slow: 10 })
				expect(restored.frame.metres).toBeCloseTo(replay.frame.metres, 8)
				expect(restored.frame.ice).toEqual(replay.frame.ice)
				expect(restored.ended).toBe(replay.ended)
				expect(restored.frame.metres).toBeLessThanOrEqual(HILL.end + 1e-6)
			}
		}
	})

	it('makes every press advance along the 13-stop route, with each optional visit returning to the route', () => {
		expect(sequence).toEqual(['whole', 'layers', 'spark', 'piston', 'bank', 'gear', 'shaft', 'tyre', 'turn', 'brake', 'workshop', 'free', 'restore'])
		const steps = (place: Parameters<typeof route>[0]) => route(place).map(id => ({
			id, chapter: journey[id].chapter, show: offersDemo(id) ? () => {} : undefined,
		}))
		for (const [i, id] of sequence.entries()) {
			expect(press(steps(id), id, false)).toBe(i === sequence.length - 1 ? 'leave' : i + 1)
		}
		for (const [id, next] of [['bay', 'spark'], ['diff', 'tyre'], ['descent', 'workshop'], ['spring', 'workshop']] as const) {
			const list = steps(id)
			expect(list).toHaveLength(sequence.length + 1)
			expect(press(list, id, true)).toBe(route(id).indexOf(next))
		}
		expect(press(steps('descent'), 'descent', false)).toBe('show')
	})
	it('keeps the original 98% replay distinct from a full battery on both legs of a shared drive', () => {
		for (const [args, soc] of [[{}, HILL.soc], [{ full: '1' }, HILL.soc], [{ near: '1' }, HILL.near], [{ near: '1', full: '1' }, 1]] as const) {
			const replay = new Descent({ ...args, p: '26' })
			replay.seek(replay.end)
			const again = new Descent(decodeShareState(encodeShareState(replay.share(true, 1, 'energy'))))
			expect(again.startSoc).toBe(soc)
			expect(again.full).toBe('full' in args)
			expect(again.frame).toEqual(replay.frame)
			if (soc === 1) expect(again.frame.recoveredWh).toBe(0)
		}
	})
})
