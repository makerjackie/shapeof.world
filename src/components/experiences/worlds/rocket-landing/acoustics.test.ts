import { describe, expect, it } from 'vitest'
import { ignitionArrival, LISTENER, propagationTime, soundField } from './acoustics'
import { standardAtmosphere } from './atmosphere'
import type { Shot } from './camera'
import { createDescent } from './descent'
import { gridForecast } from './passage'
import { attempt, trialSetup } from './practice'

const { ideal, start } = createDescent()
const intro: Shot = { chapter: 'drop', run: ideal, offset: 0, time: start }
describe('synthesised sound cues', () => {
	it('keeps the quiet straight descent and follows either direction of the fin without igniting', () => {
		const { estimate, aim } = gridForecast()
		const steer = (u: number) => soundField({ ...intro, chapter: 'steer', fin: estimate(u) }, false, Infinity)
		const straight = steer(0), aligned = steer(aim), full = steer(1)
		expect(straight.wind).toBe(.3)
		expect(aligned.wind).toBeGreaterThanOrEqual(.49)
		expect(aligned.wind).toBeLessThan(.54)
		expect(full.wind).toBeGreaterThan(aligned.wind)
		expect(full.wind).toBeLessThan(.69)
		expect(steer(-1)).toEqual(full)
		expect(full.motor + full.impact + full.pass).toBe(0)
	})
	it('delays engine noise by integrating time of flight to the deck', () => {
		expect(propagationTime(0)).toBeCloseTo(LISTENER / standardAtmosphere(0).speedOfSound, 10)
		expect(propagationTime(4900)).toBeGreaterThan(4900 / standardAtmosphere(0).speedOfSound)
		expect(propagationTime(4900)).toBeLessThan(4901 / standardAtmosphere(4900).speedOfSound)
		const t = ignitionArrival(intro)
		expect(t - ideal.ignition).toBeGreaterThan(14)
		expect(t - ideal.ignition).toBeLessThan(16)
		expect(soundField({ ...intro, time: t - 0.002 }, true, t).motor).toBe(0)
		expect(soundField({ ...intro, time: t + 0.23 }, true, t).motor).toBeGreaterThan(0.14)
	})
	it('uses the new distance at a manual ignition and cuts to sea after contact', () => {
		const s = trialSetup(1)
		const a = attempt(s, s.aim)
		const shot: Shot = { ...intro, chapter: 'fire', attempt: a, time: s.aim }
		const t = ignitionArrival(shot)
		expect(t - s.aim).toBeCloseTo(0.255, 2)
		expect(soundField(shot, true, t).motor).toBe(0)
		expect(soundField({ ...shot, time: t + 0.1 }, true, t).motor).toBeGreaterThan(0)
		const after = soundField({ ...shot, time: a.end }, false, t)
		expect(after.sea).toBeGreaterThan(0.8)
		expect(after.motor + after.rush + after.fire + after.impact).toBe(0)
		expect(ignitionArrival({ ...shot, attempt: attempt(s, null) })).toBe(Infinity)
	})
	it('lets the landing thump reach the deck listener, then leaves the surf on the still', () => {
		const t = ignitionArrival(intro)
		const contact = ideal.outcomeTime + propagationTime(1.5)
		const hear = (seconds: number) => soundField({ ...intro, chapter: 'home', time: contact + seconds }, true, t)
		expect(hear(-0.001).impact).toBe(0)
		expect(hear(0.003).impact).toBeGreaterThan(0.45)
		expect(hear(0.167).impact).toBeGreaterThan(0.13)
		expect(hear(0.28).impact).toBeLessThan(0.04)
		expect(hear(9.6)).toMatchObject({ motor: 0, impact: 0, rush: 0, sea: 1 })
	})
	it('keeps the vacuum silent, wind at the pass and steam near impact', () => {
		const t = ignitionArrival(intro)
		expect(Object.values(soundField({ ...intro, chapter: 'flip' }, true, t)).every((x) => x === 0)).toBe(true)
		expect(soundField({ ...intro, time: start + 1 }, true, t).pass).toBeGreaterThan(0.98)
		expect(soundField({ ...intro, time: start + 1 }, false, t).pass).toBe(0)
		expect(soundField({ ...intro, time: ideal.outcomeTime - 0.1 }, true, t).rush).toBeGreaterThan(0.78)
		expect(soundField({ ...intro, chapter: 'home', time: ideal.outcomeTime + 1 }, false, t).sea).toBe(1)
	})
})
