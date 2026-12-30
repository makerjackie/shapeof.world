import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { Ray, Vector3, Mesh, MeshBasicMaterial, PerspectiveCamera, BufferAttribute, BufferGeometry } from 'three'
import { describe, it, expect } from 'vitest'
import { decodeShareState, encodeShareState } from '~/lib/share-state'
import { background, sampleRate, spaceFor } from './atmosphere'
import {
	kit,
	maxSlip,
	pressing,
	restore,
	sequence,
	share,
	startPose,
	Sway,
	reachAt,
	fitView,
	traceDepth,
	depthTrace,
	compression,
	travelToSeat,
	inkPlane,
	swayAt,
	slideFraction,
	towerArc,
} from './story'
import { groundY, postH, roof, support, wind, paving, plinth, limitAt } from './eaves'
import { fit, section, last, lifts } from './model'
import {
	eave,
	overhang,
	under,
	drip,
	flySeat,
	flyTop,
	commonTop,
	flyDepth,
	seatX,
	shoulder,
	apothem,
	ironTip,
	postNorth,
	top,
	platform,
	galleries,
	stages,
} from './survey'
import { unpack } from './pagoda'
import { firstSeat, reachZ, revealSeat, setback } from './projection'
import { anchor, screen, frame, shot } from './framing'
import { decode } from './decode'
import { Swifts } from './swifts'
import { Bench, centreOf, ready, landing, joint } from './assembly'

const asset = (name: string) => readFileSync(join(import.meta.dirname, 'art', name))

