import { describe, expect, it } from 'vitest'
import { canAdd, CAPACITY_ML } from './model'
import { agitation, current, prepare, commit, elapse, reagents, replay, scarcePartner, undo, type Bench, type CupId } from './bench'
import { Runner } from './runner'
import { route } from './tour'
import { frameBudget, frameFor, aimAt, hitCup, localPoint } from './layout'
import { publish, restore } from './share'
import { decodeShareState, encodeShareState } from '~/lib/share-state'

function go(r: Runner, secs = 1, step = .02) {
  for (let i = 0; i < Math.round(secs / step); i++) r.tick(step)
}
function drop(b: Bench, ml = 1): Bench {
  return commit(b, { type: 'add', cup: 'A', reagent: 'carbonate', x: .2, ml })
}
/** The picture without the hand: a bottle goes back to its place even while the beaker is held still. */
function beaker(r: Runner, view: Parameters<typeof frameFor>[1] = port) {
  const { bottles, ...rest } = frameFor(r, view)
  return { ...rest, bottles: bottles?.map(b => ({ ...b, reach: 0 })) }
}
const port = { width: 1440, height: 900, dpr: 1, locale: 'zh', quality: 'high', clean: false } as const

describe('adaptive drawing', () => {
  const run = (gaps: number[], cost: number) => {
    const monitor = frameBudget()
    let now = 1
    monitor.sample(now, 1)
    return gaps.some(gap => monitor.sample(now += gap, cost))
  }
  it('counts real frame gaps as well as CPU costs, tolerating 30 Hz and isolated hitches', () => {
    expect(run(Array(36).fill(33.34), 5)).toBe(false)
    expect(run([980, 210, ...Array(34).fill(16.67)], 7)).toBe(false)
    expect(run(Array(36).fill(50), 3)).toBe(true)
    expect(run(Array(36).fill(25), 22)).toBe(true)
  })
  it('never accumulates separate bursts over pauses', () => {
    const monitor = frameBudget()
    for (let i = 1; i <= 4; i++) {
      for (let j = 1; j <= 20; j++) expect(monitor.sample(i * 5000 + j * 60, 30)).toBe(false)
      monitor.reset()
    }
  })
})

