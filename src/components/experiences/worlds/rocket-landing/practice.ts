import { clamp, smooth } from './descent'
import { COAST, MERLIN_PROPULSION, RETURNING_STAGE, stepVertical, type Burn, type Vertical } from './flight-model'
import { BODY_RADIUS, BOOSTER_LENGTH, footDrop, legFoot, STATIONS } from './rocket-geometry'
import { DRONESHIP, LANDING } from './vehicle-spec'

// A short, independent terminal approach for real-time practice. The long
// descent and the fixed-flow experiment use a different initial condition.
const DT = 0.02
const MIN = MERLIN_PROPULSION.minThrottle
const TARGET_SPEED = 1.25
const START: Vertical = { h: 190, v: -12, m: 27900 }
export const HEADING = 0.47
export const TRIES = 4
const lever = legFoot(1).radial
const feet = STATIONS.map((a) => [lever * Math.cos(a - HEADING), lever * Math.sin(a - HEADING)])

export function deckPose(time: number, trial: number) {
	const phase = (trial - 1) * 1.68
	const a = 0.878 * time + phase,
		b = 0.732 * time + 1.7 - phase
	// The two long-wave frequencies in ocean.ts. Heave, roll and pitch
	// amplitudes are illustrative. Positive roll raises the starboard edge.
	const y = 0.46 * Math.sin(a) + 0.19 * Math.sin(b)
	const roll = 0.017 * Math.sin(a + 0.46) + 0.007 * Math.cos(1.44 * time - phase)
	const pitch = 0.009 * Math.sin(b - 0.78)
	const slopeX = Math.tan(roll) / Math.cos(pitch),
		slopeZ = -Math.tan(pitch)
	let top = -Infinity
	for (const [x, z] of feet) top = Math.max(top, y + x * slopeX + z * slopeZ)
	return { y, roll, pitch, top }
}
function deckSpeed(t: number, trial: number) {
	return (deckPose(t + 0.001, trial).top - deckPose(t - 0.001, trial).top) / 0.002
}
export type Result = 'landed' | 'climb' | 'crash'
type Knot = Vertical & { t: number }
type Contact = { outcome: Result; time: number; speed: number; gap: number; state: Knot; trace: Knot[] }
function integrate(p: Knot, dt: number, cmd: Burn): Knot {
	return { ...stepVertical(p, dt, cmd, RETURNING_STAGE), t: p.t + dt }
}
function between(a: Knot, b: Knot, time: number): Knot {
	const f = clamp((time - a.t) / (b.t - a.t || 1))
	return { h: a.h + f * (b.h - a.h), v: a.v + f * (b.v - a.v), m: a.m + f * (b.m - a.m), t: time }
}
function pathAt(path: Knot[], t: number) {
	let l = 0,
		r = path.length - 1
	while (r - l > 1) {
		const m = (l + r) >> 1
		if (path[m].t > t) r = m
		else l = m
	}
	return between(path[l], path[r], t)
}
function gap(p: Knot, trial: number) {
	return p.h - deckPose(p.t, trial).top
}
function terminal(first: Knot, trial: number, flow: number, keep = false): Contact {
	const trace: Knot[] = []
	if (keep) trace.push(first)
	const cmd = flow ? { engines: 1, throttle: flow } : COAST
	let p = first
	const sink = (a: Knot) => deckSpeed(a.t, trial) - a.v
	for (let i = 0; i < 1000; i++) {
		const next = integrate(p, DT, cmd)
		const turn = flow > 0 && sink(next) <= 0
		if (turn || gap(next, trial) <= 0) {
			// Locate the minimum clearance first. Checking only samples can skip
			// a brief touch in the same step as the turn.
			const root = (limit: number, value: (k: Knot) => number) => {
				let lo = 0,
					hi = limit
				for (let k = 0; k < 21; k++) {
					const mid = (lo + hi) * 0.5
					if (value(integrate(p, mid, cmd)) > 0) lo = mid
					else hi = mid
				}
				return integrate(p, hi, cmd)
			}
			const end = turn ? root(DT, sink) : next
			const climb = gap(end, trial) > 0
			const state = climb ? end : root(end.t - p.t, (x) => gap(x, trial))
			if (keep) trace.push(state)
			const speed = Math.max(0, sink(state))
			const outcome = climb ? 'climb' : speed <= LANDING.safeTouchdownSpeed ? 'landed' : 'crash'
			return { trace, state, speed, outcome, time: state.t, gap: Math.max(0, gap(state, trial)) }
		}
		p = next
		if (keep) trace.push(p)
	}
	throw Error('Terminal descent did not reach a turning point or the deck')
}

// Negative means that more thrust is required. A positive turn clearance
// means that the stage reversed direction with the engine still burning.
function margin(first: Knot, trial: number, flow: number) {
	const hit = terminal(first, trial, flow)
	return hit.outcome === 'climb' ? hit.gap + 1 : TARGET_SPEED - hit.speed
}

