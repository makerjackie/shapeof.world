import * as T from 'three'
import { bodyPosition, craftPosition, worldPosition, type Ephemeris } from './ephemeris'
import type { Chapter } from './journey'

export type Trail = ReturnType<typeof buildTrail>

/**
 * Historical samples are fixed in one of two frames. A heliocentric path
 * connects encounters. A close pass belongs to the moving planet, so subtract
 * its own position at each sample before converting to float GPU coordinates.
 * Only the final vertex changes during playback, in either direction.
 */
export function buildTrail(data: Ephemeris, chapter: Chapter) {
  const local = !['overview', 'future'].includes(chapter.target)
  const times = local ? Array.from({ length: 401 }, (_, i) => {
    // Half the points around closest approach where the arc turns most.
    const mid = chapter.at ?? (chapter.to + chapter.from) / 2
    const t = i / 200 - 1
    return mid + Math.sign(t) * (t < 0 ? mid - chapter.from : chapter.to - mid) * t * t
  }) : data.craft.rows.map(row => row[0])
  const count = times.length, source = new Float32Array((count + 1) * 3)
  const p = new T.Vector3(), q = new T.Vector3()
  for (let i = 0; i < count; i++) {
    p.set(...worldPosition(craftPosition(data, times[i])))
    if (local) p.sub(q.set(...worldPosition(bodyPosition(data, chapter.target, times[i]))))
    p.toArray(source, i * 3)
  }
  const points = new T.BufferAttribute(source.slice(), 3).setUsage(T.DynamicDrawUsage)
  const geometry = new T.BufferGeometry()
  geometry.setAttribute('position', points)
  const material = new T.LineBasicMaterial({
    color: data.mission === 1 ? '#ffcd75' : '#89d7ff', transparent: true,
    opacity: .94, depthWrite: false, toneMapped: false,
  })
  const line = new T.Line(geometry, material)
  line.frustumCulled = false
  let tip = -1
  const update = (time: number, ship: T.Vector3) => {
    let lo = 0, hi = count
    while (lo < hi) {
      const mid = (lo + hi) >>> 1
      if (times[mid] <= time) lo = mid + 1
      else hi = mid
    }
    if (tip !== lo && tip >= 0) {
      const a = 3 * tip
      points.setXYZ(tip, source[a], source[a + 1], source[a + 2])
      points.addUpdateRange(a, 3)
    }
    tip = lo
    points.setXYZ(lo, ship.x, ship.y, ship.z)
    points.addUpdateRange(lo * 3, 3)
    points.needsUpdate = true
    geometry.setDrawRange(0, lo + 1)
  }
  return { line, update, dispose() { geometry.dispose(); material.dispose() } }
}
