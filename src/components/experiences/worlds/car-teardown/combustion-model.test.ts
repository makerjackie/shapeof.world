import { describe, expect, it } from 'vitest'
import { VEHICLE_SPEC } from './vehicle-spec'
import { cylinderState, ignitionAdvance, wrapDegrees } from './model'
import {
	ACCESSORY_RATIO,
	CAM_Y,
	CAM_Z,
	CHAIN_LINKS,
	ROLLER_RADIUS,
	TIMING,
	TOOTH_BEVEL,
	TOOTH_PROFILE,
	linkWidthScale,
	chamberFrame,
	gasNoiseRG,
	detachedRod,
	displayLanes,
	rearPlateOffset,
	rodCapPose,
	linkOffset,
	linkPosition,
	toothPhase,
} from './combustion-model'

const e = VEHICLE_SPEC.engine
const D = Math.PI / 180

describe('gas in the cutaway', () => {
	it('samples the same two noise slices as the original pair of repeating texture reads', () => {
		let seed = 38731
		const tile = Uint8Array.from({ length: 128 * 128 }, () => {
			seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
			return seed >>> 24
		})
		const rg = gasNoiseRG()
		expect(rg.length).toBe(tile.length * 2)
		expect(rg.filter((_, i) => i % 2 === 0)).toEqual(tile)
		const neighbour = tile.map((_, i) => tile[(i + 37) % 128 + 128 * ((Math.floor(i / 128) + 17) % 128)])
		expect(rg.filter((_, i) => i % 2 === 1)).toEqual(neighbour)
	})

	it('closes exactly on the CAD crown, including the clearance volume', () => {
		const area = (Math.PI * e.bore ** 2) / 4
		for (let angle = -20; angle < 740; angle += 11) {
			for (const n of e.firingOrder) {
				const frame = chamberFrame(angle, n, 2400)
				const state = cylinderState(angle, n, 2400)
				expect(frame.height * area).toBeCloseTo(state.gasVolume, 12)
				expect(frame.intake * e.timing.intake.maxLift).toBeCloseTo(state.intakeLift, 12)
				expect(frame.exhaust * e.timing.exhaust.maxLift).toBeCloseTo(state.exhaustLift, 12)
				expect(frame.fresh).toBeGreaterThanOrEqual(0)
				expect(frame.fresh).toBeLessThanOrEqual(1)
				expect(frame.height).toBeGreaterThan(Math.max(state.intakeLift, state.exhaustLift))
			}
		}
		expect(chamberFrame(180, 1, 800).height / chamberFrame(0, 1, 800).height).toBeCloseTo(10.5, 12)
	})

	it('ignites once per cylinder in 1–3–4–2 order and supports exact backward scrubbing', () => {
		for (const rpm of [800, 2400, 4300, 6500]) {
			for (const [index, n] of e.firingOrder.entries()) {
				const spark = index * 180 - ignitionAdvance(rpm)
				expect(chamberFrame(spark - 1, n, rpm).flash).toBe(0)
				expect(chamberFrame(spark - 1, n, rpm).heat).toBe(0)
				expect(chamberFrame(spark + 10, n, rpm).flash).toBeCloseTo(1, 12)
				expect(chamberFrame(spark + 30, n, rpm).heat).toBeGreaterThan(0.9)
				expect(chamberFrame(spark + 30, n, rpm).flash).toBe(0)
				expect(chamberFrame(spark + 30, n, rpm, -60).flash).toBe(0)
				expect(chamberFrame(spark + 720 + 10, n, rpm).flash).toBeCloseTo(1, 12)
			}
		}
	})

	it('catches an aliased spark even at the dim edges of the pulse', () => {
		for (const [rpm, step] of [
			[3000, 60],
			[6000, 30],
			[6500, 65],
		]) {
			const spark = -ignitionAdvance(rpm)
			for (const first of [0, 2, 10, 19, step - 1]) {
				const sample = spark + first
				expect(chamberFrame(sample, 1, rpm, step).flash).toBeGreaterThan(0.8)
				expect(chamberFrame(sample + step, 1, rpm, step).flash).toBe(0)
				expect(chamberFrame(sample, 1, rpm, -step).flash).toBe(chamberFrame(sample, 1, rpm, 0).flash)
			}
		}
	})

	it('keeps a single flash exposure when a fast frame skips the entire 20° pulse', () => {
		for (const [rpm, step] of [
			[3000, 60],
			[6500, 65],
		]) {
			const spark = -ignitionAdvance(rpm)
			expect(chamberFrame(spark + step - 1, 1, rpm, step).flash).toBeGreaterThan(0.7)
			expect(chamberFrame(spark + step - 1, 1, rpm, 0).flash).toBe(0)
			expect(chamberFrame(spark + step - 1, 1, rpm, 720).flash).toBe(0)
			expect(chamberFrame(spark + 2 * step - 1, 1, rpm, step).flash).toBe(0)
		}
	})
})

