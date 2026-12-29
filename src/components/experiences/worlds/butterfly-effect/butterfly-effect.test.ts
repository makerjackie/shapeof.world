import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'

import { decimal, solve, STEP, type Run } from './lorenz'
import { drawn, shapeIn, step, thrown, oldShape } from './old-links'
import { strike } from './sound'
import { deskPose, HALF, HEAD, kindOf, lift, paperLength, PITCH, PLATES, project, REACH, RISE, ROLL, TOP, WINGS, wingsPose, YAW } from './view'
import { AHEAD, copied, DAYS, FEWEST, forecast, goOn, KNOWN, LONG, MEMBERS, MORNINGS, MOST, NEAR, partsOn, START } from './weather'

const gap = (a: Run, b: Run, from: number, to: number) => {
  let most = 0
  for (let i = Math.round(from / STEP) * 3; i < Math.round(to / STEP) * 3; i += 3) most = Math.max(most, Math.abs(a[i] - b[i]))
  return most
}
const PLACES = Array.from({ length: MOST - FEWEST + 1 }, (_, i) => FEWEST + i)

describe('two runs of the same weather', () => {
  it('gives the same numbers, to the last bit, for the same start', () => {
    const start = [decimal(START), decimal('1.4'), decimal('16.0')] as const
    expect(solve(...start, 36)).toEqual(solve(...start, 36))
    // A longer run says the same about the days they share.
    expect(solve(...start, 36)).toEqual(solve(...start, 40).slice(0, (36 / STEP + 1) * 3))
  })

  it('reads a decimal without the rounding of an ordinary number', () => {
    const [h, l] = decimal('0.1')
    expect(h).toBe(.1); expect(l).not.toBe(0); expect(l).toBeCloseTo(-5.55e-18, 20)
    expect(decimal('-2.5')).toEqual([-2.5, -0])
  })

  it('agrees with an ordinary solver while that one can be trusted', () => {
    const run = copied(), plain = goOn(run[0], run[1], run[2], 12)
    expect(gap(run, plain, 0, 12)).toBeLessThan(1e-2)
  })

  it('stays together at first and parts in the end, however many digits are copied', () => {
    for (const n of PLACES) {
      const part = partsOn(n) / DAYS
      expect(gap(copied(), copied(n), 0, part * .5), `${n} places, early`).toBeLessThan(.05)
      expect(gap(copied(), copied(n), part, part + 5), `${n} places, late`).toBeGreaterThan(8)
    }
  })

  it('gains about twelve days for each digit', () => {
    const days = PLACES.map(partsOn)
    expect(days).toEqual([46, 64, 73, 85, 97, 109, 121, 133, 150, 161])
    days.slice(1).forEach((day, i) => { expect(day - days[i]).toBeGreaterThanOrEqual(8); expect(day - days[i]).toBeLessThanOrEqual(18) })
    // Three places part in the second month, as Lorenz remembered; the last ones still part within the strip.
    expect(days[0]).toBeGreaterThan(30); expect(days[0]).toBeLessThan(62)
    expect(NEAR).toBeGreaterThan(days[0] + 15); expect(LONG).toBeGreaterThan(days.at(-1)! + 10)
  })

  it('shows the six digits that are on record', () => {
    expect(START.slice(0, 2 + KNOWN)).toBe('0.506127'); expect(START.slice(0, 2 + FEWEST)).toBe('0.506')
    expect(START.length).toBeGreaterThan(2 + MOST)
  })
})

describe('the bundle of forecasts', () => {
  it('runs 51 of them, close at the start and wide apart in two weeks', () => {
    for (const from of MORNINGS) {
      const { runs, sure } = forecast(from), spread = (i: number) => { const row = runs.map(run => run[i * 3]).sort((a, b) => a - b); return row[MEMBERS - 9] - row[8] }
      expect(runs).toHaveLength(MEMBERS); expect(spread(0)).toBeLessThan(1)
      expect(sure).toBeGreaterThan(2); expect(sure).toBeLessThan(AHEAD - 1)
      expect(forecast(from).sure).toBe(sure)
    }
  })
  it('has steady days and wild ones', () => {
    const sure = MORNINGS.map(from => forecast(from).sure)
    expect(Math.max(...sure)).toBeGreaterThan(Math.min(...sure) * 2)
  })
})

