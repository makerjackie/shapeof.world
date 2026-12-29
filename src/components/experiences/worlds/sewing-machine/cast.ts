import { AXLE, CATCH, CLOTH, DEG, ENTERED, PITCH, SHUTTLE_R, blade, distance, ease, mix, type Point } from './model.ts'

// Section through the inner race. The guard includes the two bobbin flanges
// and the spring screws. Both the solid and the clearance tests use it.
export const CASE = { back: -4.7, face: 5.1, radius: 13.45 }
export const RACE = { back: -6.08, face: 7.49, stop: Math.PI - 2 * (135 * DEG - CATCH) }
export const SET = 235 * DEG

export function between(a: Point, b: Point, q: number): Point {
	return [mix(a[0], b[0], q), mix(a[1], b[1], q), mix(a[2], b[2], q)]
}

// A rounded route through fairleads. Trim a limited amount of each adjacent
// straight, so a receding support cannot make the strand double back.
type Support = [point: Point, trim: number]
export function fairlead(start: Point, stops: Support[], end: Point, resolution = 6) {
	const points: Point[] = [start]
	const append = (p: Point) => {
		if (distance(p, points.at(-1)!) > 1e-9) points.push(p)
	}
	for (let i = 0; i < stops.length; i++) {
		const [p, r] = stops[i],
			a = stops[i - 1]?.[0] ?? start,
			b = stops[i + 1]?.[0] ?? end
		if (r === 0) {
			append(p)
			continue
		}
		const u = between(p, a, Math.min(0.465, r / Math.max(1e-12, distance(a, p))))
		const v = between(p, b, Math.min(0.465, r / Math.max(1e-12, distance(b, p))))
		for (let j = 0; j <= resolution; j++) {
			const t = j / resolution
			append(between(between(u, p, t), between(p, v, t), t))
		}
	}
	append(end)
	return points
}

// Union Special, figures 15–20. The stop lags the nose. The bight first
// slips along the blade, then follows the stop to six o'clock. The rising
// take-up lever draws it off the nose, through the gap to the retainer.
export function carrier(phase: number) {
	const d = phase / DEG
	const nose = 2 * (phase - CATCH)
	const u = nose + RACE.stop
	const carried = u < -0.44 ? 0 : u < 0.44 ? (u + 0.44) ** 2 / 1.76 : u
	const slip = ease((d - 154) / 37)
	const angle = mix(carried + (0.057 - RACE.stop) * slip, 6.126, ease((d - 190) / 9))
	const clearance = blade(Math.max(0, (nose - angle) * SHUTTLE_R)).inner
	const r = Math.min(16.052, clearance - 0.182)
	const release = ease((d - 194) / 7)
	const bottom = mix(AXLE + r * Math.cos(angle), -2.46, release)
	const forward = mix(-r * Math.sin(angle), 2.12, release)
	return { angle, r, bottom, forward, release }
}

// The same contact point drives the red bight and the rise of the lower
// thread. Rotate the tangent of the latter from vertical to along the seam.
export function junction(d: number, tail: number, foot: number) {
	const lift = ease((d - 207) / 26)
	const turn = (ease((d - 208) / 18) * Math.PI) / 2
	const y = mix(-1.8, foot - CLOTH * 0.48, lift)
	const z = mix(0.87, tail, lift)
	return { lift, turn, y, z }
}

export function bottomThread(phase: number, tail: number, foot: number): Point[] {
	const d = phase / DEG
	const { y, z, turn, lift } = junction(d, tail, foot)
	const c = Math.cos(turn),
		s = Math.sin(turn)
	const top = foot - CLOTH
	// The short portion at the lock is tangent to the inside of the bight.
	const shoulder = mix(0.64, 0.56, lift)
	const lead: Point = [0, y - shoulder * c, z - shoulder * s]
	const base: Point = [0, y + shoulder * c, z + shoulder * s]
	return fairlead(
		[4.16, AXLE + 6.48, 1.54],
		[
			[[5.87, AXLE + 7.47, 1.46], 0.56],
			[[6.51, -13.91, 1.83], 2.71],
			[[7.03, -3.21, 1.317], 8.42],
			[[0.096, -2.935, 1.071], 2.71],
			[lead, 0.59],
			[base, 0.45],
			[[0, mix(top - 0.14, top - 0.09, lift), Math.max(z + 0.71, tail + 1.05)], 0.55],
			[[0, top - 0.14, tail + PITCH - 0.48], 0.36],
		],
		[0.04, top + 0.41, tail + PITCH],
		8,
	)
}

const initial = ENTERED / DEG

/** Follow the eye-side leg along the rear face, under the stop, then
 * return over the front face on the side that runs to the last stitch.
 * The legs become the two sides of a small U around the bobbin thread. */
