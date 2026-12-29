import { readBoolean, readNumber, readOption, type ShareState } from '~/lib/share-state'
import { clamp, ease, last } from './model'

export const sequence = ['turn', 'open', 'fit', 'press', 'reach', 'shake', 'tower'] as const
export type Chapter = (typeof sequence)[number]
export const kit = ['ludou', 'short-x', 'short-z', 'nidao', 'hua'] as const
export const kitLayer = [2, 3, 4, 6, 7] as const
// The second short arm and the tall longitudinal arm start a quarter turn out.
export const fitView = (built: number, lean = -1) =>
	built === kit.length - 1 && built === lean ? 2 : ease((built - 1) / 2)
export const detailAt = (pull: number) =>
	pull < 0.41 ? 'start' : pull < 0.666 ? 'long' : pull < 0.824 ? 'short' : pull < 0.933 ? 'pin' : 'wide'
export const rotated = (index: number) => index === 2 || index === 4
export type Pose = {
	chapter: Chapter
	yaw: number
	tilt: number
	zoom: number
	x: number
	y: number
	pull: number
	built: number
	lean: number
	finish: number
	action: number
	base: number
	slip: number
}
export function startPose(chapter: Chapter = 'turn'): Pose {
	const yaw = { turn: -0.635, open: -0.635, fit: -0.49, press: 0.898, reach: 1.178, shake: 1.009, tower: -0.36 }[
		chapter
	]
	const tilt = { turn: 0.282, open: 0.2, fit: 0.742, press: 0.123, reach: 0.115, shake: 0.157, tower: 0 }[chapter]
	return {
		chapter,
		yaw,
		tilt,
		x: 0,
		y: 0,
		zoom: 1,
		pull: 0,
		built: 0,
		lean: -1,
		finish: 0,
		action: chapter === 'tower' ? 1 : 0,
		base: 0,
		slip: 0,
	}
}
export const done = (p: Pose) => {
	switch (p.chapter) {
		case 'turn':
			return false
		case 'open':
			return p.pull >= 0.999
		case 'fit':
			return p.built === kit.length
		case 'press':
		case 'reach':
			return p.action >= 0.995
		case 'shake':
			return p.action === 1
		case 'tower':
			return true
	}
}
export function share(p: Pose) {
	const state: ShareState = {
		step: p.chapter,
		yaw: Math.atan2(Math.sin(p.yaw), Math.cos(p.yaw)),
		tilt: p.tilt,
		zoom: p.zoom,
		x: p.x,
		y: p.y,
	}
	switch (p.chapter) {
		case 'open':
			state.lift = p.pull
			break
		case 'fit':
			state.built = p.built
			state.lean = p.lean
			break
		case 'shake':
			state.shift = p.slip
			state.travel = p.action
			break
		case 'reach':
		case 'press':
		case 'tower':
			state.travel = p.action
	}
	return state
}
export function restore(source: Record<string, string>) {
	const p = startPose(readOption(source, 'step', sequence, 'turn'))
	const n = (key: string, def: number, min: number, max: number) => readNumber(source, key, def, { min, max })
	p.yaw = n('yaw', p.yaw, -Math.PI, Math.PI)
	p.tilt = n('tilt', p.tilt, -0.25, 1.15)
	const fixed = p.chapter === 'reach' || (p.chapter === 'fit' && n('built', 0, 0, kit.length) < kit.length)
	if (fixed) {
		const def = startPose(p.chapter)
		p.tilt = def.tilt
		p.yaw = def.yaw
	}
	p.zoom = n('zoom', 1, 1, 6)
	const limit = 0.59 * (p.zoom - 1)
	p.x = n('x', 0, -limit, limit)
	p.y = n('y', 0, -limit, limit)
	if (p.chapter === 'open') p.pull = n('lift', 0, 0, 1)
	if (p.chapter === 'fit') {
		p.built = Math.trunc(n('built', 0, 0, kit.length))
		p.finish = Number(p.built === kit.length)
		p.lean = Math.trunc(n('lean', -1, -1, kit.length - 1))
		if (p.lean < p.built || (p.lean === p.built && !rotated(p.lean))) p.lean = -1
		p.action = fitView(p.built, p.lean)
	}
	if (p.chapter === 'shake') {
		p.action = n('travel', Number(readBoolean(source, 'moved', false)), 0, 1)
		p.slip = n('shift', 0, -maxSlip, maxSlip)
	} else if (['press', 'reach', 'tower'].includes(p.chapter)) p.action = n('travel', p.action, 0, 1)
	return p
}

// Gaps exaggerated eightyfold for the contact study. Grouped by bearing
// plane, so the two halves of each lap arrive together at their support.
export const bearing = [2, 3, 6, 9, 10, 12, 13, 14, 15]
export const pressure = (load: number, i: number) => ease((load - 0.32 - (1 - i / last) * 0.54) / 0.14)
export function pressing(load: number) {
	let y = 0
	return Array.from({ length: last + 1 }, (_, i) => {
		if (bearing.includes(i)) y += 79 * 0.35 * (1 - pressure(load, i))
		return y
	})
}

export const maxSlip = 6.8 * 12
// Rock about the bearing edge of the plate. Everything from the outer
// purlin and the two upper pairs of blocks up can translate together on
// the flat seats. This avoids shearing interlocking cheeks through wood.
export const slideLevel = 14
export function swayAt(slip: number) {
	const s = clamp(slip, -maxSlip, maxSlip)
	const angle = Math.asin((0.24 * s) / 2045.95)
	return { angle, rise: 180 * Math.abs(Math.sin(angle)), travel: 0.76 * s }
}
export function reachAt(x: number) {
	const a = clamp(x)
	return 0.57 * a + 0.43 * ease(a)
}

/** A frictional stop and a damped elastic deflection. The 6.8 mm loading
 * level sets a scale only. These are not time histories recorded on the
 * tower. Integrate at short substeps so a returning tab cannot kick it. */
export class Sway {
	speed = 0
	set = 0
	constructor(public offset = 0) {
		this.set = offset
	}
	move(dx: number) {
		const next = clamp(this.offset - dx * 0.72, -maxSlip, maxSlip)
		// The tests show more sliding in the negative direction.
		if (next < -0.32 * maxSlip) this.set = Math.min(this.set, (next + 0.32 * maxSlip) * 0.215)
		if (next > 0.45 * maxSlip && this.set < 0)
			this.set = Math.min(-0.04 * maxSlip, this.set + 0.004 * Math.max(0, next - this.offset))
		this.offset = next
	}
	tick(dt: number) {
		for (let left = Math.min(dt, 0.08); left > 1e-6; left -= 1 / 180) {
			const t = Math.min(left, 1 / 180)
			this.speed += (-206 * (this.offset - this.set) - 18 * this.speed) * t
			this.offset = clamp(this.offset + this.speed * t, -maxSlip, maxSlip)
		}
		if (Math.abs(this.speed) < 0.45 && Math.abs(this.offset - this.set) < 0.09) {
			this.offset = this.set
			this.speed = 0
			return false
		}
		return true
	}
}
