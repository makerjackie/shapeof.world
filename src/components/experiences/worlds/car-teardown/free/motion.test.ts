import { describe, expect, it } from 'vitest'
import * as T from 'three'
import { VEHICLE_SPEC } from '../vehicle-spec'
import { halfPi } from './camera'
import { angle, nut, pitch, positionNuts } from './hardware'
import { NUT_PITCH, portrait } from './layout'
import type { Part } from './model'
import { animate, flight, place, position, rollAngle, rollingHeight } from './motion'

describe('Five-stud wheel', () => {
	it('seats five nuts at the original v4 angles, scattering at native size until arranged', () => {
		const row = new T.InstancedMesh(nut(), new T.MeshBasicMaterial(), 5)
		const m = new T.Matrix4()
		const centres = (spread: number, tidy = 0) => {
			positionNuts(row, spread, 0, tidy)
			return Array.from({ length: 5 }, (_, i) => {
				row.getMatrixAt(i, m)
				const p = new T.Vector3().setFromMatrixPosition(m)
				expect(new T.Vector3().setFromMatrixScale(m).x).toBeCloseTo(1, 6)
				return p
			})
		}
		const fitted = centres(0)
		for (const [i, p] of fitted.entries()) {
			expect(p.length()).toBeCloseTo(.055, 6)
			expect(p.x).toBeCloseTo(pitch * Math.cos(angle(i)), 6)
			expect(p.distanceTo(fitted[(i + 1) % 5])).toBeCloseTo(2 * pitch * Math.sin(Math.PI / 5), 6)
		}
		const loose = centres(1)
		expect(new Set(loose.map(p => p.y)).size).toBe(5)
		for (const [i, p] of loose.entries()) for (const q of loose.slice(i + 1)) expect(p.distanceTo(q)).toBeGreaterThan(.026)
		const line = centres(1, 1).sort((a, b) => a.x - b.x)
		for (const [i, p] of line.entries()) {
			expect(p.y).toBeCloseTo(0, 6)
			expect(p.x).toBeCloseTo((i - 2) * NUT_PITCH, 6)
		}
		expect(centres(0)).toEqual(fitted)
		row.dispose()
		row.geometry.dispose()
		row.material.dispose()
	})
	it('rolls a circumference per turn and pivots on the shoulder without sinking into the floor', () => {
		const radius = VEHICLE_SPEC.wheels.radius
		expect(rollAngle(2 * Math.PI * radius)).toBeCloseTo(-2 * Math.PI)
		expect(rollingHeight(0)).toBeCloseTo(radius)
		expect(rollingHeight(halfPi)).toBeCloseTo(.143 * .836, 5)
		// Raw wheels.py stations, before coupe lateral scaling.
		const tread = [[.1, .383], [.118, .38], [.127, .374], [.137, .358], [.142, .338], [.143, .312]]
		for (let i = 0; i <= 90; i++) {
			const a = i * halfPi / 90
			const bottom = Math.max(...tread.map(([z, r]) => r * Math.cos(a) + z * .836 * Math.sin(a)))
			expect(rollingHeight(a)).toBeGreaterThanOrEqual(bottom - .0001)
			expect(rollingHeight(a)).toBeLessThan(bottom + .0015)
		}
	})
	it('lands with the face up on either side, retaining its spin through the final frame', () => {
		for (const side of [-1, 1]) {
			const id = side === 1 ? 'wheelFR' : 'wheelFL'
			const part: Part = {
				id, root: new T.Group(), outward: new T.Vector3(0, 0, side),
				home: new T.Vector3(1.4, .384, side * .816), half: new T.Vector3(.384, .11955, .384),
				flat: new T.Quaternion().setFromAxisAngle(new T.Vector3(1, 0, 0), -side * halfPi),
			}
			place(part, position(part, undefined, .072))
			const drop = flight(part, position(part, portrait[id], .072), 'tip', 0, .2)
			const before = animate(part, { ...drop, elapsed: .99999 * drop.time })
			const after = animate(part, { ...drop, elapsed: drop.time })
			expect(after.p.distanceTo(before.p)).toBeLessThan(.0001)
			expect(after.q.angleTo(before.q)).toBeLessThan(.0001)
			expect(part.outward.clone().applyQuaternion(after.q).y).toBeCloseTo(1, 6)
			expect(after.p.y).toBeCloseTo(part.half.y + .002, 6)
		}
	})
})
