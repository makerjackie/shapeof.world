import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import * as T from 'three'
import { MeshoptDecoder } from 'meshoptimizer/decoder'
import { beforeAll, describe, expect, it } from 'vitest'
import { decode, dispose } from './assets'
import { branches } from './brain'
import { lensSites } from './eye'
import { buildFly } from './fly'
import { lighting } from './light'
import {
	away,
	CRUISE_HZ,
	DOWNSTROKE_MS,
	FIRST_HZ,
	jump,
	prepare,
	PUSH_MS,
	RAD,
	SLOW,
	START_MS,
	STOP_MS,
	TAKEOFF_SECONDS,
	wingAngles,
	wingPhase,
} from './model'
import { restore } from './settings'
import { contactHeight, peach } from './peach'

const packed = (name: string) => readFileSync(new URL('./art/' + name + '.bin', import.meta.url))
const data = (name: string) => new Uint8Array(gunzipSync(packed(name)))
const parts = () => [...decode(data('cuticle')), ...decode(data('limbs'))]
beforeAll(async () => {
	await MeshoptDecoder.ready
})

describe('fruit fly takeoff', () => {
	it('places the wing lift, first downstroke and middle-foot release on the same clock', () => {
		expect(-PUSH_MS - START_MS).toBeCloseTo(1)
		expect(DOWNSTROKE_MS + PUSH_MS).toBeCloseTo(0.67)
		expect(PUSH_MS * SLOW).toBeCloseTo(999)
		expect(TAKEOFF_SECONDS).toBeCloseTo(2.115)
		expect(jump(START_MS)).toEqual({ travel: 0, rise: 0, roll: 0, pitch: 0, yaw: 0 })
		expect(jump(0).rise).toBeCloseTo(0.46)
		expect(jump(0).travel).toBeCloseTo(0.43)
		expect(jump(0).roll / RAD).toBeCloseTo(10.4)
		expect(jump(1.75).pitch / RAD).toBeCloseTo(20.15)
		// JEB Fig. 8A reports 0.48 ± 0.01 m/s over the first two milliseconds.
		const twoMs = Math.hypot(jump(2).travel - jump(0).travel, jump(2).rise - jump(0).rise) / 2
		expect(Math.abs(twoMs - 0.48)).toBeLessThan(0.01)
		for (let ms = START_MS; ms <= STOP_MS; ms += 0.06) {
			expect(jump(ms + 0.06).rise).toBeGreaterThanOrEqual(jump(ms).rise)
			expect(jump(ms + 0.06).travel).toBeGreaterThanOrEqual(jump(ms).travel)
		}
	})
	it('uses three fast strokes before cruising, without a phase discontinuity', () => {
		const t = 3000 / FIRST_HZ
		expect(wingPhase(t) - wingPhase(0)).toBeCloseTo(3)
		expect(wingPhase(t + 1000 / CRUISE_HZ) - wingPhase(t)).toBeCloseTo(1)
		const cycles = Array.from({ length: 20 }, (_, i) => wingAngles(i / 20))
		const sweeps = cycles.map((c) => c.sweep / RAD)
		expect(Math.max(...sweeps) - Math.min(...sweeps)).toBeCloseTo(143)
		expect(wingAngles(0.04).rotation).toBeGreaterThan(0)
		expect(wingAngles(0.6).rotation).toBeLessThan(0)
		expect(wingAngles(0)).toEqual(wingAngles(1))
		expect(wingAngles(-0.01).sweep).toBeCloseTo(wingAngles(0.99).sweep)
	})
	it('jumps away from the gesture in the tangent plane even as the camera moves', () => {
		for (const a of [0.22, 0.42, 0.89, 1.13])
			for (const [x, y] of [
				[1, 0],
				[-1, 0],
				[0, 1],
				[0, -1],
				[0.1, -0.9],
			]) {
				const dir = away(x, y, a),
					n = Math.hypot(x, y)
				expect(Math.hypot(dir.x, dir.z)).toBeCloseTo(1)
				expect(dir.x * Math.cos(a) + dir.z * Math.sin(a)).toBeCloseTo(-x / n)
				expect(dir.z * Math.cos(a) - dir.x * Math.sin(a)).toBeCloseTo(-y / n)
			}
		expect(prepare({ x: 1, z: 0 }, 1).feetX).toBeLessThan(0)
		expect(prepare({ x: -1, z: 0 }, 1).feetX).toBeGreaterThan(0)
		expect(prepare({ x: 0, z: 1 }, 1).feetX).toBe(0)
		expect(prepare({ x: 0, z: 1 }, 1).bodyZ).toBeGreaterThan(0)
	})
	it('accepts this edition’s views and returns old replay or atlas links to the peach', () => {
		for (const link of [
			{},
			{ step: 'brain', atlas: 'whole' },
			{ journey: 'flybody-journey', view: 'body', t: '115' },
			{ macro: 'atlas' },
		]) {
			expect(restore(link as Record<string, string>).view).toBe('peach')
		}
		expect(restore({ macro: 'leap' }).view).toBe('leap')
		expect(restore({ macro: 'brain' }).view).toBe('brain')
	})
})

