import { describe, expect, it } from 'vitest'
import { CAPACITY_ML } from './model'
import { current, prepare, commit, elapse, recentStirs, replay, undo, type Bench } from './bench'
import { Runner } from './runner'
import { route } from './tour'
import { frameFor, aimAt, hitCup, localPoint } from './layout'
import { publish, restore } from './share'
import { decodeShareState, encodeShareState } from '~/lib/share-state'

function go(r: Runner, secs = 1, step = .02) {
  for (let i = 0; i < Math.round(secs / step); i++) r.tick(step)
}
function drop(b: Bench, ml = 1): Bench {
  return commit(b, { type: 'add', cup: 'A', reagent: 'carbonate', x: .2, ml })
}
const port = { width: 1440, height: 900, dpr: 1, locale: 'zh', quality: 'high', clean: false } as const

describe('event ledger', () => {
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
    expect(r.state.paused).toBe(true)
    const first = r.bench
    r.enter('ions')
    go(r, 8)
    expect(r.state.lens.progress).toBe(1)
    r.seek(.2)
    r.enter('limit')
    expect(r.bench).toBe(first)
    go(r, 1)
    expect(r.bench.time).toBe(first.time)
    r.show()
    go(r, 7)
    expect(r.bench.A.reading.solidMg).toBeCloseTo(23.934, 2)
    expect(r.bench.B!.reading.solidMg).toBeCloseTo(2.832, 2)
    r.enter('supply')
    r.show()
    go(r, 2)
    expect(r.bench.A.reading.solidMg).toBeGreaterThan(31)
    for (const [id] of route.slice(4)) {
      r.enter(id)
      if (!r.shown) r.show()
      go(r, 9)
      expect(r.stop).toBe(id)
      expect(r.shown, id).toBe(true)
      expect(r.view().reading.error).toBeLessThan(1e-8)
    }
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
    const frame = frameFor(r, port)
    go(r, 2)
    expect(frameFor(r, port)).toEqual(frame)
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
    const wide = frameFor(r, port)
    expect(wide.cups.length).toBe(2)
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
    expect(r.state.amount).toBe(.25)
    expect(r.state.reagent).toBe('carbonate')
  })
})

describe('interaction and share regressions', () => {
  const copy = (r: Runner) => new Runner(restore(decodeShareState(encodeShareState(publish(r.state)))))

  it('freezes an aimed first drop and reports the final frame exactly once stopped', () => {
    const r = new Runner()
    r.aim(-.22)
    r.drop()
    go(r, 3)
    expect(r.state.paused).toBe(true)
    expect(frameFor(r, port).active.impacts.at(-1)!.age).toBeCloseTo(1.32)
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
    r.sound = e => { if (e.kind === 'drop') impacts++ }
    r.enter('supply')
    expect(impacts).toBe(0)
    expect(r.bench.A.reading.solidMg).toBeCloseTo(23.934, 2)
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
    expect(fresh.bench.A.changes).toHaveLength(12)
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

  it('never lets a malformed recipe select a nonexistent species or expand large runs', () => {
    const s = restore({ step:'ions', track:'Na', a:'n1x999~a1x25', from:'balance' })
    expect(s.lens.track).toBe('Ca')
    expect(s.bench.A.changes).toHaveLength(0)
    expect(s.focus).toBe(null)
    expect(restore({ step:'carbon', track:'CO3' }).lens.track).toBe('C')
    expect(restore({ step:'ph', track:'C' }).lens.track).toBe('H')
  })
})
