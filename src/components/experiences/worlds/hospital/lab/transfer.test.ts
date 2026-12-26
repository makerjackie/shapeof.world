import { Vector3 } from 'three'
import { describe, expect, it } from 'vitest'
import { FLOOR } from '../model'
import { movement } from '../routes'
import { createTransfer, landed, pickup, sampleEnd, transferPose } from './transfer'

describe('laboratory reception', () => {
  it('keeps the gripper at the tube cap while crossing to the belt, even when scrubbing backwards', () => {
    const tool = createTransfer()
    const actual = new Vector3()
    for (let i = 0; i <= 120; i++) {
      const p = pickup + Math.abs(60 - i) / 60 * (landed - pickup)
      tool.update(p)
      const target = movement('fork', p).pod
      target.y += .094
      tool.head.getWorldPosition(actual)
      expect(actual.distanceTo(target)).toBeLessThan(1e-6)
      expect(transferPose(p).opening).toBeCloseTo(.022, 6)
    }
    expect(transferPose(1).opening).toBeGreaterThan(.055)
    expect(transferPose(1.1)).toEqual(transferPose(0))
  })
  it('lifts clear of both rails before lowering vertically into the waiting base', () => {
    for (let i = 880; i <= 1000; i++) {
      const { pod } = movement('fork', i / 1000)
      if (pod.x > sampleEnd[0] - .23 && pod.x < sampleEnd[0] - .001) {
        expect(pod.y - FLOOR - .113).toBeGreaterThan(1.15)
      }
      if (i >= 947) {
        expect(pod.x).toBeCloseTo(sampleEnd[0], 7)
        expect(pod.z).toBeCloseTo(sampleEnd[2], 7)
      }
      if (i >= 972) expect(pod.distanceTo(new Vector3(...sampleEnd))).toBeLessThan(1e-7)
    }
  })
})
