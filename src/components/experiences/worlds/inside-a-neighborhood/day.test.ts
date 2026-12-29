import { PerspectiveCamera, Vector3 } from 'three'
import { describe, expect, it } from 'vitest'
import { decodeShareState, encodeShareState } from '~/lib/share-state'
import { DUSK, homeHours, HOMES, lightAt, lit, litHomes, partOfDay, roomHours, spoken, sunAt } from './day'
import { DAY, Director, limitOf, start, type Guide } from './director'
import { evening, topRide } from './evening'
import { GENERATOR_DELAY } from './model'
import { locateNames, pinsFor } from './pins'
import { floorY, LEVELS } from './plan'
import { describe as write, restore } from './share'
import { ids, steps, story } from './story'
import { liftX, motion, returnX } from './tower/mechanics'
import { aim, nearFor, rideView } from './view'
import { HIGH, levelAt, LOW, MAIN_MPA, reachOf } from './waterline'

/** Run the picture for a while at sixty frames a second. */
function run(d: Director, p: Guide, seconds: number, from = 0) {
  let live = d.tick(p, 0, from, false)
  for (let i = 1; i <= seconds * 60; i++) live = d.tick(p, 1 / 60, from + i / 60, false)
  return live
}

describe('one day in the compound', () => {
  it('fills the windows one by one from dusk and empties them after eleven', () => {
    const at = (h: number) => litHomes(h)
    expect(at(13)).toBe(0)
    expect(at(18)).toBeLessThan(HOMES * .2)
    let last = at(18)
    for (let h = 18; h <= 20.4; h += .1) {
      const now = at(h)
      expect(now).toBeGreaterThanOrEqual(last - 1)
      expect(now - last).toBeLessThan(HOMES * .12)
      last = now
    }
    expect(last).toBeGreaterThan(HOMES * .8)
    expect(at(23.9)).toBeLessThan(HOMES * .5)
    expect(at(3)).toBeLessThan(6)
    expect(at(6.1)).toBeGreaterThan(5)
    expect(litHomes(21, false)).toBe(0)
  })

  it('keeps the rooms of a home inside the hours when somebody is in', () => {
    for (let i = 0; i < HOMES; i++) {
      const home = homeHours(i)
      for (let room = 1; room < 5; room++) {
        const r = roomHours(i, room)
        for (let h = 17; h < 24; h += .25) if (lit(h, r)) expect(lit(h, home)).toBe(true)
      }
    }
  })

  it('moves the sun from east to west through the south and never jumps in brightness', () => {
    expect(sunAt(6.4)[0]).toBeGreaterThan(.8)
    expect(sunAt(12.3)[2]).toBeGreaterThan(.4)
    expect(sunAt(12.3)[1]).toBeGreaterThan(.7)
    expect(sunAt(DUSK - .2)[0]).toBeLessThan(-.8)
    for (let h = 0; h < 24; h += .05) {
      const a = lightAt(h), b = lightAt(h + .05)
      expect(Math.abs(a.power - b.power)).toBeLessThan(.2)
      expect(Math.abs(a.exposure - b.exposure)).toBeLessThan(.02)
      expect(Math.abs(a.sky - b.sky)).toBeLessThan(.03)
    }
    expect([2, 6, 9, 12, 15, 18, 21, 23.5].map(partOfDay)).toEqual(['深夜', '清晨', '上午', '中午', '下午', '傍晚', '晚上', '深夜'])
    expect([.5, 9.75, 12.2, 14.8, 21].map(spoken)).toEqual(['0:30', '9:45', '12:12', '2:48', '9:00'])
  })

  it('tells the story in the order of the clock and asks for one thing at a time', () => {
    expect(steps.map(s => s.hour)).toEqual(steps.map(s => s.hour).sort((a, b) => a - b))
    for (const id of ids) {
      expect(pinsFor(start(id)).length).toBeLessThanOrEqual(2)
      expect(pinsFor({ ...start(id), acted: true }).length).toBeLessThanOrEqual(4)
      const s = story[id]
      if (s.action) expect(s.after && s.undo).toBeTruthy()
    }
  })
})

