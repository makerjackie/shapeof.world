import * as T from 'three'

import { clamp, LEAD, sample, smooth, TURN_PREVIEW, type Chapter, type Flight } from './descent'
import { START_ANGLE } from './passage'
import { HEADING, type Attempt } from './practice'
import { BODY_RADIUS, BOOSTER_LENGTH, footDrop, GRID_FIN } from './rocket-geometry'
import { supportedHeight, touchdown } from './touchdown'

export type Shot = {
	chapter: Chapter
	run: Flight
	offset: number
	time: number
	angle?: number
	leftAge?: number
	leftAngle?: number
	rightAge?: number
	rightAngle?: number
	braking?: boolean
	entry?: { h: number; heat: number; speed: number }
	fin?: { angle: number; miss: number; lean: number }
	attempt?: Attempt
	returnProgress?: number
	titleFloor?: number
}
export const SUN_AZIMUTH = -0.58
export const SUN_ELEVATION = 0.058

// Projection of a transverse ring, bounded by its upper and nearest
// points. The camera tracks sideways along its own X axis, so that offset
// cancels out of the two coordinates used here.
function crownHeight(v: Pick<View, 'lean' | 'yaw' | 'tilt' | 'target' | 'altitude' | 'fov' | 'span'>) {
	const c = Math.cos(v.tilt), s = Math.sin(v.tilt)
	const vertical = Math.cos(v.lean), toward = -Math.sin(v.lean) * Math.sin(v.yaw - HEADING)
	const up = c * vertical - s * toward, depth = s * vertical + c * toward
	const k = 2 * Math.tan((v.fov * Math.PI) / 360)
	const dy = v.altitude - v.target
	const rim = (y: number, r: number) => {
		const high = dy * c + y * up + r * Math.sqrt(1 - up * up)
		const near = dy * s + y * depth + r * Math.sqrt(1 - depth * depth)
		return Math.max(0, high) / (v.span - k * near)
	}
	const tip = Math.hypot(GRID_FIN.hingeRadius + GRID_FIN.root + GRID_FIN.span, GRID_FIN.width / 2)
	return Math.max(rim(BOOSTER_LENGTH + 0.1, BODY_RADIUS + 0.29), rim(GRID_FIN.hingeHeight + 0.25, tip))
}

