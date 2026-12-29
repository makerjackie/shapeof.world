import { expect, it } from 'vitest'
import { decodeShareState, encodeShareState } from '~/lib/share-state'
import { caption } from './captions'
import { angleChange, detent, exposureAt, focusLayout, imageCentre, segment, sequence, snapTurns } from './focus'
import { comparison, distances, fieldFrame, galaxy, moonKm, webbKm } from './framing'
import { EVENTS, flight, mirrorLayout } from './model'
import {
  actionAt,
  controlsChanged,
  COUNT,
  degreesC,
  firstLock,
  nudgeWings,
  sectionAt,
  shieldReady,
  wingCatch,
  wingsReady,
  incomingMoment,
  initial,
  layersAt,
  needsDissolve,
  sharedMoment,
  opticsView,
  pose,
  shieldHeat,
  steps,
  transition,
  travelYears,
} from './story'
import { cardView, cardWords } from './share'
import { cutawayHeight } from './sunshield'

const screens = [
  [1440, 900],
  [390, 844],
  [360, 640],
  [844, 390],
  [667, 375],
  [320, 568],
  [768, 1024],
]
const zh = <T>(text: T) => text

it('names the active mechanism on each flight day without promoting the date to a title', () => {
  for (const [name, a, b, day] of EVENTS.slice(0, 14)) {
    const t = (a + b) / (2 * shieldReady)
    const copy = caption(zh, { step: 'unfold', t })
    expect(actionAt(t)).toBe(name)
    expect(copy.title.length).toBeLessThanOrEqual(10)
    expect(copy.note).toBe(day === 0 ? '发射当天' : '发射后第 ' + day + ' 天')
  }
  expect(actionAt(0)).toBe('solar')
  expect(actionAt(1)).toBe('complete')
  const end = caption(zh, { step: 'unfold', t: 1 })
  expect(end.title).toBe('伞撑好了，镜子还缺两边')
  expect(end.note).toBe('发射后第 10 天')
  expect(caption(zh, { step: 'deep', t: 0.62 }).title).toBe('光走了131亿年')
  expect(caption(zh, { step: 'deep', t: 1 }).title).toBe('没有人能去修它')
})

it('goes from any chapter to any other without skipping fairing closure or corrupting the destination', () => {
  for (const first of steps)
    for (const next of steps) {
      const a = pose({ step: first, t: 0.39 }),
        b = pose(initial(next))
      for (const u of [0, 0.18, 0.5, 0.7, 1]) {
        const p = transition(a, b, u)
        const { close, release, time } = opticsView(p)
        if (time > 0) expect(release).toBe(1)
        if (release > 0) expect(close).toBe(1)
        for (const n of Object.values(p)) expect(Number.isFinite(n)).toBe(true)
        if (u === 1) {
          expect(p.at).toBeCloseTo(b.at, 12)
          expect(p.heat).toBe(b.heat)
          expect(p.wings).toBe(b.wings)
          expect(p.focus).toBe(b.focus)
          expect(p.compare).toBe(b.compare)
          expect(p.field).toBe(b.field)
        }
      }
    }
})

it('converts separate model extrema to Celsius and tensions the films one at a time from the hot side', () => {
  expect(degreesC(shieldHeat.hot)).toBe(110)
  expect(degreesC(shieldHeat.cold)).toBe(-237)
  for (let i = 0; i <= 5; i++) {
    const f = flight(layersAt(i / 5))
    expect(f.tight).toEqual(Array.from({ length: 5 }, (_, j) => +(i > j)))
    if (i < 5) expect(flight(layersAt((i + 0.5) / 5)).tight[i]).toBeCloseTo(0.5, 8)
  }
  for (let layer = 0; layer < 5; layer++) {
    const at = (y: number) => cutawayHeight(y, layer, layer, 1)
    expect(cutawayHeight(0.1, layer, layer, 0)).toBe(0.1)
    expect(at(0.3) - at(0.1)).toBeCloseTo(0.2, 10)
    if (layer > 0) expect(at(0.1)).toBeGreaterThan(cutawayHeight(0.1, layer - 1, layer - 1, 1))
  }
})

it('ends the transport at layer five, then raises the secondary and radiator without opening a wing', () => {
  const end = pose({ step: 'unfold', t: 1 })
  expect(flight(end.at).tight).toEqual([1, 1, 1, 1, 1])
  expect(flight(end.at).tripod).toBe(0)
  const heat = pose({ step: 'heat', t: 1 })
  const wings = pose(initial('wings'))
  expect(heat.at).toBe(shieldReady)
  expect(wings.at).toBe(wingsReady)
  let previous = end.at
  const days = new Set<number>()
  for (let i = 0; i <= 100; i++) {
    const t = i / 100
    expect(pose({ step: 'unfold', t }).at).toBeLessThanOrEqual(end.at)
    expect(pose({ step: 'heat', t }).at).toBe(end.at)
    const frame = transition(heat, wings, t)
    const f = flight(frame.at)
    expect(f.t).toBeGreaterThanOrEqual(previous)
    expect([f.portWing, f.starboardWing]).toEqual([0, 0])
    if (f.radiator > 0) expect(f.tripod).toBe(1)
    days.add(f.day)
    previous = frame.at
  }
  expect([...days]).toEqual([10, 11, 12])
  expect(flight(previous).radiator).toBe(1)
})

