import { describe, expect, it } from 'vitest'
import { decodeShareState, encodeShareState } from '~/lib/share-state'
import { BAYS, BEDS, cases, changes, CLOSES, count, DESK, HANDOVER, runNight, spotOf, sum, TURNOVER, URGENT, ZHOU, type Change } from './model'
import { advance, choices, endOf, enterNight, legs, nightOf, nightStops, paceAt, partsOf, publishNight, redo, restoreNight, shareOf, startOf, sumOf } from './story'
import { bloodOf, trailOf } from './lines'
import { FLOORS } from './places'
import { doors, levels, order, results } from './words'

describe.each(changes)('one night in the hospital (%s)', change => {
  const night = runNight(change), beds = BEDS + (change === 'bed' ? 1 : 0), bays = BAYS + (change === 'bay' ? 1 : 0)
  it('never puts two people in one bay, one bed, one chair or the scanner', () => {
    const doubles: string[] = []
    for (let m = 0; m <= CLOSES; m++) {
      const taken = new Set<string>(), put = (key: string) => { if (taken.has(key)) doubles.push(key + ' at ' + m); taken.add(key) }
      for (const r of night.residents) if (m < r.until) put('ward' + r.ward)
      for (const p of night.paths) {
        const spot = spotOf(p, m)
        if ('n' in spot) put(spot.at + spot.n)
        if (spot.at === 'ward' && !(spot.n < beds)) doubles.push('no such bed')
        if (spot.at === 'bay' && !(spot.n < bays)) doubles.push('no such bay')
        // A bay stays his while he is away at the scanner.
        if (spot.at === 'scan') { put('scan'); put('bay' + p.bay) }
      }
    }
    expect(doubles).toEqual([])
  })
  it('keeps everyone in order: desk, chair, bay, decision, then home or upstairs', () => {
    for (const p of night.paths) {
      expect(p.sit).toBe(p.arrive + DESK)
      expect(p.enter).toBeGreaterThanOrEqual(p.sit)
      if (!Number.isFinite(p.enter)) continue
      expect(p.decided).toBeGreaterThan(p.enter)
      if (p.scan) { expect(p.scan[0]).toBeGreaterThan(p.enter); expect(p.scan[1]).toBeLessThan(p.decided) }
      if (p.admit && Number.isFinite(p.left)) { expect(p.left).toBeGreaterThanOrEqual(p.decided + HANDOVER); expect(p.ward).toBeGreaterThanOrEqual(0) }
      if (!p.admit && p.decided <= CLOSES) expect(p.left).toBe(p.decided)
    }
  })
  it('leaves a bay empty long enough to be made ready', () => {
    for (let b = 0; b < bays; b++) {
      const used = night.paths.filter(p => p.bay === b).sort((a, c) => a.enter - c.enter)
      for (let i = 1; i < used.length; i++) expect(used[i].enter).toBeGreaterThanOrEqual(used[i - 1].left + TURNOVER)
    }
  })
  it('sees the same people arrive', () => expect(night.paths.map(p => [p.arrive, p.level])).toEqual(cases.map(c => [c.at, c.level])))
})

describe('what the story says about the night', () => {
  const is = (change: Change) => sum(runNight(change)), usual = is('none')
  it('has Zhou wait far longer for a bed than for a doctor, until the next morning', () => {
    expect(usual.toBed).toBeGreaterThan(10 * 60)
    expect(usual.toBed).toBeGreaterThan(8 * usual.toBay)
    expect(usual.up).toBeGreaterThanOrEqual(16 * 60)
    expect(usual.up).toBeLessThan(18 * 60)
  })
  it('has five of the six bays held by people waiting for a bed by dawn', () => {
    expect(count(runNight('none'), endOf('board')).stuck).toBe(5)
  })
  it('lets the level-2 patient who comes later go in first, within ten minutes of sitting down', () => {
    const { paths } = runNight('none'), urgent = paths.find(p => p.level === 2 && p.arrive > paths[ZHOU].arrive)!
    expect(urgent.id).toBe(URGENT)
    expect(urgent.enter).toBeLessThan(paths[ZHOU].enter)
    expect(urgent.arrive).toBeLessThan(endOf('triage'))
    for (const change of ['none', 'bay', 'early', 'bed'] as const) for (const p of runNight(change).paths) if (p.level === 2) expect(p.enter - p.sit).toBeLessThanOrEqual(10)
  })
  it('leaves level-4 patients who came before Zhou in their chairs when he goes in', () => {
    const { paths } = runNight('none'), still = paths.filter(p => p.level === 4 && p.arrive < paths[ZHOU].arrive && p.enter > endOf('triage'))
    expect(still.length).toBeGreaterThanOrEqual(2)
    expect(paths[ZHOU].enter).toBeLessThanOrEqual(endOf('triage'))
  })
  it('an extra emergency bay: less than half the sitting, and Zhou goes up at the same minute', () => {
    const more = is('bay')
    expect(more.up).toBe(usual.up)
    expect(more.chairHours).toBeLessThan(usual.chairHours * .5)
  })
  it('an extra bed upstairs: Zhou goes up the same evening and the waiting room eases too', () => {
    const more = is('bed')
    expect(more.up).toBeLessThan(6 * 60)
    expect(more.chairHours).toBeLessThan(usual.chairHours * .7)
    expect(more.heldHours).toBeLessThan(usual.heldHours)
  })
  it('blood drawn at triage: an earlier answer, the same bed', () => {
    const early = is('early')
    expect(early.decided).toBeLessThan(usual.decided - 45)
    expect(early.up).toBe(usual.up)
  })
  it('first come, first served: the level-2 patient waits over an hour', () => {
    const { paths } = runNight('fifo')
    expect(is('fifo').urgentWait).toBeGreaterThan(60)
    expect(is('fifo').urgentWait).toBe(paths[URGENT].enter - paths[URGENT].sit)
    expect(is('fifo').up).toBe(usual.up)
    // The part played in order of arrival ends with him still in his chair.
    expect(paths[URGENT].enter).toBeGreaterThan(endOf('triage', 'fifo'))
    expect(endOf('triage', 'fifo') - paths[URGENT].sit).toBeGreaterThan(60)
  })
})