describe('event ledger', () => {
  it('keeps drop-specific calcium and carbon inventories through a snapshot, split and undo', () => {
    const first = drop(prepare(), .05), second = drop(first, .05)
    const before = first.A.changes[0].partition!
    expect(before.calcium).toBeCloseTo(.24, 12)
    expect(before.carbonate).toBeCloseTo(.0015, 12)
    expect(before.solid).toBe(0)
    expect(before.saturation).toBeLessThan(1)
    expect(second.A.changes[0].partition).toEqual(before)
    const after = second.A.changes[1].partition!
    expect(after.saturation).toBeCloseTo(1, 9)
    expect(after.solid).toBe(second.A.reading.solid)
    const compared = commit(commit(second, { type:'snapshot' }), { type:'strength', value:2 })
    expect(compared.B!.changes[1].partition).toEqual(after)
    expect(compared.A.changes[0].partition!.solid).toBeGreaterThan(0)
    const halves = commit(second, { type:'split' })
    for (const vessel of [halves.A, halves.B!]) {
      expect(vessel.changes[0].partition!.saturation).toBe(before.saturation)
      expect(vessel.changes[1].partition).toEqual({ solid: after.solid / 2, calcium: after.calcium / 2,
        carbonate: after.carbonate / 2, saturation: after.saturation })
    }
    expect(undo(halves).A.changes).toEqual(second.A.changes)
    expect(undo(second).A.changes).toEqual(first.A.changes)
  })
  it('leaves no stream in the air when the last pour is taken back', () => {
    const r = new Runner()
    r.tip()
    go(r, 2)
    r.tip()
    go(r, 1.5)
    expect(r.pour).not.toBeNull()
    r.undo()
    expect(r.pour).toBeNull()
    expect(frameFor(r, port).pour).toBeNull()
  })
  it('waits for contact, then rolls back all material and optical state', () => {
    const r = new Runner()
    r.drop()
    go(r, .2)
    expect(r.bench.A.reading.solid).toBe(0)
    expect(frameFor(r, port).active.fall).toBeGreaterThan(0)
    go(r, 1)
    expect(r.bench.A.reading.solid).toBeGreaterThan(.028)
    r.edit({ type: 'stir', cup: 'A' })
    r.undo()
    expect(r.bench).toEqual(prepare())
    const c = frameFor(r, port).active
    expect(c.impacts).toHaveLength(0)
    expect(c.stir).toBe(0)
    expect(c.solid).toBe(0)
  })
  it('advances both halves independently, replaying exact time and seed', () => {
    const source = elapse(drop(prepare()), 3)
    let b = commit(source, { type: 'split' })
    expect(b.A.reading.solid + b.B!.reading.solid).toBeCloseTo(source.A.reading.solid, 11)
    expect(b.A.changes[0].solid * 2).toBeCloseTo(source.A.changes[0].solid, 12)
    b = commit(elapse(b, 2), { type: 'add', reagent: 'water', cup: 'B', x: 0, ml: 5 })
    b = commit(b, { type: 'stir', cup: 'A' })
    expect(b.A.reading.volume).toBe(30.5)
    expect(b.B?.reading.volume).toBe(35.5)
    expect(replay('snow', 1, b.log, b.time)).toEqual(b)
  })
  it('freezes a reference including gas and prevents changes to it', () => {
    const r = new Runner()
    r.enter('gas')
    r.drop()
    go(r, 1)
    r.edit({ type: 'snapshot' })
    const saved = current(r.bench, 'B')
    go(r, 3)
    expect(current(r.bench, 'A').reading.escaped).toBeGreaterThan(saved.reading.escaped)
    expect(current(r.bench, 'B')).toEqual(saved)
    r.select('B')
    r.drop()
    expect(r.message).toBe('frozen')
    r.edit({ type: 'stir', cup: 'B' })
    expect(current(r.bench, 'B')).toEqual(saved)
  })
  it('keeps only the stir impulses that actually reached each vessel', () => {
    const recentStirs = (b: Bench, id: CupId) => agitation(b, id).ages
    const stirred = commit(elapse(drop(prepare()), 14), { type: 'stir', cup: 'A' })
    const initial = commit(elapse(stirred, 1), { type: 'stir', cup: 'A' })
    const frozen = commit(elapse(initial, 2), { type: 'snapshot' })
    const now = commit(frozen, { type: 'stir', cup: 'A' })
    expect(recentStirs(now, 'A')).toEqual([0, 2, 3])
    expect(recentStirs(elapse(now, 40), 'B')).toEqual([2, 3])
    expect(recentStirs(elapse(now, 40), 'A')).toBeUndefined()
    let pair = commit(elapse(initial, 2), { type: 'split' })
    pair = commit(pair, { type: 'stir', cup: 'A' })
    pair = commit(elapse(pair, 1), { type: 'stir', cup: 'B' })
    expect(recentStirs(pair, 'A')).toEqual([1, 3, 4])
    expect(recentStirs(pair, 'B')).toEqual([0, 3, 4])
    const again = replay('snow', 1, pair.log, pair.time)
    expect(recentStirs(again, 'B')).toEqual([0, 3, 4])
    expect(current(again, 'B').reading.solid * 2).toBeCloseTo(current(stirred, 'A').reading.solid, 12)
  })
  it('carries actual swipe effort to motion and sound without changing the reaction', () => {
    const simulate = (effort: number) => {
      const r = new Runner()
      r.drop()
      go(r, 3)
      let gain = 0
      r.sound = event => { if (event.kind === 'stir') gain = event.intensity }
      r.edit({ type:'stir', cup:'A', effort })
      go(r, .4)
      const again = replay('snow',1,r.bench.log,r.bench.time)
      expect(agitation(again,'A')).toEqual(agitation(r.bench,'A'))
      return { motion:frameFor(r,port).active.stir, gain, sample:r.bench.A.sample }
    }
    const gentle = simulate(.33), quick = simulate(.95)
    expect(gentle.motion).toBeLessThan(quick.motion)
    expect(gentle.gain).toBeLessThan(quick.gain)
    expect(gentle.sample).toEqual(quick.sample)
  })
  it('recomputes the same history when changing initial stock, leaving a frozen original', () => {
    const r = new Runner()
    r.enter('supply')
    r.edit({ type: 'release' })
    const solid = r.bench.A.reading.solid
    r.strength(.5)
    expect(r.bench.B!.reading.solid).toEqual(solid)
    expect(r.bench.A.reading.solid).toBeLessThan(.51 * solid)
    expect(r.bench.A.changes.map(d => d.at)).toEqual(r.bench.B!.changes.map(d => d.at))
    r.undo()
    expect(r.bench.A.reading.solid).toEqual(solid)
  })
  it('stops publishing finished motion and wakes on a new change', () => {
    const r = new Runner()
    r.reduced = true
    expect(r.quiet).toBe(true)
    r.drop()
    expect(r.quiet).toBe(false)
    go(r, 28)
    expect(r.quiet).toBe(true)
    let updates = 0
    r.notify = () => { updates++ }
    go(r, 4)
    expect(updates).toBe(0)
    r.edit({ type: 'stir', cup: 'A' })
    expect(r.quiet).toBe(false)
    go(r, 11)
    expect(r.quiet).toBe(true)
    r.enter('gas')
    r.drop()
    go(r, 1)
    r.edit({ type: 'snapshot' })
    go(r, 24)
    expect(r.quiet).toBe(false)
    go(r, 97)
    expect(r.quiet).toBe(true)
    expect(current(r.bench, 'B').reading.gas).toBeGreaterThan(.01)
    expect(current(r.bench, 'A').reading.gas).toBeLessThan(1e-11)
  })
  it('will not loop a demo when a physical split leaves less than one minimum dose', () => {
    const lab = new Runner()
    lab.drop('water', .05)
    go(lab)
    lab.edit({ type: 'split' })
    for (let i = 0; i < 13; i++) { lab.drop('water',5); go(lab) }
    lab.drop('water',4.95)
    go(lab)
    expect(lab.view().reading.volume).toBeCloseTo(99.975, 9)
    expect(lab.shown).toBe(true)
    expect(lab.invalid()).toBe('full')
  })
  it('offers the missing ion at a measured plateau without moving the guide or replacing a reference', () => {
    const r = new Runner()
    for (let i = 1; i <= 12; i++) {
      r.drop()
      go(r, .5)
      if (i <= 8) expect(scarcePartner(r.bench.A.changes.at(-1))).toBeNull()
    }
    const first = r.bench.A
    expect(scarcePartner(first.changes.at(-1))).toBe('calcium')
    r.amount(.35)
    r.aim(-.21)
    r.replenish()
    expect(r.bench.comparison).toBe('snapshot')
    expect(r.flight?.dose).toEqual({ reagent:'calcium', ml:.35, x:-.21 })
    expect(r.stop).toBe('snow')
    r.replenish()
    go(r, .65)
    expect(r.bench.A.changes).toHaveLength(13)
    expect(r.bench.A.reading.solidMg).toBeGreaterThan(first.reading.solidMg + 1)
    expect(r.bench.B!.reading.solid).toBe(first.reading.solid)
    const reference = r.bench.B
    r.undo()
    expect(r.bench.A.reading.solid).toBe(first.reading.solid)
    expect(r.bench.B).toEqual(reference)
    r.select('B')
    const before = r.bench
    r.replenish()
    expect(r.bench).toBe(before)
    expect(r.busy).toBe(false)
  })
  it('offers carbonate when the last calcium dose did little and honours a prior split', () => {
    const r = new Runner()
    for (let i = 0; i < 8; i++) { r.drop(); go(r, .5) }
    r.edit({ type:'split' })
    r.select('B')
    const left = r.bench.A
    for (let i = 0; i < 12; i++) { r.drop('calcium', 1); go(r,.5) }
    const right = r.bench.B!.reading.solidMg
    expect(scarcePartner(r.bench.B!.changes.at(-1))).toBe('carbonate')
    r.replenish()
    go(r, .5)
    expect(r.bench.comparison).toBe('split')
    expect(r.bench.A).toBe(left)
    expect(r.state.cup).toBe('B')
    expect(r.bench.B!.changes.at(-1)?.reagent).toBe('carbonate')
    expect(r.bench.B!.reading.solidMg).toBeGreaterThan(right + 2)
  })
  it('never saves a new reference as a side effect of an impossible dose', () => {
    const r = new Runner()
    for (let i = 0; i < 8; i++) { r.drop('carbonate', 5); go(r,.5) }
    expect(scarcePartner(r.bench.A.changes.at(-1))).toBe('calcium')
    const full = r.bench
    r.replenish()
    expect(r.bench).toBe(full)
    expect(r.message).toBe('full')
    expect(r.bench.B).toBeUndefined()
    r.reset()
    r.drop('carbonate',.05)
    go(r, .8)
    r.replenish()
    expect(r.bench.log).toHaveLength(1)
    r.drop('water', 1)
    go(r, .8)
    expect(scarcePartner(r.bench.A.changes.at(-1))).toBeNull()
  })
  it('allows the visitor to cross saturation in two equal small drops', () => {
    const r = new Runner()
    r.amount(0)
    expect(r.state.amount).toBe(.05)
    r.drop()
    go(r, .8)
    expect(r.view().reading.carbonate).toBeCloseTo(.0015, 12)
    expect(r.view().reading.solid).toBe(0)
    expect(r.view().reading.ions.CO3).toBeGreaterThan(0)
    expect(r.message).toBe('clear')
    expect(r.shown).toBe(false)
    r.drop()
    go(r, 2)
    // The snow goes on falling: nothing stops the beaker but the visitor.
    expect(r.state.paused).toBe(false)
    expect(r.view().reading.solidMg).toBeCloseTo(.14095, 4)
    expect(r.view().reading.solid).toBeLessThan(r.view().reading.carbonate)
    const after = restore(decodeShareState(encodeShareState(publish(r.state))))
    expect(after.bench.A.reading.solidMg).toBeCloseTo(.14095, 4)
    expect(after.amount).toBe(.05)
    r.undo()
    expect(r.view().reading.solid).toBe(0)
    expect(r.view().reading.carbonate).toBeCloseTo(.0015, 10)
  })
  it('does not confuse a blank with an unmodelled combination', () => {
    const r = new Runner()
    r.enter('blank')
    r.drop('calcium')
    expect(r.message).toBe('unmodeled')
    expect(r.bench.log).toHaveLength(0)
    r.drop()
    go(r)
    expect(r.message).toBe('clear')
    expect(r.bench.A.reading.volume).toBe(61)
  })
  it('refuses overflow without even an optical event and can still navigate', () => {
    const r = new Runner()
    r.amount(5)
    r.startFlow()
    go(r, 5)
    expect(r.bench.A.reading.volume).toBe(CAPACITY_ML)
    expect(r.bench.A.changes).toHaveLength(8)
    expect(r.busy).toBe(false)
    expect(drop(r.bench, 1e-11)).toBe(r.bench)
    r.enter('limit')
    r.show()
    expect(r.shown).toBe(true)
    r.enter('gas')
    expect(r.bench.A.reading.volume).toBe(60)
  })
})

