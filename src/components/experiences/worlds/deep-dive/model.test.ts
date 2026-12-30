// @vitest-environment node
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { gunzipSync } from 'node:zlib'
import { PerspectiveCamera, Vector3 } from 'three'
import { describe, expect, it } from 'vitest'

import { M } from './materials'
import {
  ABSORPTION, BANDS, COLOUR_DEPTH, depthAt, EXTINCTION, MAX_DEPTH, PENGUIN, pushed,
  CUP_SAMPLES, cupScale, EVEREST, GAP, SCUBA, SIZE, SNAILFISH, SPERM_WHALE, STOPS, stopAt, sunlight,
  tickAt, TITANIC, transmission, travel, waterPressureAtm, jellyApproach, jellyStrength, jellyVisible, workLight,
} from './model'
import { clearance, placeCamera } from './camera'
import { CUP_AIM } from './cup'
import { waterMix } from './sound'
import { unpackSummit } from './summit'
import { uniformSet } from './water'
import { unpack } from './unpack'

describe('the light reaching the vehicle before camera exposure', () => {
  it('uses the published band order and converts the pure-water data from cm⁻¹ to m⁻¹', () => {
    expect(BANDS).toEqual([625, 550, 475])
    const perCm = [.002834, .000565, .000114]
    for (const [i, a] of ABSORPTION.entries()) {
      expect(a).toBeCloseTo(perCm[i] * 100, 7)
      expect(EXTINCTION[i]).toBeCloseTo(a + .037, 7)
    }
  })

  it('keeps 0.33% of the red band and 71.8% of the blue band at 18 m in Jerlov I water', () => {
    expect(sunlight(0)).toEqual([1, 1, 1])
    expect(COLOUR_DEPTH).toBe(18)
    const [r, g, b] = sunlight(COLOUR_DEPTH)
    expect(r).toBeCloseTo(.0033021, 7)
    expect(g).toBeCloseTo(.316, 5)
    expect(b).toBeCloseTo(.71806, 5)
    expect(sunlight(200)[2]).toBeCloseTo(.025223, 6)
    expect(sunlight(1000)[2]).toBeCloseTo(1.0209e-8, 12)
  })

  it('attenuates along a short light beam independently of the water column above it', () => {
    expect(transmission(0)).toEqual([1, 1, 1])
    const short = transmission(2.4)
    expect(short[0]).toBeCloseTo(.46349485, 7)
    expect(short[0] / sunlight(18)[0]).toBeGreaterThan(140)
    const first = transmission(1), second = transmission(1.4)
    for (let i = 0; i < 3; i++) expect(first[i] * second[i]).toBeCloseTo(short[i], 10)
  })

  it('loses light continuously, fastest in red', () => {
    let previous = sunlight(0)
    for (let z = 1; z <= MAX_DEPTH; z++) {
      const next = sunlight(z)
      // The red channel underflows in the abyss. It must stay dark, never rebound.
      expect(next.every((n, i) => n >= 0 && n <= previous[i])).toBe(true)
      expect(next[0] < next[1] && next[1] < next[2]).toBe(true)
      previous = next
    }
  })
})

describe('a continuous hand-controlled descent', () => {
  it('shares one scale between the guided stops and free travel', () => {
    expect(STOPS).toEqual({ surface: 0, red: 18, cup: 72, stars: 1000, plain: 4000, trench: 7700, bottom: 10909 })
    for (const [label, z] of Object.entries(STOPS)) expect(stopAt(z)).toBe(label)
    for (const z of [0, 1, 7.995, 8, 18, 42, 200, SCUBA, PENGUIN, 999, SPERM_WHALE, TITANIC, 5700, SNAILFISH, 10908.99, MAX_DEPTH]) {
      expect(depthAt(travel(z))).toBeCloseTo(z, 8)
    }
  })

  it('keeps the switch available whenever the jelly comes into focus, and lights the water after it leaves', () => {
    for (const z of [879, 1000, 1210, 1260]) {
      expect(jellyStrength(jellyApproach(z))).toBeGreaterThan(.5)
      expect(jellyVisible(z)).toBe(true)
      expect(workLight(z)).toBe(0)
    }
    for (const z of [786, SPERM_WHALE, 1650]) {
      expect(jellyVisible(z)).toBe(false)
      expect(jellyStrength(jellyApproach(z))).toBe(0)
      expect(workLight(z)).toBe(1)
    }
  })

  it('holds, reverses and clamps on each viewport', () => {
    for (const h of [375, 390, 640, 844, 900]) {
      expect(pushed(0, -1200, h)).toBe(0)
      expect(pushed(0, 7*h, h)).toBe(MAX_DEPTH)
      const z = pushed(0, .2 * h, h)
      expect(z).toBeGreaterThan(0)
      expect(pushed(z, 0, h)).toBeCloseTo(z, 10)
      expect(pushed(pushed(z, .3 * h, h), -.3 * h, h)).toBeCloseTo(z, 9)
      expect(pushed(z, -.2 * h, h)).toBeCloseTo(0, 9)
    }
  })
})