export function trialSetup(trial: number) {
	const unlit = terminal({ ...START, t: 0 }, trial, 0, true)
	const coast = (t: number) => pathAt(unlit.trace, t)
	let low = 0,
		high = unlit.time
	for (let i = 0; i < 16; i++) {
		const t = (low + high) * 0.5
		if (margin(coast(t), trial, 0.764) > 0) low = t
		else high = t
	}
	const aim = (low + high) * 0.5
	return { trial, aim, mark: coast(aim).h, coast, unlit }
}
export type Trial = ReturnType<typeof trialSetup>

export function attempt(setup: Trial, ignition: number | null) {
	const { trial, coast, unlit } = setup
	const at = ignition === null ? unlit.time : clamp(ignition, 0, unlit.time)
	const fired = at < unlit.time
	let flow = 0
	let hit = unlit
	if (fired) {
		const first = coast(at)
		// A single ignition with an automatically selected, physically bounded
		// valve setting. No extra impulses once the choice is made.
		let lo = MIN,
			hi = 1
		if (margin(first, trial, lo) >= 0) hi = lo
		else if (margin(first, trial, hi) <= 0) lo = hi
		else
			for (let i = 0; i < 16; i++) {
				const mid = (lo + hi) * 0.5
				if (margin(first, trial, mid) > 0) hi = mid
				else lo = mid
			}
		flow = (lo + hi) * 0.5
		hit = terminal(first, trial, flow, true)
	}
	const { time, speed, outcome, gap: clearance } = hit
	const trace = hit.trace
	if (outcome === 'climb') {
		for (let j = 0; j < 200; j++) trace.push(integrate(trace[trace.length - 1], DT, { engines: 1, throttle: flow }))
	}
	const end = time + (outcome === 'landed' ? 3.7 : outcome === 'climb' ? 4 : 7.4)
	const litAt = (t: number) => fired && t >= at && (t < time || outcome === 'climb')
	function sample(t: number) {
		const deck = deckPose(t, trial)
		const since = t - time
		const point = t < at || !fired ? coast(t) : pathAt(trace, t)
		const flying = since < 0 || outcome === 'climb'
		const damage = outcome === 'crash' && !flying ? impact(since, speed, deck) : null
		const legs = damage?.legs ?? smooth(0.84, 3.73, t)
		const settle = flying ? 0 : smooth(0, 0.32, since)
		// Follow the deck after contact. The high foot touches first, the
		// remaining feet settle as the stage takes up deck roll and pitch.
		const landingHeight = deck.top + (deck.y - deck.top) * settle + footDrop(legs) - 0.11 * Math.sin(Math.PI * settle)
		const y = damage ? damage.y : flying ? point.h + footDrop(legs) : landingHeight
		return { t, point, y, since, deck, legs, damage, settle, lit: litAt(t) }
	}
	return { setup, trial, ignition: fired ? at : null, flow, time, speed, clearance, outcome, end, litAt, sample }
}
export type Attempt = ReturnType<typeof attempt>

/** Post-impact pose, not a structural failure prediction. The landing gear
 * folds as the skirt comes down. The body tips, crosses the gunwale and
 * disappears below the waterline. Impact speed changes the timing. */
function impact(elapsed: number, speed: number, deck: ReturnType<typeof deckPose>) {
	const u = elapsed * (0.94 + 0.22 * clamp(speed / 45))
	const crush = smooth(0, 0.34, u)
	const legs = 1 - 0.91 * smooth(0, 0.65, u)
	const skid = smooth(2.38, 5.78, u)
	const tip = clamp((u - 0.16) / 3.1)
	const angle = 0.13 * crush + 1.425 * (0.34 * tip + 0.66 * tip * tip) + 0.72 * smooth(3.25, 5.6, u)
	const x = 1.9 * crush + 35 * skid
	// Support the wall of the cylinder at the rail as it pivots. Once
	// the trailing end leaves the deck the whole skirt can enter the sea.
	const rail = DRONESHIP.deckWidth / 2
	const slope = Math.tan(deck.roll) / Math.cos(deck.pitch)
	const deckY = deck.y + Math.min(rail, x) * slope
	const sin = Math.sin(angle),
		cos = Math.cos(angle)
	const support = BODY_RADIUS + 0.14
	const height = footDrop(1) * (1 - crush) + (0.14 + support * sin) * crush
	const atEdge = (support + Math.max(rail - x, 0) * (slope * sin - cos)) / Math.max(sin, 0.5)
	const y = Math.max(deckY + height + (deck.top - deck.y) * (1 - crush), deckY + atEdge) - 17 * smooth(4.54, 6.75, u)
	const fire = smooth(0.08, 0.4, u) * (1 - smooth(2.4, 4.7, u))
	// The immersed length grows from the crown towards the engines.
	// Resolve the contact with mean sea level, ignoring individual ripples.
	const clearance = y + DRONESHIP.freeboard - BODY_RADIUS * sin
	const depth = -clearance - BOOSTER_LENGTH * cos
	const pierce = x + sin * clamp(clearance / Math.max(-cos, 0.001), 0, BOOSTER_LENGTH)
	const spray = smooth(0, 2.75, depth) * (1 - smooth(5.45, 6.87, u))
	return { legs, crush, u, angle, x, y, fire, spray, pierce }
}
