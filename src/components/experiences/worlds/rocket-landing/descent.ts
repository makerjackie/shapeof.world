import { ambientPressure, P0 } from './atmosphere'
import { legDeployment, referenceMission } from './mission'
import { heldMoment, PilotRun, pilotSetup } from './play-mode'
import { footDrop } from './rocket-geometry'
import { MISSION } from './vehicle-spec'

export const CHAPTERS = ['drop', 'flip', 'entry', 'steer', 'burn', 'fire', 'home'] as const
export type Chapter = (typeof CHAPTERS)[number]
export const FLOW = 0.69
export const LEAD = 2.45
export const AFTER = 3.6
export const TURN_PREVIEW = 1.34
export const MAX_MS = 180
export const EXAMPLE_MS = 100

export function clamp(x: number, min = 0, max = 1) {
	return Math.max(min, Math.min(max, x))
}

export function smooth(a: number, b: number, value: number) {
	const u = clamp((value - a) / (b - a))
	return u * u * (3 - 2 * u)
}

// Give the last few milliseconds enough room under a finger. The integrator
// still gets milliseconds, never a screen coordinate or a guessed verdict.
export function ignitionOffset(position: number) {
	const u = clamp(position, -1, 1)
	return Math.round(13 * u + (MAX_MS - 13) * u ** 3) || 0
}

export function ignitionPosition(ms: number) {
	let a = -1,
		b = 1
	for (let i = 0; i < 20; i++) {
		const u = (a + b) / 2
		if (13 * u + (MAX_MS - 13) * u ** 3 < ms) a = u
		else b = u
	}
	return (a + b) / 2
}

export function plumeShape(height: number) {
	const expansion = 1 - Math.sqrt(ambientPressure(Math.max(0, height)) / P0)
	return { width: 1 + 1.85 * expansion, brightness: 1 - 0.83 * expansion, length: 1 + expansion * 0.2 }
}

export type Flight = PilotRun & { ignition: number; outcomeTime: number; outcome: 'landed' | 'climb' | 'crash' }

export function createDescent() {
	const setup = { ...pilotSetup(referenceMission()), heldThrottle: FLOW }
	const moment = heldMoment(setup)
	function fly(offsetMs: number) {
		const run = new PilotRun(setup, 1)
		run.ignite(moment.best + clamp(Math.round(offsetMs), -MAX_MS, MAX_MS) / 1000)
		run.finish()
		if (run.ignition == null || run.outcomeTime == null || !run.outcome || run.outcome === 'unlit' || run.outcome === 'dry') {
			throw new Error('Ignition is outside the comparison range')
		}
		return run as Flight
	}
	const ideal = fly(0)
	const start = ideal.ignition - LEAD
	const end = ideal.outcomeTime + AFTER
	const early = fly(-EXAMPLE_MS)
	const late = fly(EXAMPLE_MS)
	return { moment, early, ideal, late, fly, start, end }
}

export type Descent = ReturnType<typeof createDescent>

export function sample(run: Flight, t: number) {
	const point = run.pointAt(t)
	const legs = legDeployment(t, run.outcomeTime - MISSION.legsLead, MISSION.legsDuration)
	// The stored height is the remaining fall to contact, not nozzle clearance.
	const height = point.h + footDrop(legs)
	return { ...point, height, legs, since: t - run.outcomeTime }
}

// Keep the first ignition and the last four seconds at normal speed.
export function timeRate(run: Flight, time: number) {
	return 1 + 3 * smooth(1.3, 4, time - run.ignition) * smooth(4, 8, run.outcomeTime - time)
}