export function compose(shot: Shot, width: number, height: number) {
	const { run, time, chapter } = shot
	const point = sample(run, time)
	const portrait = width < 0.92 * height
	const short = height < 500
	const aspect = width / height
	const core = chapter === 'burn'
	const home = chapter === 'home'
	const near = smooth(178, 0, point.h)
	const zoom = smooth(-LEAD, 2.1, time - run.ignition)
	const coast = 1 - smooth(0, 6, time - run.ignition)
	const deck = home || core
	const reveal = deck ? 1 : near
	// Use a slightly longer lens at sea level. Keep the sun just clear of
	// the tank on both phone and wide screens by moving the camera, never the sun.
	const fov = 32 - 5 * reveal - 3 * Number(home)
	const yaw = -SUN_AZIMUTH + Math.atan((portrait ? 0.255 * aspect : 0.25) * 2 * Math.tan((fov * Math.PI) / 360))
	const compact = portrait && height < 730
	const clear = portrait ? (compact ? 0.334 : 0.29) : short ? 0.177 : 0.103
	const deckY = portrait ? (short ? 0.776 : 0.8) : short ? 0.74 : 0.763
	const highSpan = (portrait ? 105 : 89) - (portrait ? (compact ? 10 : 14) : short ? 12 : 17) * zoom
	const lowSpan = (portrait ? (compact ? 108 : 99) : short ? 87 : 81) + 11 * smooth(2, 37, point.h)
	// Frame the entire rebound before it starts so its height can be read
	// against a stationary deck. Leave room for both the headline and steps.
	const apex = core && run.stop ? run.pointAt(run.outcomeTime + TURN_PREVIEW).h : 0
	const coreSpan = (BOOSTER_LENGTH + footDrop(1) + Math.max(apex, point.h)) / (deckY - clear - 0.01)
	const span = core
		? Math.max(portrait ? 133 : 111, coreSpan)
		: home
			? portrait
				? compact
					? 106
					: 94
				: short
					? 89
					: 79
			: T.MathUtils.lerp(highSpan, lowSpan, near)
	const centerX = portrait ? (core ? 0.643 : 0.525) : core ? 0.708 : 0.654
	const filmY = (portrait ? 0.546 : 0.424) - 0.013 * coast
	const target = core ? 32 : home ? 24.5 : Math.max(24.5, point.height + 23.5 - 6.8 * near)
	const follow = T.MathUtils.lerp(filmY, deckY - (target - (deck ? 0 : point.h * 0.55)) / span, reveal)
	const safe = clear + (point.height + BOOSTER_LENGTH - target) / span
	const centerY = 0.5 * (follow + safe + Math.hypot(follow - safe, 0.023))
	// A lower portrait camera places the sun below the last line of copy.
	const deckTilt = portrait ? 0.025 : 0.064
	const tilt = core ? 0.005 : home ? deckTilt : T.MathUtils.lerp(-0.107, 0.038, near)
	const lean = 0.164 * (1 - smooth(0, 10, time - run.ignition)) + 0.022 * (1 - near)
	const light = point.firing ? smooth(0, 0.16, time - run.ignition) : 0
	const v = {
		// Numeric tracks let a new move start partway through a previous one.
		space: 0,
		high: 0,
		glide: 0,
		cold: 0,
		heat: 0,
		fins: 1,
		deflection: 0,
		obstacle: 0,
		roll: 0,
		pitch: 0,
		heave: 0,
		stroke: 0,
		dip: 0,
		dawn: 0,
		x: 0,
		aimX: 0,
		bend: 0,
		gear: 0,
		fire: 0,
		spray: 0,
		pierce: 0,
		splashTime: 0,
		guide: 0,
		mark: 0,
		distance: 0,
		lock: 0,
		close: 0,
		wake: 0,
		extra: 0,
		leftAge: 1,
		rightAge: 1,
		leftAngle: 0,
		rightAngle: 0,
		flyby: 0,
		drift: 0,
		span,
		yaw,
		fov,
		centerX,
		centerY,
		target,
		tilt,
		lean,
		altitude: point.height,
		legs: point.legs,
		light,
		throttle: point.throttle,
		since: point.since,
		time,
		trails: Number(core),
		crew: Number(home),
		stress: run.outcome === 'crash' ? smooth(0, 0.16, point.since) : 0,
	}
	if (chapter === 'drop') {
		const age = time - run.ignition + LEAD
		// The camera first sees a falling stage from below. The engine bell,
		// tank and interstage pass in succession; it then looks down over the sea.
		const approach = smooth(0, 1.03, age)
		const away = smooth(1.02, 2.58, age)
		const sweep = approach * (1 - away)
		const catchUp = smooth(1.17, 2.64, age)
		const behind = smooth(2.7, 5.9, age)
		const dive = smooth(1.29, 2.44, age) * (1 - behind)
		const gate = 1 - smooth(1.95, 4.8, age)
		const first = portrait ? (compact ? 102 : 94) : short ? 91 : 81
		const wide = portrait ? 12.6 : 7.8
		v.span = T.MathUtils.lerp(first, wide, approach) * (1 - away) + away * T.MathUtils.lerp(portrait ? 75 : 62, span, behind)
		v.span += dive * (portrait ? 12 : short ? 18 : 12)
		v.fov = 32 + 7 * sweep + 15 * dive + (fov - 32) * behind
		v.tilt = T.MathUtils.lerp(-0.433, 0.006, smooth(0.619, 1.33, age)) * (1 - behind) + 0.92 * dive + tilt * behind
		v.yaw += 0.035 * sweep
		v.centerX += sweep * (portrait ? 0.052 : 0.085)
		v.centerY = T.MathUtils.lerp(portrait ? (compact ? 0.58 : 0.56) : short ? 0.46 : 0.417, centerY, behind)
		// Track along local Y. Compensation in screen X keeps the close-up
		// on the tank instead of looking past the tilted interstage.
		const followUp = portrait ? 23.5 + 17.5 * smooth(0.08, 1, age) : 23.5 - 13 * smooth(0.04, 0.66, age) + 36 * smooth(0.62, 1.32, age)
		const offset = (followUp - 23.5) * (1 - catchUp)
		v.target += offset
		v.aimX = -Math.sin(lean) * (offset + (portrait ? 1 : 0.44) * 23.5 * sweep) * Math.cos(v.yaw - HEADING)
		v.close = sweep
		if (portrait) {
			// Look up along the tank as it passes under the headline. Allow
			// the lower stage to leave frame, never the top of the interstage.
			v.tilt -= 0.396 * smooth(0.17, 0.89, age) * (1 - smooth(1.01, 1.56, age))
			const limit = Math.max(clear, shot.titleFloor ?? 0) + crownHeight(v)
			v.centerY = 0.5 * (limit + v.centerY + Math.hypot(v.centerY - limit, 0.022))
		}
		v.flyby = dive
		v.cold = Math.max(0.74 * gate, 0.54 * (1 - smooth(3.5, 13, age)))
	}
	if (home) {
		const p = shot.returnProgress ?? 1,
			u = smooth(0, 1, p)
		v.crew = smooth(0.61, 0.84, p)
		v.lock = smooth(0.27, 0.64, p)
		v.wake = smooth(0.45, 1, p)
		v.dawn = smooth(0.16, 0.91, p)
		// Keep the crown clear even when coming from an unsuccessful
		// attempt. The last second of braking needs more headroom than
		// the slow pull-back from the secured stage.
		v.span += 1.62 * point.h - (portrait ? 4 : 3) * (1 - u)
		v.tilt -= 0.014 * (1 - u)
	}
	if (chapter === 'flip') {
		const lean = shot.angle ?? START_ANGLE
		const available = portrait ? Math.max(compact ? 98 : 89, 50.8 / aspect) : Math.max(short ? 81 : 66, 86 / aspect)
		Object.assign(v, {
			space: 1,
			cold: 1,
			altitude: 94800,
			target: 94823.5,
			centerX: portrait ? 0.5 : 0.674,
			centerY: portrait ? (compact ? 0.592 : 0.557) : short ? 0.481 : 0.469,
			span: available,
			tilt: -0.072,
			fov: 30,
			lean,
			light: 0,
			throttle: 0,
			legs: 0,
			fins: 0,
			leftAge: shot.leftAge ?? 1,
			leftAngle: shot.leftAngle ?? 0,
			rightAge: shot.rightAge ?? 1,
			rightAngle: shot.rightAngle ?? 0,
		})
	}
	if (chapter === 'entry') {
		const h = shot.entry?.h ?? 45596
		Object.assign(v, {
			high: 1,
			cold: 1,
			altitude: h,
			target: h + 20,
			centerX: portrait ? 0.543 : 0.665,
			centerY: portrait ? (compact ? 0.574 : 0.542) : short ? 0.478 : 0.439,
			span: portrait ? (compact ? 106 : 95) : short ? 89 : 76,
			tilt: -0.175,
			fov: 33,
			lean: portrait ? -0.325 : -0.51,
			legs: 0,
			heat: shot.entry?.heat ?? 0,
			light: shot.braking ? smooth(0, 0.28, time) : 0,
			throttle: 1,
			extra: 1,
			fins: 1,
			drift: time,
		})
	}
	if (chapter === 'steer') {
		const h = 9347
		Object.assign(v, {
			glide: 1,
			cold: 1,
			altitude: h,
			target: h + 41,
			centerX: portrait ? 0.47 : 0.612,
			centerY: portrait ? (compact ? 0.548 : 0.518) : short ? 0.432 : 0.414,
			tilt: portrait ? 1.176 : short ? 1.144 : 1.117,
			fov: portrait ? 51 : 44,
			span: portrait ? (compact ? 27 : 25) : short ? 22 : 19.55,
			lean: (portrait ? -0.114 : -0.173) + (shot.fin?.lean ?? 0) * (portrait ? 2 : 2.42),
			light: 0,
			throttle: 0,
			legs: 0,
			deflection: shot.fin?.angle ?? 0,
			distance: shot.fin?.miss ?? 0,
		})
	}
	if (chapter === 'fire' && shot.attempt) {
		const a = shot.attempt,
			p = a.sample(time),
			d = p.damage
		const falling = d ? smooth(0.26, 3.15, d.u) : 0
		const h = p.y
		const reference = a.outcome === 'climb' && p.since > 0 ? a.sample(a.time).y : h
		const gain = smooth(75, 3, reference)
		const high = smooth(5, 194, reference)
		const authored = (portrait ? (compact ? 124 : 111) : short ? 101 : 84) + (portrait ? 29 : short ? 45 : 49) * high
		const ydeck = portrait ? 0.782 : short ? 0.732 : 0.757
		const hold = reference + 22 + 2.25 * gain
		const tilt = (portrait ? 0.832 : 0.691) * (1 - gain) + 0.074 * gain + 0.137 * high + 0.15 * falling
		const fov = 30 + 33 * high + 11 * (1 - gain)
		// In perspective the head and the feet have different depth.
		// Fit the projected distance between the top of the booster and
		// deck centre inside the available band, solving for the span.
		const c = Math.cos(tilt),
			k = 2 * Math.sin(tilt) * Math.tan((fov * Math.PI) / 360)
		const b = Math.max(0, hold),
			n = h + BOOSTER_LENGTH + 1 - hold
		const gap = ydeck - (portrait ? (compact ? 0.35 : 0.297) : short ? 0.18 : 0.109)
		const u = ((b + n) * c) / gap - k * (b - n)
		const minimum = 0.5 * (u + Math.hypot(u, 2 * k * Math.sqrt(n * b)))
		const span = 0.5 * (authored + minimum + Math.hypot(authored - minimum, 7)) + (portrait ? 61 : 4) * falling
		const centred = ydeck - (b * c) / (span + k * b)
		Object.assign(v, {
			altitude: h,
			target: T.MathUtils.lerp(hold, 8, falling),
			span,
			centerX: portrait ? 0.497 : 0.662,
			centerY: T.MathUtils.lerp(centred, portrait ? 0.627 : 0.54, falling),
			yaw: yaw - 0.21 + 0.36 * falling,
			tilt,
			fov,
			heave: p.deck.y,
			roll: p.deck.roll,
			pitch: p.deck.pitch,
			obstacle: 1,
			lean: 0.043 * (1 - gain),
			x: d?.x ?? 0,
			aimX: d ? Math.min(33, d.x + 17 * falling) : 0,
			bend: d?.angle ?? 0,
			gear: d?.crush ?? 0,
			legs: p.legs,
			fire: d?.fire ?? 0,
			spray: d?.spray ?? 0,
			pierce: d?.pierce ?? 0,
			splashTime: d?.u ?? 0,
			extra: 0,
			light: p.lit ? smooth(0, 0.122, time - (a.ignition ?? time)) : 0,
			throttle: a.flow,
			guide: (a.ignition === null || time < a.ignition) && p.since < 0 ? 1 : 0,
			mark: a.setup.mark + footDrop(1),
			since: p.since,
			stress: 0,
			drift: p.settle,
		})
	}
	const landing = shot.attempt ?? run
	if ((chapter === 'drop' || chapter === 'fire' || core || home) && v.since >= 0 && landing.outcome === 'landed') {
		const speed = shot.attempt?.speed ?? run.touchdown?.speed ?? 0
		const response = touchdown(v.since, speed)
		v.stroke = response.stroke
		v.heave -= response.sink
		v.altitude = v.heave + supportedHeight(v.pitch, v.roll, v.drift, v.stroke)
		v.dip = response.dip
	}
	return v
}