function encircle(phase: number, start: Point, hole: Point, foot: number) {
	const d = phase / DEG,
		tail = hole[2]
	const { bottom, forward, release } = carrier(phase)
	const { turn, y, z } = junction(d, tail, foot)
	const tight = ease((d - 198) / 12)
	const afterPoint = ease((d - 67) / 22)
	const back = mix(0.692, RACE.back, ease((d - 41) / 21))
	const front = mix(5.95, RACE.face, ease((d - 38) / 16))
	const radius = 0.251
	const a = mix(back, -radius, tight),
		b = mix(front, radius, tight)
	const bowY = mix(bottom, y, tight),
		bowZ = mix(forward, z, tight)
	const before = 1 - tight
	const rounding = ease((d - 54) / 36) * (1 - ease((d - 189) / 16))
	const corner = (1.07 + 3.31 * rounding) * (1 - tight)
	const low = mix(mix(bottom + 0.58, -8.67, ease((d - 43) / 11)), -3.33, release)
	const drape = ease((d - 58) / 19) * (1 - ease((d - 171) / 20))
	const rear: Point = [back, low - 2.85 * drape, -0.32 * afterPoint]
	const pivot: Point = [front, -3.36 - 0.96 * drape, -0.56]
	const top: Point = [-0.33, foot - 0.13, tail]
	const throat: Point = [0.668, mix(Math.min(start[1] - 0.52, -1.05), -1.03, afterPoint), 0]
	// Once clear of the basket the two unsupported shoulders flow into
	// the plate slot. The neck returns to the feed hole ahead of the bend.
	const draw = ease((d - 183) / 20)
	const neck = mix(tight, 1, draw)
	const eyeSide: Point = [top[0] - 0.69 * Math.sin(Math.PI * neck), top[1], top[2]]
	const down = Math.min(bowY + 0.182, -1.66)
	const shoulder = (x: number): Point => [x, down, mix(0.05, bowZ, 0.28)]
	const tuck = ease((d - 192) / 11)
	const seated = ease((d - 205) / 5)
	const slot = between([-0.667, -1.546, tail * 0.48], top, seated)
	const stops: Support[] = [
		[[0.726, start[1] - 0.015, 0], 0.086],
		[between(throat, eyeSide, neck), 0.52],
		[
			between([mix(0.664, -0.82, afterPoint) - 2.52 * drape, low + 3.15 * drape, -0.08 * drape], slot, neck),
			mix(1.97 + 2.1 * drape, 0.815, neck),
		],
		[between(between(rear, shoulder(a), tuck), top, seated), 2.94 + 2.17 * drape],
		[[a, bowY, bowZ], corner],
	]
	// Keep the middle samples together while the yarn can bend around
	// the shoulders. Spread them onto the semicircle only as the loop
	// actually closes. Otherwise each neighbour pins a square corner.
	const gather = ease((d - 37) / 10) * (1 - ease((d - 199) / 10))
	for (let j = 1; j < 12; j++) {
		const f = (Math.PI * j) / 12
		const x = mix((a + b) * 0.5, a, Math.cos(f) * (1 - 0.998 * gather))
		const bend = radius * Math.sin(f) * tight
		stops.push([[x, bowY - bend * Math.sin(turn), bowZ + bend * Math.cos(turn)], 0])
	}
	stops.push([[b, bowY, bowZ], corner])
	stops.push([
		between(between(pivot, shoulder(b), tuck), [0.326, foot - 0.287, tail], tight * tight),
		(2.24 + 0.36 * drape) * Math.sqrt(before),
	])
	stops.push([
		between([1.037, -1.25, -0.426], [mix(0.51, 0.361, tight), foot - mix(0.127, 0.195, tight), tail], neck),
		0.57 * before,
	])
	return fairlead(start, stops, hole, 5)
}

// Preserve arclength order when the loop starts riding up the hook. The
// landmarks at the underside and outer cheek of the eye stay put.
function initialBend(start: Point, entry: Point[], i: number): Point {
	const p = entry[i]
	const lift = start[1] - entry[0][1]
	return [p[0], p[1] + lift * Math.max(0, 1 - i / 3.75) ** 2, p[2]]
}
export function overCase(phase: number, start: Point, hole: Point, foot: number, entry: Point[]) {
	const route = encircle(phase, start, hole, foot)
	const w = ease((phase / DEG - initial) / 5.7)
	if (w >= 1) return route
	// The steep portion of the eye sits behind the radial lip, the broad
	// portion is already in front of the lip. Keep those sides distinct.
	const n = entry.length - 1
	const p = entry[n]
	// Match landmarks on the two curves, retaining *all* original vertices
	// as the cheek starts rolling. The first segment remains behind the tip.
	const profile: [number, number][] = []
	const marks = [
		[0, 0],
		[6, 2],
		[18, 2.12],
		[24, 3],
		[30, 8],
		[36, 19],
		[42, 28],
		[48, 55],
		[54, 88],
		[59, n],
	]
	for (let k = 1; k < route.length - 1; k++) {
		let j = 1
		while (j + 1 < marks.length && k > marks[j][0]) j++
		const [a, v] = marks[j - 1],
			[b, u] = marks[j]
		profile.push([k, mix(v, u, (k - a) / (b - a))])
	}
	const result: Point[] = [start]
	let pos = 0
	for (const [k, t] of profile) {
		const stop = Math.max(pos, t)
		for (let j = Math.floor(pos) + 1; j < stop; j++) {
			result.push(between(initialBend(start, entry, j), between(route[k - 1], route[k], (j - pos) / (stop - pos)), w))
		}
		const j = Math.floor(stop)
		const e = between(initialBend(start, entry, j), initialBend(start, entry, Math.min(n, j + 1)), stop - j)
		result.push(between(e, route[k], w))
		pos = stop
	}
	if (pos < n) result.push(between(p, route.at(-2)!, w))
	result.push(hole)
	return result
}
