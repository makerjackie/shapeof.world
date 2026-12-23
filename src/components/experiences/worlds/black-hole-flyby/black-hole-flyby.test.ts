import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'

import catalog from '~/data/worlds/catalog/cosmos/black-hole-flyby'
import { getWorldSearchProfile } from '~/data/world-search-profiles'
import { aim, gaze, place, seen, unit, viewFrom } from './camera'
import { HOVER, photoPose, ringPose } from './director'
import type { V3 } from './engine'
import { unpackStars } from './galaxy'
import { edgeOfShadow, Lens, theta } from './lens'
import { drift, fall, fallClock, hoverClock, inSpace, letGo, onTrack, pass, RADIUS_KM, shadowAngle, speedOf, trackPass, weightAt } from './orbit'
import { extraPerHour, hoverAt, hoverShare } from './readout'
import { findSpots, follow } from './trace'

const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]

describe('light near the black hole', () => {
  it('gives the shadow its known size', () => {
    // far away the edge of the shadow sits 3√3/2 radii beside the centre, 2.6 times the hole itself
    expect(Math.sin(edgeOfShadow(1e6)) * 1e6).toBeCloseTo(2.598, 3)
    expect(shadowAngle(1.5) * 180 / Math.PI).toBeCloseTo(90, 3)
    expect(shadowAngle(1.1)).toBeGreaterThan(Math.PI / 2)
  })

  it('bends weak rays by Einstein’s angle', () => {
    const r = 1e5, b = 2000, a = Math.asin(b / r), straight = a
    // light from infinity to a distant eye: the bending is 2 / b, less the small part beyond the eye
    expect((straight - theta(a, r)) * b).toBeCloseTo(2, 1)
  })

  it('follows rays the same way in both pictures', () => {
    // the disc view steps along each ray, the Milky Way view uses the exact integral; both must agree on what is captured
    for (const r of [6, 12, 34]) {
      const p: V3 = [r, 0, .001], edge = edgeOfShadow(r)
      const look = (a: number): V3 => [-Math.cos(a), 0, Math.sin(a)]
      expect(follow([p[0], 0, 0], [look(edge * .985)[0], look(edge * .985)[2], 0], 1)).toBe('shadow')
      expect(follow([p[0], 0, 0], [look(edge * 1.015)[0], look(edge * 1.015)[2], 0], 1)).not.toBe('shadow')
    }
  })

  it('has a table that undoes itself', () => {
    const lens = new Lens()
    lens.update(30)
    const i = 1500, th = -Math.PI + 2 * Math.PI * i / 2047
    expect(theta(lens.back[4 * i], 30)).toBeCloseTo(th, 3)
    expect(lens.ring).toBeGreaterThan(lens.shadow)
  })
})

describe('the ring that is really a flat disc', () => {
  const view = viewFrom(ringPose('far', 1.6))

  it('shows the upper face above and the lower face below', () => {
    const spots = findSpots(view, 1.6)
    expect(spots.over!.y).toBeGreaterThan(.2)
    expect(spots.under!.y).toBeLessThan(-.1)
    expect(Math.abs(spots.over!.x)).toBeLessThan(.1)
  })

  it('falls flat when light goes straight', () => {
    const flat = findSpots({ ...view, mass: 0 }, 1.6)
    expect(flat.under).toBeUndefined()
    expect(flat.over!.y).toBeLessThan(.15)
    expect(flat.near).toBeDefined()
  })

  it('sinks a little with every step of the slider', () => {
    const heights = [1, .8, .6, .4, .2, 0].map(bend => findSpots({ ...view, mass: bend * bend }, 1.6).over!.y)
    heights.slice(1).forEach((y, i) => expect(y).toBeLessThan(heights[i]))
  })

  it('ends the opening on the same view', () => {
    expect(photoPose(1, 1.6)).toEqual(ringPose('far', 1.6))
  })
})

