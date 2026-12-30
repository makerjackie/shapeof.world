/** All lengths in mm, all biological times in ms. See SOURCES.md for the approximations. */
export const SCENES = ['peach', 'eyes', 'leap', 'wings', 'brain', 'signal', 'dodge'] as const
export type View = (typeof SCENES)[number]

export function initialScene(shared: Record<string, string>): View {
	// Only accept the key of this edition. In particular the old atlas and replay arrive on the peach.
	return SCENES.find((id) => id === shared.macro) ?? 'peach'
}
export const RAD = Math.PI / 180
export const SLOW = 300
export const PUSH_MS = 3.33
export const START_MS = -PUSH_MS - 1
export const DOWNSTROKE_MS = -PUSH_MS + 0.67
export const FIRST_HZ = 277
export const CRUISE_HZ = 218
export const STOP_MS = 2.72
export const TAKEOFF_SECONDS = ((STOP_MS - START_MS) * SLOW) / 1000
export const LAUNCH_SECONDS = 0.215
export const RETURN_SECONDS = 1.18

export function wingPhase(ms: number) {
	const cycles = (Math.max(0, ms) * FIRST_HZ) / 1000
	return 0.53 + Math.min(cycles, 3) + (Math.max(0, cycles - 3) * CRUISE_HZ) / FIRST_HZ
}
export const clamp = (x: number) => Math.min(1, Math.max(0, x))
export const mix = (a: number, b: number, t: number) => a + (b - a) * t
export function ease(a: number, b: number, x: number) {
	const t = clamp((x - a) / (b - a))
	return t * t * (3 - 2 * t)
}

/** Card & Dickinson (JEB 2008), Fig. 7. Approximate readings of the red mean traces,
 * relative to the start of extension. The zero of time is last middle-tarsus contact.
 * t, horizontal and vertical COM displacement, change in roll, pitch, yaw in degrees. */
const TAKEOFF = [
	[-PUSH_MS, 0, 0, 0, 0, 0],
	[-3, 0.005, 0.01, -0.8, 0.5, 0.4],
	[-2.5, 0.03, 0.03, -1.5, 1.3, 0.9],
	[-2, 0.055, 0.07, -1.1, 2.1, 1.9],
	[-1.5, 0.11, 0.12, 0.6, 3.5, 3],
	[-1, 0.18, 0.2, 3, 5.4, 4.6],
	[-0.5, 0.29, 0.32, 6.4, 7.9, 6.5],
	[0, 0.43, 0.46, 10.4, 10.5, 8.5],
	[0.5, 0.59, 0.62, 15, 13.4, 10.8],
	[1, 0.76, 0.79, 20, 16.2, 13.2],
	[1.5, 0.93, 0.96, 25, 18.9, 15.8],
	[2, 1.1, 1.13, 29.8, 21.4, 18.5],
	[3, 1.43, 1.46, 36.5, 26.6, 23.3],
	[4, 1.76, 1.77, 41.8, 30.1, 28.8],
	[5, 2.06, 2.06, 45.4, 33.2, 34],
	[8, 2.99, 2.85, 46.6, 40.7, 49.9],
	[10, 3.45, 3.57, 46, 48, 55.5],
] as const
export function jump(ms: number) {
	let i = 1
	while (i < TAKEOFF.length - 1 && ms > TAKEOFF[i][0]) i++
	const a = TAKEOFF[i - 1],
		b = TAKEOFF[i]
	const t = clamp((ms - a[0]) / (b[0] - a[0]))
	const at = (j: 1 | 2 | 3 | 4 | 5) => mix(a[j], b[j], t)
	return { travel: at(1), rise: at(2), roll: at(3) * RAD, pitch: at(4) * RAD, yaw: at(5) * RAD }
}

/** Fry, Sayaman & Dickinson (2005) Fig. 4A. Free-flight curves at 1/20 cycle.
 * Stroke position, deviation, chord rotation (paper's angle of attack), degrees. */