describe('what the picture shows', () => {
  it('lets the street push water to the ninth floor, and to the sixth with enough left for a shower', () => {
    expect(reachOf(MAIN_MPA)).toBe(9)
    expect(reachOf(MAIN_MPA, .1)).toBe(6)
    expect(levelAt(1)).toBeCloseTo(HIGH)
    expect(levelAt(0)).toBeCloseTo(LOW)
    const p = start('water'), d = new Director(p, false)
    expect(run(d, p, 1).level).toBeCloseTo(HIGH)
    expect(run(d, { ...p, acted: true, trial: 1 }, 5, 1).level).toBeCloseTo(LOW)
  })

  it('moves the car and the counterweight the same distance in opposite directions', () => {
    const a = motion(topRide(0).liftY, 0), b = motion(topRide(1).liftY, 0)
    expect(b.cabin - a.cabin).toBeCloseTo(floorY(LEVELS) - floorY(1))
    expect(a.counterweight - b.counterweight).toBeCloseTo(b.cabin - a.cabin)
    const p = start('lift'), d = new Director(p, false)
    run(d, p, 1)
    let last = d.f.liftY
    for (let i = 0; i < 12 * 60; i++) {
      d.tick({ ...p, acted: true, trial: 1 }, 1 / 60, 1 + i / 60, false)
      expect(d.f.liftY).toBeGreaterThanOrEqual(last)
      expect(d.f.liftY - last).toBeLessThan(.4)
      last = d.f.liftY
    }
    expect(last).toBeCloseTo(floorY(LEVELS))
  })

  it('cuts the homes at once and brings in the generator later, for its own loads only', () => {
    const p = start('windows'), d = new Director(p, false)
    expect(run(d, p, 2).power).toBe(1)
    const off = { ...p, acted: true, trial: 1 }
    run(d, off, 1, 2)
    expect(d.live.power).toBe(0)
    expect(d.f).toMatchObject({ grid: false, emergency: true, backup: false, pump: false })
    run(d, off, GENERATOR_DELAY, 3)
    expect(d.f).toMatchObject({ grid: false, backup: true, pump: false })
    expect(d.live.power).toBe(0)
    run(d, { ...off, acted: false, trial: 2 }, .1, 12)
    expect(d.live.power).toBe(1)
  })

  it('keeps the car and its counterweight both in the picture from the moment the lift moves', () => {
    for (const [w, h] of [[1440, 900], [390, 844], [667, 375]]) for (const action of [.2, .5, .8, 1]) {
      const { cabin, counterweight } = motion(topRide(action).liftY, 0), camera = new PerspectiveCamera(30, w / h)
      aim(camera, rideView(w / h, action), w, h, false, 'lift')
      for (const [x, y] of [[liftX, cabin + 1.2], [returnX, counterweight + 1.2]]) {
        const at = new Vector3(x, y, -8).project(camera)
        expect(Math.abs(at.x)).toBeLessThan(.92)
        expect(Math.abs(at.y)).toBeLessThan(.92)
      }
    }
    // Only the garden before the open front is left out, never the tower itself.
    expect(nearFor(22, .34, 'lift')).toBeLessThan(18)
    expect(nearFor(22, .34)).toBeLessThan(1)
  })
  it('goes round the clock at night and stops at the sofa in the evening', () => {
    const p = start('night'), d = new Director(p, false)
    const live = run(d, p, DAY)
    expect(live.done).toBe(false)
    expect(Math.abs(live.t - p.t)).toBeLessThan(.1)
    const e = start('evening'), way = new Director(e, false)
    expect(run(way, e, 90).done).toBe(true)
    expect(way.live.t).toBe(limitOf('evening'))
    expect(evening(1).focus).toBe('tv')
  })

  it('lands on the finished picture at once with reduced motion', () => {
    for (const id of ids) {
      const p = { ...start(id), running: false }
      const d = new Director(p, true)
      const { moving } = d.tick(p, 0, 0, true)
      expect(moving).toBe(false)
      if (!story[id].action || id === 'storm') continue
      d.tick({ ...p, acted: true, trial: 1 }, 1 / 60, 1, true)
      expect(d.live.action).toBe(1)
    }
  })

  it('stays put while somebody has turned the view, and lets go on the next step', () => {
    const p = start('water'), d = new Director(p, false)
    run(d, p, 3)
    d.orbitBy(.1, .05)
    const held = [...d.view]
    run(d, { ...p, hold: d.view }, 1, 3)
    expect(d.view).toEqual(held)
    run(d, start('garden', 1), 3, 4)
    expect(d.view).not.toEqual(held)
  })
})

describe('links', () => {
  it('opens every step and its action again', () => {
    for (const id of ids) for (const acted of [false, true]) {
      if (acted && (!story[id].action || id === 'storm')) continue
      const p = { ...start(id), acted }
      const again = restore(decodeShareState(encodeShareState(write(p, p.t))))
      expect(again).toMatchObject({ step: id, acted, t: p.t, running: p.running })
    }
  })

  it('takes links to the first version to the same subject', () => {
    const to = (step: string) => restore({ step }).step
    expect(['floor', 'pressure', 'shaft', 'foundation', 'outage', 'bell', 'free'].map(to))
      .toEqual(['home', 'water', 'lift', 'garden', 'windows', 'evening', 'night'])
    expect(to('nothing')).toBe('home')
    expect(to('__proto__')).toBe('home')
  })
})

describe('names in the picture', () => {
  it('never puts a name over a button or off the screen', () => {
    const at = (x: number, y: number) => ({ x, y, width: 70, height: 26, out: false })
    const reserved = [{ x: 0, y: 420, r: 360, b: 640 }]
    const [a, b, c, d] = locateNames([at(30, 200), at(180, 430), at(330, 300), { ...at(100, 100), out: true }], reserved, 360, 640)
    expect(a?.caption).toBeDefined()
    expect(b).toBeUndefined()
    expect(c!.x + c!.caption![0]).toBeLessThanOrEqual(360 - 70)
    expect(d).toBeUndefined()
  })
})