describe('one control leads through every stop', () => {
  it('plays the whole tour, preserving the very same sample on the first return', () => {
    const r = new Runner()
    r.show()
    go(r, 2)
    expect(r.state.paused).toBe(false)
    const first = r.bench
    expect(first.A.changes).toHaveLength(3)
    r.enter('ions')
    go(r, 8)
    expect(r.state.lens.progress).toBe(1)
    r.seek(.2)
    r.enter('limit')
    expect(r.bench).toBe(first)
    go(r, 1)
    expect(r.bench.A.changes).toEqual(first.A.changes)
    r.show()
    go(r, 7)
    // One beaker tells it all: more of the same until the snow stops, then the other bottle.
    const poured = r.bench.A.changes
    expect(poured.map(d => d.reagent)).toEqual([...Array(10).fill('carbonate'), ...Array(4).fill('calcium')])
    expect(poured[9].solid).toBeLessThan(.08 * poured[3].solid)
    expect(poured[10].solid).toBeGreaterThan(.8 * poured[3].solid)
    expect(poured[13].solid).toBeLessThan(.08 * poured[3].solid)
    expect(r.bench.A.reading.solidMg).toBeGreaterThan(29)
    expect(r.bench.B).toBeUndefined()
    r.enter('supply')
    r.show()
    go(r, 2)
    expect(r.bench.A.reading.solidMg).toBeGreaterThan(31)
    for (const [id] of route.slice(3)) {
      r.enter(id)
      if (!r.shown) r.show()
      go(r, 9)
      expect(r.stop).toBe(id)
      expect(r.shown, id).toBe(true)
      expect(r.view().reading.error).toBeLessThan(1e-8)
    }
  })
  it('resumes an unfinished chapter without replacing the current cup by a demonstration', () => {
    const r = new Runner()
    r.amount(2.75)
    r.aim(-.24)
    r.drop()
    go(r, 2)
    const sample = r.bench
    r.enter('gas')
    r.amount(.5)
    r.drop()
    go(r, .5)
    const fizz = r.bench
    r.enter('snow')
    expect(r.bench).toBe(sample)
    expect(r.state.amount).toBe(2.75)
    expect(r.state.aim).toBe(-.24)
    expect(r.state.paused).toBe(false)
    r.zoom(true)
    r.seek(.23)
    r.follow('Na')
    r.enter('gas')
    expect(r.bench).toBe(fizz)
    expect(r.state.amount).toBe(.5)
    r.enter('ions')
    expect(r.bench).toBe(sample)
    expect(r.state.lens.progress).toBe(.23)
    expect(r.state.lens.track).toBe('Na')
    r.enter('snow')
    r.enter('blank')
    r.show()
    go(r, 4)
    r.enter('snow')
    expect(r.bench).toEqual(prepare())
  })
  it('can skip animations, go backwards and enter every chapter directly', () => {
    const r = new Runner()
    for (const [id] of [...route, ...route.slice().reverse()]) {
      r.enter(id)
      if (!r.shown) r.show()
      expect(r.stop).toBe(id)
      expect(r.shown, id).toBe(true)
    }
    r.reset()
    go(r, 3)
    expect(r.busy).toBe(false)
    expect(r.bench.log.length).toBe(0)
  })
  it('pause, quarter speed and fast taps still run a single physical clock', () => {
    const r = new Runner()
    for (let i = 0; i < 8; i++) r.drop()
    r.speed()
    go(r, 1)
    expect(r.bench.time).toBeCloseTo(.25)
    r.pause()
    const frame = beaker(r)
    go(r, 2)
    expect(beaker(r)).toEqual(frame)
    r.pause()
    go(r, 10)
    expect(r.bench.A.changes).toHaveLength(8)
    expect(r.bench.A.reading.solidMg).toBeCloseTo(23.02066, 4)
  })
  it('restores the measured gas at release and removes later bubbles', () => {
    const r = new Runner()
    r.enter('gas')
    r.drop()
    go(r, 2)
    const earlier = current(r.bench, 'A')
    r.drop()
    go(r, 3)
    r.undo()
    expect(current(r.bench, 'A')).toEqual(earlier)
    r.undo()
    expect(frameFor(r, port).active.gas).toBe(0)
  })
})

