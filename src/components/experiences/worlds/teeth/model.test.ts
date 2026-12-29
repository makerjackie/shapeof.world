import { describe, expect, it } from 'vitest'
import { decodeShareState, encodeShareState } from '~/lib/share-state'
import { press } from '~/components/experiences/world-kit/steps'
import {
  CANALS,
  ENTRANCE,
  FIXED_DAMAGE,
  FLOOR,
  FORK,
  INTERIOR,
  MOLAR,
  ROOF,
  MAIN,
  EXTRAS,
  SHOTS,
  itinerary,
  WIDTH_RANGE,
  arrive,
  canalAt,
  channelAt,
  compareWidth,
  decayStage,
  lesionAt,
  pitCenter,
  pitRadius,
  publish,
  restore,
  sectionZ,
  snapWidth,
  toothState,
  treatment,
  lumenPart,
} from './model'
import { aim, blend, ease } from './camera'
import { assembly } from './restorations'
import { landmarks } from './exhibit'
import { demos, explain, guidedVisit, heading, track, waitsForDemo } from './guide'
import { anatomy, scenes } from './story'

describe('a reversible visit', () => {
  it('opens on the same pit without giving away its width, then cuts a healthy tooth', () => {
    const opening = restore({}).visit
    expect(heading(opening)).toBe('这个小洞，里面有多大？')
    expect(toothState(opening)).toEqual(toothState(arrive('predict')))
    expect(toothState({ ...opening, value: 1 })).toMatchObject({ damage: FIXED_DAMAGE, cut: 0 })
    expect(toothState(arrive('slice'))).toMatchObject({ damage: 0, cut: 1 })
    expect([ENTRANCE.mm, INTERIOR.mm]).toEqual([1.2, 2.5])
  })
  it('keeps seven stops in the main sequence and restores all previous addresses', () => {
    expect(MAIN).toEqual(['pit', 'slice', 'predict', 'cavity', 'filling', 'endo', 'contact'])
    for (const shot of MAIN) expect(itinerary(shot)).toBe(MAIN)
    expect(EXTRAS).toEqual(['whole', 'fissure', 'pulp', 'canals', 'socket', 'mineral', 'cap', 'implant', 'arches'])
    for (const shot of EXTRAS) {
      const { visit, view, labels } = restore(decodeShareState('shot:' + shot + ',v:0.71,done:1,labels:0,zoom:1.4'))
      expect(visit).toMatchObject({ shot, value: 0.71, done: true })
      expect(labels).toBe(false)
      expect(view.zoom).toBe(1.4)
      const path = itinerary(shot)
      expect(path.filter(id => id !== shot)).toEqual(MAIN)
      expect(MAIN).toContain(path[path.indexOf(shot) + 1])
      expect(publish(visit, view, labels).shot).toBe(shot)
    }
    expect(toothState(restore({ shot: 'fissure' }).visit).damage).toBe(0)
    expect(restore({ shot: 'canals', v: '1', part: 'ml' }).visit.part).toBe('ml')
  })
  it('round trips every view and keeps a manual transport for all demonstrations', () => {
    for (const id of SHOTS) {
      const rail = itinerary(id).map(step => ({ id: step, chapter: scenes[step].chapter, show: waitsForDemo(step) ? () => {} : undefined }))
      const i = rail.findIndex(s => s.id === id)
      const next = i === rail.length - 1 ? 'leave' : i + 1
      const manual = ['predict', 'canals', 'mineral', 'cap', 'implant', 'arches'].includes(id)
      expect(press(rail, id, false)).toBe(manual ? 'show' : next)
      expect(press(rail, id, true)).toBe(next)
      for (const t of [0, 0.25, 0.5, 0.75, 1]) {
        const v = { ...arrive(id), value: t, done: id === 'predict' && t > 0 }
        const hand = { yaw: -1.3, pitch: 0.12, zoom: 1.45 }
        const link = encodeShareState(publish(v, hand))
        expect(restore(decodeShareState(link))).toEqual({ visit: v, view: hand, labels: true })
        expect(restore(decodeShareState(encodeShareState(publish(v, hand, false)))).labels).toBe(false)
        expect(explain(v).length).toBeGreaterThan(3)
        expect(landmarks(v).every((p) => anatomy[p].text.length > 0)).toBe(true)
        if (demos[id]) expect(track(v)).not.toBeNull()
        expect(Object.values(aim(v, 0, false)).every(Number.isFinite)).toBe(true)
      }
    }
  })
  it('shows the recovery branch and opens a cutaway for a guided repair', () => {
    expect(guidedVisit(arrive('mineral')).protect).toBe(true)
    for (const shot of ['cavity', 'filling', 'endo'] as const) {
      const outside = { ...arrive(shot), section: false }
      const inside = guidedVisit(outside)
      expect(inside.section).toBe(true)
      expect(toothState(inside).cut).toBe(1)
      expect(outside.section).toBe(false)
    }
  })
  it('constrains the inputs to a known shot, allowed parts and the visible range', () => {
    const result = restore({
      shot: 'unknown',
      part: '__proto__',
      v: '-2',
      yaw: 'Infinity',
      pitch: '-100',
      zoom: '23',
      protect: 'true',
    })
    expect(result.visit).toEqual(arrive('pit'))
    expect(result.view).toEqual({ yaw: 0, pitch: -3, zoom: 3.6 })
  })
  it('moves the cavity lens with the cut, and describes seating at the end', () => {
    const cavity = arrive('cavity')
    const pitch = (amount: number) => aim(cavity, 0, true, amount).pitch
    expect(pitch(0.5)).toBeCloseTo((pitch(1) + pitch(0)) * 0.5)
    for (const shot of ['cap', 'filling', 'implant'] as const) {
      expect(explain({ ...arrive(shot), value: 0.58 })).toBe(scenes[shot].body)
      expect(explain({ ...arrive(shot), value: 1 })).not.toBe(scenes[shot].body)
    }
  })
  it('lets the heading answer its own question once the picture has', () => {
    for (const shot of ['canals', 'cavity', 'filling', 'endo', 'implant'] as const) {
      expect(heading({ ...arrive(shot), value: 0 })).toBe(scenes[shot].title)
      expect(heading({ ...arrive(shot), value: 1 })).not.toBe(scenes[shot].title)
    }
    expect(heading({ ...arrive('mineral'), value: 1, protect: false })).toBe(scenes.mineral.title)
    expect(heading({ ...arrive('mineral'), value: 1, protect: true })).not.toBe(scenes.mineral.title)
  })
  it('uses the short way around the tooth even after an interrupted turn', () => {
    const f = { x: 0, y: 0, z: 0, yaw: 3.1, pitch: 0, roll: 0, radius: 34, px: 200, py: 250 }
    const dest = { ...f, yaw: -3.1, radius: 62 }
    expect(blend(f, dest, 0).yaw).toEqual(f.yaw)
    expect(blend(f, dest, 1)).toEqual(dest)
    expect(blend(f, dest, 0.5).yaw).toBeGreaterThan(3.1)
    expect([ease(-1), ease(0.5), ease(2)]).toEqual([0, 0.5, 1])
  })
})