describe('ink on the picture of the desk', () => {
  it('uses the numbers the picture was rendered with', () => {
    const script = readFileSync(resolve(import.meta.dirname, 'plate/desk.py'), 'utf8')
    expect(script).toContain(`HALF, RISE, TOP = ${HALF}, ${RISE}, ${TOP}`)
    expect(script).toContain(`ROLL = ${ROLL} `)
    for (const { target, across, high } of Object.values(PLATES)) {
      expect(script).toContain(`Vector((${target.x}, ${String(target.y).replace(/^0\./, '.')}, ${target.z}))`)
      expect(script).toContain(`${across}, ${high},`)
    }
  })

  it('fills every page and keeps the newest line and a good stretch of paper in view', () => {
    for (const [width, height] of [[1440, 900], [2560, 1080], [1920, 1080], [1024, 768], [820, 1180], [390, 844], [360, 640], [844, 390], [667, 375]]) {
      const pose = deskPose({ width, height }), plate = PLATES[kindOf({ width, height })], name = `${width}×${height}`
      expect(pose.cx - plate.across * pose.scale / 2, name).toBeLessThanOrEqual(.5); expect(pose.cx + plate.across * pose.scale / 2, name).toBeGreaterThanOrEqual(width - .5)
      expect(pose.cy - plate.high * pose.scale / 2, name).toBeLessThanOrEqual(.5); expect(pose.cy + plate.high * pose.scale / 2, name).toBeGreaterThanOrEqual(height - .5)
      for (const side of [-1, 1]) {
        const [x, y] = project(pose, HEAD, side * HALF, lift(HEAD))
        expect(x, name).toBeGreaterThan(0); expect(x, name).toBeLessThan(width); expect(y, name).toBeGreaterThan(0); expect(y, name).toBeLessThan(height)
      }
      expect(paperLength({ width, height }, pose), name).toBeGreaterThan(2.9)
    }
  })
})

describe('the butterfly', () => {
  it('shows both wings open, whole, and clear of the bar', () => {
    const run = goOn(1, 1, 20, 60).slice(3 * 5 / STEP)
    for (const [width, height] of [[1440, 900], [390, 844], [360, 640], [844, 390], [667, 375]]) {
      const page = { width, height }, kind = kindOf(page), scale = REACH[kind] / 20, name = `${width}×${height}`
      for (const yaw of [YAW - .3, YAW, YAW + .3]) {
        const pose = wingsPose(page, yaw, PITCH, 1), wing = (side: number) => {
          let left = Infinity, right = -Infinity, top = Infinity, bottom = -Infinity
          for (let i = 0; i < run.length; i += 3) if (run[i] * side > 0) {
            const [x, y] = project(pose, WINGS[kind].x + run[i + 1] * scale, run[i] * scale, .1 + run[i + 2] * scale)
            left = Math.min(left, x); right = Math.max(right, x); top = Math.min(top, y); bottom = Math.max(bottom, y)
          }
          return { left, right, top, bottom, wide: right - left }
        }
        const a = wing(-1), b = wing(1)
        expect(Math.min(a.wide, b.wide), name).toBeGreaterThan(Math.max(a.wide, b.wide) * .7)
        expect(Math.min(a.left, b.left), name).toBeGreaterThan(0); expect(Math.max(a.right, b.right), name).toBeLessThan(width)
        expect(Math.min(a.top, b.top), name).toBeGreaterThan(0); expect(Math.max(a.bottom, b.bottom), name).toBeLessThan(height - 60)
        expect(Math.max(a.right, b.right) - Math.min(a.left, b.left), name).toBeGreaterThan(width * (kind === 'tall' ? .7 : .3))
      }
    }
  })
})

