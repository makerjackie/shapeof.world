import { standardAtmosphere } from './atmosphere'
import { clamp } from './descent'
import { altitudeOf, RETURNING_STAGE, stepPlanar, type Planar } from './flight-model'
import { referenceMission, retrogradeAngle, sampleMission } from './mission'
import { BOOSTER_LENGTH, GRID_FIN } from './rocket-geometry'

/** Rigid body in free rotation. A tap stands for a fixed angular impulse.
 * Time here is presentation time. One second shows four seconds of flight.
 * Positive rotation moves the upper end left in the picture. */
export const PULSE_RATE = Math.PI * 0.225
export const START_ANGLE = -Math.PI * 0.315
export const TURN = 2.84
export const PULSE_TIME = 0.18
export type Side = -1 | 1

export class Attitude {
	angle: number
	steps: number
	private impulses: Array<{ side: Side; age: number }> = []
	constructor(angle = START_ANGLE, steps = 0) {
		this.angle = angle
		this.steps = steps
	}
	get rate() {
		let w = this.steps
		for (const p of this.impulses) w -= p.side * (1 - p.age / PULSE_TIME)
		return w * PULSE_RATE
	}
	fire(side: Side) {
		if (Math.abs(this.steps + side) > 3) return false
		this.steps += side
		this.impulses.push({ side, age: 0 })
		return true
	}
	advance(dt: number) {
		if (dt <= 0) return
		this.angle += dt * this.steps * PULSE_RATE
		// Integrate the missing triangle of each finite-duration impulse. Equal
		// opposite pulses cancel even if the second tap arrives before cutoff.
		for (const p of this.impulses) {
			const width = Math.min(PULSE_TIME - p.age, dt)
			this.angle -= width * p.side * PULSE_RATE * (1 - (p.age + width * 0.5) / PULSE_TIME)
			p.age += width
		}
		this.impulses = this.impulses.filter((p) => p.age < PULSE_TIME)
	}
	get turning() {
		return this.steps !== 0 || this.impulses.length > 0
	}
}

// Same starting conditions on both paths. We compare a proxy for the external
// heating at a common height — no assumptions about thermal mass or wall °C.
export function heatingIndex(h: number, speed: number) {
	return Math.sqrt(standardAtmosphere(h).density) * Math.abs(speed) ** 3
}
const ENTRY_END = 38_000
const ENTRY_WINDOW = 5
export const ENTRY_SECONDS = ENTRY_WINDOW

function entryPath(lit: boolean) {
	const flight = referenceMission()
	const first = sampleMission(flight, flight.entryBurn.start)
	let p: Planar = { x: first.x, y: first.y, vx: first.vx, vy: first.vy, m: first.mass }
	const path: Array<{ t: number; h: number; speed: number; mass: number }> = []
	const dt = 0.02
	const command = (s: Planar) => (lit ? { engines: 3, throttle: 1, angle: retrogradeAngle(s) } : { engines: 0, throttle: 0, angle: 0 })
	for (let i = 0; i < 1200; i++) {
		const h = altitudeOf(p)
		path.push({ t: i * dt, h, speed: Math.hypot(p.vx, p.vy), mass: p.m })
		if (h <= ENTRY_END) return path
		p = stepPlanar(p, dt, command, RETURNING_STAGE)
	}
	throw Error('Entry path missed the comparison altitude')
}

function atHeight(path: ReturnType<typeof entryPath>, h: number) {
	let left = 0,
		right = path.length - 1
	while (right - left > 1) {
		const mid = (right + left) >> 1
		if (path[mid].h > h) left = mid
		else right = mid
	}
	const a = path[left],
		b = path[right],
		k = clamp((a.h - h) / (a.h - b.h))
	return { speed: a.speed + (b.speed - a.speed) * k, mass: a.mass + (b.mass - a.mass) * k, t: a.t + (b.t - a.t) * k }
}
export function compareEntry() {
	const on = entryPath(true),
		off = entryPath(false)
	const high = on[0].h
	const reference = heatingIndex(ENTRY_END, atHeight(off, ENTRY_END).speed)
	return (lit: boolean, elapsed: number) => {
		// Synchronise *altitude*, not time. The unpowered stage gets there first.
		const u = clamp(elapsed / ENTRY_WINDOW)
		const h = high + (ENTRY_END - high) * (1.26 * u - 0.26 * u * u)
		const without = atHeight(off, h)
		const state = lit ? atHeight(on, h) : without
		const heat = heatingIndex(h, state.speed)
		return { ...state, h, ratio: heat / heatingIndex(h, without.speed), heat: heat / reference }
	}
}

export const MAX_FIN = (27 * Math.PI) / 180
export const DRIFT = 235
/** Illustrative one-axis control law. The longitudinal motion comes from the
 * original mission. Superpose the transverse fin force, aerodynamic restoring
 * moment and lateral drag. During final braking assume lateral velocity decays
 * with constant deceleration to zero. Distances are measured relative to the
 * otherwise predicted landing point. */
export function gridForecast() {
	const mission = referenceMission()
	const remaining = 11,
		dt = 0.05
	const samples = Array.from({ length: Math.round(remaining / dt) }, (_, i) =>
		sampleMission(mission, mission.landing.ignition - remaining + (i + 0.5) * dt),
	)
	const arm = GRID_FIN.hingeHeight - BOOSTER_LENGTH * 0.47
	const area = 2 * GRID_FIN.width * GRID_FIN.span
	const stoppingTime = mission.landing.touchdown - mission.landing.ignition
	function estimate(input: number) {
		const angle = MAX_FIN * clamp(input, -1, 1)
		let x = 0,
			v = 0,
			pitch = 0,
			rate = 0,
			peak = 0
		for (const s of samples) {
			const lift = area * s.dynamicPressure * 0.58 * Math.sin(2 * angle)
			const acc = (lift * arm) / ((s.mass * BOOSTER_LENGTH ** 2) / 12) - 3.8 * rate - 6.6 * pitch
			rate += dt * acc
			pitch += dt * rate
			if (Math.abs(pitch) > Math.abs(peak)) peak = pitch
			const drag = (s.dynamicPressure * RETURNING_STAGE.referenceArea * 0.9 * v) / s.speed
			const dv = ((lift - drag) * dt) / s.mass
			x += dt * (v + 0.5 * dv)
			v += dv
		}
		return { angle, lean: peak, miss: x + 0.5 * v * stoppingTime - DRIFT, v }
	}
	let l = 0,
		r = 1
	for (let i = 0; i < 25; i++) {
		const mid = (l + r) * 0.5
		if (estimate(mid).miss < 0) l = mid
		else r = mid
	}
	return { estimate, aim: (l + r) * 0.5, altitude: samples[0].altitude, speed: samples[0].speed }
}