describe('predicting the same opening before taking a section', () => {
  it('moves only the plane, preserving both the outer breach and the hidden profile', () => {
    const lesion = lesionAt(FIXED_DAMAGE)
    for (const guess of [null, 0.5, ENTRANCE.mm, INTERIOR.mm, 4]) {
      for (const value of [0, 0.26, 0.86, 1, 0.6, 0]) {
        const v = { ...arrive('predict'), guess, value, done: true }
        const state = toothState(v)
        expect(state.cut).toBe(value)
        expect(state.damage).toBe(FIXED_DAMAGE)
        expect(lesionAt(state.damage)).toEqual(lesion)
        expect(state.access).toBe(0)
      }
    }
  })

  it('places each tick on the missing wall, excluding the brown halo', () => {
    const lesion = lesionAt(FIXED_DAMAGE)
    for (const line of [ENTRANCE, INTERIOR]) {
      const d = MOLAR.fossa - line.y
      const center = pitCenter(d, 0)
      expect(line.mm).toBeCloseTo(line.right - line.left, 1)
      for (const x of [line.left, line.right]) {
        expect(sectionZ(x, line.y, 1)).toBeCloseTo(line.z)
        const dx = (x - center.x) * 0.9,
          dz = (line.z - center.z) * 1.11
        expect(Math.hypot(dx, dz)).toBeCloseTo(
          pitRadius(Math.atan2(dx, dz), d, lesion.depth * 0.73, 0, lesion.opening, lesion.width), 4,
        )
      }
    }
    expect(ENTRANCE.y - INTERIOR.y).toBe(1.5)
    expect(INTERIOR.mm).toBeGreaterThan(ENTRANCE.mm + 0.7)
    expect(INTERIOR.mm).toBeLessThan(WIDTH_RANGE.max)
  })

  it('reports narrow, equal and wide estimates in tenths of a millimetre, leaving demonstrations unscored', () => {
    expect(compareWidth(null)).toBeNull()
    expect(compareWidth(INTERIOR.mm)).toBe(0)
    expect(compareWidth(INTERIOR.mm - 0.9)).toBe(0.9)
    expect(compareWidth(INTERIOR.mm + 0.5)).toBe(-0.5)
    expect(snapWidth(1.234)).toBe(1.2)
    expect(snapWidth(-6)).toBe(WIDTH_RANGE.min)
    expect(snapWidth(6)).toBe(WIDTH_RANGE.max)
  })

  it('round trips decisions and interruptions without converting an automatic cut to a manual one', () => {
    for (const guess of [null, 0.5, 2.8, 4]) {
      for (const [value, done] of [[0, false], [0, true], [0.477, true], [1, true]] as const) {
        const v = { ...arrive('predict'), guess, value, done }
        const link = encodeShareState(publish(v, { yaw: 0, pitch: 0, zoom: 1 }))
        expect(restore(decodeShareState(link)).visit).toEqual(v)
      }
    }
    expect(restore({ shot: 'predict', guess: 'Infinity' }).visit.guess).toBeNull()
    expect(restore({ shot: 'predict', guess: '40', v: '1' }).visit).toMatchObject({ guess: 4, value: 1, done: true })
    expect(restore({ shot: 'cavity', guess: '3.4', v: '0.744' }).visit).toMatchObject({ guess: null, value: 0.744 })
  })
})