export type View = ReturnType<typeof compose>

export function dissolve(a: View, b: View, u: number) {
	if (u <= 0) return { ...a }
	if (u >= 1) return { ...b }
	// Never run a splash backwards. Keep the lens on the ship as the
	// last visible part of the crashed stage clears the rail. The next
	// descent comes from above the frame, with a clean set of legs.
	if (a.gear === 1 && a.splashTime > 3.26 && b.gear === 0) {
		const clear = a.altitude < -5.5 ? 0 : 0.21
		if (u < clear) {
			const k = smooth(0, clear, u)
			return {
				...a,
				x: a.x + (37 - a.x) * k,
				bend: T.MathUtils.lerp(a.bend, 2.27, k),
				altitude: T.MathUtils.lerp(a.altitude, -14, k),
				light: 0,
				fire: a.fire * (1 - k),
				spray: a.spray * (1 - k),
				splashTime: a.splashTime + 2 * k,
			}
		}
		u = (u - clear) / (1 - clear)
		a = {
			...a,
			x: 0,
			bend: 0,
			gear: 0,
			fire: 0,
			spray: 0,
			splashTime: 0,
			obstacle: 0,
			legs: b.legs,
			altitude: a.target + a.span * 0.94,
			light: 0,
		}
	}
	const view = { ...b }
	for (const key of Object.keys(b) as Array<keyof View>) view[key] = T.MathUtils.lerp(a[key], b[key], u)
	return view
}

export function frameCamera(camera: T.PerspectiveCamera, view: View, width: number, height: number, reduced = false) {
	const target = view.target - (reduced ? 0 : view.dip)
	const range = view.span / (2 * Math.tan((view.fov * Math.PI) / 360))
	const horizontal = range * Math.cos(view.tilt)
	camera.fov = view.fov
	const trackX = view.aimX * (view.close > 0 ? Math.cos(view.yaw) : 1)
	const trackZ = view.close > 0 ? -view.aimX * Math.sin(view.yaw) : 0
	camera.position.set(
		trackX + horizontal * Math.sin(view.yaw),
		target + range * Math.sin(view.tilt),
		trackZ + horizontal * Math.cos(view.yaw),
	)
	camera.lookAt(trackX, target, trackZ)
	camera.setViewOffset(width, height, width * (0.5 - view.centerX), height * (0.5 - view.centerY), width, height)
	camera.updateMatrixWorld()
}
