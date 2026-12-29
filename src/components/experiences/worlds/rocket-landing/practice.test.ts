import { describe, expect, it } from 'vitest'

import { engineMassFlow, MERLIN_PROPULSION, RETURNING_STAGE } from './flight-model'
import { minimumThrustToWeight } from './landing-burn'
import { attempt, deckPose, HEADING, trialSetup, TRIES } from './practice'
import { BODY_RADIUS, BOOSTER_LENGTH, footDrop, legFoot, STATIONS } from './rocket-geometry'
import { DRONESHIP, LANDING, STAGE1 } from './vehicle-spec'

const seas = Array.from({ length: TRIES }, (_, i) => trialSetup(i + 1))

describe('landing on a moving deck', () => {
	it('solves different ignition marks for four phases of the swell', () => {
		expect(seas).toHaveLength(4)
		expect(new Set(seas.map((s) => s.aim.toFixed(4))).size).toBe(4)
		for (const s of seas) {
			expect(s.aim).toBeCloseTo(3.625, 1)
			expect(s.mark).toBeCloseTo(s.coast(s.aim).h)
			expect(s.coast(0)).toMatchObject({ h: 190, v: -12, m: 27900 })
			expect(s.mark).toBeGreaterThan(82)
			expect(s.mark).toBeLessThan(84)
		}
	})
	it.each(seas.map((s) => s.trial))('meets the highest foot at a safe relative speed on try %i', (n) => {
		const s = seas[n - 1]
		const flight = attempt(s, s.aim)
		const contact = flight.sample(flight.time)
		expect(flight.outcome).toBe('landed')
		expect(flight.speed).toBeCloseTo(1.25, 1)
		expect(flight.flow).toBeCloseTo(0.764, 3)
		expect(contact.lit).toBe(false)
		expect(contact.point.h).toBeCloseTo(contact.deck.top, 6)
		const reach = legFoot(1).radial
		const { roll, pitch, y } = contact.deck
		for (const a of STATIONS) {
			const x = reach * Math.cos(a - HEADING),
				z = reach * Math.sin(a - HEADING)
			const gap = (contact.point.h - y) * Math.cos(pitch) * Math.cos(roll) - x * Math.sin(roll) + z * Math.sin(pitch) * Math.cos(roll)
			expect(gap).toBeGreaterThan(-1e-6)
		}
		const deckRate = (deckPose(flight.time + 0.0001, n).top - deckPose(flight.time - 0.0001, n).top) / 0.0002
		expect(deckRate - contact.point.v).toBeCloseTo(flight.speed, 5)
		const rest = flight.sample(flight.end)
		expect(rest.y - rest.deck.y).toBeCloseTo(footDrop(1), 6)
		expect(rest.settle).toBe(1)
		expect(rest.damage).toBeNull()
	})
	it('selects only one bounded throttle setting and classifies from contact', () => {
		for (const s of seas) {
			const results = new Set()
			for (let i = 0; i < 53; i++) {
				const a = attempt(s, i * 0.1)
				const p = a.sample(a.time)
				results.add(a.outcome)
				if (a.ignition !== null) {
					expect(a.flow).toBeGreaterThanOrEqual(MERLIN_PROPULSION.minThrottle)
					expect(a.flow).toBeLessThanOrEqual(1)
					expect(a.litAt(a.ignition - 0.001)).toBe(false)
					expect(a.litAt(a.ignition)).toBe(true)
					const propellant = engineMassFlow(MERLIN_PROPULSION, a.flow) * (a.time - a.ignition)
					expect(p.point.m).toBeCloseTo(s.coast(0).m - propellant, 5)
					expect(a.sample(a.end).point.m).toBeGreaterThan(STAGE1.dryMass)
					expect(minimumThrustToWeight(RETURNING_STAGE, p.point.m)).toBeGreaterThan(1)
				}
				if (a.outcome === 'climb') {
					expect(p.lit).toBe(true)
					expect(p.point.h - p.deck.top).toBeGreaterThan(0)
					expect(a.sample(a.time + 1).point.h).toBeGreaterThan(p.point.h)
				} else {
					expect(p.point.h).toBeCloseTo(p.deck.top, 5)
					expect(p.lit).toBe(false)
					expect(a.outcome === 'landed').toBe(a.speed <= LANDING.safeTouchdownSpeed)
				}
			}
			expect([...results]).toEqual(['climb', 'landed', 'crash'])
		}
	})
	it('keeps the falling cylinder above the deck edge and delays spray until the crown meets water', () => {
		const rail = DRONESHIP.deckWidth / 2
		for (const sea of seas) {
			const run = attempt(sea, 4.6)
			for (let dt = 0; dt < run.end - run.time; dt += 0.025) {
				const { damage, deck, y } = run.sample(run.time + dt)
				const { angle, x, spray, pierce } = damage!
				const sin = Math.sin(angle),
					cos = Math.cos(angle)
				const railY = deck.y + (rail * Math.tan(deck.roll)) / Math.cos(deck.pitch)
				if (x <= rail && angle >= 1.4) expect((y - railY) * sin + (rail - x) * cos).toBeGreaterThanOrEqual(BODY_RADIUS)
				const crown = y + BOOSTER_LENGTH * cos - BODY_RADIUS * sin
				if (crown >= -DRONESHIP.freeboard) expect(spray).toBe(0)
				if (spray > 0) {
					expect(pierce).toBeGreaterThan(rail)
					expect(pierce).toBeLessThanOrEqual(x + BOOSTER_LENGTH)
				}
			}
		}
	})
	it('shows crushed legs, fire, a tip, water and extinction in sequence', () => {
		for (const ignition of [4.1, 4.53, null, 9]) {
			const a = attempt(seas[0], ignition)
			expect(a.outcome).toBe('crash')
			expect(a.sample(a.time - 0.02).damage).toBeNull()
			expect(a.sample(a.time + 0.48).damage).toMatchObject({ crush: 1, fire: 1, spray: 0 })
			expect(a.sample(a.time + 2.1).damage!.angle).toBeGreaterThan(0.64)
			expect(a.sample(a.time + 4.3).damage!.spray).toBeGreaterThan(0.9)
			const end = a.sample(a.end)
			expect(end.damage!.x).toBeGreaterThan(26)
			expect(end.damage!.angle).toBeGreaterThan(Math.PI / 2)
			expect(end.y).toBeLessThan(-3.2)
			expect(end.damage).toMatchObject({ fire: 0, spray: 0 })
		}
	})
})