// Cast upwards from the bearing edge at each of the six rafter axes.
// Include the round rafter's actual polygon and the packaged quantisation.
function checkRafters(g: BufferGeometry, x0: number, y0: number, z0: number, tolerance: number) {
	const points = g.getAttribute('position'),
		indices = g.index!.array
	const a = new Vector3(),
		b = new Vector3(),
		c = new Vector3(),
		hit = new Vector3()
	for (const side of [-1, 1])
		for (const x of seatX) {
			for (const z of [80, section.out + 80]) {
				const ray = new Ray(new Vector3(x0 + x * side, y0 + 1470, z0 + z), new Vector3(0, 1, 0))
				let first = Infinity
				for (let i = 0; i < indices.length; i += 3) {
					a.fromBufferAttribute(points, indices[i])
					b.fromBufferAttribute(points, indices[i + 1])
					c.fromBufferAttribute(points, indices[i + 2])
					if (ray.intersectTriangle(a, b, c, false, hit)) first = Math.min(first, hit.y - y0)
				}
				expect(Math.abs(first - under(z)), 'bearing ' + [x * side, z, first]).toBeLessThan(tolerance)
			}
		}
}
describe('seven views of SY5-W2', () => {
	it('restores all seven chapters from the actual share codec', () => {
		for (const chapter of sequence) {
			const p = startPose(chapter)
			p.zoom = 1.6
			p.x = -0.117
			p.y = 0.093
			if (chapter !== 'fit' && chapter !== 'reach') p.yaw = 0.95773
			if (chapter === 'open') p.pull = 0.737
			if (chapter === 'fit') {
				p.built = 2
				p.action = fitView(2)
				p.lean = 2
			}
			if (chapter === 'shake') {
				p.slip = -7.1134
				p.action = 1
			}
			if (['reach', 'press', 'tower'].includes(chapter)) p.action = 0.7553
			const packed = encodeShareState(share(p))
			expect(packed.length).toBeLessThan(200)
			expect(restore(decodeShareState(packed)), chapter).toEqual(p)
		}
		const p = startPose('fit')
		p.built = 5
		p.finish = p.action = 1
		p.yaw = 0.858
		expect(restore(decodeShareState(encodeShareState(share(p))))).toEqual(p)
	})
	it('bounds camera, slipped joints and partially built kits from old links', () => {
		expect(restore({ step: 'unknown', zoom: 'NaN', yaw: 'invalid' })).toEqual(startPose())
		expect(restore({ step: 'open', lift: '12', zoom: '0' }).pull).toBe(1)
		expect(restore({ step: 'shake', shift: '1025' }).slip).toBe(maxSlip)
		expect(restore({ step: 'fit', built: '1', lean: '1' }).lean).toBe(-1)
		expect(restore({ step: 'fit', built: '3', lean: '2' }).lean).toBe(-1)
		expect(restore({ step: 'fit', built: '5', lean: '3' }).finish).toBe(1)
		expect(restore({ step: 'fit', built: '1', lean: '4' }).lean).toBe(4)
		expect(restore({ step: 'fit', built: '4', lean: '4' }).action).toBe(2)
		expect(restore({ step: 'shake', moved: '1' }).action).toBe(1)
		const p = startPose('shake')
		p.action = 0.68311
		expect(restore(decodeShareState(encodeShareState(share(p))))).toEqual(p)
	})
	it('uses a reversible depth scale once the stack is fully seated', () => {
		const restored = (p: ReturnType<typeof startPose>) => restore(decodeShareState(encodeShareState(share(p))))
		const p = startPose('press')
		expect(compression(p)).toBe(0)
		for (let i = 0; i <= 100; i++) {
			const trace = i / 100
			const depth = traceDepth(trace)
			expect(depthTrace(depth)).toBeCloseTo(trace, 10)
			const held = { ...p, action: 1, trace }
			expect(restored(held).trace).toBeCloseTo(trace, 4)
			expect(compression(held)).toBe(1)
			expect(compression({ ...held, action: depth })).toBe(1)
			const hand = { ...held, action: Math.round(depth * 10000) / 10000 }
			if (hand.action < 1) expect(restored(hand).trace).toBeCloseTo(depthTrace(hand.action), 4)
		}
		expect(depthTrace(0)).toBe(0)
		expect(compression({ ...p, action: travelToSeat / 2, trace: 0 })).toBeCloseTo(0.5)
		expect(restore({ step: 'press', travel: '1', trace: '-1' }).trace).toBe(1)
		expect(restore({ step: 'press', travel: '1', trace: '100' }).trace).toBe(1)
		expect(restore({ step: 'press', travel: '.5', trace: 'NaN' }).trace).toBe(-1)
		expect(restore({ step: 'press', travel: '.5', trace: '.99' }).trace).toBeCloseTo(depthTrace(0.5))
	})
	it('keeps both halves of the short lap in view during the demonstration pause', async () => {
		const data = await decode(asset('w2.bin'))
		const arms = data.parts.filter((p) => ['short-x', 'short-z'].includes(p.id))
		expect(arms).toHaveLength(2)
		const camera = new PerspectiveCamera()
		const point = new Vector3(),
			up = new Vector3(0, 1, 0)
		for (const [w, h] of [
			[1440, 900],
			[390, 844],
			[360, 640],
			[844, 390],
			[667, 375],
		]) {
			const tools = h - (h <= 510 ? 76 : 111)
			const view = screen(w, h, 176, tools)
			for (const pull of [0.763, 0.766]) {
				const p = { ...startPose('open'), pull }
				const lens = shot(view, p, data.parts)
				const y = lifts(pull)
				frame(camera, view, lens)
				for (const arm of arms) {
					let left = w,
						right = 0,
						top = h,
						bottom = 0
					for (let i = arm.offset; i < arm.offset + arm.count; i++) {
						point.fromArray(data.position, data.index[i] * 3)
						point.y += y[arm.level]
						point.applyAxisAngle(up, lens.yaw).project(camera)
						left = Math.min(left, (1 + point.x) * w * 0.5)
						right = Math.max(right, (1 + point.x) * w * 0.5)
						top = Math.min(top, (1 - point.y) * h * 0.5)
						bottom = Math.max(bottom, (1 - point.y) * h * 0.5)
					}
					expect(left, arm.id + ' left at ' + w).toBeGreaterThan(view.phone ? 0 : w * 0.32)
					expect(right, arm.id + ' right at ' + w).toBeLessThan(w)
					expect(top, arm.id + ' top at ' + w).toBeGreaterThan(view.phone ? 176 : 43)
					expect(bottom, arm.id + ' bottom at ' + w).toBeLessThan(tools)
				}
			}
		}
	})
	it('keeps the four resting marks on the same projected plumb line and separates the top mark on the pull', async () => {
		const data = await decode(asset('w2.bin'))
		const p = { ...startPose('shake'), action: 1 }
		const ink = ['ling', 'ling-dou1', 'timu', 'liaoyan'].map((id) => data.parts.find((part) => part.id === id)!)
		for (const [w, h] of [
			[1440, 900],
			[390, 844],
			[360, 640],
			[844, 390],
			[667, 375],
		]) {
			const s = screen(w, h, 176, h - (h <= 510 ? 76 : 111))
			const lens = shot(s, p, data.parts)
			const camera = new PerspectiveCamera()
			frame(camera, s, lens)
			const mark = (part: (typeof ink)[number], slip: number) => {
				const x = part.max[0],
					y = (part.max[1] + part.min[1]) * 0.5
				const z = inkPlane.z + (x - inkPlane.x) * inkPlane.slope
				expect(z).toBeGreaterThan(part.min[2])
				expect(z).toBeLessThan(part.max[2])
				const { angle, rise, travel } = swayAt(slip)
				const point = new Vector3(x, y, z + travel * slideFraction(part)).applyAxisAngle(
					new Vector3(1, 0, 0),
					angle,
				)
				point.y += rise
				point.applyAxisAngle(new Vector3(0, 1, 0), lens.yaw).project(camera)
				return (w * (point.x + 1)) / 2
			}
			const resting = ink.map((part) => mark(part, 0))
			expect(Math.max(...resting) - Math.min(...resting)).toBeLessThan(0.001)
			expect(Math.abs(mark(ink[3], -maxSlip) - mark(ink[0], -maxSlip))).toBeGreaterThan(w === 1440 ? 35 : 10)
		}
	})
	it('shows precisely a half turn and clamps old links at either end of the orbit', () => {
		const left = towerArc(-10),
			right = towerArc(10)
		expect(right - left).toBeCloseTo(Math.PI, 12)
		for (const angle of [-3, 0, 3]) {
			const p = restore({ step: 'tower', yaw: String(angle) })
			expect(p.yaw).toBe(towerArc(angle))
			expect(restore(decodeShareState(encodeShareState(share(p)))).yaw).toBeCloseTo(p.yaw, 4)
		}
	})
	it('uses only the exposed upper face of the courtyard, level with the plinth', () => {
		const g = paving()
		const points = g.getAttribute('position')
		const normals = g.getAttribute('normal')
		expect(g.index!.count).toBe(6)
		for (let i = 0; i < points.count; i++) {
			expect(points.getY(i)).toBe(groundY)
			expect(normals.getY(i)).toBe(1)
		}
		const base = plinth(),
			stone = base.getAttribute('position')
		let bottom = Infinity
		for (let i = 0; i < stone.count; i++) bottom = Math.min(bottom, stone.getY(i))
		expect(bottom).toBeCloseTo(groundY, 3)
		g.dispose()
		base.dispose()
	})
	it('picks the near end of a loose arm after a finger narrowly misses its mesh', async () => {
		const data = await decode(asset('w2.bin'))
		const pose = startPose('fit')
		const view = screen(390, 844, 0, 0)
		const camera = new PerspectiveCamera(45, view.w / view.h, 1, 40000)
		camera.position.set(0, 0, 9200)
		camera.updateMatrixWorld()
		for (const i of [3, 4]) {
			const part = data.parts.find((t) => t.id === kit[i])!
			const geometry = new BufferGeometry()
			geometry.setAttribute('position', new BufferAttribute(data.position, 3))
			geometry.setIndex(new BufferAttribute(data.index.subarray(part.offset, part.offset + part.count), 1))
			const arm = new Mesh(geometry, new MeshBasicMaterial())
			arm.name = part.id
			if (part.grain === 'z') arm.rotation.y = Math.PI / 2
			const pick = new Bench(camera, data.parts, [arm])
			for (const sign of [-1, 1]) {
				const tip = centreOf(part)
				tip[part.grain] += sign * 607
				const point = pick.project(arm.localToWorld(tip), view, 0)
				const near = { x: point.x, y: point.y - 26 }
				expect(pick.hit(point, view, pose, false)).toBe(i)
				expect(pick.hit(near, view, pose, false)).toBe(-1)
				expect(pick.hit(near, view, pose, true)).toBe(i)
				expect(pick.hit({ ...near, y: point.y - 37 }, view, pose, true)).toBe(-1)
			}
			geometry.dispose()
			arm.material.dispose()
		}
	})
	it('lines up before the strictly vertical part of the drop and touches down on the last frame', async () => {
		const { parts } = await decode(asset('w2.bin'))
		for (const [index, id] of kit.entries()) {
			const timber = parts.find((p) => p.id === id)!
			const to = joint(timber)
			let previous = Infinity
			for (let j = 62; j <= 100; j++) {
				const at = landing(ready(timber, index, false), to, j / 100, true)
				expect(at.angle).toBe(0)
				expect(at.roll).toBe(0)
				expect(at.at.x).toBe(to.at.x)
				expect(at.at.z).toBe(to.at.z)
				expect(at.at.y).toBeLessThan(previous)
				if (j < 100) expect(at.at.y).toBeGreaterThan(to.at.y)
				else expect(at.at.y).toBeCloseTo(to.at.y, 7)
				previous = at.at.y
			}
		}
	})
	it('closes the magnified bearing gaps from the roof down without changing a lap', () => {
		const start = pressing(0),
			finish = pressing(1)
		expect(start[2] - start[1] + fit).toBeCloseTo(80 * fit, 6)
		expect(finish).toEqual(Array(last + 1).fill(0))
		for (let j = 0; j < 100; j++) {
			const y = pressing(j / 100),
				later = pressing((j + 1) / 100)
			for (let k = 1; k <= last; k++) {
				const distance = y[k] - y[k - 1]
				expect(distance).toBeGreaterThanOrEqual(0)
				expect(later[k] - later[k - 1]).toBeLessThanOrEqual(distance + 1e-9)
				if ([4, 7].includes(k)) expect(distance).toBe(0)
			}
		}
		expect(pressing(0.6)[2]).toBeCloseTo(start[2])
		expect(pressing(0.6)[15]).toBeCloseTo(pressing(0.6)[14])
	})
	it('seats the rafter on the two actual purlin heights and keeps sloping lengths distinct from projection', async () => {
		const { parts } = await decode(asset('w2.bin'))
		const p = parts.find((p) => p.id === 'liaoyan')!,
			q = parts.find((p) => p.id === 'chengchuan')!
		expect(under(p.max[2])).toBeCloseTo(p.max[1], 1)
		expect(under(q.max[2])).toBeCloseTo(q.max[1], 1)
		expect([eave.rafter, eave.flyer]).toEqual(top.slice(7))
		expect(overhang).toBeCloseTo(2593.07, 2)
		expect(overhang).toBeLessThan(section.out + eave.rafter + eave.flyer)
	})
	it('bears on both purlins with six common rafters and laps the tapered tails of the flyers', () => {
		expect(flyTop(shoulder)).toBeCloseTo(commonTop(shoulder), 6)
		expect(flyTop(flySeat) - flyDepth).toBeCloseTo(commonTop(flySeat), 6)
		expect(flyDepth).toBeGreaterThan(120)
		const mesh = roof()
		checkRafters(mesh, 0, 0, 0, 0.018)
		mesh.dispose()
	})
	it('maintains pin registration, clears the projected arm and moves the rain beyond the plinth in one jump', () => {
		// When the projecting set is present, all its joints translate
		// equally. The segment through the centre has strictly positive scale.
		let previous = -Infinity
		for (let j = 0; j <= 100; j++) {
			const travel = reachAt(j / 100),
				back = setback(travel)
			const limit = overhang - back + wind * (groundY - drip - back * Math.tan(eave.slope))
			expect(limitAt(groundY, back)).toBeCloseTo(limit, 8)
			if (j === 0) expect(limit).toBeLessThan(0)
			if (j === 100) expect(limit).toBeGreaterThan(550)
			expect(limit).toBeGreaterThan(previous)
			previous = limit
			expect(reachZ(302, travel)).toBe(302)
			expect(reachZ(510, travel) - reachZ(302, travel)).toBeGreaterThan(14)
			if (travel <= firstSeat) expect(revealSeat(travel)).toBe(0)
			else for (const z of [510, 665, 752, 1210]) expect(reachZ(z, travel)).toBeCloseTo(z - back, 6)
		}
	})
	it('limits motion to 6.8 mm shown twelvefold, then damps to a small residual after negative travel', () => {
		expect(maxSlip).toBeCloseTo(81.6)
		for (const dt of [1 / 120, 1 / 60, 1 / 34, 0.09, 120]) {
			const state = new Sway()
			state.move(2)
			expect(state.set).toBe(0)
			state.move(10000)
			expect(state.offset).toBe(-maxSlip)
			for (let i = 0; i < 375; i++) {
				state.tick(dt)
				expect(Math.abs(state.offset)).toBeLessThanOrEqual(maxSlip)
			}
			expect(state.tick(dt)).toBe(false)
			expect(state.offset).toBe(state.set)
			expect(state.set).toBeLessThan(0)
			expect(Math.abs(state.set)).toBeLessThan(0.18 * maxSlip)
		}
	})
	it('keeps the room and rain below the impacts, without a scheduled clapper', () => {
		const room = background('shop')
		for (const scene of ['turn', 'reach', 'tower'] as const) {
			const sound = background(spaceFor(scene))
			const peak = sound.reduce((m, x) => Math.max(m, Math.abs(x)), 0)
			expect(peak).toBeGreaterThan(0.001)
			expect(peak).toBeLessThan(scene === 'reach' ? 0.016 : 0.009)
			if (scene === 'tower') expect(sound.every((v, i) => v === room[i])).toBe(true)
			expect(sound.length).toBe(sampleRate * 18)
			expect(sound.every(Number.isFinite)).toBe(true)
		}
	})
})

