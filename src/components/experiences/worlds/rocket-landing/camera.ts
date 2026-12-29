import * as T from 'three'

import { clamp, sample, smooth, TURN_PREVIEW, type Chapter, type Flight } from './descent'
import { BOOSTER_LENGTH, footDrop } from './rocket-geometry'

export type Shot = { chapter: Chapter; run: Flight; offset: number; time: number }
export const SUN_AZIMUTH = -0.58
export const SUN_ELEVATION = 0.058

export function compose(shot: Shot, width: number, height: number) {
	const { run, time, chapter } = shot
	const point = sample(run, time)
	const portrait = width < 0.92 * height
	const short = height < 500
	const aspect = width / height
	const core = chapter === 'burn'
	const home = chapter === 'home'
	const near = smooth(178, 0, point.h)
	const zoom = smooth(-1.25, 2.1, time - run.ignition)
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
	return {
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
}

export type View = ReturnType<typeof compose>

export function dissolve(a: View, b: View, u: number) {
	const view = { ...b }
	for (const key of Object.keys(b) as Array<keyof View>) view[key] = T.MathUtils.lerp(a[key], b[key], clamp(u))
	return view
}

export function frameCamera(camera: T.PerspectiveCamera, view: View, width: number, height: number) {
	const range = view.span / (2 * Math.tan((view.fov * Math.PI) / 360))
	const horizontal = range * Math.cos(view.tilt)
	camera.fov = view.fov
	camera.position.set(horizontal * Math.sin(view.yaw), view.target + range * Math.sin(view.tilt), horizontal * Math.cos(view.yaw))
	camera.lookAt(0, view.target, 0)
	camera.setViewOffset(width, height, width * (0.5 - view.centerX), height * (0.5 - view.centerY), width, height)
	camera.updateMatrixWorld()
}
