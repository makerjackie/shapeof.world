import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { Fine } from './fine-screen'

const screen = (dpr: number, touch = false, cores = 8) => { vi.stubGlobal('devicePixelRatio', dpr); vi.stubGlobal('matchMedia', () => ({ matches: touch })); vi.spyOn(navigator, 'hardwareConcurrency', 'get').mockReturnValue(cores) }
/** Runs a world whose frames take `cost` seconds for each million pixels, on a 60 Hz screen. */
const run = (fine: Fine, cost: number, seconds: number, usual = 1, [w, h] = [1920, 970]) => {
  let ratio = fine.ratio(w, h, usual), spent = 0; const seen = [ratio]
  while (spent < seconds) { const work = (ratio * ratio * w * h * cost) / 1e6, frame = Math.max(1, Math.ceil(work * 60 - 1e-6)) / 60; spent += frame; if (fine.tick(frame)) { ratio = fine.ratio(w, h, usual); seen.push(ratio) } }
  return { ratio, seen }
}

describe('Fine', () => {
  beforeEach(() => { sessionStorage.clear(); localStorage.clear() })
  afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks() })

  it('leaves phones and sharp screens alone', () => {
    screen(2); expect(new Fine().ratio(1440, 900, 1.5)).toBe(1.5)
    screen(3, true); expect(new Fine().ratio(390, 844, 1.7)).toBe(1.7)
    screen(1, true); const tablet = new Fine(); expect(tablet.ratio(1024, 768, 1)).toBe(1); expect(run(tablet, 0.02, 5, 1, [1024, 768]).seen).toEqual([1])
  })

  it('draws more pixels on a screen with big ones, up to a fixed number', () => {
    screen(1)
    expect(new Fine().ratio(1000, 600, 1)).toBe(2)
    expect(new Fine().ratio(1440, 900, 1)).toBeCloseTo(Math.sqrt(4.5e6 / 1.296e6), 3)
    for (const [w, h] of [[1920, 1080], [3840, 2160], [5120, 2880]]) for (const usual of [0.5, 1]) { const r = new Fine().ratio(w, h, usual); expect(r * r * w * h).toBeLessThanOrEqual(Math.max(4.5e6 + 1, usual * usual * w * h)) }
  })

  it('does not blur a 4K page that is drawn pixel for pixel', () => { screen(1); expect(new Fine().ratio(3840, 2160, 1)).toBe(1) })

  it('draws twice the pixels at most on a screen of 2560 by 1440', () => { screen(1); expect(new Fine().ratio(2560, 1440, 1)).toBeCloseTo(Math.SQRT2, 3); screen(1.25); expect(new Fine().ratio(2048, 1152, 1.25)).toBeCloseTo(1.25 * Math.SQRT2, 3) })

  it('stays when the computer keeps up', () => { screen(1); expect(run(new Fine(), 0.003, 20).seen).toHaveLength(1) })

  it('gives a slow computer back what it had, within a few seconds, and does not start again from the top', () => {
    screen(1); const fine = new Fine(), { seen, ratio } = run(fine, 0.0085, 5)
    expect(seen[0]).toBeGreaterThan(1.5); expect(ratio).toBe(1); expect(new Fine().ratio(1920, 970, 1)).toBe(1)
  })

  it('stops trying in the worlds that follow when a slow computer has shown twice that it cannot', () => {
    screen(1); for (let i = 0; i < 2; i++) expect(run(new Fine(), 0.0085, 40).ratio).toBe(1)
    expect(run(new Fine(), 0.0085, 60).seen).toEqual([1])
  })

  it('does not wait for a whole measurement when every frame is far too late', () => {
    screen(1); const fine = new Fine(); fine.ratio(1440, 900, 1); let spent = 0; while (!fine.tick(0.06)) spent += 0.06; expect(spent).toBeLessThan(1.7)
  })

  it('gives way on a computer so slow that every frame looks like a pause, but not after one pause', () => {
    screen(1); const hopeless = new Fine(); hopeless.ratio(1440, 900, 1); let spent = 0; while (!hopeless.tick(0.3) && spent < 60) spent += 0.3; expect(spent).toBeLessThan(4)
    localStorage.clear(); const away = new Fine(); away.ratio(1440, 900, 1); let changes = 0; for (let i = 0; i < 600; i++) if (away.tick(i % 200 === 100 ? 5 : 1 / 60)) changes++; expect(changes).toBe(0)
  })

  it('does not put up with a few missed frames that never end, but with one bad moment', () => {
    screen(1); const steady = new Fine(), moment = new Fine(); steady.ratio(1440, 900, 1); moment.ratio(1440, 900, 1); let steadily = 0, once = 0
    for (let i = 0; i < 240; i++) if (steady.tick(i % 12 ? 1 / 60 : 1 / 30)) steadily++
    for (let i = 0; i < 240; i++) if (moment.tick(i > 60 && i < 70 ? 1 / 30 : i % 30 ? 1 / 60 : 1 / 30)) once++
    expect(steadily).toBeGreaterThan(0); expect(once).toBe(0)
  })

  it('goes by the time a frame was due, not by when the code got to run', () => {
    screen(1); const page = { currentTime: 1000 }; Object.defineProperty(document, 'timeline', { value: page, configurable: true })
    try {
      const calm = new Fine(), late = new Fine(); calm.ratio(1440, 900, 1); late.ratio(1440, 900, 1); let changed = 0, lowered = 0
      for (let i = 0; i < 400; i++) { page.currentTime += 1000 / 60; if (calm.tick(i % 2 ? 0.03 : 0.003)) changed++ }
      for (let i = 0; i < 400; i++) { page.currentTime += i % 4 ? 1000 / 60 : 1000 / 30; if (late.tick(1 / 60)) { lowered++; late.ratio(1440, 900, 1) } }
      expect(changed).toBe(0); expect(lowered).toBeGreaterThan(0)
    } finally { Reflect.deleteProperty(document, 'timeline') }
  })

  it('tries more pixels again only a few times', () => { screen(1); const { seen, ratio } = run(new Fine(), 0.0085, 120); expect(ratio).toBe(1); expect(seen.length).toBeLessThanOrEqual(6) })

  it('does not settle where every fifth frame is late', () => { screen(1); const fine = new Fine(), first = fine.ratio(1440, 900, 1); let changed = false; for (let i = 0; i < 100; i++) changed = fine.tick(i % 5 ? 1 / 60 : 1 / 30) || changed; expect(changed).toBe(true); expect(fine.ratio(1440, 900, 1)).toBeLessThan(first) })

  it('a world that is large by itself is only averaged, and a slow computer drops that too', () => {
    screen(1); const fine = new Fine(); expect(fine.ratio(1920, 970, 1.5)).toBe(1.5); expect(fine.on).toBe(true)
    let changes = 0; for (let i = 0; i < 400; i++) if (fine.tick(1 / 30)) { changes++; expect(fine.ratio(1920, 970, 1.5)).toBe(1.5) }
    expect(fine.on).toBe(false); expect(changes).toBeGreaterThan(0)
  })

  it('a heavy world begins with less and climbs', () => { screen(1); const { seen } = run(new Fine(0.5), 0.001, 20); expect(seen[0]).toBeLessThan(1.2); expect(seen.at(-1)).toBeGreaterThan(1.5) })

  it('one heavy world does not spoil the others', () => { screen(1); run(new Fine(), 0.001, 10); run(new Fine(), 0.0085, 5); expect(new Fine().ratio(1440, 900, 1)).toBeCloseTo(Math.sqrt(4.5e6 / 1.296e6), 3) })

  it('starts small on a small computer and works its way up', () => { screen(1, false, 4); const { seen } = run(new Fine(), 0.001, 30); expect(seen[0]).toBe(1); expect(seen.at(-1)).toBeGreaterThan(1.2) })

  it('is not put off by a hiccup while a picture arrives', () => { screen(1); const fine = new Fine(); fine.ratio(1440, 900, 1); let changed = false; for (let i = 0; i < 400; i++) changed = fine.tick(i % 60 === 0 ? 0.12 : 1 / 60) || changed; expect(changed).toBe(false) })
})
