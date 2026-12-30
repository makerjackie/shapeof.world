import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import * as T from 'three'
import { MeshoptDecoder } from 'meshoptimizer/decoder'
import { describe, expect, it, vi } from 'vitest'
import { decodeShareState, encodeShareState } from '~/lib/share-state'
import { decode, dispose } from './assets'
import { readCircuit } from './circuit'
import { buildFly } from './fly'
import { frameFly } from './framing'
import { lighting } from './light'
import {
	CRUISE_HZ,
	EYE_SLOW,
	EYE_SWEEP_SECONDS,
	FLASH_AT,
	LEG_AT,
	LIFT_AT,
	SCENES,
	START_MS,
	away,
	palmPosition,
	scoreTrial,
	slowdown,
} from './model'
import { contactHeight } from './peach'
import { restore, share } from './settings'
import { Reaction } from './trial'

const rows = JSON.parse(readFileSync('scripts/flybody/circuit.json', 'utf8')) as { ids: number[]; weights: number[]; side: string }[]
import { makeWake, reversal, stroke } from './wake'

const packed = (name: string) => readFileSync(new URL('./art/' + name, import.meta.url))
const data = (name: string) => new Uint8Array(gunzipSync(packed(name + '.bin')))

describe('the visual pathway', () => {
	it('keeps the same palm positions, with discrete samples in the slowed view', () => {
		const fly = new Set<number>(),
			human = new Set<number>()
		for (let i = 0; i <= 340; i++) {
			const t = (i / 340) * EYE_SWEEP_SECONDS
			fly.add(palmPosition(t * EYE_SLOW, true))
			human.add(palmPosition(t, false))
		}
		expect(fly.size).toBe(18)
		expect(human.size).toBe(341)
		for (let i = 0; i <= 17; i++)
			expect(palmPosition((EYE_SWEEP_SECONDS * EYE_SLOW * (i + 0.001)) / 17, true)).toBeCloseTo(
				palmPosition((EYE_SWEEP_SECONDS * i) / 17, false),
			)
		expect(palmPosition(EYE_SWEEP_SECONDS, true)).toBeLessThan(0.1)
		expect(palmPosition(EYE_SWEEP_SECONDS, false)).toBe(1)
	})
	it('preserves all verified body IDs, axons, directed pairs and the two sides', () => {
		const { cells, paths, links, node, nearest } = readCircuit(data('circuit'))
		expect(cells.size).toBe(124)
		expect(links.length / 5).toBe(80057)
		// Hash of the uncompressed records before parent-relative packing.
		expect(createHash('sha256').update(links).digest('hex')).toBe(
			'017b76bd0fed38441e03f90290d8dbce9f684322c84848a1046e657a4279cbb0',
		)
		expect(paths).toEqual(rows.map((r) => r.ids))
		const edges = new Set<string>()
		for (const { ids, weights, side } of rows) {
			expect(ids.map((n) => cells.get(n)!.stage)).toEqual([0, 1, 2, 3, 4, 5, 6])
			expect(ids.slice(-2)).toEqual(side === 'R' ? [10001, 800146] : [10010, 804642])
			expect(weights.at(-1)).toBe(side === 'R' ? 70 : 20)
			for (let j = 0; j < 6; j++) {
				expect(weights[j]).toBeGreaterThan(0)
				edges.add(ids[j] + '>' + ids[j + 1])
			}
		}
		expect(edges.size).toBe(122)
		for (const side of [-1, 1] as const) {
			const set = new Set<number>()
			for (let u = -10; u <= 10; u++)
				for (let v = -10; v <= 10; v++) {
					const chosen = nearest({ side, x: u / 10, y: v / 10 })
					expect(chosen[5]).toBe(side < 0 ? 10001 : 10010)
					set.add(chosen[0])
				}
			expect(set.size).toBeGreaterThanOrEqual(9)
		}
		for (const { offset, count } of cells.values()) {
			let trunk = 0
			for (let i = offset; i < offset + count; i++) {
				const flags = links[i * 5 + 3]
				const parent = i - (flags & 32767)
				if (parent < offset || (parent >= i && i !== offset)) throw Error('Edge crosses a cell boundary')
				if (flags & 32768) trunk++
			}
			expect(trunk).toBeGreaterThan(0)
		}
		for (const [id, count] of [
			[10001, 2975],
			[10010, 3312],
		]) {
			const c = cells.get(id)!
			expect(c.count).toBe(count)
			const xs = Array.from({ length: c.count }, (_, i) => node(i + c.offset).x)
			expect(Math.min(...xs)).toBeLessThan(-0.8)
			expect(Math.max(...xs)).toBeGreaterThan(0.02)
		}
	})
	it('uses a single spike as the clock origin for both observed latencies', () => {
		expect((LEG_AT - FLASH_AT) / 0.9).toBeCloseTo(0.9)
		expect((LIFT_AT - FLASH_AT) / 0.9).toBeCloseTo(2)
	})
})

