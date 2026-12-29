import { TURN, clamp, ease, mix, wrap } from './model'
import { INITIAL_TENSION, UNDER, balanceAt, shown, wind, type Moment } from './moment'
import { Freehand, REST } from './sew'
import { shaftPosition, type Chapter } from './shot'
import type { Row } from './unpick'

const durations: Record<Chapter, number> = {
	whole: 0,
	dive: 1.96,
	catch: 2.09,
	cast: 11.4,
	tension: 3.68,
	unpick: 2.19,
	draw: 2.62,
}
type Demo = { elapsed: number; duration: number; from: number; other: number; back: number }

export class Drive {
	readonly work: Freehand
	private base = 0
	private run?: Demo
	private retreat?: number
	private nudge?: number
	private offered = false
	private suspended?: number
	private approach?: { elapsed: number; from: number }
	constructor(
		readonly m: Moment,
		public reduced: boolean,
	) {
		this.work = new Freehand(m.pattern)
		this.offered = m.step === 'draw' && m.cue !== 'draw'
		if (m.poised) this.work.offer()
	}
	prime(aspect: number) {
		if (this.m.step !== 'draw') return
		if (this.suspended !== undefined) {
			this.m.angle = this.suspended
			this.suspended = undefined
			this.work.offer()
			this.m.poised = true
		}
		if (!this.offered && !this.m.pattern.lines.length) {
			this.offered = true
			this.show(aspect)
		}
	}
	hint() {
		if (this.m.cue === 'wheel' && !this.reduced && !this.moving && this.m.step === 'whole') {
			this.nudge = 0
			this.m.cue = undefined
		}
	}
	cancelHint() {
		this.m.cue = undefined
		this.nudge = undefined
	}
	get moving() {
		return (
			this.m.playing ||
			this.nudge != null ||
			this.retreat != null ||
			this.approach != null ||
			(this.m.step === 'draw' && !this.work.active && !this.work.cursor && this.work.park < 1)
		)
	}
	enter(step: Chapter, aspect: number) {
		const { m } = this
		this.stop()
		m.row = 'chain'
		m.other = 0
		this.retreat = undefined
		this.approach = undefined
		m.focus = 1
		if (this.work.active) m.angle = this.work.end(m.angle, true)
		if (m.step === 'draw') {
			this.suspended = m.poised ? m.angle : undefined
			this.offered = true
			this.work.cursor = undefined
			this.work.park = 1
		}
		m.step = step
		m.t = step === 'tension' ? INITIAL_TENSION : 0
		m.adjusted = false
		m.poised = false
		if (UNDER.includes(step)) {
			const next = shaftPosition(step, 0)
			// Keep the current revolution while changing magnification.
			const turns = (m.angle - next) / TURN
			this.base = TURN * (step === 'dive' ? Math.ceil(turns) : Math.round(turns))
			m.angle = this.base + next
		} else if (step !== 'whole') {
			m.angle = REST
		}
		this.prime(aspect)
		if (step === 'cast' && !this.reduced) this.show(aspect)
	}
	stop() {
		this.cancelHint()
		if (this.run && this.m.step === 'draw' && this.work.active) {
			this.work.offer()
			this.m.poised = true
		}
		this.m.playing = false
		this.run = undefined
	}
	seek(t: number, row: Row = 'chain') {
		const { m } = this
		const q = clamp(t)
		if (m.step === 'unpick' && row === 'lock') {
			m.other = q
			return
		}
		if (m.step === 'tension') m.adjusted = true
		const previous = m.t
		m.t = q
		if (UNDER.includes(m.step)) m.angle = this.base + shaftPosition(m.step, q)
		if (m.step === 'catch') {
			if (q < 1) {
				if (!this.reduced && m.focus < 1 && !this.approach) this.approach = { elapsed: 0, from: m.focus }
				if (this.reduced) m.focus = 1
				this.retreat = undefined
			} else if (previous < 1 && !this.reduced) this.retreat = 0
		}
	}
	show(aspect: number, replay = false) {
		const { m } = this
		this.cancelHint()
		if (m.step === 'whole') {
			m.playing = !m.playing
			return
		}
		if (m.step === 'draw') {
			if (this.run) {
				this.advance(100, aspect)
				return
			}
			if (this.work.pattern.lines.length) return
			m.angle = this.work.demo(0, aspect)
		}
		const speed = m.playing && !replay
		const reset = replay || (shown(m) && !speed)
		this.run = {
			elapsed: 0,
			from: m.t,
			other: m.other,
			duration: speed ? 1.36 : durations[m.step] * (reset || !UNDER.includes(m.step) ? 1 : 1 - m.t * 0.665),
			back: reset && m.step !== 'draw' && m.step !== 'tension' ? 0.98 : 0,
		}
		m.playing = true
		if (this.reduced) this.advance(100, aspect)
	}
	advance(dt: number, aspect: number) {
		const { m, work, run } = this
		if (this.approach) {
			const push = this.approach
			push.elapsed += dt
			m.focus = mix(push.from, 1, ease(push.elapsed / 0.91))
			if (push.elapsed >= 0.91) this.approach = undefined
		} else if (this.retreat != null) {
			this.retreat += dt
			m.focus = 1 - ease((this.retreat - 0.59) / 1.22)
			if (m.focus <= 0 || this.reduced) this.retreat = undefined
		}
		if (this.nudge != null) {
			const u = this.nudge
			const next = clamp(u + dt / 1.56)
			m.angle += Math.PI * (ease(next) - ease(u))
			this.nudge = next === 1 ? undefined : next
		}
		if (m.playing && m.step === 'whole') {
			m.angle += dt * TURN * 0.48
			// Very long sessions should stay in the range of a shareable angle.
			if (Math.abs(m.angle) > TURN * 9999) m.angle = wrap(m.angle)
		}
		if (run) {
			run.elapsed += dt
			if (run.elapsed < run.back) {
				const k = 1 - ease(run.elapsed / run.back)
				this.seek(run.from * k)
				if (m.step === 'unpick') this.seek(run.other * k, 'lock')
				return
			}
			const f = clamp((run.elapsed - run.back) / run.duration)
			const from = run.back ? 0 : run.from
			switch (m.step) {
				case 'tension':
					this.seek(balanceAt(f, from))
					break
				case 'unpick':
					this.seek(mix(from, 1, ease(f / 0.638)))
					this.seek(mix(run.back ? 0 : run.other, 1, ease((f - 0.662) / 0.329)), 'lock')
					break
				case 'draw':
					m.angle = work.demo(ease(f), aspect)
					break
				case 'cast':
					this.seek(mix(from, 1, wind(f)))
					break
				default:
					this.seek(mix(from, 1, ease(f)))
			}
			if (f === 1) this.stop()
		} else if (m.step === 'draw') m.angle = work.rest(m.angle, dt)
	}
	limitMotion() {
		this.stop()
		this.retreat = undefined
		this.approach = undefined
		if (this.m.step === 'draw' && !this.m.poised) {
			this.m.angle = this.work.end(this.m.angle, true)
			this.work.park = 1
			this.work.cursor = undefined
		}
	}
}