describe('the way through the night', () => {
  it('moves on by itself, reaches the end of each part and rests there', () => {
    for (const stop of nightStops) {
      if (stop === 'change') continue
      let s = enterNight(stop), seconds = 0
      while (s.running && s.minute < endOf(stop) && seconds < 400) { s = advance(s, 1 / 30); seconds += 1 / 30 }
      expect(s.minute).toBe(endOf(stop))
      expect(s.running).toBe(false)
      expect(Math.abs(seconds - legs[stop].seconds)).toBeLessThan(.6)
    }
  })
  it('goes on to the last minute when the reader presses play again', () => {
    let s = { ...enterNight('board'), minute: endOf('board'), running: true }
    for (let i = 0; i < 4000 && s.running; i++) s = advance(s, 1 / 20)
    expect(s.minute).toBe(CLOSES)
  })
  it('never runs backwards and never stands still', () => {
    for (const stop of nightStops) for (let m = startOf(stop); m < CLOSES; m += 7) {
      expect(paceAt(stop, m)).toBeGreaterThan(0)
      expect(shareOf(stop, m + 7)).toBeGreaterThanOrEqual(shareOf(stop, m))
    }
  })
  it('remembers which changes were played, once each', () => {
    let s = enterNight('change')
    expect(s.running).toBe(false)
    s = redo(redo(redo(s, 'bay'), 'bed'), 'bay')
    expect([s.tried, s.change, s.minute, s.running]).toEqual([['bay', 'bed'], 'bay', startOf('change'), true])
  })
  it('plays the same evening again in order of arrival, to its own end', () => {
    let s = redo(enterNight('triage'), 'fifo'), seconds = 0
    expect([s.minute, s.running, s.tried]).toEqual([startOf('triage'), true, ['fifo']])
    while (s.running && seconds < 60) { s = advance(s, 1 / 30); seconds += 1 / 30 }
    expect(s.minute).toBe(endOf('triage', 'fifo'))
    expect(redo(s, 'none').tried).toEqual(['fifo'])
    expect(enterNight('exam', s).change).toBe('none')
  })
  it('keeps to the choices a step offers', () => {
    for (const stop of nightStops) for (const change of changes) expect(restoreNight(stop, { change }).change).toBe(choices[stop]?.includes(change) ? change : 'none')
  })
  it('opens a shared link at the same minute, change and view', () => {
    for (const stop of nightStops) {
      const s = { ...enterNight(stop), minute: startOf(stop) + 20, running: false, view: { yaw: .3, pitch: .1, zoom: 1.6, x: 2, y: -1 } }
      if (stop === 'change') { s.change = 'bed'; s.tried = ['bed'] }
      if (stop === 'triage') { s.change = 'fifo'; s.tried = ['fifo'] }
      expect(restoreNight(stop, decodeShareState(encodeShareState(publishNight(s))))).toEqual(s)
    }
  })
  it('bounds what a broken link asks for', () => {
    const s = restoreNight('board', { t: '99999', change: 'magic', zoom: '900', yaw: 'NaN', play: '1' })
    expect([s.minute, s.change, s.view.zoom, s.view.yaw, s.running]).toEqual([CLOSES, 'none', 8, 0, false])
  })
})

describe('what is written on the picture', () => {
  it('draws the line of the night without gaps', () => {
    for (const change of changes) {
      const parts = partsOf(change)
      for (let i = 1; i < parts.length; i++) expect(parts[i].from).toBe(parts[i - 1].to)
      expect(parts[parts.length - 1].to).toBe(CLOSES)
    }
  })
  it('marks the two waits at the places where he waited', () => {
    const t = trailOf('none'), z = nightOf('none').paths[ZHOU]
    expect(t.rests.map(r => r.minutes)).toEqual([z.enter - z.sit, sumOf('none').toBed])
    expect(t.rests.every(r => r.at[1] > FLOORS[1] && r.at[1] < FLOORS[2])).toBe(true)
    expect(t.end[1]).toBeGreaterThan(FLOORS[4])
    for (const p of t.way) expect(p.every(Number.isFinite)).toBe(true)
  })
  it('sends the blood up to the laboratory and brings only the answer back', () => {
    const z = nightOf('none').paths[ZHOU], c = cases[ZHOU], drawn = z.enter + c.see
    expect(bloodOf('none', drawn - 1)).toBeNull()
    expect(bloodOf('none', drawn + 30)).toMatchObject({ k: 1, waiting: true, answer: false })
    expect(bloodOf('none', z.decided - c.decide + 7)).toMatchObject({ k: .5, answer: true })
    expect(bloodOf('none', z.decided)).toBeNull()
  })
  it('has a sentence for every change, every level and every door', () => {
    expect(['none', ...order]).toEqual(choices.change)
    expect([...order, 'fifo'].sort()).toEqual(changes.filter(c => c !== 'none').sort())
    for (const id of [...order, 'fifo'] as const) expect(results[id].text.length).toBeGreaterThan(10)
    for (const c of cases) expect(levels[c.level].rule).toBeTruthy()
    expect(new Set(doors.map(d => d.id)).size).toBe(doors.length)
  })
})