describe('the distributed Fendouzhe mesh', () => {
  it('decodes the compressed asset with its full-scale hull and hard-surface fittings', async () => {
    const bytes = readFileSync(join(import.meta.dirname, 'art/fendouzhe.bin'))
    const geometry = await unpack(new Uint8Array(gunzipSync(bytes)))
    try {
      geometry.computeBoundingBox()
      const box = geometry.boundingBox!
      const size = box.getSize(new Vector3()).toArray()
      expect(SIZE).toEqual([10.3, 4.4, 3.2])
      expect(box.min.y).toBeCloseTo(0, 4)
      size.forEach((metres, i) => expect(metres).toBeCloseTo(SIZE[i], 4))
      const { position, normal, detail } = geometry.attributes
      const materials = new Set<number>(), vector = new Vector3()
      let badNormal = 0, maxIndex = 0
      for (let i = 0; i < position.count; i++) {
        materials.add(detail.getX(i))
        badNormal = Math.max(badNormal, Math.abs(vector.fromBufferAttribute(normal, i).length() - 1))
      }
      expect(badNormal).toBeLessThan(1e-5)
      expect(materials).toEqual(new Set(Object.values(M)))
      for (const index of geometry.index!.array) maxIndex = Math.max(maxIndex, index)
      expect(maxIndex).toBeLessThan(position.count)
      expect(geometry.index!.count / 3).toBeLessThan(600_000)
      expect(bytes.byteLength).toBeLessThan(4_000_000)
    } finally {
      geometry.dispose()
    }
  })
})

describe('water pressure and the approach to the bed', () => {
  it('adds about one atmosphere for each ten metres and follows the recovered foam marks', () => {
    expect(waterPressureAtm(0)).toBe(0)
    expect(waterPressureAtm(10)).toBe(1)
    expect(waterPressureAtm(MAX_DEPTH)).toBeCloseTo(1090.9)
    expect(cupScale(0)).toBe(1)
    for (const i of [0,3,4]) {
      const [depth, retained] = CUP_SAMPLES[i]
      expect(5*cupScale(depth)).toBeCloseTo(retained,5)
    }
    for (let z=1;z<=MAX_DEPTH;z+=5) {
      expect(cupScale(z)).toBeLessThanOrEqual(cupScale(z-1))
    }
    expect(cupScale(MAX_DEPTH)).toBeCloseTo(.51,5)
  })

  it('spaces the moving marks more slowly at depth and restores true metres at the skids', () => {
    expect([SCUBA, PENGUIN, SPERM_WHALE, TITANIC, SNAILFISH]).toEqual([332.35,564,1433,3800,8336])
    const rate = (z:number) => tickAt(z+1)-tickAt(z)
    expect(rate(50)).toBeGreaterThan(rate(3000))
    expect(rate(3000)).toBeGreaterThan(rate(8200))
    for (const metres of [0,.01,.1,.5,1,2,3]) expect(clearance(MAX_DEPTH-metres)).toBeCloseTo(metres,7)
    expect(clearance(MAX_DEPTH-3.00001)).toBeCloseTo(3.00001,7)
    expect(pushed(10600,50,900)-10600).toBeGreaterThan(pushed(10906,50,900)-10906)
  })

  it('loses the breaking hiss before the low wash', () => {
    const [air, wet, dim, dark] = [0,2,200,1000].map(waterMix)
    expect(air.cutoff).toBeGreaterThan(wet.cutoff*5)
    expect(air.gain).toBeLessThan(.25)
    expect(air.gain).toBeGreaterThan(5 * waterMix(MAX_DEPTH).gain)
    expect(air.gain).toBeGreaterThan(wet.gain)
    expect(wet.gain).toBeGreaterThan(dim.gain)
    expect(dim.gain).toBeGreaterThan(dark.gain)
    expect(waterMix(MAX_DEPTH).gain).toBeGreaterThan(0)
  })
})

describe('one camera path', () => {
  for (const [w,h] of [[1440,900],[390,844],[360,640],[844,390],[667,375]]) {
    it('keeps the cup in frame without compensating for its shrinkage at '+w+'×'+h, () => {
      const camera = new PerspectiveCamera(36,1,.05,75)
      const u=uniformSet()
      const ranges = [72,300,650].map(z=>{
        const f=placeCamera(camera,u,w,h,z,false,0,-1)
        const p=CUP_AIM.clone().project(camera)
        expect(Math.abs(p.x)).toBeLessThan(.4)
        expect(Math.abs(p.y)).toBeLessThan(.4)
        return f.range
      })
      expect(ranges[0]).toBeCloseTo(ranges[1],6)
      expect(ranges[1]).toBeCloseTo(ranges[2],6)
      for(const z of Object.values(STOPS)) {
        const f=placeCamera(camera,u,w,h,z,false,0,-1)
        expect(camera.projectionMatrix.elements.every(Number.isFinite)).toBe(true)
        expect(f.range).toBeLessThan(camera.far)
        expect(f.range).toBeGreaterThan(camera.near)
      }
      u.uNoise.value.dispose()
    })
  }
})

describe('inverted Everest against the actual dive depth', () => {
  it('retains the surveyed summit and the correct remaining water in the compressed mesh', async () => {
    expect(EVEREST).toBe(8848.86)
    expect(GAP).toBeCloseTo(2060.14,5)
    expect(Math.round(GAP)).toBe(2060)
    const bytes=readFileSync(join(import.meta.dirname,'art/everest.bin'))
    const g=await unpackSummit(new Uint8Array(gunzipSync(bytes)))
    try {
      g.computeBoundingBox()
      const { min, max } = g.boundingBox!
      expect(min.y).toBe(0)
      expect(max.y).toBeCloseTo(EVEREST,3)
      const peak=new Vector3().fromBufferAttribute(g.attributes.position,128*257+128)
      expect(peak.x).toBe(0)
      expect(peak.z).toBe(0)
      expect(peak.y).toBe(max.y)
      expect((MAX_DEPTH-peak.y)/MAX_DEPTH).toBeCloseTo(GAP/MAX_DEPTH,6)
      expect(g.index!.count/3).toBeLessThan(132000)
      expect(bytes.length).toBeLessThan(160000)
    } finally { g.dispose() }
  })
})
