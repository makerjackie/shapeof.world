import { PerspectiveCamera, Vector3 } from 'three'
import { describe, it, expect } from 'vitest'
import { decodeShareState, encodeShareState } from '~/lib/share-state'
import { cameraAt, CHAPTERS, shaftPosition, viewOf } from './shot'
import { CATCH, DEG, ENTERED, TURN, machine, wrap, PITCH, POINT, CLOTH } from './model'
import { carrier, junction, SET } from './cast'
import { runs } from './thread'
import { Drive } from './drive'
import { publish, restore, shown, START_ANGLE, unpack } from './moment'
import { Freehand } from './sew'
import { Surface } from './grip'
import { flourish, hoop, onCloth, relief, pack, stitches, sizeOf, simplify, printSize, type Dot } from './drawing'

const aspect = 1440 / 900
const phone = 390 / 844
const make = (step: string, reduced = false) => new Drive(restore({ step }, reduced), reduced)

describe('the unattended wheel', () => {
	it('makes one half turn through the bottom of the stroke, then stays still', () => {
		const d = new Drive(restore({}, false), false)
		const above = () => machine(d.m.angle).eye - POINT > CLOTH
		expect(d.moving).toBe(false)
		expect(above()).toBe(true)
		d.hint()
		d.advance(0.78, aspect)
		expect(machine(d.m.angle).lift).toBeCloseTo(0, 8)
		expect(above()).toBe(false)
		d.advance(0.78, aspect)
		expect(above()).toBe(true)
		expect(d.m.angle - START_ANGLE).toBeCloseTo(Math.PI, 9)
		d.hint()
		d.advance(20, aspect)
		expect(d.moving).toBe(false)
		expect(d.m.angle - START_ANGLE).toBeCloseTo(Math.PI, 9)
	})
	it('yields immediately on first contact and respects shared angles and reduced motion', () => {
		for (const d of [make('whole'), new Drive(restore({}, true), true), new Drive(restore({}, false), false)]) {
			d.hint()
			d.advance(0.46, aspect)
			const pose = d.m.angle
			if (d.reduced || !d.moving) expect(pose).toBe(START_ANGLE)
			d.cancelHint()
			d.hint()
			d.advance(10, aspect)
			expect(d.m.angle).toBe(pose)
			expect(d.moving).toBe(false)
		}
	})
})
describe('one continuous turn through the cutaway', () => {
	it('retires a keyboard preview when leaving the drawing', () => {
		const d = make('draw')
		d.work.park = 0
		d.work.cursor = [0.13, 0.245]
		d.enter('tension', aspect)
		d.enter('draw', aspect)
		expect(d.work.cursor).toBeUndefined()
		expect(d.work.park).toBe(1)
	})
	it('keeps the needle and hook stationary at the boundary of adjoining views', () => {
		const d = make('whole')
		d.m.angle = -TURN * 3 - 0.41
		for (const step of ['dive', 'catch', 'cast'] as const) {
			const last = d.m.angle
			d.enter(step, aspect)
			if (step !== 'dive') expect(d.m.angle).toBeCloseTo(last, 11)
			d.stop()
			d.seek(1)
			expect(wrap(d.m.angle)).toBeCloseTo(shaftPosition(step, 1), 11)
		}
		expect(d.m.angle + TURN * 2).toBeCloseTo(SET, 11)
	})
	it('makes the same mechanical pose and shot when the shaft is scrubbed back to a frame', () => {
		const d = make('cast')
		d.seek(0.58)
		const p = machine(d.m.angle)
		const shot = () => viewOf(d.m.step, d.m.t, d.m.focus, { width: 1440, height: 900 })
		const view = shot()
		d.seek(1)
		d.seek(0.58)
		expect(p).toEqual(machine(d.m.angle))
		expect(shot()).toEqual(view)
	})
	it('approaches the needle before the point arrives and eases back after capture', () => {
		const d = make('catch')
		d.seek(0.71)
		expect(d.m.angle).toBeLessThan(CATCH)
		expect(viewOf('catch', 0.71, d.m.focus, { width: 390, height: 844 }).h).toBeLessThan(26)
		d.seek(1)
		expect(d.m.angle).toBeCloseTo(ENTERED)
		d.advance(0.5, aspect)
		expect(d.m.focus).toBe(1)
		d.advance(1.5, aspect)
		expect(d.m.focus).toBe(0)
		expect(d.moving).toBe(false)
		d.seek(0.94)
		expect(d.m.focus).toBe(0)
		d.advance(0.3, aspect)
		expect(d.m.focus).toBeGreaterThan(0)
		expect(d.m.focus).toBeLessThan(1)
	})
	it('holds the bight inside the working area as it comes off the bobbin', () => {
		for (const [width, height] of [
			[1440, 900],
			[390, 844],
			[360, 640],
			[844, 390],
			[667, 375],
		]) {
			const size = { width, height },
				camera = new PerspectiveCamera()
			expect(viewOf('catch', 1, 0, size)).toEqual(viewOf('cast', 0, 1, size))
			for (let i = 188; i <= 235; i++) {
				const a = i * DEG,
					t = (a - ENTERED) / (SET - ENTERED)
				cameraAt(camera, viewOf('cast', t, 1, size), size)
				const p = machine(a),
					{ tail } = runs(p),
					c = carrier(a),
					thread = junction(i, tail, p.feed.foot)
				const q = new Vector3(0, c.bottom, c.forward)
					.lerp(new Vector3(0, thread.y, thread.z), Math.max(0, Math.min(1, (i - 198) / 12)))
					.project(camera)
				expect(Math.abs(q.y)).toBeLessThan(0.34)
				expect(Math.abs(q.x)).toBeLessThan(0.62)
			}
		}
	})
	it('runs the long cast just once and permits taking control anywhere', () => {
		const d = make('catch')
		d.enter('cast', aspect)
		let old = 0
		for (let i = 0; i < 720; i++) {
			d.advance(1 / 60, aspect)
			expect(d.m.angle).toBeGreaterThanOrEqual(old)
			old = d.m.angle
			if (i === 540) expect(d.m.playing).toBe(true)
		}
		expect(d.m.angle / DEG).toBeCloseTo(235)
		expect(shown(d.m)).toBe(true)
		expect(d.moving).toBe(false)
		d.show(aspect)
		d.advance(0.7, aspect)
		d.stop()
		d.seek(0.49)
		const angle = d.m.angle
		d.advance(12, aspect)
		expect(d.m.angle).toBe(angle)
	})
	it('does not start or continue motion with reduced motion enabled', () => {
		const d = new Drive(restore({}, true), true)
		for (const step of CHAPTERS) {
			d.enter(step, aspect)
			expect(d.moving).toBe(false)
			if (step === 'whole') continue
			d.show(aspect)
			expect(shown(d.m), step).toBe(true)
			expect(d.moving).toBe(false)
		}
	})
})
describe('drawing by distance', () => {
	it('brings the needle back to the point under the finger, including the high ridges of the cloth', () => {
		for (const [width, height] of [
			[1440, 900],
			[390, 844],
			[360, 640],
			[844, 390],
			[667, 375],
		]) {
			const size = { width, height },
				camera = new PerspectiveCamera()
			cameraAt(camera, viewOf('draw', 0, 1, size), size)
			const canvas = { clientWidth: width, clientHeight: height } as HTMLCanvasElement
			const surface = new Surface(canvas, camera)
			const { w, d } = hoop(width / height)
			let worst = 0
			for (let i = 0; i <= 20; i++)
				for (let j = 0; j <= 20; j++) {
					const dot: Dot = [i / 20, j / 20]
					const [x, z] = onCloth(dot, w, d)
					const target = surface.project(new Vector3(x, CLOTH + relief(x, z), z))
					const hit = surface.cloth(target, { width: w, depth: d }, true)!
					worst = Math.max(worst, sizeOf([x, z], onCloth(hit, w, d)))
				}
			expect(worst).toBeLessThan(0.01)
		}
	})
	it('holds the half-finished flourish for a hand, then undoes just the extension', () => {
		for (const size of [aspect, phone]) {
			const d = make('draw')
			d.prime(size)
			expect(d.m.playing).toBe(true)
			d.advance(1.34, size)
			const n = d.m.pattern.lines[0].length
			d.advance(2, size)
			expect(d.moving).toBe(false)
			expect(d.m.poised).toBe(true)
			expect(d.work.park).toBe(0)
			const sample = structuredClone(d.m.pattern.lines[0])
			expect(sample.length).toBeGreaterThan(n)
			const end = sample.at(-1)!
			expect(d.work.cursor).toEqual(end)
			const code = encodeShareState(publish(d.m))
			const restored = new Drive(restore(decodeShareState(code), false), false)
			restored.prime(size)
			expect(restored.moving).toBe(false)
			expect(restored.m.poised).toBe(true)
			expect(sizeOf(restored.work.cursor!, end)).toBeLessThan(0.002)
			d.work.begin(end, size, true)
			expect(d.work.move(end, size)).toBe(0)
			expect(d.work.move([0.728, 0.385], size)).toBeGreaterThan(0)
			d.work.end(d.m.angle, false)
			expect(d.m.pattern.lines).toHaveLength(1)
			expect(d.m.pattern.lines[0].length).toBeGreaterThan(sample.length)
			d.work.undo()
			expect(d.m.pattern.lines).toEqual([sample])
		}
	})
	it('keeps the handoff in place after revisiting the tension dial', () => {
		const d = make('draw')
		d.prime(phone)
		d.advance(3, phone)
		const tip = d.work.cursor!,
			angle = d.m.angle
		d.enter('tension', phone)
		expect(d.m.poised).toBe(false)
		d.enter('draw', aspect)
		expect(d.m.poised).toBe(true)
		expect(d.work.cursor).toEqual(tip)
		expect(d.m.angle).toBe(angle)
		expect(d.moving).toBe(false)
	})
	it('allows a fresh drawing away from the cue and keeps a shared swatch intact', () => {
		const d = make('draw', true)
		d.prime(phone)
		expect(d.moving).toBe(false)
		const saved = publish(d.m)
		d.work.begin([0.21, 0.71], phone)
		expect(d.m.pattern.lines).toEqual([[[0.21, 0.71]]])
		const copy = new Drive(restore(decodeShareState(encodeShareState(saved)), false), false)
		copy.work.begin([0.14, 0.1], aspect)
		expect(copy.m.pattern.lines).toHaveLength(2)
		copy.work.undo(true)
		const blank = new Drive(restore(decodeShareState(encodeShareState(publish(copy.m))), false), false)
		blank.prime(aspect)
		expect(blank.moving).toBe(false)
		expect(blank.m.pattern.lines).toHaveLength(0)
	})
	it('counts the same stitches at a corner regardless of event rate', () => {
		const slow: Dot[] = Array.from({ length: 9 }, (_, i) => [Math.min(i, 4), Math.max(i - 4, 0)])
		expect(stitches(slow, 3)).toEqual(
			stitches(
				[
					[0, 0],
					[4, 0],
					[4, 4],
				],
				3,
			),
		)
		expect(stitches(slow, 3)).toEqual([
			[0, 0],
			[3, 0],
			[4, 2],
			[4, 4],
		])
		expect(
			stitches([
				[1, 1],
				[1, 1],
			]),
		).toEqual([[1, 1]])
		expect(simplify(slow, 0.008)).toEqual([
			[0, 0],
			[4, 0],
			[4, 4],
		])
	})
	it('stops on a stationary pen, resumes in the same phase and keeps separate strokes', () => {
		const d = new Freehand({ ratio: 1, lines: [] })
		const { width } = d.area(aspect)
		d.begin([0.1, 0.5], aspect)
		const stop: Dot = [0.1 + (PITCH * 3) / width, 0.5]
		const a = d.move(stop, aspect)
		expect(a).toBeCloseTo(TURN * 3)
		expect(d.move(stop, aspect)).toBe(0)
		expect(d.rest(a, 75)).toBe(a)
		const raise = d.end(a, false)
		d.rest(raise, 1)
		d.begin([0.46, 0.53], aspect)
		d.move([0.22, 0.36], aspect)
		d.end(0, true)
		expect(d.pattern.lines).toHaveLength(2)
		d.undo()
		expect(d.pattern.lines).toEqual([[[0.1, 0.5], stop]])
		d.undo(true)
		expect(d.pattern.lines).toHaveLength(0)
	})
	it('preserves the projected old seam when a new line starts after rotating the phone', () => {
		const w = new Freehand({ ratio: 1, lines: [] })
		w.begin([0.16, 0.12], aspect)
		w.move([0.84, 0.775], aspect)
		w.end(0, true)
		const before = structuredClone(w.pattern)
		const { width, depth } = w.area(phone)
		const a = onCloth(before.lines[0][0], width, depth)
		w.area(aspect)
		expect(w.pattern).toEqual(before)
		w.begin([0.17, 0.937], phone)
		const { w: across, d } = hoop(phone)
		const b = onCloth(w.pattern.lines[0][0], across, d)
		expect(sizeOf(a, b)).toBeLessThan(1e-7)
		expect(w.pattern.lines[1][0]).toEqual([0.17, 0.937])
		expect(w.area(phone).depth).toBeCloseTo(d, 7)
		w.end(0, true)
		const reloaded = unpack(pack(w.pattern.lines))
		expect(sizeOf(reloaded[1][0], [0.17, 0.937])).toBeLessThan(0.002)
	})
	it('fits the same arc on a phone without stretching', () => {
		const { w, d } = hoop(aspect)
		const area = printSize(phone, w / d)
		expect(area.width / area.depth).toBeCloseTo(w / d)
		expect(area.width).toBeLessThanOrEqual(hoop(phone).w)
		expect(area.depth).toBeLessThanOrEqual(hoop(phone).d)
		expect(onCloth([0.5, 0.5], area.width, area.depth)).toEqual([0, 0])
	})
})
describe('a link holds a still frame', () => {
	it('restores all seven chapters through the site codec, never autoplays incoming drawings', () => {
		for (const step of CHAPTERS) {
			const m = restore({ step, t: '.46882', f: '.734', b: '.66', a: '6.54' }, false)
			if (step === 'draw')
				m.pattern.lines = [
					flourish(1),
					[
						[0.1, 0.1],
						[0.5, 0.9],
					],
				]
			const packed = encodeShareState(publish(m))
			expect(packed).toBeTruthy()
			const copy = restore(decodeShareState(packed), false)
			expect(copy.playing).toBe(false)
			expect(copy.step).toBe(step)
			if (step === 'whole') expect(copy.angle).toBe(m.angle)
			else if (step !== 'draw') expect(copy.t).toBe(m.t)
			if (step === 'catch') expect(copy.focus).toBe(m.focus)
			if (step === 'unpick') expect(copy.other).toBe(m.other)
			if (step === 'draw') expect(copy.pattern.lines).toHaveLength(2)
		}
	})
	it('re-shares a drawing without changing any of the restored positions', () => {
		for (const lines of [[flourish(1)], [flourish(0.49), flourish(0.73), flourish(0.84)]]) {
			const saved = pack(lines)
			expect(pack(unpack(saved))).toEqual(saved)
		}
	})
	it('bounds the longest link and preserves pen lifts and endpoints', () => {
		const work = make('draw').work
		for (let j = 0; j < 14; j++) {
			work.begin([0.05, 0.2], aspect)
			for (let i = 0; i < 360; i++) work.move([0.05 + i * 0.00081, 0.2 + 0.051 * Math.sin(i * 0.032)], aspect)
			work.end(0, true)
		}
		const lines = work.pattern.lines
		const code = encodeShareState({ step: 'draw', a: 5.9765, r: 1.36743, ...pack(lines) })
		expect(code.length).toBeLessThanOrEqual(600)
		const restored = unpack(decodeShareState(code))
		expect(restored).toHaveLength(lines.length)
		restored.forEach((row, i) => {
			expect(sizeOf(row[0], lines[i][0])).toBeLessThan(0.002)
			expect(sizeOf(row.at(-1)!, lines[i].at(-1)!)).toBeLessThan(0.002)
		})
	})
	it('rejects malformed, out-of-range and oversized incoming paths', () => {
		for (const p0 of ['.AAA', '!@#', 'aaaa', 'A'.repeat(513), 'AAA___'.repeat(11)]) {
			expect(unpack({ p0 })).toEqual([])
		}
		const m = restore({ step: 'bad', t: 'NaN', a: 'Infinity', r: '-1' }, false)
		expect(m.step).toBe('whole')
		expect(m.angle).toBe(START_ANGLE)
		expect(m.pattern.ratio).toBeGreaterThan(0)
	})
})
