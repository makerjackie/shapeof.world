import { Mesh, PerspectiveCamera } from 'three'
import { describe, expect, it } from 'vitest'
import { decodeShareState } from '~/lib/share-state'
import { field, fields, firstField, overviewShot, stages, waferRadius } from './machine'
import { hairWidths, sizes } from './model'
import { createOpening, openingShot, travelSeconds } from './opening'
import { stops } from './path'
import { places } from './places'
import { createRig } from './rig'
import { pitch } from './size'
import { cuticle } from './strand'
import { readVisit } from './visit'

describe('a hair on one field', () => {
  it('compares widths in the opening and pitches on the printed grating', () => {
    expect(sizes.hair * 1e6).toBeCloseTo(70)
    expect(sizes.line * 1e9).toBeCloseTo(13)
    expect(hairWidths).toBe(5400)
    expect(Math.round(sizes.hair / pitch / 100) * 100).toBe(2700)
    expect(cuticle.length).toBeGreaterThanOrEqual(5)
    expect(cuticle.length).toBeLessThanOrEqual(10)
    expect(cuticle.height).toBeCloseTo(0.4)
  })

  it('begins on a real exposure field fully inside the rim', () => {
    const { wafer } = stages(0), last = stops[stops.length - 1]!
    const x = firstField.x - last.x - wafer.x, z = firstField.z - wafer.z
    expect(waferRadius * 2000).toBe(300)
    expect([field.wide * 1000, field.long * 1000]).toEqual([26, 33])
    expect(fields.some(f => Math.hypot(x - f.x, z - f.z) < 1e-8)).toBe(true)
    expect(Math.hypot(Math.abs(x) + field.long / 2, Math.abs(z) + field.wide / 2)).toBeLessThan(waferRadius)
  })

  it.each([[1440, 900], [390, 844], [360, 640], [844, 390], [667, 375]])('stays on the wafer through the pullback at %i × %i', (width, height) => {
    const room = { width, height, upright: width < height, low: height < 510 }
    const camera = new PerspectiveCamera(), rig = createRig()
    const frames = Math.ceil(travelSeconds * 60)
    let tall = 0
    for (let i = 0; i <= frames; i++) {
      const shot = openingShot(room, i / frames)
      if (i) {
        expect(shot.tall).toBeGreaterThan(tall)
        expect(shot.tall / tall).toBeLessThan(1.20)
      }
      tall = shot.tall
      rig.update(1 / 60, shot, camera, width, height, true)
      const centre = firstField.clone().project(camera)
      expect(Math.abs(centre.x)).toBeLessThan(1)
      expect(Math.abs(centre.y)).toBeLessThan(1)
    }
    const end = overviewShot(room)
    expect(rig.now.at.distanceTo(end.at)).toBeLessThan(1e-9)
    for (const axis of ['tall', 'yaw', 'pitch', 'x', 'y', 'fov'] as const) expect(rig.now[axis]).toBeCloseTo(end[axis], 9)
  })
  it.each([1, 0.6])('keeps the curved near mesh within its index range at detail %s', detail => {
    const intro = createOpening(detail)
    try {
      intro.update(0.00018)
      expect(intro.group.visible).toBe(true)
      expect(intro.group.position.x).toBe(firstField.x)
      let vertices = 0
      for (const child of intro.group.children) {
        if (!(child instanceof Mesh)) continue
        const geometry = child.geometry
        const n = geometry.getAttribute('position').count
        const maxIndex = geometry.index.array.reduce((max: number, index: number) => Math.max(max, index), 0)
        expect(maxIndex).toBe(n - 1)
        vertices += n
      }
      expect(vertices).toBeGreaterThan(1000)
      intro.update(0.024)
      expect(intro.group.visible).toBe(false)
    } finally {
      intro.dispose()
    }
  })
})

describe('shared scenes bypass the comparison', () => {
  const read = (link: string) => readVisit(decodeShareState(link))
  it.each(places)('preserves place %s', place => expect(read('place:' + place).place).toBe(place))
  it('keeps old parameters', () => {
    expect(read('place:tin,mode:slow,at:9.25')).toMatchObject({ place: 'tin', mode: 'slow', at: 9.25 })
    expect(read('place:light,at:1.6,filling:glass')).toMatchObject({ place: 'light', filling: 'glass', at: 1.6 })
    expect(read('place:print,machine:high,pattern:circuit,count:7')).toMatchObject({ place: 'print', machine: 'high', pattern: 'circuit', count: 7 })
    expect(read('place:size,at:0.58').at).toBe(0.58)
  })
  it('falls back on missing and malformed values', () => {
    expect(read('').place).toBe('')
    expect(read('place:bad,filling:water,mode:bad,pattern:bad,at:nan,count:infinite')).toEqual(read(''))
    expect(read('place:print,count:1000').count).toBe(26)
  })
})