describe('CAD accessory drive and timing chain', () => {
	it('closes the two tangent runs and three arcs at integer pitch', () => {
		expect(TIMING.length).toBeCloseTo(0.85818, 5)
		expect(TIMING.pitch * e.timing.crankSprocketTeeth).toBeCloseTo(Math.PI * 2 * TIMING.radius, 12)
		expect(TIMING.pitch * e.timing.camSprocketTeeth).toBeCloseTo(Math.PI * 2 * TIMING.cam, 12)
		expect(linkPosition(0)).toEqual(linkPosition(CHAIN_LINKS))
		expect(linkPosition(0).y).toBeCloseTo(-TIMING.radius, 12)
		expect(linkPosition(CHAIN_LINKS / 2).y).toBeCloseTo(CAM_Y + TIMING.cam, 12)
		expect(linkPosition(linkOffset(1)).z).toBeLessThan(0)
		for (let i = 0; i < CHAIN_LINKS; i++) {
			const here = linkPosition(i),
				next = linkPosition(i + 1)
			const chord = Math.hypot(here.y - next.y, here.z - next.z)
			// A chord is shorter than its arc, by at most 0.42% at the crank.
			expect(chord / TIMING.pitch).toBeGreaterThan(0.9958)
			expect(chord / TIMING.pitch).toBeLessThanOrEqual(1 + 1e-10)
		}
	})

	it('keeps rollers centered between teeth on all three contact arcs', () => {
		for (const angle of [-45, 0, 40, 205, 720, 813]) {
			for (const side of [-1, 0, 1] as const) {
				const top = side ? (TIMING.length / 2 - side * CAM_Z) / TIMING.pitch : 0
				const index = Math.round(top - linkOffset(angle)) + linkOffset(angle)
				const point = linkPosition(index)
				const y = point.y - (side ? CAM_Y : 0),
					z = point.z - side * CAM_Z
				const theta = Math.atan2(z, y) - toothPhase(side) - (angle * D) / (side ? 2 : 1)
				const teeth = side ? e.timing.camSprocketTeeth : e.timing.crankSprocketTeeth
				// Pick a roller on the wrapped side of the top tangent for each cam.
				if (side && (index - top) * side > 0) continue
				expect(wrapDegrees((theta / D) * teeth, 360)).toBeCloseTo(180, 7)
			}
		}
	})

	it('interleaves inner and outer links without cutting into the teeth or pins', () => {
		const inside = linkWidthScale(0),
			outside = linkWidthScale(1)
		const center = 0.0018,
			half = 0.00045 / 2
		expect((center - half) * inside).toBeGreaterThan(0.0012 + 0.00013)
		expect((center - half) * outside).toBeGreaterThan((center + half) * inside)
		expect(CHAIN_LINKS % 2).toBe(0)
		for (const [r, count] of [
			[TIMING.radius, 20],
			[TIMING.cam, 40],
		]) {
			// Minimum distance from a pin centre to the first half of the
			// symmetric flank. Include the bevel's full projection.
			const flank = TOOTH_PROFILE.slice(0, 3).map(([u, h]) => {
				const a = ((u + 0.5) * Math.PI * 2) / count
				return [(r + h) * Math.cos(a) - r, (r + h) * Math.sin(a)]
			})
			for (let i = 0; i < flank.length - 1; i++) {
				const [x, y] = flank[i]
				const dx = flank[i + 1][0] - x,
					dy = flank[i + 1][1] - y
				const u = Math.max(0, Math.min(1, -(x * dx + y * dy) / (dx * dx + dy * dy)))
				expect(Math.hypot(x + u * dx, y + u * dy)).toBeGreaterThan(ROLLER_RADIUS + TOOTH_BEVEL)
			}
		}
	})

	it('does not reset the chain or alternator after a four-stroke cycle', () => {
		expect(linkOffset(720)).toBe(-40)
		expect(linkOffset(721) - linkOffset(719)).toBeCloseTo((-2 * 20) / 360, 12)
		expect((721 * ACCESSORY_RATIO - 719 * ACCESSORY_RATIO) * 0.038).toBeCloseTo(2 * 0.078, 12)
	})
})