describe('camera and public samples', () => {
  it('maps CSS coordinates independently of DPR, and changes cup on narrow screens', () => {
    const r = new Runner()
    r.enter('supply')
    r.edit({ type:'snapshot' })
    const wide = frameFor(r, port)
    expect(wide.cups.map(c => c.id)).toEqual(['A'])
    const narrow = frameFor(r, { ...port, width: 390, height: 844, dpr: 3 })
    expect(narrow.cups.length).toBe(1)
    const p = localPoint(107.5, 231, { left: 10, top: 20, width: 195, height: 422 } as DOMRect, narrow)
    expect(p).toEqual({ x: 195, y: 422 })
    expect(hitCup(narrow.active, p)).toBe(true)
    expect(aimAt(narrow.active, p.x)).toBe(0)
    r.select('B')
    const alt = frameFor(r, { ...port, width: 390, height: 844, dpr: 3 })
    expect(alt.active.cx).toBe(narrow.active.cx)
    expect(alt.active.id).toBe('B')
  })
  it('rebuilds bounded public recipes without publishing the journal', () => {
    const r = new Runner()
    for (const [id] of route) {
      r.enter(id)
      if (!r.shown) r.show()
      go(r, 7)
      const packed = encodeShareState(publish(r.state))
      expect(packed.length).toBeLessThan(220)
      expect(packed).not.toContain('log')
      const copy = new Runner(restore(decodeShareState(packed)))
      expect(copy.stop, id).toBe(id)
      expect(copy.bench.comparison).toEqual(r.bench.comparison)
      for (const key of ['volume', 'solid', 'gas', 'escaped', 'massTotalMg'] as const) {
        expect(copy.view().reading[key], id + ' ' + key).toBeCloseTo(r.view().reading[key], 5)
      }
    }
  })
  it('ignores invalid steps and caps all incoming parameters', () => {
    const r = new Runner(restore({ step: 'constructor', a: 'n1000~a2', x: '8', age: 'Infinity', ml: '-123', feed: 'unknown' }))
    expect(r.stop).toBe('snow')
    expect(r.bench.A.reading.volume).toBe(60)
    expect(r.state.aim).toBe(.32)
    expect(r.state.amount).toBe(.05)
    expect(r.state.reagent).toBe('carbonate')
  })
})

