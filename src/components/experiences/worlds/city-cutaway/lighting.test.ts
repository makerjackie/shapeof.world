import { Group, Mesh, PerspectiveCamera, Vector3 } from 'three'
import { describe, expect, it } from 'vitest'
import { Street } from './architecture-batch'
import { commuters } from './architecture-life'
import { DrawingDensity } from './detail'
import { Director, start, timed } from './director'
import { dimming } from './focus'
import { lanterns, supplyAt } from './light-cycle'
import { ids } from './story'
import { aim, opening } from './view'

describe('Time of day and power', () => {
  it('uses the same light for a chapter link and the settled tour', () => {
    const tour = new Director(start('street'), false)
    for (const [i, step] of ids.entries()) {
      const p = start(step, i)
      const direct = new Director(p, true).tick(p, 0, true).f
      const expected = {
        dusk: step === 'lamp' ? 1 : 0,
        cloud: ['storm', 'tide', 'outfall'].includes(step) ? 1 : 0,
      }
      expect(direct).toMatchObject(expected)
      for (let j = 0; j < 120; j++) tour.tick(p, 1/60, false)
      expect(tour.tick(p, 0, false).f).toMatchObject(expected)
    }
  })

  it('disconnects blocks in sequence and reverses from the current level', () => {
    const on = start('lamp'), off = { ...on, acted: true }
    const d = new Director(on, false)
    const samples: number[][] = []
    for (let i = 0; i <= 60; i++) {
      const { f } = d.tick(off, i === 0 ? 0 : 1.38/60, false)
      const lamps = lanterns.map(x => supplyAt(x, f.live))
      samples.push(lamps)
      expect(dimming('lamp', 'metro', undefined, f.live)).toBe(0)
      if (i) lamps.forEach((v, j) => expect(v).toBeLessThanOrEqual(samples[i-1][j]))
    }
    expect(samples[0]).toEqual(lanterns.map(() => 1))
    expect(samples[18]).toEqual([1, 1, 0, 1, 1])
    expect(samples[30].slice(2)).toEqual([0, 0, 1])
    expect(samples[30][1]).toBeGreaterThan(0)
    expect(samples[30][1]).toBeLessThan(1)
    expect(samples[60]).toEqual(lanterns.map(() => 0))
    for (let i = 59; i >= 0; i--) {
      const { f } = d.tick(on, 1.38/60, false)
      lanterns.forEach((x, j) => expect(supplyAt(x, f.live)).toBeCloseTo(samples[i][j], 10))
    }
    const mid = d.tick(off, .52, false).f
    expect(d.tick(on, 0, false).f.live).toBe(mid.live)
    expect(d.tick(on, .01, false).f.live).toBeGreaterThan(mid.live)
    expect(d.tick(off, 0, true)).toMatchObject({ animate:false, f:{live:0} })
  })

  it('does not render a paused view forever, or strand a running simulation', () => {
    const rain = timed({ ...start('tide'), running:false }, 350)
    const d = new Director(rain, false)
    const still = d.tick(rain, .2, false)
    expect(still.animate).toBe(false)
    expect(d.tick(rain, .2, false).f).toEqual(still.f)
    expect(d.tick({ ...rain, running:true }, .02, true).animate).toBe(true)
    const depth = { ...start('slice', 1), depth:1 }
    expect(d.tick(depth, .02, false).animate).toBe(true)
    for (let i = 0; i < 140; i++) d.tick(depth, 1/60, false)
    expect(d.tick(depth, 0, false).animate).toBe(false)
    expect(d.tick(start('outfall', 2), .02, true).animate).toBe(true)
  })
})

