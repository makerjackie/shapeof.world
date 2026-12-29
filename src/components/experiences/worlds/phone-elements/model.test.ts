import * as T from 'three'
import { describe, expect, it } from 'vitest'
import { decodeShareState, encodeShareState } from '~/lib/share-state'
import { press } from '~/components/experiences/world-kit/steps'
import { battery, cameraOptics, chargingCoils, disposeDiagram, joints, lensTravel, screws, speaker, strengthen, tremor } from './circuits'
import { chapterOf, demonstrate, duration, guide, heapAt, jump, publish, readPhone, reclaim, sequence, stepKey, walkTo, where } from './model'
import { GRAM, HEAPS, oreKg, rockAll } from './numbers'
import { pitFrame, pitScale, type Room } from './frame'
import { samples, smelted, Specimens } from './specimen'
import { FitPhone, Pickup } from './studio'
import { drives, oreDetails, partIds, pullIds } from './words'

describe('the first frame', () => {
  it('uses the live projection even when a translated title wraps to an extra line', () => {
    for (const tall of [true, false]) {
      const room: Room = { x: tall ? 168 : 1020, y: 440, width: tall ? 312 : 810, height: 480, tall, blocked: [], low: false, guide: false, full: false }
      const scale = pitScale(room)
      const start = pitFrame(room)
      const wrapped = pitFrame({ ...room, y: room.y + 20, height: room.height - 40 })
      expect(wrapped.y).toBeCloseTo(start.y + 20)
      expect(wrapped.width).toBeCloseTo(start.width)
      expect(start.x + (tall ? 22 : 104) * scale).toBeCloseTo(room.x)
      expect(start.y + (tall ? 71 : 54) * scale).toBeCloseTo(room.y)
      const capture = pitFrame(room, .6)
      expect(capture.width / start.width).toBeCloseTo(.6)
      expect(capture.height / start.height).toBeCloseTo(.6)
    }
  })
})