const WING = [
	[86, 21, -7],
	[82, 22, 29],
	[71, 18, 62],
	[54, 13, 67],
	[35, 8, 61],
	[15, 5, 58],
	[-5, 3, 54],
	[-23, 2, 46],
	[-38, 5, 37],
	[-49, 9, 26],
	[-55, 13, 11],
	[-57, 15, -17],
	[-51, 14, -58],
	[-38, 6, -79],
	[-17, -2, -66],
	[7, -4, -53],
	[31, 0, -49],
	[53, 5, -48],
	[71, 12, -44],
	[82, 17, -32],
] as const
export function wingAngles(cycles: number) {
	const phase = (cycles - Math.floor(cycles)) * WING.length,
		i = Math.floor(phase) % WING.length
	const a = WING[i],
		b = WING[(i + 1) % WING.length]
	const at = (j: number) => mix(a[j], b[j], phase - Math.floor(phase)) * RAD
	return { sweep: at(0), deviation: at(1), rotation: at(2) }
}

/** An approaching object on one side of the picture maps to a direction
 * in the tangent plane of the peach. Our example always jumps directly away. */
export function away(dx: number, dy: number, azimuth: number) {
	if (Math.hypot(dx, dy) < 0.04) {
		dx = -0.9
		dy = -0.25
	}
	const n = Math.hypot(dx, dy)
	return {
		x: (-dx * Math.cos(azimuth) + dy * Math.sin(azimuth)) / n,
		z: (-dx * Math.sin(azimuth) - dy * Math.cos(azimuth)) / n,
	}
}
export type Direction = ReturnType<typeof away>

/** Relative COM and middle-foot movements. The two feet can step together
 * towards a head-on threat. Side-on, the body leans away over planted feet. */
export function prepare(dir: Direction, amount: number) {
	const forward = Math.max(0, -dir.x),
		back = Math.max(0, dir.x)
	return {
		bodyX: amount * (0.16 * back - 0.1 * forward),
		bodyZ: amount * 0.11 * dir.z,
		feetX: amount * (-0.35 * back + 0.1 * forward),
	}
}

// The slider controls the time scale of the film, never the biological data.
export function slowdown(value: number) {
	return Math.max(1, Math.round(360 ** (1 - clamp(value / 100))))
}
export const EYE_SWEEP_SECONDS = 0.365
export const EYE_SLOW = 7
export function palmPosition(seconds: number, fly: boolean) {
	const u = clamp(seconds / (EYE_SWEEP_SECONDS * (fly ? EYE_SLOW : 1)))
	const instant = fly ? Math.floor(u * 17) / 17 : u
	return ease(0, 1, instant)
}

// Timings from the same head-fixed preparation, measured relative to a GF spike.
// The visual sequence before it has no timestamps. Its length is for legibility.
export const GF_LEG_MS = 0.9
export const GF_LIFT_MS = 2
export const FAST_ESCAPE_MS = 30.1
export const FLASH_AT = 2.66
export const SPIKE_SLOW = 900
export const LEG_AT = FLASH_AT + (GF_LEG_MS * SPIKE_SLOW) / 1000
export const LIFT_AT = FLASH_AT + (GF_LIFT_MS * SPIKE_SLOW) / 1000
export const SIGNAL_END = LIFT_AT + 0.5

export type Trial = { phase: 'start' | 'wait' | 'early' | 'cue' | 'hit' | 'done'; scores: number[] }
export const freshTrial = (): Trial => ({ phase: 'start', scores: [] })
export function scoreTrial(scores: number[], start: number, press: number): Trial {
	if (press <= start || !Number.isFinite(press - start)) return { phase: 'early', scores }
	const next = [...scores, Math.max(1, Math.round(press - start))]
	return { phase: next.length === 3 ? 'done' : 'hit', scores: next }
}
