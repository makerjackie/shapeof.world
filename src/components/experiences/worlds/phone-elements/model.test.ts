import * as T from 'three'
import { describe, expect, it } from 'vitest'
import { decodeShareState, encodeShareState } from '~/lib/share-state'
import { press } from '~/components/experiences/world-kit/steps'
import { battery, cameraOptics, chargingCoils, disposeDiagram, joints, lensTravel, screws, speaker } from './circuits'
import { chapterOf, demonstrate, duration, heapAt, jump, publish, readPhone, reclaim, sequence, stepKey, walkTo, where } from './model'
import { GRAM, HEAPS, oreKg, rockAll } from './numbers'
import { FitPhone } from './studio'
import { drives, oreDetails, partIds, pullIds } from './words'

describe('a phone in 49 steps', () => {
  const steps = sequence.map(s => ({ id: stepKey(s), chapter: chapterOf(s), show: duration(s) ? () => {} : undefined }))
  it('can enter every step independently and move on after a demonstration', () => {
    expect(steps).toHaveLength(49)
    expect(new Set(steps.map(step => step.id)).size).toBe(steps.length)
    expect([...new Set(steps.map(step => step.chapter))]).toEqual(['open', 'inside', 'pull', 'weigh', 'rock'])
    sequence.forEach((stop, i) => {
      const l = jump(stop, false)
      const key = stepKey(stop), next = i === sequence.length - 1 ? 'leave' : i + 1
      expect(stepKey(where(l))).toBe(key)
      expect(press(steps, key, l.tried)).toBe(duration(stop) ? 'show' : next)
      if (duration(stop)) {
        demonstrate(l, stop, 1)
        expect(l.tried).toBe(true)
        if (l.part) expect(l.drive).toBe(1)
        if (stop.kind === 'remove') expect(l.gone).toBe(true)
        if (stop.kind === 'seal') expect(l.apart).toBe(0)
        if (stop.kind === 'layers') expect(l.apart).toBe(1)
      }
      expect(press(steps, stepKey(where(l)), l.tried)).toBe(next)
    })
    expect(sequence.filter(s => s.kind === 'detail')).toHaveLength(partIds.length)
    expect(sequence.filter(s => s.kind === 'remove')).toHaveLength(pullIds.length)
    for (const id of partIds) expect(!!drives[id]).toBe(!!duration({ kind: 'detail', id }))
  })
  it('preserves the view and a partially completed demonstration in a real share link', () => {
    for (const s of sequence) {
      const live = jump(s, false)
      if (duration(s)) demonstrate(live, s, .413)
      live.hand = { yaw: .45678, pitch: -.64826, zoom: 2.812 }
      live.playing = s.kind === 'weight'
      const packed = encodeShareState(publish(live))
      expect(packed.length).toBeLessThan(160)
      const restored = readPhone(decodeShareState(packed), true)
      expect(where(restored)).toEqual(s)
      expect(restored.playing).toBe(false)
      expect(publish(restored)).toEqual(publish(live))
    }
    HEAPS.forEach((_, i) => expect(heapAt(walkTo(i + 1))).toBe(i + 1))
  })
  it('accepts legacy state and clamps invalid controls before creating geometry', () => {
    expect(where(readPhone({ mode: 'open', apart: '.36' }, true))).toEqual({ kind: 'layers' })
    expect(readPhone({ mode: 'pull', pull: 'in', out: '1' }, false)).toMatchObject({ pull: 'in', gone: true, tried: true })
    expect(readPhone({ mode: 'rock', rock: 'old' }, true).phones).toBe(GRAM.phones)
    const bad = readPhone({ part: 'xx', walk: '1e900', zoom: '-3', drive: '99', ore: '45', phones: '-1', pitch: 'NaN' }, true)
    expect(bad).toMatchObject({ part: null, walk: 0, drive: 1, ore: 7, phones: 1, hand: { zoom: .55, pitch: 0 } })
    expect(readPhone({ mode: 'pull', part: 'camera', pull: 'xx' }, true)).toMatchObject({ part: null, pull: 'nd' })
  })
  it('moves in both directions between the phone and ore at constant density', () => {
    expect(oreDetails).toHaveLength(oreKg.length)
    expect(reclaim(1)).toMatchObject({ phones: 1, gold: .0063 })
    expect(reclaim(1).ore).toBeCloseTo(2.1)
    expect(reclaim(159).ore).toBeCloseTo(333.9)
    expect(reclaim(159).gold).toBeCloseTo(1, 2)
    for (const n of [1, 2, 48, 87, 159]) {
      const r = reclaim(n)
      expect(r.scale ** 3 * rockAll).toBeCloseTo(r.ore, 6)
      expect(r.ore / 1000 * GRAM.inOre).toBeCloseTo(r.gold, 8)
    }
  })
})

describe('close-ups', () => {
  it('increases lens-to-sensor distance for nearer subjects', () => {
    expect(lensTravel(0)).toBeCloseTo(.25)
    expect(lensTravel(1)).toBeCloseTo(.84)
    for (let i = 0; i < 100; i++) expect(lensTravel((i + 1) / 100)).toBeGreaterThan(lensTravel(i / 100))
  })
  it('updates every diagram at both limits and in the middle', () => {
    for (const build of [battery, cameraOptics, chargingCoils, joints, screws, speaker]) {
      const d = build()
      for (const drive of [0, .5, 1, 0]) {
        d.update(drive, 3, .02, false)
        d.group.updateMatrixWorld(true)
        d.group.traverse(o => {
          expect(o.matrixWorld.elements.every(Number.isFinite)).toBe(true)
          if (o instanceof T.InstancedMesh) expect(o.instanceMatrix.array.every(Number.isFinite)).toBe(true)
        })
      }
      disposeDiagram(d.group)
    }
  })
  it('keeps both near and far layers within the area left by the controls', () => {
    for (const [width, height, yaw, pitch, roll] of [
      [320, 568, .71, -.95, -.23], [390, 844, .59, -1.04, -.35],
      [844, 390, .86, -.24, -.05], [1440, 900, .86, -.24, -.05],
    ]) {
      const tall = height > width
      const phone = new FitPhone(), camera = new T.PerspectiveCamera(26, width / height)
      const facing = { centre: new T.Vector3(0, 0, tall ? 3.34 : 2.3), pitch, yaw, roll, fill: .928 }
      const room = { x: .6 * width, y: .47 * height, width: .56 * width, height: .5 * height, tall, low: false, guide: false, full: false, blocked: [] }
      const back = tall ? -10.95 : -8.7, glass = tall ? 17.5 : 13.2
      const bounds = new T.Box3(new T.Vector3(-3.6, -7.5, back), new T.Vector3(3.6, 7.5, glass))
      phone.measure([], facing, bounds)
      phone.frame(camera, room, width, height, facing.fill, 1, .02, true)
      for (const x of [-3.6, 3.6]) for (const y of [-7.5, 7.5]) for (const z of [back, glass]) {
        const p = new T.Vector3(x, y, z).sub(facing.centre).applyEuler(new T.Euler(facing.pitch, facing.yaw, facing.roll, 'YXZ')).project(camera)
        expect(Math.abs((1 + p.x) * width / 2 - room.x)).toBeLessThan(room.width / 2)
        expect(Math.abs((1 - p.y) * height / 2 - room.y)).toBeLessThan(room.height / 2)
      }
    }
  })
})
