import { describe, expect, it } from 'vitest'
import * as T from 'three'
import { endOfLeg, LEGS, legAt, locate, makeCircuit, oxygenAt, placeAt, PLACES, wrap } from './circuit'
import type { Heart } from './load'
import { poseAt, REST, timesAt, type Route } from './model'
import { capillaries } from './vessels'

/** Endpoints of the model routes. The middle of each route is deliberately
 * simple so this test also runs in a checkout without the binary assets. */
function route(points: number[], squeeze: number[], kick: number[]): Route {
  return {
    p: Float32Array.from(points), s: Float32Array.from(squeeze), k: Float32Array.from(kick),
    r: Float32Array.from([7, 7]), at: Float32Array.from([0, 160]),
    length: 160, inlet: 54, outlet: 112,
  }
}
const heart = {
  routes: {
    right_lower: route([-36.2, -61.5, -9.9, -65.1, 24.7, -40.8], [3.9, -2, 9.9, 1.6, -.5, 3.1], [0, 0, 0, 0, 0, 0]),
    left_b: route([-55.8, 26.8, -21.5, 3.8, 58.1, -60.3], [5.2, -.6, 8.7, 2, -1.1, 3.1], [1.2, -1.9, 1.1, 0, 0, 0]),
  },
} as unknown as Heart
const c = makeCircuit(heart)

describe('following one red cell', () => {
  it('keeps the cell on its route through every junction as the chambers contract', () => {
    const t = timesAt(REST)
    let largest = 0
    for (let ms = 0; ms < t.beat; ms += 13) {
      const pose = poseAt(ms, t)
      for (const place of PLACES) {
        const at = c.starts[place]
        const before = locate(c, wrap(c, at - .001), pose, new T.Vector3())
        const after = locate(c, at + .001, pose, new T.Vector3())
        largest = Math.max(largest, before.distanceTo(after))
      }
    }
    expect(largest).toBeLessThan(.01)
  })

  it('stops each guided section in its own chapter with the right oxygen state', () => {
    for (const leg of LEGS) {
      const at = endOfLeg(c, leg)
      expect(legAt(placeAt(c, at))).toBe(leg)
      expect(oxygenAt(c, at)).toBe(leg === 'lungs' || leg === 'la' ? 1 : 0)
    }
    expect(oxygenAt(c, c.starts.la)).toBe(1)
    expect(oxygenAt(c, c.starts.ra)).toBe(0)
  })

  it('makes finite, indexed branches with a moving root at each end', () => {
    for (const bed of ['lungs', 'body'] as const) {
      const mesh = capillaries(c[bed], bed, c.roots[bed])
      const { position, normal, at } = mesh.attributes
      expect(position.array.every(Number.isFinite)).toBe(true)
      expect(normal.array.every(Number.isFinite)).toBe(true)
      expect(at.array.every(Number.isFinite)).toBe(true)
      expect(at.count).toBe(position.count)
      expect(at.getZ(0)).toBe(1)
      expect(at.getW(0)).toBe(0)
      expect(at.array.some((v, i) => i % 4 === 3 && v === 1)).toBe(true)
      expect(mesh.index!.array.every(i => i < position.count)).toBe(true)
      mesh.dispose()
    }
  })
})