describe('Frame budget', () => {
  it('keeps the moving crowd in its culling box all the way to the river', () => {
    const point = new Vector3()
    for (const mobile of [true, false]) {
      const block = new Group(), street = new Street()
      const walk = commuters(block, street, mobile)
      const crowd = block.children[0]
      if (!(crowd instanceof Mesh) || !crowd.geometry.boundingBox) throw Error('Missing crowd bounds')
      const box = crowd.geometry.boundingBox
      expect(box.max.x).toBeLessThan(17)
      let east = box.max.x
      for (let second = 0; second <= 125; second++) {
        walk(second, second % 2 === 0)
        east = Math.max(east, box.max.x)
        for (const foot of street.footfalls) {
          expect(box.containsPoint(point.set(foot.x, .25, foot.y))).toBe(true)
        }
      }
      expect(east).toBeGreaterThan(59)
    }
  })

  it('reacts to sustained load at the two target rates and climbs back slowly', () => {
    const desktop = new DrawingDensity(false), phone = new DrawingDensity(true)
    for (let i = 0; i < 24; i++) {
      desktop.tick(1/50)
      phone.tick(1/50)
    }
    expect(desktop.scale).toBeLessThan(1)
    expect(phone.scale).toBe(1)
    for (let i = 0; i < 24; i++) phone.tick(1/33)
    const reduced = phone.scale
    expect(reduced).toBeLessThan(1)
    for (let i = 0; i < 24*12-1; i++) phone.tick(1/60)
    expect(phone.scale).toBe(reduced)
    expect(phone.tick(1/60)).toBe(true)
    expect(phone.scale).toBeGreaterThan(reduced)
    for (let i = 0; i < 24*12; i++) phone.tick(1/60)
    expect(phone.scale).toBe(1)
  })

  it('allows a second reduction for persistent misses but forgets them after recovery', () => {
    for (const mobile of [false, true]) {
      const density = new DrawingDensity(mobile)
      function sample(fps: number) {
        for (let i=0; i<24; ++i) density.tick(1/fps)
        return density.scale
      }
      const fps = mobile ? 41 : 49
      sample(fps)
      const firstFloor = sample(fps)
      sample(60)
      expect(sample(fps)).toBe(firstFloor)
      expect(sample(fps)).toBe(firstFloor)
      expect(sample(fps)).toBeLessThan(firstFloor)
      for (let i=0; i<36; ++i) sample(60)
      expect(density.scale).toBe(1)
    }
  })

  it('keeps detail through single stalls, irregular fast frames and pauses', () => {
    const desktop = new DrawingDensity(false)
    for (let i = 0; i < 24; i++) desktop.tick(i === 6 ? .16 : 1/60)
    for (let i = 0; i < 48; i++) desktop.tick(i % 3 ? .01 : .027)
    for (let i = 0; i < 23; i++) desktop.tick(1/20)
    desktop.rest()
    expect(desktop.tick(.4)).toBe(false)
    expect(desktop.tick(1/20)).toBe(false)
    expect(desktop.scale).toBe(1)
  })
})

describe('Printed cover and opening lens', () => {
  it('registers the same three landmarks through the poster dissolve', () => {
    function project(w: number, h: number) {
      const camera = new PerspectiveCamera(26)
      const pose = opening(0, w/h, false)
      expect(opening(.5, w/h, false)).toEqual(pose)
      expect(opening(90, w/h, true)).toEqual(pose)
      aim(camera, pose, w, h, true)
      return [new Vector3(-50,26,0),new Vector3(0,9.6,10),new Vector3(42,-17,7)].map(p => {
        p.project(camera)
        return [w*(1+p.x)/2,h*(1-p.y)/2]
      })
    }
    for (const [w,h] of [[1440,900],[844,390],[667,375],[1024,850],[360,640],[390,844],[768,1024],[820,920]]) {
      const tall = w/h < .96
      const [width,height,x,y] = tall ? [600,800,.5,.6] : [1600,1000,.662,.465]
      const scale = tall ? Math.max(w/width,h/height) : Math.min(w/width,h/height)
      const print = project(width,height)
      project(w,h).forEach(([u,v],i) => {
        expect(u).toBeCloseTo((print[i][0]-width*x)*scale + w*x)
        expect(v).toBeCloseTo((print[i][1]-height*y)*scale + h*y)
      })
    }
  })
})