describe('interaction and share regressions', () => {
  const copy = (r: Runner) => new Runner(restore(decodeShareState(encodeShareState(publish(r.state)))))

  it('holds an aimed drop still while paused and reports the last frame of the film', () => {
    const r = new Runner()
    r.aim(-.22)
    r.drop()
    go(r, 3)
    r.pause()
    const held = frameFor(r, port).active.impacts.at(-1)!
    expect(held.x).toBe(-.22)
    expect(held.age).toBeCloseTo(3 - .31)
    go(r, 2)
    expect(frameFor(r, port).active.impacts.at(-1)!.age).toBe(held.age)
    r.zoom(true)
    let end = r.view()
    r.notify = () => { end = r.view() }
    go(r, 6.9, .033)
    expect(end.lens.progress).toBe(1)
    expect(end.lens.playing).toBe(false)
    r.enter('limit')
    r.edit({ type:'stir', cup:'A' })
    r.undo()
    expect(r.stop).toBe('snow')
    expect(r.bench.log).toHaveLength(0)
  })

  it('never turns a skipped demonstration into a burst of sound', () => {
    const r = new Runner()
    r.enter('limit')
    r.show()
    let impacts = 0
    r.sound = e => { if (e.kind === 'pour') impacts++ }
    r.enter('ions')
    expect(impacts).toBe(0)
    expect(r.busy).toBe(false)
    expect(r.bench.A.reading.solidMg).toBeGreaterThan(29)
  })

  it('cancels an in-flight dose back at its actual release, before any gas loss since then', () => {
    const r = new Runner()
    r.enter('gas')
    r.drop()
    go(r, 2)
    const before = current(r.bench, 'A')
    r.drop()
    go(r, .2)
    r.undo()
    expect(current(r.bench, 'A')).toEqual(before)
    r.zoom(true)
    go(r, 2)
    r.enter('balance', true)
    go(r, 2)
    expect(current(r.bench, 'A')).toEqual(before)
  })

  it('keeps the last increment and graph of a shared plateau, including a return from the lens', () => {
    const r = new Runner()
    r.enter('limit')
    r.show()
    go(r, 6)
    r.zoom(true)
    r.follow('Cl')
    r.seek(.73)
    const fresh = copy(r)
    expect(fresh.state.lens.track).toBe('Cl')
    expect(fresh.state.lens.progress).toBeCloseTo(.73)
    fresh.zoom(false)
    expect(fresh.stop).toBe('limit')
    expect(fresh.bench.A.changes).toHaveLength(14)
    expect(fresh.bench.A.changes.map(e => e.solid)).toEqual(r.bench.A.changes.map(e => e.solid))
    expect(fresh.bench.B?.reading.solid).toEqual(r.bench.B?.reading.solid)
    expect(replay('snow',1,fresh.bench.log,fresh.bench.time)).toEqual(fresh.bench)
  })

  it('updates a reference explicitly and permits undo without disrupting an actual split', () => {
    const r = new Runner()
    r.enter('supply')
    const first = r.bench.B
    r.edit({ type:'snapshot' })
    expect(r.bench.B!.reading.solid).toBe(r.bench.A.reading.solid)
    r.undo()
    expect(r.bench.B).toEqual(first)
    r.edit({ type:'release' })
    r.edit({ type:'split' })
    const pair = r.bench
    r.edit({ type:'snapshot' })
    expect(r.bench).toBe(pair)
  })

  for (const type of ['snapshot','split'] as const) {
    it('restores different gas residence times through share → reload → add → undo for ' + type, () => {
      const r = new Runner()
      r.enter('gas')
      r.show()
      go(r, 3)
      r.edit({ type })
      r.drop()
      go(r, 1)
      if (type === 'split') { r.select('B'); r.drop('acid', 2) }
      go(r, 2)
      r.pause()
      const fresh = copy(r)
      const b = replay('gas',fresh.bench.initial,fresh.bench.log,fresh.bench.time)
      expect(b).toEqual(fresh.bench)
      for (const id of ['A','B'] as const) {
        const actual = current(b, id).reading
        expect(actual.gas).toBeCloseTo(current(r.bench,id).reading.gas, 6)
        expect(actual.escapedMg + actual.massInCupMg).toBeCloseTo(actual.massTotalMg, 9)
      }
      fresh.drop('water', 1)
      go(fresh, 3)
      fresh.undo()
      expect(current(fresh.bench,fresh.state.cup)).toEqual(current(b, fresh.state.cup))
    })
  }

  it('roundtrips 108 mixed samples and both sides of comparisons within shared-time precision', () => {
    let seed = 73019
    const random = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296)
    const pick = <T,>(items: readonly T[]) => items[Math.floor(random() * items.length)]
    let count = 0
    for (const mode of ['snow', 'gas', 'ph', 'blank'] as const) {
      for (const pair of ['single', 'snapshot', 'split'] as const) {
        for (let turn = 0; turn < 9; turn++) {
          const r = new Runner()
          r.enter(mode)
          r.strength(pick([.5, 1, 2] as const))
          const feeds = reagents.filter(k => canAdd(r.bench.A.sample, k))
          for (let j = 0; j < 13; j++) {
            if (j === 5 && pair !== 'single') r.edit({ type: pair })
            if (j === 8 && pair === 'snapshot') r.strength(pick([.5, 1, 2] as const))
            if (j >= 5 && pair === 'split') r.select(pick(['A', 'B'] as const))
            r.amount(pick([.05, .2, .55, 1.1, 1.75, 2.65]))
            r.aim(.60 * random() - .30)
            r.choose(pick(feeds))
            r.drop()
            go(r, .5 + random())
          }
          if (!r.state.paused) r.pause()
          const packed = encodeShareState(publish(r.state))
          expect(packed.length).toBeLessThan(300)
          const copy = restore(decodeShareState(packed))
          expect(copy.bench.comparison).toBe(r.bench.comparison)
          expect(copy.cup).toBe(r.state.cup)
          for (const id of ['A','B'] as const) {
            if (!r.bench[id]) continue
            const a = current(r.bench, id).reading, b = current(copy.bench, id).reading
            expect(b.error).toBeLessThan(1e-8)
            for (const k of ['volume','solid','carbonate','calcium','gas','escaped','massTotalMg','salt'] as const)
              expect(b[k], packed + ' ' + id + ' ' + k).toBeCloseTo(a[k], 5)
            if (a.ph !== null) expect(b.ph!).toBeCloseTo(a.ph, 7)
            for (const f of feeds) expect(b.added[f]).toBeCloseTo(a.added[f], 10)
          }
          count++
        }
      }
    }
    expect(count).toBe(108)
  })
  it('matches the dose slider when reading off-grid volume parameters', () => {
    expect(restore({ step:'snow', ml:'0.2517' }).amount).toBe(.25)
    expect(restore({ step:'snow', ml:'3.72' }).amount).toBe(3.7)
    expect(restore({ step:'snow', ml:'NaN' }).amount).toBe(1)
  })
  it('never lets a malformed recipe select a nonexistent species or expand large runs', () => {
    const s = restore({ step:'ions', track:'Na', a:'n1x999~a1x25', from:'balance' })
    expect(s.lens.track).toBe('Ca')
    expect(s.bench.A.changes).toHaveLength(0)
    expect(s.focus).toBe(null)
    expect(restore({ step:'carbon', track:'CO3' }).lens.track).toBe('C')
    expect(restore({ step:'ph', track:'C' }).lens.track).toBe('H')
  })
})
