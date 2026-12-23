import { readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { expect, it } from 'vitest'
import { Ground } from './ground'
import { buildTown } from './town'
import { awake, CLIPS, ears, heard, REACH, side, speaks, VOICES, type Turn } from './voices'

const town = buildTown(1), dir = join(__dirname, 'sounds')
it('has a file for every voice, small enough for a phone', () => {
  const files = readdirSync(dir).filter(f => f.endsWith('.mp3')); expect(files.map(f => f.slice(0, -4)).sort()).toEqual([...CLIPS, 'crowd'].sort())
  expect(files.reduce((n, f) => n + statSync(join(dir, f)).size, 0)).toBeLessThan(1.5e6); expect(new Set(VOICES.flatMap(v => [v.clip, ...(v.then ? [v.then] : [])])).size).toBe(CLIPS.length)
})
it('puts the voices where someone can be the one who calls', () => {
  const ground = new Ground(town.blocks, [...town.chunks, town.deck])
  for (const v of VOICES) {
    if (v.boat !== undefined || v.tow) continue
    if (v.who) expect(town.crowd.list.some(a => v.who!.includes(a.kind) && Math.hypot(a.x - v.x, a.z - v.z) < 9) || town.walkers.some(w => v.who!.includes(w.actor.kind) && Math.hypot(w.way.point(w.s, w.side).x - v.x, w.way.point(w.s, w.side).z - v.z) < 9), `${v.clip} at ${v.x}, ${v.z}`).toBe(true)
    const near = ground.near(v.x, v.z); expect(near && Math.hypot(near.x - v.x, near.z - v.z), `${v.clip} at ${v.x}, ${v.z}`).toBeLessThan(7)
  }
})
it('shows everyone who sells or tells with an open mouth', () => {
  for (const v of VOICES) if (/^(drinks|cakes|scissors|flowers|roses|festival|tea|welcome|noodles|tale)$/.test(v.clip)) expect(town.crowd.list.some(a => /^(hawk|tale)/.test(a.act ?? (a.kind === 'teller' ? 'tale' : '')) && v.who!.includes(a.kind) && Math.hypot(a.x - v.x, a.z - v.z) < 9), `${v.clip} at ${v.x}, ${v.z}`).toBe(true)
})
it('gives the boat calls to boats that have reason to shout', () => {
  expect(town.vessels[VOICES.find(v => v.clip === 'alarm')!.boat!]!.mast).toBe('tilt'); for (const v of VOICES) if (v.clip === 'steady') expect(town.vessels[v.boat!]!.load).toBe(true)
  expect(town.vessels.filter(v => v.tow)).toHaveLength(1)
})
it('is louder and brighter close by, and gone at the edge of hearing', () => {
  for (let d = 1; d < REACH; d += 3) { expect(heard(d + 3).gain).toBeLessThanOrEqual(heard(d).gain); expect(heard(d + 3).cut).toBeLessThanOrEqual(heard(d).cut) }
  expect(heard(4).gain).toBe(1); expect(heard(20).gain).toBeLessThan(0.3); expect(heard(REACH).gain).toBe(0); expect(heard(30, 2).gain).toBeGreaterThan(heard(30).gain); expect(heard(3, 2).gain).toBe(1)
})
it('tells left from right', () => {
  expect(side(10, 0, 0, [1, 0])).toBeCloseTo(0.85); expect(side(-10, 0, 0, [1, 0])).toBeCloseTo(-0.85); expect(side(0, 0, -10, [1, 0])).toBeCloseTo(0); expect(Math.abs(side(0.5, 0, 0, [1, 0]))).toBeLessThan(0.2)
})
it('hears the town faintly from high up and from the street as if one stood there', () => {
  expect(ears([1, 2, 3], null)).toEqual([1, 2, 3]); const low = ears([0, 12, 16], [0, 2, 0]), high = ears([0, 120, 160], [0, 2, 0]); expect(Math.hypot(...high)).toBeGreaterThan(Math.hypot(...low)); expect(Math.hypot(...high)).toBeLessThan(REACH)
})
it('keeps to the hours of the day', () => {
  const at = (clip: string, hour: number) => VOICES.some(v => v.clip === clip && awake(v, hour))
  expect(at('bones', 8)).toBe(true); expect(at('bones', 14)).toBe(false); expect(at('tea', 21.2)).toBe(true); expect(at('tea', 12)).toBe(false); expect(at('watch', 1)).toBe(true); expect(at('dawn', 5.5)).toBe(true); expect(at('dawn', 9)).toBe(false); expect(at('flowers', 21)).toBe(false)
  for (let h = 5; h <= 23.5; h += 0.25) expect(VOICES.filter(v => awake(v, h)).length, `${h}`).toBeGreaterThan(3)
})
it('lets the closest call first, two at most, with the work song underneath', () => {
  const turn = (clip: string, d: number, next = 0): Turn => ({ voice: VOICES.find(v => v.clip === clip)!, d, next }), all = [turn('cakes', 20), turn('drinks', 8), turn('scissors', 4, 99)]
  expect(speaks(all, 10, 9, 0)?.voice.clip).toBe('drinks'); expect(speaks(all, 10, 9, 1)?.voice.clip).toBe('drinks'); expect(speaks(all, 10, 9, 2)).toBeNull(); expect(speaks([...all, turn('haul', 30)], 10, 9, 2)?.voice.clip).toBe('haul'); expect(speaks([turn('cakes', 50)], 10, 9, 1)).toBeNull(); expect(speaks(all, 10, 3, 0)).toBeNull()
})