it('enlarges only the gaps and restores the shade and telescope on a reverse pull', () => {
  const start = sectionAt(1, 0)
  expect(start.isolated).toBe(0)
  expect(start.lift).toEqual([0, 0, 0, 0, 0])
  expect(sectionAt(1, .2).isolated).toBe(1)
  let prev = start
  for (let i = 1; i <= 50; i++) {
    const current = sectionAt(1, i / 50)
    expect(current.lift[0]).toBe(0)
    for (let j = 1; j < 5; j++) {
      expect(current.lift[j]).toBeGreaterThanOrEqual(current.lift[j-1])
      expect(current.lift[j]).toBeGreaterThanOrEqual(prev.lift[j])
    }
    expect(current.lift[4]).toBeGreaterThan(prev.lift[4])
    prev = current
  }
  expect(sectionAt(0, 1).lift).toEqual(start.lift)
  expect(sectionAt(1, 0)).toEqual(start)
})

it('cues the deep catch once, only when the second wing reaches its stop', () => {
  const path = [0, .41, firstLock, firstLock, .99, 1, 1, .95, 1, .2, 0]
  const cues = path.slice(1).map((end, i) => wingCatch(path[i], end))
  expect(cues.filter(Boolean)).toEqual(['first', 'lock', 'lock'])
  expect(wingCatch(0, 1)).toBe('lock')
})

it('holds both wings back on entry, then locks the port wing before the starboard wing', () => {
  const at = (t: number) => flight(pose({ step: 'wings', t }).at)
  expect(at(0).portWing).toBe(0)
  expect(at(firstLock).portWing).toBeCloseTo(1)
  expect(at(firstLock).starboardWing).toBeCloseTo(0)
  expect(at(1).starboardWing).toBe(1)
})

it('links A, B and C reflection spots to the physical 18-segment pupil, including the two wings', () => {
  const pupil = mirrorLayout()
  expect(new Set(sequence).size).toBe(COUNT)
  const matches = sequence.map((id) => {
    const { x, y } = segment(id)
    const facet = pupil.findIndex((p) => Math.hypot(x - p.x, y - p.y) < 1e-8)
    expect(facet).toBeGreaterThanOrEqual(0)
    return { id, facet, wing: pupil[facet].wing }
  })
  expect(new Set(matches.map((m) => m.facet)).size).toBe(18)
  expect(
    matches
      .filter((m) => m.wing === 1)
      .map((m) => m.id)
      .sort((a, b) => a - b),
  ).toEqual([7, 8, 13])
  expect(
    matches
      .filter((m) => m.wing === -1)
      .map((m) => m.id)
      .sort((a, b) => a - b),
  ).toEqual([10, 11, 16])
})

it('one rotation makes eighteen reversible detents, including when crossing the angle wrap', () => {
  expect(detent * COUNT).toBeCloseTo(Math.PI * 2, 9)
  expect(angleChange(Math.PI - detent / 2, -Math.PI + detent / 2)).toBeCloseTo(1)
  expect(angleChange(-Math.PI + detent / 2, Math.PI - detent / 2)).toBeCloseTo(-1)
  expect(snapTurns(7, 7.22)).toBe(7)
  expect(snapTurns(7, 7.62)).toBe(8)
  expect(snapTurns(7, 6.5)).toBe(6)
  expect(snapTurns(18, 20.25)).toBe(18)
  expect(snapTurns(0, -0.93)).toBe(0)
  expect(exposureAt(17.8).lock).toBe(0)
  expect(exposureAt(18).lock).toBe(1)
})

it('moves one real image at a time and all 18 arrive at the same point', () => {
  for (const [w, h] of screens) {
    const field = focusLayout(w, h)
    const spot = (i: number, n: number) => imageCentre(i, n, field)
    for (let i = 0; i < COUNT; i++) {
      const a = spot(i, 0),
        b = spot(i, i + 0.5),
        c = spot(i, COUNT)
      expect(spot(i, i)).toEqual(a)
      expect(a.x).toBeGreaterThan(0)
      expect(a.x).toBeLessThan(w)
      expect(a.y).toBeGreaterThan(0)
      expect(a.y).toBeLessThan(h)
      expect(b.x).toBeCloseTo((a.x + c.x) / 2)
      expect(b.y).toBeCloseTo((a.y + c.y) / 2)
      expect(spot(i, i + 1)).toEqual(c)
      expect(c).toEqual({ x: field.x, y: field.y })
    }
  }
})

it('keeps the two exposures registered while moving the comparison line', () => {
  for (const [w, h] of screens) {
    const a = comparison(w, h, 0)
    for (const t of [0.05, 0.35, 0.77, 1]) {
      const b = comparison(w, h, t)
      expect([b.left, b.top, b.width, b.height]).toEqual([a.left, a.top, a.width, a.height])
      expect(a.divider - b.divider).toBeCloseTo(a.travel * t)
      expect(b.x).toBeGreaterThanOrEqual(23)
      expect(b.x).toBeLessThanOrEqual(w - 23)
    }
  }
})