describe('links from before', () => {
  it('leaves an ordinary address alone', () => {
    expect(oldShape(new URLSearchParams(''))).toBeNull(); expect(oldShape(new URLSearchParams('s=at:more&style=neon'))).toBeNull()
  })

  it('finds the same system behind a seed as the first version did', { timeout: 60_000 }, () => {
    const seven = thrown(7)!, answer = thrown(42)!
    expect(seven.lyapunov).toBe(0.06789836573590873); expect(seven.dt).toBe(.03)
    expect([...seven.numbers.slice(0, 5)]).toEqual([0, -0.011571527831256388, 0.2931284853257239, 0, 1.1100263466127216])
    expect(answer.lyapunov).toBe(1.7932611706554693)
  })

  it('takes changed numbers from the address, within the old limits', () => {
    const slope = (query: string, p = { x: 1, y: 2, z: 3 }) => { const out = { x: 0, y: 0, z: 0 }; shapeIn(new URLSearchParams(query))!.slope(p, out); return out }
    expect(slope('attractor=lorenz')).toEqual({ x: 10, y: 23, z: 2 - 8 })
    expect(slope('attractor=lorenz&p=rho:40.5').y).toBe(35.5)
    expect(slope('attractor=lorenz&p=rho:9999,sigma:abc,beta:2')).toEqual({ x: 10, y: 99 - 3 - 2, z: 2 - 6 })
    expect(slope('attractor=nonsense&p=__proto__:3')).toEqual(slope('attractor=lorenz'))
    expect(slope('seed=42&adj=0:9,x:1,40:1').x - slope('seed=42').x).toBeCloseTo(2, 9)
  })

  it('draws every old shape about as large as the butterfly, and two starts part where the system is chaotic', { timeout: 60_000 }, () => {
    for (const query of ['attractor=lorenz', 'attractor=rossler', 'attractor=aizawa', 'attractor=thomas', 'attractor=lorenz&p=rho:99', 'seed=42', 'seed=7', 'seed=305']) {
      const [a, b] = drawn(shapeIn(new URLSearchParams(query))!), size = [0, 1, 2].map(k => { let low = Infinity, high = -Infinity; for (let i = k; i < a.length; i += 3) { low = Math.min(low, a[i]); high = Math.max(high, a[i]) } return high - low })
      expect(a.every(Number.isFinite), query).toBe(true); expect(Math.max(...size), query).toBeGreaterThan(20); expect(Math.max(...size), query).toBeLessThan(50)
      let way = 0; for (let i = 3; i < a.length; i += 3) way += Math.hypot(a[i] - a[i - 3], a[i + 1] - a[i - 2], a[i + 2] - a[i - 1])
      expect(way / (a.length / 3), query).toBeLessThan(.7)
      // The old search took coarse steps and saw chaos in 7 and 305. With steps a quarter as long both settle into a quiet loop, so their two lines stay together.
      if (query === 'seed=7' || query === 'seed=305') expect(gap(a, b, 0, 150), query).toBeLessThan(.01)
      else expect(gap(a, b, 0, 150), query).toBeGreaterThan(4)
    }
  })

  it('steps a flow the way it always did', () => {
    const coarse = { x: 1.1, y: 1.1, z: -.01 }, fine = { ...coarse }, { slope, dt } = shapeIn(new URLSearchParams('attractor=thomas'))!
    step(slope, coarse, dt); for (let i = 0; i < 4; i += 1) step(slope, fine, dt / 4)
    expect(Math.hypot(coarse.x - fine.x, coarse.y - fine.y, coarse.z - fine.z)).toBeLessThan(1e-8)
  })
})

describe('the sound of printing', () => {
  it('strikes at once, stays in range and ends in silence', () => {
    for (const [voice, seconds] of [['key', .13], ['notch', .07], ['bell', 1.3]] as const) {
      const out = new Float32Array(Math.ceil(48000 * seconds)); strike(voice, 2, out, 48000)
      const peak = (from: number, to: number) => out.slice(from, to).reduce((most, v) => Math.max(most, Math.abs(v)), 0)
      expect(peak(0, out.length), voice).toBeLessThan(2); expect(peak(0, 480), voice).toBeGreaterThan(.1); expect(Math.abs(out.at(-1)!), voice).toBeLessThan(.01)
    }
  })
})
