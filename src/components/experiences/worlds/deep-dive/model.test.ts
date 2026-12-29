// @vitest-environment node
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { gunzipSync } from 'node:zlib'
import { Vector3 } from 'three'
import { describe, expect, it } from 'vitest'

import { M } from './materials'
import {
  ABSORPTION, BANDS, COLOUR_DEPTH, depthAt, EXTINCTION, MAX_DEPTH, PENGUIN, pushed,
  SCUBA, SIZE, STOPS, stopAt, sunlight, transmission, travel,
} from './model'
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
      expect(next.every((n, i) => n > 0 && n < previous[i])).toBe(true)
      expect(next[0] < next[1] && next[1] < next[2]).toBe(true)
      previous = next
    }
  })
})

describe('a continuous hand-controlled descent', () => {
  it('shares one scale between the guided stops and free travel', () => {
    expect(STOPS).toEqual({ surface: 0, red: 18, stars: 1000 })
    for (const [label, z] of Object.entries(STOPS)) expect(stopAt(z)).toBe(label)
    for (const z of [0, 1, 7.995, 8, 18, 42, 200, SCUBA, PENGUIN, 999, MAX_DEPTH]) {
      expect(depthAt(travel(z))).toBeCloseTo(z, 8)
    }
  })

  it('holds, reverses and clamps on each viewport', () => {
    for (const h of [375, 390, 640, 844, 900]) {
      expect(pushed(0, -1200, h)).toBe(0)
      expect(pushed(0, 2000, h)).toBe(1000)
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