describe('the spaceship', () => {
  it('hovers with the weight and the clock of the model', () => {
    expect(RADIUS_KM / 1e8).toBeCloseTo(191.97, 1)
    expect(weightAt(9.5)).toBeCloseTo(2.8, 1)
    expect(hoverClock(4 / 3)).toBeCloseTo(2, 6)
    expect(extraPerHour(hoverClock(9.5), false)).toBe('3 分 26 秒')
    expect(extraPerHour(hoverClock(9.5), true)).toBe('3 min 26 s')
    expect(extraPerHour(hoverClock(1.1), false)).toBe('2 小时 19 分')
  })

  it('keeps energy and never falls in or flies off with the engine out', () => {
    let f = letGo(drift.r, drift.speed, drift.off), low = f.r, high = f.r
    for (let i = 0; i < 3000; i++) { f = fall(f, 2); low = Math.min(low, f.r); high = Math.max(high, f.r) }
    expect(low).toBeGreaterThan(13.7) // outside the gas
    expect(high).toBeLessThan(28)
    expect(f.angle).toBeGreaterThan(4 * 2 * Math.PI)
    const energy = (f.rate ** 2 + (1 - 1 / f.r) * (1 + (f.spin / f.r) ** 2)) ** .5
    expect(energy).toBeCloseTo(f.energy, 5)
    expect(fallClock(f)).toBeGreaterThan(1)
  })

  it('passes by, turns at the nearest point and leaves', () => {
    const { track, nearest } = trackPass(), close = onTrack(track, nearest)
    expect(close.r).toBeGreaterThan(6)
    expect(close.r).toBeLessThan(9)
    expect(track[0].r).toBe(pass.r)
    expect(track[track.length - 1].r).toBeGreaterThan(pass.end)
    // it crosses the plane of the disc only beyond the rim, and is high above the dense part of the gas
    for (let i = 0; i <= 400; i++) {
      const { p } = inSpace(onTrack(track, i / 400), pass.tilt, close.angle, 30), out = Math.hypot(p[0], p[1])
      if (out < 13.6) expect(p[2]).toBeGreaterThan(.15)
      if (out < 10.5) expect(p[2]).toBeGreaterThan(.95)
    }
  })

  it('would be swallowed if aimed too close to the centre', () => {
    expect(fall(letGo(40, .2, .2), 600).r).toBeLessThan(1.1)
  })

  it('knows its own speed', () => {
    const { out, around } = speedOf(letGo(18, .18, 1.3))
    expect(Math.hypot(out, around)).toBeCloseTo(.18, 6)
    const { p, beta } = inSpace(letGo(18, .18, 1.3), 24, .9)
    expect(Math.hypot(...beta)).toBeCloseTo(.18, 6)
    expect(dot(beta, unit(p))).toBeCloseTo(out, 6)
  })

  it('sees things crowd towards where it is going', () => {
    const side = seen([0, 1, 0], [.5, 0, 0])
    expect(Math.hypot(...side)).toBeCloseTo(1, 6)
    expect(side[0]).toBeCloseTo(.5, 6)
  })

  it('has a slider that runs from close to far', () => {
    expect(hoverAt(0)).toBe(HOVER.min)
    expect(hoverAt(1)).toBe(HOVER.max)
    expect(hoverAt(hoverShare(9.5))).toBeCloseTo(9.5, 1)
  })

  it('turns the camera to any wanted direction', () => {
    const p = place(12, 9, 40), wanted = unit([.3, -.8, .2]), { yaw, pitch } = aim(p, wanted)
    expect(dot(gaze(p, yaw, pitch, 0).f, wanted)).toBeCloseTo(1, 6)
  })
})

describe('star list', () => {
  it('unpacks neighbours, colour and brightness', () => {
    const n = 2, packed = new Uint8Array(4 + 7 * n)
    new DataView(packed.buffer).setUint32(0, n, true)
    const keys = [5 * 16384 + 7, 5 * 16384 + 9], gaps = [keys[0], keys[1] - keys[0]]
    gaps.forEach((gap, i) => { packed[4 + i] = gap & 255; packed[4 + n + i] = gap >> 8 & 255; packed[4 + 2 * n + i] = gap >> 16 })
    packed.set([10, 20], 4 + 3 * n); packed.set([200, 100], 4 + 6 * n)
    const { x, y, rgbm } = unpackStars(packed.buffer)
    expect([...x]).toEqual([7, 9])
    expect([...y]).toEqual([5, 5])
    expect([rgbm[0], rgbm[4], rgbm[3], rgbm[7]]).toEqual([10, 20, 200, 100])
  })
})

describe('words', () => {
  const root = resolve(import.meta.dirname), world = readFileSync(resolve(root, 'BlackHoleFlyby.tsx'), 'utf8')
  const english: Record<string, string> = JSON.parse(readFileSync(resolve(root, '../../../../i18n/experience-en-overrides/black-hole-flyby.json'), 'utf8'))
  const everything = [world, JSON.stringify(catalog), JSON.stringify(getWorldSearchProfile('black-hole-flyby')), JSON.stringify(english)].join('\n')

  it('says that the hole does not spin and the disc is drawn ideally thin', () => {
    expect(world).toContain('这是一个不自转的黑洞')
    expect(world).toContain('盘画得像纸一样薄')
  })

  it('says that the clear picture is computed, not a photograph', () => {
    expect(world).toContain('这是算出来的，不是照片')
  })

  it('always names the photographers of the Milky Way', () => {
    const credit = world.slice(world.indexOf('function Credit'), world.indexOf('/** Names on the picture'))
    for (const part of ['ESO/S. Brunier', 'ESO/S. Guisard', 'www.eso.org/~sguisard', 'CC BY 4.0', '有改动']) expect(credit).toContain(part)
    expect(credit).not.toContain('data-experience-overlay')
    expect(world).toContain("{mode === 'sky' && <Credit tx={tx} />}")
  })

  it('does not repeat what the old version got wrong', () => {
    for (const wrong of ['甩过去', '一点光。', '一粒金色', '深空', '背面被黑洞挡住', '更偏蓝', '真实：光会弯', 'fling', 'point of light', 'golden point', 'deep space', 'far side is hidden']) expect(everything).not.toContain(wrong)
    expect(JSON.stringify(getWorldSearchProfile('black-hole-flyby'))).toContain('2.6')
  })

  it('has English for every line on screen', () => {
    const lines = [...world.matchAll(/tx\('([^']+)'\)/g)].map(match => match[1])
    expect(lines.length).toBeGreaterThan(60)
    const known = JSON.parse(readFileSync(resolve(root, '../../../../i18n/experience-en/black-hole-flyby.json'), 'utf8')) as Record<string, string>
    for (const line of lines) expect(known[line], line).toBeTruthy()
  })
})
