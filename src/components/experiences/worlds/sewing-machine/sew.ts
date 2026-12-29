import { clamp, ease, mix, PITCH, TURN, wrap } from './model'
import { flourish, hoop, onCloth, printSize, simplify, sizeOf, type Darning, type Dot, type Pattern } from './drawing'

export const REST = TURN * 0.603
const travel = (points: Dot[]) => points.reduce((distance, p, i) => (i ? distance + sizeOf(points[i - 1], p) : distance), 0)

export class Freehand implements Darning {
	active = false
	rotation = 0
	park = 1
	cursor?: Dot
	private used = 0
	private lift = 0
	private raised = 0
	private template = false
	private join?: { index: number; count: number }

	constructor(readonly pattern: Pattern) {
		this.measure()
	}

	private measure() {
		this.used = this.pattern.lines.reduce((sum, path) => sum + travel(path), 0)
	}
	get full() {
		return this.used >= 16 || (this.pattern.lines.length >= 50 && !this.active)
	}

	area(aspect: number) {
		if (!this.pattern.lines.length) {
			const { w, d } = hoop(aspect)
			this.pattern.ratio = w / d
		}
		return printSize(aspect, this.pattern.ratio)
	}
	// Refitting is deferred until the first new stroke. A shared picture
	// remains immutable across any number of passive rotations. Once the
	// needle is lowered the margins of the new piece of cloth are usable.
	refit(aspect: number) {
		if (this.active) return
		const { w, d } = hoop(aspect)
		if (Math.abs(this.pattern.ratio - w / d) < 1e-6) return
		const { width, depth } = this.area(aspect)
		for (const line of this.pattern.lines) {
			for (let j = 0; j < line.length; j++) {
				const [x, y] = line[j]
				line[j] = [0.5 + ((x - 0.5) * width) / w, 0.5 + ((y - 0.5) * depth) / d]
			}
		}
		this.pattern.ratio = w / d
		this.measure()
	}
	begin(point: Dot, aspect: number, resume = false) {
		if (this.full || this.active) return
		if (this.template && !resume) this.undo(true)
		this.template = false
		this.refit(aspect)
		const lines = this.pattern.lines,
			last = lines.at(-1)
		if (resume && last) {
			this.join = { index: lines.length - 1, count: last.length }
			this.cursor = last.at(-1)
		} else {
			lines.push([point])
			this.cursor = point
			this.rotation = 0
		}
		this.park = 0
		this.active = true
	}
	// Park the needle exactly over the last stitch. The fabric stays put
	// until a hand takes over. No settling frame is needed while waiting.
	offer() {
		this.cursor = this.pattern.lines.at(-1)?.at(-1)
		this.active = false
		this.park = this.cursor ? 0 : 1
		this.rotation = 0
	}
	// Only material motion pays out a stitch, including coalesced pen events.
	move(end: Dot, aspect: number) {
		if (!this.active || this.full) return 0
		const path = this.pattern.lines.at(-1)!,
			last = path.at(-1)!
		const { width, depth } = this.area(aspect)
		const p = onCloth(last, width, depth),
			q = onCloth(end, width, depth)
		const distance = sizeOf(p, q)
		if (distance < 0.055) return 0
		this.used += sizeOf(last, end)
		const turn = (0.743 * (q[0] - p[0])) / distance
		this.rotation = mix(this.rotation, turn, 1 - Math.exp(-distance / 5.3))
		path.push(end)
		this.cursor = end
		if (path.length > 2304) this.pattern.lines[this.pattern.lines.length - 1] = simplify(path, 0.00091)
		return (TURN * distance) / PITCH
	}
	end(angle: number, reduced: boolean) {
		if (!this.active) return angle
		const lines = this.pattern.lines
		const path = lines.at(-1)!
		const before = this.join?.index === lines.length - 1 ? this.join.count - 1 : 0
		lines[lines.length - 1] = [...path.slice(0, before), ...simplify(path.slice(before), 0.00076)]
		this.measure()
		this.active = false
		this.cursor = undefined
		this.lift = angle
		const phase = wrap(angle)
		// Raise the point clear before letting the material slide out.
		this.raised = phase > 1.61 && phase < 4.69 ? angle : angle + wrap(1.98 - angle)
		if (reduced) {
			this.park = 1
			return this.raised
		}
		this.park = 0
		return angle
	}
	rest(angle: number, dt: number) {
		if (this.active || this.cursor || this.park === 1) return angle
		const q = Math.min(1, this.park + dt / 0.88)
		this.park = q
		return mix(this.lift, this.raised, ease(q / 0.24))
	}
	undo(all = false) {
		const lines = this.pattern.lines
		if (all) {
			this.pattern.lines = []
			this.join = undefined
		} else if (this.join && this.join.index === lines.length - 1) {
			lines.at(-1)!.length = this.join.count
			this.join = undefined
		} else lines.pop()
		this.template = false
		this.cursor = undefined
		this.active = false
		this.rotation = 0
		this.park = 1
		this.measure()
	}
	demo(f: number, aspect: number) {
		this.undo(true)
		const { w, d } = hoop(aspect)
		const points = flourish(clamp(f) * 0.5, w / d)
		this.begin(points[0], aspect)
		let a = REST
		for (let i = 1; i < points.length; i++) a += this.move(points[i], aspect)
		this.template = true
		return a
	}
}