describe('reversible CAD extraction', () => {
	it('keeps the connecting rods rigid and clears the cylinder at full travel', () => {
		for (const amount of [0, 0.15, 0.3, 0.5, 0.95, 1])
			for (let angle = 0; angle <= 360; angle += 9) {
				const s = cylinderState(angle, 1, 800)
				const rod = detachedRod(angle, s.pistonPosition, amount)
				expect(Math.hypot(s.pistonPosition - rod.y, rod.z)).toBeCloseTo(e.rodLength, 12)
				if (amount === 0) {
					expect(rod.y).toBeCloseTo(e.crankRadius * Math.cos(angle * D), 12)
					expect(rod.z).toBeCloseTo(e.crankRadius * Math.sin(angle * D), 12)
				}
				if (amount === 1) {
					expect(Math.abs(rod.z)).toBe(0)
					expect(rod.y + displayLanes(1)['piston-assemblies'][1] - 0.029).toBeGreaterThan(0.26)
				}
			}
	})
	it('releases the cap before the crank drops and clears the open fork at every phase', () => {
		let forkClearance = Infinity,
			capToPan = Infinity,
			maximumError = 0
		for (let frame = 0; frame <= 100; frame++) {
			const amount = frame / 100,
				lanes = displayLanes(amount)
			const lift = lanes['piston-assemblies'][1],
				sink = lanes.crankshaft[1]
			for (let angle = 0; angle < 360; angle += 15) {
				const s = cylinderState(angle, 1, 2400)
				const rod = detachedRod(angle, s.pistonPosition, amount, lanes)
				const cap = rodCapPose(angle, amount)
				const y = e.crankRadius * Math.cos(angle * D),
					z = e.crankRadius * Math.sin(angle * D)
				const dy = y + sink - rod.y - lift,
					dz = z - rod.z
				const axial = dy * Math.cos(rod.angle) + dz * Math.sin(rod.angle)
				const lateral = dz * Math.cos(rod.angle) - dy * Math.sin(rod.angle)
				// Closest point on the two open pads, including bearing shells.
				const distance = Math.hypot(Math.max(0, -axial), Math.max(0, 0.02012 - Math.abs(lateral)))
				forkClearance = Math.min(forkClearance, distance - 0.02)
				capToPan = Math.min(capToPan, cap.y + sink - 0.029 - (-0.124 + lanes['oil-pan'][1]))
				const cross = (z - cap.z) * Math.cos(cap.angle) - (y - cap.y) * Math.sin(cap.angle)
				maximumError = Math.max(maximumError, Math.abs(cross))
				if (frame === 0) expect(Math.hypot(cap.z - rod.z, cap.y - rod.y)).toBeLessThan(1e-10)
				if (frame === 20) expect(Math.hypot(cap.z - z, cap.y - y)).toBeGreaterThan(0.03)
			}
		}
		expect(forkClearance).toBeGreaterThan(0.0001)
		expect(capToPan).toBeGreaterThan(0.04)
		expect(maximumError).toBeLessThan(1e-10)
	})

	it('withdraws both end plates before the shaft moves down', () => {
		for (const amount of [0.2, 0.35, 0.8, 1]) {
			const o = displayLanes(amount)
			expect(0.226 + o['timing-cover'][0]).toBeGreaterThan(0.3)
			expect(-0.226 + rearPlateOffset(amount)).toBeLessThan(-0.288)
			expect(-0.256 + o.flywheel[0]).toBeLessThan(-0.249 + rearPlateOffset(amount))
			expect(0.127 + o['accessory-drive'][0]).toBeGreaterThan(0.249 + o['timing-cover'][0])
		}
	})
	it('separates the measured CAD extents above and below the block', () => {
		const o = displayLanes(1)
		expect(0.255 + o['piston-assemblies'][1]).toBeLessThan(0.26 + o['head-gasket'][1])
		expect(0.2615 + o['head-gasket'][1]).toBeLessThan(0.2615 + o['cylinder-head'][1])
		expect(0.366 + o['cylinder-head'][1]).toBeLessThan(0.2595 + o.valves[1])
		expect(0.338 + o.valves[1]).toBeLessThan(0.3285 + o['intake-camshaft'][1])
		expect(0.3815 + o['exhaust-camshaft'][1]).toBeLessThan(0.358 + o['cam-cover'][1])
		expect(0.418 + o['cam-cover'][1]).toBeLessThan(0.26 + o['ignition-coils'][1])
		expect(0.08 + o.crankshaft[1]).toBeLessThan(-0.125)
		expect(0.013 + o['main-bearing-caps'][1]).toBeLessThan(-0.08 + o.crankshaft[1])
		expect(-0.124 + o['oil-pan'][1]).toBeLessThan(-0.061 + o['main-bearing-caps'][1])
		expect(0.249 + o['timing-cover'][0]).toBeLessThan(0.246 + o['timing-chain'][0])
		expect(0.25 + o['timing-chain'][0]).toBeLessThan(0.261 + o['accessory-drive'][0])
		for (const v of Object.values(displayLanes(0))) expect(Math.hypot(...v)).toBe(0)
	})
})