describe('anatomy and conditions', () => {
  it('follows two different roots while preserving the hidden lingual canal', () => {
    expect(MOLAR.cusps).toHaveLength(5)
    expect(ROOF - FLOOR).toBeCloseTo(1.54)
    expect(FORK).toBeCloseTo(-3.15)
    for (const y of [-2, -4, -7, -9, -11, -12]) {
      const [mb, ml, d] = CANALS.map((c) => canalAt(c, y))
      expect(mb.x).toBeLessThan(d.x)
      expect(ml.z).toBeLessThan(mb.z)
      expect(Math.abs(sectionZ(mb.x, y, 1) - mb.z)).toBeLessThan(mb.radius)
      expect(Math.abs(sectionZ(d.x, y, 1) - d.z)).toBeLessThan(d.radius)
      expect(sectionZ(ml.x, y, 1)).toBeGreaterThan(ml.z + ml.radius)
    }
  })
  it('names and picks each of the three canals in the transparent view', () => {
    const v = arrive('canals')
    expect(landmarks(v)).toEqual(['canal', 'pulp'])
    expect(new Set(landmarks({ ...v, value: 1 }))).toEqual(new Set(CANALS))
    expect(channelAt(0, FLOOR + 0.01, 0)).toBe('pulp')
    for (const id of CANALS) {
      for (let y = -12.8; y < FLOOR; y += 0.13) {
        const c = canalAt(id, y)
        expect(channelAt(c.x, y, c.z)).toBe(id)
      }
      const packed = encodeShareState(publish({ ...v, value: 1, part: id }, { yaw: 0, pitch: 0, zoom: 1 }))
      expect(restore(decodeShareState(packed)).visit.part).toBe(id)
    }
  })
  it('keeps mineral recovery in the intact range and enlarges advanced lesions below the surface', () => {
    const early = arrive('mineral')
    const healthy = toothState({ ...early, protect: true, value: 1 })
    const risk = toothState({ ...early, value: 1 })
    expect(healthy.damage).toBeLessThan(risk.damage)
    expect(lesionAt(risk.damage).opening).toEqual(0)
    expect([0, 0.17, 0.42, 0.69, 1].map(decayStage)).toEqual([0, 1, 2, 3, 4])
    for (let i = 0; i < 100; i++) {
      const a = lesionAt(i / 100),
        b = lesionAt((i + 1) / 100)
      expect(a.depth).toBeLessThanOrEqual(b.depth)
      expect(a.width).toBeLessThanOrEqual(b.width)
    }
  })
  it('keeps the lesion narrower at the surface and matches each prepared restoration', () => {
    const lesion = lesionAt(0.945),
      depth = lesion.depth * 0.73
    const r = (a: number, d: number) => pitRadius(a, d, depth, 0, lesion.opening, lesion.width)
    for (let i = 0; i < 48; i++) {
      const a = (i * Math.PI) / 24
      expect(r(a, 1.6)).toBeGreaterThan(r(a, 0.01))
      expect(r(a, depth)).toBeLessThan(0.006)
      expect(pitRadius(a, 1, 5.48, 2, 0, 0)).toBeCloseTo(1.335)
      expect(pitRadius(a, 1, 2.9, 1, 0, 0)).toBeCloseTo(1.168)
    }
    expect(pitCenter(2, 1)).toEqual(pitCenter(2, 2))
    expect(pitCenter(2, 0)).not.toEqual(pitCenter(0, 0))
  })
  it('seals only cleaned canals, stopping at the floor before closing the crown', () => {
    for (let i = 0; i < 101; i++) {
      const t = i / 100,
        a = treatment(t)
      if (a.seal > 0) expect(a.clean).toBe(1)
      if (a.core > 0) expect(a.seal).toBe(1)
      expect(a.sealEdge).toBeLessThanOrEqual(FLOOR + 1e-6)
      if (t < 0.82) expect(a.core).toBe(0)
    }
    expect(lumenPart(-11, 0.3)).toBe('canal')
    expect(lumenPart(-9, 0.72)).toBe('seal')
    expect(lumenPart(-1.4, 0.55)).toBe('canal')
    expect(lumenPart(0.5, 1)).toBe('resin')
    expect(lumenPart(-1.4, 1)).toBe('seal')
  })
  it('reveals the hidden filled canal only in a completed and open endodontic example', () => {
    const v = { ...arrive('endo'), value: 1, through: true, done: true }
    const packed = encodeShareState(publish(v, { yaw: 0, pitch: 0, zoom: 1 }))
    expect(restore(decodeShareState(packed)).visit).toEqual(v)
    expect(toothState(v)).toMatchObject({ xray: 1, seal: 1, core: 1, clean: 1 })
    expect(landmarks(v)).toEqual(['ml', 'mb', 'd', 'resin'])
    for (const [shot, t, cut] of [
      ['endo', '0.87', '1'],
      ['endo', '1', '0'],
      ['filling', '1', '1'],
    ]) {
      const restored = restore({ shot, v: t, cut, through: '1' }).visit
      expect(restored.through).toBe(false)
      expect(toothState(restored).xray).toBe(0)
    }
  })
  it('distinguishes local restoration, canal cleaning, crown and replacement cases', () => {
    const fill = toothState({ ...arrive('filling'), value: 1 })
    expect([fill.access, fill.clean, fill.seal, fill.restoration]).toEqual([1, 0, 0, 1])
    const middle = toothState({ ...arrive('endo'), value: 0.43 })
    expect([middle.access, middle.clean, middle.seal]).toEqual([2, 1, 0])
    expect(toothState({ ...arrive('endo'), value: 1 }).seal).toBe(1)
    expect(toothState(arrive('cap')).implant).toBe(false)
    expect(toothState(arrive('implant')).crown).toBe(false)
    expect(assembly(0.4).fixture).toBe(0)
    expect(assembly(0.4).cap).toBeGreaterThan(assembly(0.4).abutment)
    expect([assembly(1).fixture, assembly(1).abutment, assembly(1).cap]).toEqual([0, 0, 0])
  })
})
