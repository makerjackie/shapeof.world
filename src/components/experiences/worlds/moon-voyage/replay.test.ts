// @vitest-environment node
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import type { Tools } from './act'
import { SiteAct, westCrater } from './acts-moon'
import { advanceGround, openTile, smallCraters, type CraterMap } from './ground'
import { handover, type Flight } from './lander'
import { capture, comparison, neutral, samples } from './replay'
import { ejecta } from './rocks'

describe('last approach on the shipped Tranquility Base terrain', () => {
  // Use SiteAct's real sampler, hazards, controller, accumulator and restore
  // path. Skip only the WebGL drawing and progressive terrain meshing.
  let site: SiteAct, craters: CraterMap
  beforeAll(async () => {
    const read = (key: string) => openTile(Uint8Array.from(readFileSync(resolve(import.meta.dirname, 'art', key + '.bin'))).buffer)
    const [fine, near, plain] = await Promise.all(['site', 'near', 'plain'].map(read))
    craters = advanceGround(smallCraters(1024), Infinity)!
    site = new SiteAct({ store: { light: false } } as Tools)
    Object.assign(site, { tiles: { site: fine, near, plain, craters }, stones: ejecta(westCrater, false) })
  })
  afterAll(() => { craters?.dispose(); site?.dispose() })

  function run(f: Flight, hz: number, aided: boolean, driftAt = Infinity) {
    for (let i = 0; i < 60 * hz && f.state === 'flying'; i++) {
      if (i === driftAt * hz) site.input.z = 1
      site.step(1 / hz, false, aided)
    }
    return { ...f, since: 0 }
  }
  function start(aid = false) {
    site.input = neutral()
    const f = handover()
    site.restart(f, aid)
    return f
  }

  it('recovers a hard landing without changing the original or its controls', () => {
    const fast = run(start(), 30, false)
    expect(fast.why).toBe('fast')
    expect(fast.hit.down).toBeCloseTo(16.9214, 3)
    const checkpoint = site.log!.checkpoint!
    expect(fast.time - checkpoint.flight.time).toBeCloseTo(8, 1)
    const copy = structuredClone(checkpoint)
    const retry = site.retry(true)!
    expect(retry).toEqual(checkpoint)
    expect(site.input).toEqual(neutral())
    const saved = run(retry.flight, 60, true)
    expect(saved.state).toBe('down')
    expect(site.log!.prior).toMatchObject({ hit: fast.hit, fuel: fast.fuel })
    expect(checkpoint).toEqual(copy)
    expect(comparison(saved, fast).down).toBeLessThan(-13)
    expect(run(site.retry(false)!.flight, 144, false)).toEqual(fast)
  })
  it('changes the outcome with lateral input alone and repeats a clean landing exactly', () => {
    const good = run(start(true), 60, true)
    expect(good.state).toBe('down')
    expect(good.hit.down).toBeCloseTo(.84507, 4)
    expect(site.log!.samples.length).toBeLessThanOrEqual(samples)
    expect(run(site.retry(false)!.flight, 30, true, 24).why).toBe('side')
    const restored = site.retry(false)!
    expect(restored.flight).toEqual(handover())
    expect(run(restored.flight, 144, true)).toEqual(good)
    const again = site.retry(true)!
    expect(run(again.flight, 60, again.aided)).toEqual(good)
    expect(comparison(good, good)).toEqual({ offset: 0, fuel: 0, down: 0, side: 0 })
  })
  it('copies divert targets and never promises recovery on an unrecoverable short drop', () => {
    const f = { ...handover(), fuel: 0, y: site.ground(640, -78) + 3, vy: -18 }
    const p = { ...neutral(), aim: { x: 10, z: 20 } }
    const snap = capture(f, p, true)
    p.aim.x = 0
    expect(snap.pilot.aim?.x).toBe(10)
    site.restart(f, false)
    expect(run(f, 60, false).why).toBe('fast')
    expect(site.log!.checkpoint).toBeUndefined()
  })
})