it('keeps the aperture centred on the NIRSpec galaxy and the end distances at scale', () => {
  expect(travelYears / 1e8).toBe(131)
  expect(travelYears / 1e9).toBe(13.1)
  expect(moonKm).toBe(384400)
  expect(webbKm).toBe(1500000)
  for (const [w, h] of screens) {
    for (const t of [0, 0.125, 0.267, 0.536, 1]) {
      const p = fieldFrame(w, h, t)
      expect((p.x - p.left) / p.width).toBeCloseTo(galaxy.x, 11)
      expect((p.y - p.top) / p.height).toBeCloseTo(galaxy.y, 11)
      const { earth, moon, webb } = distances(w, h, t)
      expect((moon.x - earth.x) / (webb.x - earth.x)).toBeCloseTo(moonKm / webbKm, 11)
      expect((moon.y - earth.y) / (webb.y - earth.y)).toBeCloseTo(moonKm / webbKm, 11)
    }
  }
})

it('round-trips all steps through the site codec, restores full detents and bounds damaged links', () => {
  for (const step of steps)
    for (let n = 0; n <= COUNT; n++) {
      const t = n / COUNT
      const saved = encodeShareState({ step, t })
      const reloaded = incomingMoment(decodeShareState(saved))
      expect(reloaded.step).toBe(step)
      expect(reloaded.t).toBeCloseTo(t, 5)
      if (step === 'focus') expect(reloaded.t).toBe(t)
    }
  expect(incomingMoment({ step: 'other', t: '-999' })).toEqual(initial('pack'))
  expect(incomingMoment({ step: 'unfold', t: '0.71e500' })).toEqual(initial('unfold'))
  expect(incomingMoment({ step: 'infrared', t: 'NaN' })).toEqual(initial('infrared'))
  expect(incomingMoment({ step: 'deep', t: '3' }).t).toBe(1)
})

it('restores the first latch from a five-place link before the second wing starts', () => {
  const saved = encodeShareState({ step: 'wings', t: firstLock })
  const reloaded = incomingMoment(decodeShareState(saved))
  expect(reloaded.t).toBe(firstLock)
  expect(flight(pose(reloaded).at)).toMatchObject({ day: 13, portWing: 1, starboardWing: 0 })
  for (const t of [0.51428, 0.5143]) expect(incomingMoment({ step: 'wings', t: String(t) }).t).toBe(t)
})

it('does not replay deployment as a side effect of skipping to an observation', () => {
  const from = pose(initial('pack'))
  expect(needsDissolve(from, pose(initial('unfold')))).toBe(false)
  for (const step of steps.slice(2)) expect(needsDissolve(from, pose(initial(step)))).toBe(true)
  const opened = pose({ step: 'unfold', t: 1 }),
    hot = pose(initial('heat'))
  const a = pose({ step: 'heat', t: 1 }),
    b = pose(initial('wings'))
  expect(needsDissolve(opened, hot)).toBe(false)
  expect(needsDissolve(a, b)).toBe(false)
  for (const u of [0.01, 0.25, 0.5, 0.98]) {
    const f = flight(transition(a, b, u).at)
    expect([f.portWing, f.starboardWing]).toEqual([0, 0])
  }
})

it('publishes each caption and detent as soon as its mechanism changes', () => {
  for (const [, start] of EVENTS.slice(1, 14)) {
    const a = start / shieldReady
    expect(controlsChanged({ step: 'unfold', t: a - 1e-7 }, a + 1e-7)).toBe(true)
  }
  for (let n = 1; n < 18; n++) {
    const t = (n - 0.01) / 18
    expect(controlsChanged({ step: 'focus', t }, n / 18)).toBe(true)
    expect(controlsChanged({ step: 'focus', t }, t + 0.005 / 18)).toBe(false)
    const m = sharedMoment({ step: 'focus', t })
    expect(m.t).toBe(n / 18)
    expect(cardWords(zh, m).summary).toBe('已对齐 ' + n + ' 块')
  }
})

it('keeps the selected photograph, temperature or mirror question on the corresponding share card', () => {
  const questions = steps.map((step) => {
    const m = initial(step)
    const { w, h, left } = cardView(m)
    expect(w - left).toBeGreaterThanOrEqual(1080)
    expect(h).toBe(918)
    const { summary, question } = cardWords(zh, m)
    expect(summary?.length).toBeGreaterThan(0)
    expect(summary).not.toBe(question)
    return question
  })
  expect(new Set(questions).size).toBe(7)
})

it('lands on each latch in either keyboard direction and stays at both stops', () => {
  let t = 0
  const events = []
  for (const direction of [1, -1]) {
    for (let i = 1; i <= 20; i++) {
      const next = nudgeWings(t, direction)
      if (wingCatch(t, next)) events.push(i)
      t = next
      if (i === 10) expect(t).toBe(firstLock)
    }
    expect(t).toBe(direction > 0 ? 1 : 0)
    expect(nudgeWings(t, direction)).toBe(t)
  }
  expect(events).toEqual([10, 20])
})