describe('the workshop', () => {
	it('keeps an even room tone, with no swells that could pass for breathing', () => {
		const sound = background('shop')
		const step = sampleRate / 4
		const levels = Array.from({ length: sound.length / step - 2 }, (_, i) => {
			const part = sound.subarray((i + 1) * step, (i + 2) * step)
			return Math.sqrt(part.reduce((sum, x) => sum + x * x, 0) / part.length)
		})
		expect(Math.max(...levels) / Math.min(...levels)).toBeLessThan(2)
	})
})

describe('one registered octagonal exterior', () => {
	it('matches five exposed storeys, the subsidiary eave, top column, and foundation', () => {
		expect(stages).toHaveLength(6)
		expect(stages[0][2]).toBe(stages[1][2])
		expect(stages[1][2]).toBe(platform.top)
		expect(stages.map((s) => s[6])).toEqual([2, 4, 4, 3, 2, 1])
		expect(stages.map((s) => s[0])).toEqual([12554, 9553, 9148, 8800, 8439, 7974])
		expect(stages.map((s) => s[1])).toEqual([4443, 4158, 4164, 3749, 3680, 3655])
		expect(stages.map((s) => s[3])).toEqual([4193, 8812, 2843, 2798, 2802, 2690])
		expect(galleries).toEqual([
			[9332, 4270],
			[8914, 3856],
			[8509, 3781],
			[8069, 3697],
		])
		expect(postH).toBe(top[3])
		expect(postNorth.y).toBe(46830)
		expect(new Vector3(postNorth.x, postNorth.y, postNorth.z).add(anchor).length()).toBeLessThan(1e-6)
		expect(postNorth.z).toBeCloseTo(apothem(7974))
		expect(platform).toEqual({ square: 40650, octagon: 35470, top: 4400 })
	})
	it.each([false, true])('checks the packed tower, its actual height and draw budget (mobile %s)', async (mobile) => {
		const groups = await unpack(asset(mobile ? 'tower-small.bin' : 'tower.bin'))
		const { index } = await decode(asset('w2.bin'))
		let triangles = 0,
			height = -Infinity
		expect(groups.map((g) => g.repeats)).toEqual([8, 8, 1, 1, 8])
		for (const { name, repeats, geometry: g } of groups) {
			if (name === 'roofing') checkRafters(g, postNorth.x, postNorth.y, postNorth.z, 1.5)
			const position = g.getAttribute('position')
			const idx = g.getIndex()!
			expect(idx.count % 3).toBe(0)
			expect(idx.array.every((i) => i < position.count)).toBe(true)
			expect(position.array.every(Number.isFinite)).toBe(true)
			g.computeBoundingBox()
			height = Math.max(height, g.boundingBox!.max.y)
			triangles += (idx.count / 3) * (name === 'brackets' ? 7 : repeats)
		}
		expect(height).toBe(ironTip)
		expect(height).toBe(66670)
		triangles +=
			(2 * (support().getIndex()!.count + index.length)) / 3 + new Swifts().mesh.geometry.getIndex()!.count / 3
		// Additional budget for crown cutouts, backdrop and the fading bench.
		expect(triangles + 1150).toBeLessThan(mobile ? 300000 : 600000)
	})
})
