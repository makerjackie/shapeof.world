import * as T from 'three'
import { describe, expect, it } from 'vitest'
import { decodeShareState, readNumber, readOption } from '~/lib/share-state'
import { archAt, archGeometry, archStations, exposeArch } from './arch'
import { locate, makeCircuit, placeAt, restoreTrip } from './circuit'
import type { Heart } from './load'
import { poseAt, REST, timesAt, type Route } from './model'

// A recognisable bend with different displacements at its two ends. No
// network fetch or checked-out binary asset is needed for these tests.
function path(points: T.Vector3Tuple[], length: number, outlet: number, distances = [0, length]): Route {
  const n = points.length
  return {
    p: Float32Array.from(points.flat()),
    s: Float32Array.from(points.flatMap((_, i) => [9 - 7 * i / n, -1, 8 - 4 * i / n])),
    k: Float32Array.from(points.flatMap((_, i) => [0, i / n, 0])),
    r: new Float32Array(n).fill(9),
    at: Float32Array.from(distances),
    length, inlet: length * .26, outlet,
  }
}
const c = makeCircuit({ routes: {
  left_b: path([[0, 17, -23], [22, -17, -4], [7, 1, -8], [-5, 14, -6], [-16, 43, 0],
    [-13, 66, -8], [-4, 74, -27], [1, 70, -44], [3.8, 58.1, -60.3]], 323.45, 200.04, [0, 122, 187, 204, 235, 262, 285, 303, 323.45]),
  right_lower: path([[-36, -61, -10], [-65, 25, -41]], 295.95, 163.8),
} } as unknown as Heart)

describe('the aorta in the travelling section', () => {
  it('keeps the red cell at the centre of every moving ring, including the first descending segment', () => {
    const stations = archStations(c)
    expect(stations[0].p.y).toBeLessThan(stations[1].p.y)
    expect(stations.at(-1)!.p.y).toBeLessThan(0)
    const time = timesAt(REST)
    const point = new T.Vector3()
    for (let ms = 0; ms < time.beat; ms += 37) {
      const pose = poseAt(ms, time)
      for (const { p, s, k, d } of stations) {
        const center = p.clone().addScaledVector(s, pose.squeeze).addScaledVector(k, pose.kick)
        locate(c, c.starts.aorta + d, pose, point)
        expect(point.distanceTo(center)).toBeLessThan(.001)
      }
    }
  })

  it('only turns on the left outflow path and stays turned until the cell is below the arch', () => {
    const { la, lv, aorta, body } = c.starts
    for (const at of [0, la, lv, body + 240]) {
      expect(archAt(c, at)).toBe(0)
      expect(exposeArch(c, at)).toBe(0)
    }
    // Stay on the side of the heart until the cell clears the apex.
    expect(archAt(c, body + 140)).toBe(1)
    for (let at = aorta; at < body + 90; at++) {
      expect(exposeArch(c, at)).toBe(1)
      expect(archAt(c, at)).toBeGreaterThan(.5)
      expect(Math.abs(archAt(c, at) - archAt(c, at - 1))).toBeLessThan(.02)
    }
    for (let at = body + 140; at < body + 240; ++at) {
      expect(archAt(c, at + 1)).toBeLessThanOrEqual(archAt(c, at))
      expect(archAt(c, at) - archAt(c, at + 1)).toBeLessThan(.02)
    }
  })

  it('has two surfaces, a section, and a lumen with finite coordinates', () => {
    const mesh = archGeometry(c)
    const { position, aWall } = mesh.attributes
    for (const attr of Object.values(mesh.attributes)) {
      expect(attr.array.every(Number.isFinite)).toBe(true)
      expect(attr.count).toBe(position.count)
    }
    expect(mesh.index!.array.every(i => i < position.count)).toBe(true)
    expect(new Set(Array.from({ length: aWall.count }, (_, i) => aWall.getY(i)))).toEqual(new Set([0, 1, 2, 3]))
    mesh.dispose()
  })

  it.each([[.56, 'lv'], [.645, 'aorta'], [.67, 'aorta'], [.72, 'body']] as const)(
    'restores old mode:follow,trip:%s shares without drifting on each copy', (fraction, place) => {
      const incoming = decodeShareState(`mode:follow,trip:${fraction},ms:295,still:1`)
      expect(readOption(incoming, 'mode', ['beat', 'follow'], 'beat')).toBe('follow')
      const at = restoreTrip(c, readNumber(incoming, 'trip', 0, { min: 0, max: 1 }))
      expect(placeAt(c, at)).toBe(place)
      expect(Math.round(1e4 * at / c.length) / 1e4).toBe(fraction)
    },
  )
})
