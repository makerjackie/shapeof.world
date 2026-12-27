import { describe, expect, it } from 'vitest'
import { ALTERNATOR_IN_ENGINE as A, ELECTRICAL_INSTALL as I, PINION_TOOTH as tooth } from './electrical-install'
import { ELECTRICAL_TEARDOWN } from './electrical-teardown'
import { TRANSMISSION_GEOMETRY as T, VEHICLE_SPEC as S } from './vehicle-spec'

const card = (id: string) => ELECTRICAL_TEARDOWN.find((p) => p.id === 'electrical-' + id)!
const mm = (xyz: number[]) => xyz.map((v) => Math.round(v * 1000))

describe('CAD electrical mounting planes', () => {
	it('uses the centre of the 265–279 mm belt land, including the plate and rear stud', () => {
		expect(mm(I.pulley)).toEqual([1832, 420, -170])
		expect(card('alternator').anchor).toEqual(I.pulley)
		expect(I.alternator[0] + I.shaftOffset).toBeCloseTo(I.pulley[0], 9)
		expect(I.alternator.slice(1)).toEqual(I.pulley.slice(1))
		expect(mm(I.alternatorLug)).toEqual([1709, 440, -157])
		expect(0.078 / A.radius).toBeCloseTo(S.electrical.alternatorPulleyRatio, 9)
		expect(card('alternator').data[0].value).toBe('2.05∶1')
	})

	it('aligns the starter pinion with CAD flywheel 172 and keeps the static teeth clear', () => {
		const engine = S.engine.geometry
		expect(card('starter').anchor).toEqual(I.starter)
		expect(I.pinionX).toBeCloseTo(1.292, 9)
		expect(I.starter[0] + engine.starterLength / 2).toBeCloseTo(T.flywheelFaceX, 9)
		expect(I.starterLug[0]).toBeCloseTo(1.1835, 9)
		expect(mm(I.starterLug).slice(1)).toEqual([436, 127])
		const distance = Math.hypot(I.starter[1] - S.engine.crankY, I.starter[2])
		const toothTip = Math.hypot(tooth.center + tooth.height / 2, tooth.width / 2)
		expect(distance - toothTip).toBeGreaterThan(engine.flywheelRadius)
	})

	it('seats all four heads above the plug wells with sockets facing the intake loom', () => {
		expect(I.coils.map((c) => mm(c.center)[0])).toEqual([1704, 1608, 1512, 1416])
		for (const { center, socket } of I.coils) {
			expect(center[1]).toBeCloseTo(0.733, 9)
			expect(socket.slice(0, 2)).toEqual(center.slice(0, 2))
			expect(socket[2]).toBeLessThan(0)
			expect(socket[2]).toBeGreaterThan(I.coilLoomZ)
		}
		expect(I.bootEndY).toBeCloseTo(0.614, 9)
		expect(card('coils').anchor).toEqual(I.coilBank)
		expect(card('coils').data[0]).toMatchObject({
			label: { zh: '单只初级供电', en: 'Primary supply per coil' },
			value: '12 V',
		})
	})
})
