import { standardAtmosphere } from './atmosphere'
import type { Shot } from './camera'
import { LEAD, sample, smooth } from './descent'

// A listener 18 m from the centre of the deck. Integrate slowness over a
// straight path through the standard atmosphere. This is a time of flight
// in simulation seconds, including during the accelerated middle section.
export const LISTENER = 18
export function propagationTime(altitude: number) {
	const h = Math.max(0, altitude)
	let inverse = 0
	const layers = 12
	for (let i = 0; i < layers; i++) inverse += 1 / standardAtmosphere((h * (i + 0.5)) / layers).speedOfSound
	return (Math.hypot(h, LISTENER) * inverse) / layers
}

export function ignitionArrival(shot: Shot) {
	const { run, attempt } = shot
	if (attempt) {
		const t = attempt.ignition
		if (t === null) return Infinity
		const { y, deck } = attempt.sample(t)
		return t + propagationTime(y - deck.y)
	}
	return run.ignition + propagationTime(sample(run, run.ignition).height)
}

export function soundField(shot: Shot, playing: boolean, arrival: number) {
	const { chapter, time, attempt, run } = shot
	const air = { wind: 0, pass: 0, sea: 0, motor: 0, rush: 0, impact: 0, water: 0, fire: 0 }
	if (chapter === 'flip') return air
	if (chapter === 'home' && time >= run.outcomeTime + 0.36) return { ...air, sea: 1 }
	if (chapter === 'steer') {
		// Keep the quiet straight descent. Follow the same angle factor as
		// the fin force in gridForecast, whichever way the fin turns.
		const load = Math.abs(Math.sin(2 * (shot.fin?.angle ?? 0)))
		return { ...air, wind: 0.3 + 0.47 * load }
	}
	if (chapter === 'entry')
		return {
			...air,
			wind: playing ? 0.23 + 0.66 * smooth(420, 1200, shot.entry?.speed ?? 0) : 0,
			motor: playing && shot.braking ? 0.125 * smooth(0.23, 0.46, time) : 0,
		}
	const point = attempt?.sample(time)
	const h = point ? point.y - point.deck.y : sample(run, time).height
	const age = time - run.ignition + LEAD
	const near = smooth(660, 10, h)
	const since = point?.since ?? time - run.outcomeTime
	const result = attempt?.outcome ?? run.outcome
	const touch = result !== 'climb' && since >= 0
	const cutoff = attempt ? attempt.time : (run.cutoff?.t ?? run.touchdown?.t ?? Infinity)
	const trail = time - cutoff - propagationTime(2)
	const arrived = smooth(0, 0.085, time - arrival) * (result === 'climb' ? 1 : 1 - smooth(0, 0.09, trail))
	air.sea = 0.04 + 0.86 * near
	if (!playing) return air
	if (chapter === 'drop') {
		air.wind = touch ? 0 : 0.17 + 0.38 * (1 - near)
		air.pass = Math.exp(-(((age - 0.986) / 0.394) ** 2))
	}
	if (chapter === 'fire' && !touch) air.wind = 0.35 * (1 - near) + 0.091
	air.motor = arrived * (0.146 + 0.854 * Math.sqrt(76 / (76 + Math.max(0, h))))
	air.rush = air.motor * smooth(39, 1, h)
	if (touch) {
		const hit = since - propagationTime(1.5)
		if (hit >= 0)
			air.impact = result === 'crash'
				? Math.exp(-hit * 4.8)
				: 0.52 * Math.exp(-hit * 10.8) + 0.084 * Math.exp(-(((hit - 0.167) / 0.062) ** 2))
		air.fire = point?.damage?.fire ?? 0
		air.water = point?.damage?.spray ?? 0
	}
	return air
}
