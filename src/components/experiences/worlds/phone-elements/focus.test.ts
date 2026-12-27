import * as T from 'three'
import { describe, expect, it } from 'vitest'
import { press } from '~/components/experiences/world-kit/steps'
import { decodeShareState, encodeShareState } from '~/lib/share-state'
import { cameraOptics, disposeDiagram, visibleOptic } from './circuits'
import { chapterOf, duration, focusAt, jump, opticParts, publish, readPhone, refit, sequence, settleFocus, stepKey, testFocus, where } from './model'

const steps = sequence.map(s => ({ id: stepKey(s), chapter: chapterOf(s), show: duration(s) ? () => {} : undefined }))
const camera = { kind: 'detail', id: 'camera' } as const

describe('tracing a blurred photograph to the actuator', () => {
  it('uses the same optical demand in both trials and a stationary unpowered carrier', () => {
    for (let i = 0; i <= 100; i++) {
      const aim = i / 100
      const out = focusAt(aim, true), fitted = focusAt(aim, false)
      expect(1 / out.distance + 1 / (4 + out.needed)).toBeCloseTo(1 / 4, 12)
      expect(out.needed).toBe(fitted.needed)
      expect(out.travel).toBe(0)
      expect(out.offset).toBe(.25)
      expect(fitted.travel).toBe(fitted.needed)
      expect(fitted.blur).toBe(0)
      expect(out.blur).toBeCloseTo(aim / 15, 12)
    }
    expect(focusAt(0, true)).toEqual(focusAt(0, false))
    expect(focusAt(1, true).mismatch).toBeCloseTo(2 / 7, 12)
    expect(focusAt(1, false).offset - focusAt(1, true).offset).toBeCloseTo(.59)
  })

  it('leaves a wrong selection stopped and requires an explicit refit even after a correct selection', () => {
    const broken = testFocus(jump({ kind: 'remove', id: 'nd' }, false))
    const key = stepKey(where(broken))
    expect(key).toBe('detail-camera')
    expect(broken).toMatchObject({ af: 'out', probe: null, tried: false, drive: 1 })
    expect(refit(broken)).toBe(false)
    for (const part of opticParts) {
      broken.probe = part
      expect(press(steps, key, broken.tried)).toBe('show')
      expect(broken.af).toBe('out')
      if (part !== 'magnet') expect(refit(broken)).toBe(false)
    }
    const watching = { ...broken, probe: null }
    expect(refit(watching, true)).toBe(true)
    expect(refit(broken)).toBe(true)
    expect(broken).toEqual(watching)
    expect(refit(broken)).toBe(false)
    expect(broken).toMatchObject({ af: 'in', tried: true, probe: null })
    expect(press(steps, key, broken.tried)).toBe(steps.findIndex(s => s.id === 'detail-battery'))
    expect(refit(jump(camera, false), true)).toBe(false)
  })

  it('restores a fault, clue, focus distance and pose without adding any guided steps', () => {
    const original = jump(camera, true)
    original.drive = .53
    original.hand = { pitch: -.823, yaw: 1.42, zoom: 2.6 }
    let l = testFocus(original)
    for (let n = 0; n < 10; n++) {
      for (const probe of opticParts) {
        l.probe = probe
        const packed = encodeShareState(publish(l))
        expect(packed.length).toBeLessThan(160)
        const after = readPhone(decodeShareState(packed), true)
        expect(after).toEqual(l)
      }
      expect(refit(l)).toBe(true)
      expect(readPhone(decodeShareState(encodeShareState(publish(l))), true)).toEqual(l)
      l = testFocus(l)
      expect(l.hand).toEqual(original.hand)
      expect(l.drive).toBe(.53)
      expect(l.tried).toBe(false)
    }
    expect(sequence).toHaveLength(49)
    expect(publish(original)).not.toHaveProperty('af')
  })

  it('keeps malformed or unrelated links out of the test', () => {
    const active = { part: 'camera', af: 'out', tried: '1', probe: '<invalid>', drive: 'NaN' }
    expect(readPhone(active, false)).toMatchObject({ af: 'out', drive: 1, probe: null, tried: false })
    expect(readPhone({ ...active, af: 'in', probe: 'magnet', tried: '0' }, false))
      .toMatchObject({ af: 'in', probe: null, tried: true })
    const overrides: Record<string, string>[] = [{ mode: 'pull' }, { part: 'battery' }, { af: 'bad' }]
    for (const override of overrides) {
      const live = readPhone({ ...active, ...override }, true)
      expect(live.af).toBeNull()
      expect(publish(live)).not.toHaveProperty('af')
    }
  })

  it('seats the magnets before lens travel, holds on pause and shares only the result', () => {
    const l = testFocus(jump({ kind: 'intro' }, false))
    l.probe = 'magnet'
    refit(l)
    expect(l.seat).toBe(0)
    expect(settleFocus(l, .17)).toBe(true)
    expect(focusAt(l.drive, false, l.seat).travel).toBe(0)
    l.held = true
    const paused = l.seat
    expect(settleFocus(l, 2)).toBe(false)
    expect(l.seat).toBe(paused)
    l.held = false
    settleFocus(l, .23)
    const step = focusAt(l.drive, false, l.seat)
    expect(step.travel).toBeGreaterThan(0)
    expect(step.travel).toBeLessThan(step.needed)
    expect(publish(l)).not.toHaveProperty('seat')
    expect(readPhone(decodeShareState(encodeShareState(publish(l))), false)).toMatchObject({ af: 'in', seat: 1 })
    l.still = true
    settleFocus(l, 0)
    expect(l.seat).toBe(1)
    expect(focusAt(l.drive, false, l.seat).mismatch).toBe(0)
    expect(settleFocus(l, .1)).toBe(false)
  })

  it('keeps a visible gap and a spread of sensor hits until the actual magnet returns', () => {
    const d = cameraOptics()
    const { group } = d, a = d.anchors!
    const lines = group.children.find(o => o instanceof T.LineSegments) as T.LineSegments
    const p = lines.geometry.getAttribute('position')
    const update = (drive: number, removed: boolean, seat = 1) => {
      d.update(drive, 0, .01, true, { af: removed ? 'out' : 'in', probe: null, seat })
      group.updateMatrixWorld(true)
      return { z: a.lens.z, coil: a.coil.z, y: a.magnet.y, hit: p.getX(1) - p.getX(3) }
    }
    const stuck = update(1, true)
    expect(stuck.hit).toBeGreaterThan(.25)
    const cover = new T.Mesh(new T.BoxGeometry(6, 3, .1), new T.MeshBasicMaterial())
    cover.position.set(0, 5.95, -3)
    cover.updateMatrixWorld(true)
    for (const part of opticParts) {
      const ray = new T.Raycaster(a[part].clone().setZ(-4), new T.Vector3(0, 0, 1))
      expect(visibleOptic(ray, group)).toBe(part)
      expect(visibleOptic(ray, group, cover)).toBeNull()
    }
    cover.geometry.dispose(); cover.material.dispose()
    const far = update(0, true)
    expect(far.hit).toBeCloseTo(0)
    expect(far.z).toBe(stuck.z)
    const seated = update(1, false, .4)
    expect(seated.z).toBe(stuck.z)
    expect(seated.y).toBeLessThan(stuck.y)
    const good = update(1, false)
    expect(good.y).toBe(seated.y)
    expect(good.hit).toBeCloseTo(0)
    expect(stuck.z - good.z).toBeCloseTo(.59)
    expect(stuck.coil - good.coil).toBeCloseTo(.59)
    expect(stuck.y - good.y).toBeGreaterThan(.4)
    expect(update(1, true)).toEqual(stuck)
    disposeDiagram(group)
  })
})