describe('a phone in 49 stops', () => {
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
  it('guides a visitor in ten steps, and lets any other stop join in while it is open', () => {
    const way = guide('intro').map(stepKey)
    expect(way).toHaveLength(10)
    expect([...new Set(guide('intro').map(chapterOf))]).toEqual(['open', 'inside', 'pull', 'weigh', 'rock'])
    sequence.forEach((stop, i) => {
      const key = stepKey(stop), here = guide(key), at = here.findIndex(s => stepKey(s) === key)
      expect(at).toBeGreaterThanOrEqual(0)
      expect(here).toHaveLength(way.includes(key) ? 10 : 11)
      // Leaving a stop beside the way goes on along it, never back.
      if (here[at + 1]) expect(sequence.indexOf(here[at + 1])).toBeGreaterThan(i)
    })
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
  it('distinguishes the opening pit, the later overview and original studio links', () => {
    const originals: Record<string, string>[] = [
      { mode: 'open', intro: '1', apart: '.36' },
      { intro: '1', apart: '.36' },
    ]
    for (const quiet of [true, false]) {
      const pit = readPhone({}, quiet)
      expect(pit).toMatchObject({ mode: 'rock', rock: 'one', opening: true })
      expect(publish(pit)).toHaveProperty('intro', true)
      expect(where(readPhone({ mode: 'rock', rock: 'one' }, quiet))).toEqual({ kind: 'quarry', id: 'one' })
      expect(where(readPhone({ mode: 'rock', intro: '1', rock: 'old' }, quiet))).toEqual({ kind: 'quarry', id: 'old' })
      for (const raw of originals) {
        const old = readPhone(raw, quiet)
        expect(old).toMatchObject({ mode: 'open', opening: true, apart: .36 })
        expect(where(old)).toEqual(where(pit))
        expect(readPhone(decodeShareState(encodeShareState(publish(old))), quiet)).toEqual(old)
      }
    }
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
    for (const build of [battery, cameraOptics, chargingCoils, joints, screws, speaker, strengthen, tremor]) {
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
  it('gives every part something of its own to watch, and takes it back with the slider', () => {
    const lumps = new Specimens(true), view = { yaw: -.4, pitch: .2, roll: .1, centre: new T.Vector3(1, 2, 3) }
    for (const id of partIds) {
      // Potassium goes into the glass; everywhere else the element comes out.
      expect(!!samples[id], id).toBe(id !== 'glass')
      if (!samples[id]) continue
      for (const tall of [false, true]) {
        const room = new T.Box3().makeEmpty()
        lumps.update(id, 0, view, tall, 2, false, room)
        expect(lumps.group.visible).toBe(false)
        expect(room.isEmpty()).toBe(true)
        lumps.update(id, 1, view, tall, 2, false, room)
        expect(lumps.group.visible).toBe(true)
        expect(lumps.out).toBe(1)
        expect(room.containsPoint(lumps.at), id).toBe(true)
        const shown = lumps.group.children.filter(o => o instanceof T.Mesh && o.visible) as T.Mesh[]
        expect(shown).toHaveLength(1)
        for (const name of ['position', 'normal']) expect(shown[0].geometry.getAttribute(name).array.every(Number.isFinite), id + ' ' + name).toBe(true)
      }
    }
    expect(smelted(.5)).toBe(0)
    expect(smelted(1)).toBe(1)
    lumps.update('glass', 1, view, false, 0, true, new T.Box3())
    expect(lumps.group.visible).toBe(false)
    lumps.dispose()
  })
  it('fills the surface of the glass with the larger ion', () => {
    const d = strengthen(), [small, big] = d.group.children.filter((o): o is T.InstancedMesh => o instanceof T.InstancedMesh)
    const size = (m: T.InstancedMesh, i: number) => { const at = new T.Matrix4(); m.getMatrixAt(i, at); return at.elements[0] }
    d.update(0, 0, 0, true)
    for (let i = 0; i < small.count; i++) { expect(size(small, i)).toBeCloseTo(.162); expect(size(big, i)).toBe(0) }
    d.update(1, 0, 0, true)
    for (let i = 0; i < small.count; i++) { expect(size(small, i)).toBeCloseTo(0); expect(size(big, i) / .162).toBeCloseTo(138 / 102, 2) }
    disposeDiagram(d.group)
  })
  it('picks up one phone without a jump at either end of the camera move', () => {
    for (const [w, h] of [[390, 844], [1440, 900], [667, 375]]) {
      const camera = new T.PerspectiveCamera(26, w / h, .1, 800)
      const rig = new T.Group()
      const corners = [new T.Vector3(-3.6, -7.5, -.4), new T.Vector3(3.6, 7.5, .4)]
      const projected = () => corners.flatMap(p => {
        const q = rig.localToWorld(p.clone()).project(camera)
        return [q.x * w, q.y * h]
      })
      camera.position.set(15, 12, 30)
      camera.lookAt(1, 5, -55)
      camera.zoom = .57
      camera.setViewOffset(w, h, -w * .22, h * .05, w, h)
      camera.updateMatrixWorld()
      rig.position.set(10, 7.48, -23)
      rig.rotation.set(-.04, -.56, 0, 'YXZ')
      const start = projected(), lift = new Pickup(camera, rig, new T.Texture())
      const studio = () => {
        rig.position.set(0, 0, 0)
        rig.rotation.set(-.12, .42, .07, 'YXZ')
        camera.position.set(0, 0, 45)
        camera.rotation.set(0, 0, 0)
        camera.zoom = 1
        camera.setViewOffset(w, h, w * .11, -h * .12, w, h)
        camera.updateMatrixWorld()
      }
      studio()
      const end = projected()
      expect(lift.move(camera, rig, 0)).toBe(1)
      projected().forEach((v, i) => expect(v).toBeCloseTo(start[i], 7))
      studio()
      expect(lift.move(camera, rig, .525)).toBeCloseTo(.5)
      expect(projected().every(Number.isFinite)).toBe(true)
      studio()
      expect(lift.move(camera, rig, .525)).toBe(0)
      projected().forEach((v, i) => expect(v).toBeCloseTo(end[i], 7))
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