describe('flight and return', () => {
	it('uses the same factor for real time and slow beats, with compact MPEG-4 effects', () => {
		expect(slowdown(0)).toBe(360)
		expect(CRUISE_HZ / slowdown(12)).toBeCloseTo(1.22, 1)
		expect(CRUISE_HZ / slowdown(100)).toBe(218)
		for (let i = 0; i < 100; i++) expect(slowdown(i)).toBeGreaterThanOrEqual(slowdown(i + 1))
		const clips = ['kitchen', 'touch', 'palm', 'flight'].map((f) => packed(f + '.m4a'))
		expect(clips.every((b) => b.toString('ascii', 4, 8) === 'ftyp')).toBe(true)
		expect(clips.reduce((n, b) => n + b.byteLength, 0)).toBeLessThan(500000)
	})
	it('sheds one closed loop per beat from both tips, then carries it down and aft as it fades', () => {
		const hinge = new T.Vector3(0.07, 0.09, 0.43)
		const tip = new T.Vector3(0.2, 0, 2.58)
		const edge = Array.from({ length: 16 }, (_, j) => new T.Vector3(0.6, 0, 2.5 - 0.15 * j))
		const wake = makeWake(hinge, tip, edge)
		const { mesh, ringStart, wingTip, ringSize } = wake
		const positions = mesh.geometry.getAttribute('position')
		const alpha = mesh.geometry.getAttribute('info')
		const attitude = new T.Quaternion()
		const ring = (index: number) => {
			const start = (ringStart + index * ringSize) * 2
			const points = Array.from({ length: ringSize }, (_, i) => new T.Vector3().fromBufferAttribute(positions, start + i * 2))
			const centre = points.reduce((v, p) => v.add(p), new T.Vector3()).divideScalar(ringSize)
			return { start, points, centre, alpha: alpha.getY(start + 2 * wingTip) }
		}
		for (const [phase, hz] of [[0.18, 1.3], [0.26, 9], [0.41, 13], [reversal, 0]]) {
			wake.update(phase, 1, hz, attitude)
			const { points } = ring(0)
			const here = tip.clone().applyQuaternion(stroke(phase)).add(hinge)
			expect(points[wingTip].distanceTo(here)).toBeLessThan(1e-5)
			expect(points[ringSize - wingTip].distanceTo(here.setZ(-here.z))).toBeLessThan(1e-5)
		}
		wake.update(0.9, 1, 1.3, attitude)
		const young = ring(0)
		const old = ring(1)
		expect(old.centre.y).toBeLessThan(young.centre.y)
		expect(old.centre.x).toBeGreaterThan(young.centre.x)
		expect(old.alpha).toBeLessThan(young.alpha)
		expect(old.alpha).toBeGreaterThan(0)
		expect(ring(2).alpha).toBe(0)
		const ix = mesh.geometry.index!.array
		for (const { start } of [young, old]) {
			const last = start + ringSize * 2 - 2
			const offset = ix.indexOf(last + 1)
			expect(Array.from(ix.slice(offset + 1, offset + 7))).toEqual([last, last + 1, start, start, last + 1, start + 1])
		}
		wake.update(1 - 1e-5, 1, 1.3, attitude)
		const previous = ring(0)
		wake.update(0, 1, 1.3, attitude)
		const next = ring(1)
		expect(next.points.every((v, i) => v.distanceTo(previous.points[i]) < 0.0001)).toBe(true)
		expect(next.alpha).toBeCloseTo(previous.alpha, 4)
		expect(ring(0).alpha).toBe(0)
		// At full speed there should be no strobing between successive frames.
		wake.update(0.32, 1, CRUISE_HZ, attitude)
		const exposure = ring(0)
		wake.update(0.83, 1, CRUISE_HZ, attitude)
		expect(ring(0).points).toEqual(exposure.points)
		expect(ring(0).alpha).toBe(exposure.alpha)
		dispose(mesh)
	})
	it('keeps the rolling edge of each loop in the portrait frame throughout a beat', async () => {
		await MeshoptDecoder.ready
		const light = lighting()
		const fly = buildFly([...decode(data('cuticle')), ...decode(data('limbs'))], light)
		const camera = new T.PerspectiveCamera()
		const canvas = document.createElement('canvas')
		Object.defineProperties(canvas, { clientWidth: { value: 390 }, clientHeight: { value: 844 } })
		const frame = { leap: 0, eyes: 0, wings: 1, brain: 0, signal: 0, pull: 0, release: 0 }
		const { mesh, ringStart } = fly.wake
		const points = mesh.geometry.getAttribute('position')
		const info = mesh.geometry.getAttribute('info')
		const p = new T.Vector3()
		let extent = 0
		for (let i = 0; i < 112; i++) {
			const hover = { phase: i / 112, amount: 1, hz: 1.3, yaw: 0, roll: 0, detached: 0 }
			const pose = { direction: away(-1, 0, 0.48), ms: START_MS, ready: 0, idle: 0, hover }
			fly.update(pose, contactHeight)
			frameFly(fly, camera, canvas, light, frame, pose, 1, false)
			for (let k = 2 * ringStart; k < points.count; k += 2) {
				if (info.getY(k) <= 0) continue
				p.fromBufferAttribute(points, k).applyMatrix4(mesh.matrixWorld).project(camera)
				extent = Math.max(extent, Math.abs(p.x), Math.abs(p.y))
			}
		}
		expect(extent).toBeLessThan(1)
		dispose(fly.root)
		light.uMap.value.dispose()
	})
	it('keeps the tips on their observed trajectory and moves the front feet together to groom', async () => {
		await MeshoptDecoder.ready
		const light = lighting(),
			fly = buildFly([...decode(data('cuticle')), ...decode(data('limbs'))], light)
		const base = { direction: away(-1, 0, 0.48), ms: START_MS, ready: 0, idle: 0 }
		const surface = fly.root.children[2].children[0].children[0].children[1] as T.Mesh
		const points = surface.geometry.getAttribute('position')
		const closest = new T.Vector3(),
			v = new T.Vector3(),
			tip = new T.Vector3()
		let gap = 0,
			bend = 0,
			clearance = Infinity
		for (let j = 0; j < 112; j++) {
			const hover = { phase: j / 112, amount: 1, hz: 1.3, yaw: 0, roll: 0, detached: 0 }
			fly.update({ ...base, hover }, contactHeight)
			const hinge = surface.parent!.getWorldPosition(new T.Vector3())
			let span = 0
			for (let i = 0; i < points.count; i++) {
				v.fromBufferAttribute(points, i).applyMatrix4(surface.matrixWorld)
				clearance = Math.min(clearance, v.y - contactHeight(v.x, v.z))
				if (v.distanceTo(hinge) > span) {
					span = v.distanceTo(hinge)
					tip.copy(v)
				}
			}
			closest
				.fromBufferAttribute(fly.wake.mesh.geometry.getAttribute('position'), 1 + 2 * j)
				.applyMatrix4(fly.wake.mesh.matrixWorld)
			gap = Math.max(gap, closest.distanceTo(tip))
			if (hover.phase <= reversal) {
				const { mesh, ringStart, wingTip } = fly.wake
				const strip = mesh.geometry.getAttribute('position')
				const end = 2 * (ringStart + wingTip)
				closest.fromBufferAttribute(strip, end)
				const arriving = closest.clone().sub(v.fromBufferAttribute(strip, end - 2))
				const leaving = v.fromBufferAttribute(strip, end + 2).sub(closest)
				bend = Math.max(bend, arriving.angleTo(leaving))
				gap = Math.max(gap, closest.applyMatrix4(mesh.matrixWorld).distanceTo(tip))
			}
		}
		expect(gap).toBeLessThan(0.0001)
		// Drawing tolerance at the moving join, not an anatomical angle.
		expect(bend).toBeLessThan(Math.PI / 6)
		expect(clearance).toBeGreaterThan(0.1)
		const rotate = (phase: number, yaw: number) => {
			fly.update({ ...base, hover: { phase, amount: 1, hz: 1.3, yaw, roll: 0.5, detached: 1 } }, contactHeight)
			return fly.root.quaternion.clone()
		}
		rotate(0.51, 0.2)
		const released = rotate(0.55, 0.3)
		const turns = fly.wake.counterTurn
		expect(rotate(0.89, 1.39).multiply(turns[0]).angleTo(released)).toBeLessThan(0.00001)
		expect(rotate(0.12, 2.3).multiply(turns[1]).angleTo(released)).toBeLessThan(0.00001)
		expect(turns[0].angleTo(new T.Quaternion())).toBeLessThan(0.00001)
		fly.update({ ...base, hover: { phase: 0.31, amount: 1, hz: 1, yaw: 1, roll: 0.6, detached: 1 } }, contactHeight)
		expect(fly.halteres.map((p) => p.visible)).toEqual([false, true])
		fly.update({ ...base, groom: { reach: 1, phase: 0 } }, contactHeight)
		expect(fly.halteres.map((p) => p.visible)).toEqual([true, true])
		const [a, b] = light.uTips.value
		expect(a.distanceTo(b)).toBeLessThan(0.1)
		expect(a.y).toBeGreaterThan(0.32)
		fly.update(base, contactHeight)
		expect(a.distanceTo(b)).toBeGreaterThan(1)
		dispose(fly.root)
		light.uMap.value.dispose()
	})
})