describe('anatomical data', () => {
	it('keeps the source millimetre scale and the measured wing length after compression', () => {
		const model = parts(),
			vertex = new T.Vector3()
		let head = Infinity,
			abdomen = -Infinity,
			wing = 0
		for (const part of model) {
			const { name, geometry, at } = part,
				p = geometry.getAttribute('position')
			for (let i = 0; i < p.count; i++) {
				vertex.fromBufferAttribute(p, i)
				if (name === 'head' || name === 'head_red') head = Math.min(head, vertex.x)
				if (name.startsWith('abdomen_')) abdomen = Math.max(abdomen, vertex.x)
				if (name.startsWith('wing')) wing = Math.max(wing, vertex.distanceTo(at))
			}
		}
		expect(abdomen - head).toBeCloseTo(2.94, 2)
		expect(wing).toBeCloseTo(2.65, 2)
		model.forEach(({ geometry }) => geometry.dispose())
	})
	it('places roughly eight hundred facets on each eye, including alternating corner bristles', () => {
		const eye = decode(data('cuticle')).find((p) => p.name === 'head_red')!
		for (const corners of [false, true]) {
			const counts = [0, 0]
			lensSites(eye.geometry, corners, (p) => counts[Number(p.z > 0)]++)
			for (const n of counts) {
				expect(n).toBeGreaterThanOrEqual(750)
				expect(n).toBeLessThanOrEqual(800)
			}
			expect(Math.abs(counts[0] - counts[1])).toBeLessThanOrEqual(4)
		}
	})
	it('keeps six segmented legs attached through push-off and clears the fruit', () => {
		const decoded = parts()
		const pivots = decoded.filter((p) => p.name.includes('_T')).map((p) => p.at.clone())
		const light = lighting(),
			fly = buildFly(decoded, light)
		const legs = fly.root.children.slice(3)
		expect(legs.map((l) => l.children.length)).toEqual([8, 8, 8, 8, 8, 8])

		const a = new T.Vector3(),
			b = new T.Vector3()
		const wings = fly.root.children[2].children.map((m) => m.children[0].children[1] as T.Mesh)
		let clearance = Infinity
		let min = Infinity,
			max = 0,
			gap = 0
		for (let d = 0; d < 16; d++)
			for (let ms = START_MS; ms <= STOP_MS + 0.05; ms += 0.05) {
				fly.update(
					{ direction: away(Math.cos((d * Math.PI) / 8), Math.sin((d * Math.PI) / 8), 0.47), ready: 1, ms, idle: 0 },
					contactHeight,
				)
				if (ms >= 0)
					for (const wing of wings) {
						const p = wing.geometry.getAttribute('position')
						for (let i = 0; i < p.count; i += 11) {
							a.fromBufferAttribute(p, i).applyMatrix4(wing.matrixWorld)
							clearance = Math.min(clearance, a.y - contactHeight(a.x, a.z))
						}
					}
				legs.forEach((leg, k) => {
					const offset = Math.floor(k / 2) * 8
					for (let j = 1; j < 8; j++) {
						a.copy(pivots[offset + j]).applyMatrix4(leg.children[j - 1].matrixWorld)
						b.copy(pivots[offset + j]).applyMatrix4(leg.children[j].matrixWorld)
						gap = Math.max(gap, a.distanceTo(b))
					}
				})
				for (const p of light.uTips.value.slice(2, 4)) {
					const gap = p.y - contactHeight(p.x, p.z)
					if (ms < 0) max = Math.max(max, Math.abs(gap - 0.009))
					if (ms > STOP_MS - 0.05) min = Math.min(min, gap)
				}
				if (!fly.root.matrixWorld.elements.every(Number.isFinite)) throw Error('invalid pose')
			}
		expect(max).toBeLessThan(0.012)
		expect(gap).toBeLessThan(0.0001)
		expect(clearance).toBeGreaterThan(0.05)
		expect(min).toBeGreaterThan(0.25)
		const fruit = peach(light)
		let cost = 0,
			calls = 0
		for (const obj of [fruit, fly.root])
			obj.traverse((o) => {
				if (o instanceof T.Mesh) {
					const weight = obj === fruit || o.material.transparent ? 1 : 2
					cost += (weight * o.geometry.index.count) / 3
					calls += weight
				}
			})
		expect(cost).toBeLessThan(600000)
		expect(calls + 2).toBeLessThan(150)
		dispose(fruit)
		dispose(fly.root)
		light.uMap.value.dispose()
	})
	it('retains 1,200 real cells, without connecting distinct skeletons or leaving the EM volume', () => {
		let cells = 0,
			lines = 0,
			max = 0,
			min = Infinity
		const counts = [0, 0, 0, 0]
		for (const file of ['optic', 'central']) {
			const seen = new Set<number>()
			const n = branches(data(file), (a, b, id, region) => {
				if (!seen.has(id)) counts[region]++
				seen.add(id)
				lines++
				max = Math.max(max, a.x, b.x, a.y, b.y, a.z, b.z)
				min = Math.min(min, a.x, b.x, a.y, b.y, a.z, b.z)
				if (a.equals(b) || Math.max(a.z, b.z) > 480) throw Error('invalid segment')
			})
			expect(seen.size).toBe(n)
			cells += n
		}
		expect(counts).toEqual([396, 208, 542, 54])
		expect(cells).toBe(1200)
		expect(lines).toBe(99650)
		expect(min).toBeGreaterThanOrEqual(0)
		expect(max).toBeLessThan(1024)
	})
})