describe('reaction and share state', () => {
	it('times the first painted cue, rejects a false start and records three attempts only', () => {
		vi.useFakeTimers()
		vi.stubGlobal('window', globalThis)
		const onDodge = vi.fn()
		const test = new Reaction(
			() => {},
			() => {},
			onDodge,
		)
		try {
			test.press(0)
			test.press(1)
			expect(test.state.phase).toBe('early')
			vi.advanceTimersByTime(2600)
			expect(test.state.scores).toHaveLength(0)
			test.pause()
			expect(test.nextFrame()).toBe(false)
			test.resume()
			for (const ms of [310, 208, 412]) {
				vi.advanceTimersByTime(4100)
				expect(test.nextFrame()).toBe(true)
				expect(test.nextFrame()).toBe(false)
				vi.advanceTimersByTime(ms)
				test.press(performance.now())
			}
			expect(onDodge).toHaveBeenCalledTimes(3)
			expect(test.state).toEqual({ phase: 'done', scores: [310, 208, 412] })
			expect(Math.min(...test.state.scores)).toBe(208)
			test.press(performance.now())
			expect(test.state.scores).toHaveLength(0)
		} finally {
			test.reset()
			vi.unstubAllGlobals()
			vi.useRealTimers()
		}
		expect(scoreTrial([240], 300, 299)).toEqual({ phase: 'early', scores: [240] })
	})
	it('round trips all seven views and rejects legacy or malformed parameters', () => {
		for (const macro of SCENES) {
			const settings = restore({
				macro,
				angle: '1.727',
				speed: '71',
				turn: '1.55',
				tilt: '0.75',
				zoom: '1.6',
				missing: '1',
				sight: 'human',
				eye: '-1',
				x: '-.11',
				y: '.18',
			})
			expect(restore(decodeShareState(encodeShareState(share(settings))))).toEqual(settings)
		}
		expect(restore({ atlas: '1', mode: 'replay', zoom: '3.8', step: 'brain' })).toEqual(restore({}))
		expect(share(restore({ macro: 'wings', speed: '342', missing: 'z' }))).toEqual({
			macro: 'wings',
			speed: 100,
			missing: false,
		})
		expect(share(restore({ macro: 'signal', eye: '1', x: 'NaN', y: '999' }))).toEqual({ macro: 'signal', eye: 1, x: 0, y: 1 })
		expect(share(restore({ macro: 'dodge', best: '274', scores: '913' }))).toEqual({ macro: 'dodge', best: 274 })
		expect(share(restore({ macro: 'dodge', best: '-1' }))).toEqual({ macro: 'dodge' })
	})
	it('discards unrecognised fields without triggering a demonstration', () => {
		for (const macro of ['', 'show', 'atlas', 'brain.new', 'constructor'])
			expect(restore({ macro, zoom: '2', swat: 'true', best: '116', angle: '0' })).toEqual(restore({}))
		for (const angle of ['', 'inf', 'NaN', '1.e', 'undefined'])
			expect(restore({ macro: 'leap', angle }).angle).toBeNull()
		expect(restore({ macro: 'leap', angle: '0' }).angle).toBe(0)
		expect(restore({ macro: 'eyes', sight: 'unknown' }).sight).toBe('human')
		expect(restore({ macro: 'signal', eye: '1.0' }).spot).toBeNull()
	})
	it('restores the paused stroke, post-swat caption and final comparison without arming a test', () => {
		const at = (url: string) => restore(decodeShareState(url))
		expect(at('macro:wings,phase:0.2419').held).toBe(0.2419)
		expect(at('macro:wings,phase:NaN').held).toBeNull()
		const spin = at('macro:wings,missing:1,phase:0.467,spin:1.89')
		expect(at(encodeShareState(share(spin)))).toEqual(spin)
		expect(share(at('macro:peach,swat:1'))).toEqual({ macro: 'peach', swat: true })
		const dodge = at('macro:dodge')
		expect(share(dodge, { phase: 'early', scores: [399, 284] })).toEqual({ macro: 'dodge' })
		const final = share(dodge, { phase: 'done', scores: [399, 284, 321] })
		expect(final).toEqual({ macro: 'dodge', best: 284 })
		expect(at(encodeShareState(final)).result).toBe(284)
		expect(at('macro:brain,best:284').result).toBeNull()
	})
})
