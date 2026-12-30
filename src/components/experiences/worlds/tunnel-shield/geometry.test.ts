import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import type { BufferGeometry } from 'three'
import { describe, expect, it } from 'vitest'
import { bounds, centerAngle, circle } from './drive'
import { unpack } from './load'
import { shield, screwFrom, screwTo } from './model'

function asset(name: string) {
  return unpack(gunzipSync(readFileSync(new URL('./art/' + name + '.bin', import.meta.url))))
}

/** Project all triangles, including cutters, perpendicular to the face.
 * A cell covered by several tools counts as steel only once. */
function openness(hub: BufferGeometry, sector: BufferGeometry, roller: BufferGeometry) {
  const n = 768
  const solid = new Uint8Array(n * n)
  function cover(g: BufferGeometry, angle: number) {
    const p = g.getAttribute('position'),
      f = g.index!.array
    const co = (Math.cos(angle) * n) / shield.diameter,
      si = (Math.sin(angle) * n) / shield.diameter
    const x = (i: number) => n / 2 + co * p.getY(i) - si * p.getZ(i)
    const y = (i: number) => n / 2 + si * p.getY(i) + co * p.getZ(i)
    for (let k = 0; k < f.length; k += 3) {
      const i = f[k],
        j = f[k + 1],
        l = f[k + 2]
      const ax = x(i),
        ay = y(i),
        bx = x(j),
        by = y(j),
        cx = x(l),
        cy = y(l)
      const det = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax)
      if (Math.abs(det) < 1e-6) continue
      const left = Math.max(0, Math.floor(Math.min(ax, bx, cx))),
        right = Math.min(n, Math.ceil(Math.max(ax, bx, cx)))
      const top = Math.max(0, Math.floor(Math.min(ay, by, cy))),
        bottom = Math.min(n, Math.ceil(Math.max(ay, by, cy)))
      for (let row = top; row < bottom; row++)
        for (let col = left; col < right; col++) {
          const dx = col + 0.5 - ax,
            dy = row + 0.5 - ay
          const u = (dx * (cy - ay) - dy * (cx - ax)) / det,
            v = (dy * (bx - ax) - dx * (by - ay)) / det
          if (u >= 0 && v >= 0 && u + v <= 1) solid[row * n + col] = 1
        }
    }
  }
  cover(hub, 0)
  const cutters = [0, 1, 2].map((index) => roller.clone().translate(0.156, 1.196 + index * 0.621, 0.024))
  for (let i = 0; i < 6; i++) {
    cover(sector, (i * Math.PI) / 3)
    for (const tool of cutters) cover(tool, (i * Math.PI) / 3)
  }
  let cells = 0,
    holes = 0
  for (let i = 0; i < solid.length; i++) {
    const dx = (i % n) + 0.5 - n / 2,
      dy = Math.floor(i / n) + 0.5 - n / 2
    if (dx * dx + dy * dy < (n * n) / 4) {
      cells++
      holes += 1 - solid[i]
    }
  }
  return holes / cells
}

function diameter(geometry: BufferGeometry) {
  const p = geometry.getAttribute('position')
  let r = 0
  for (let i = 0; i < p.count; i++) r = Math.max(r, Math.hypot(p.getY(i), p.getZ(i)))
  return r * 2
}

describe('tunnel-shield meshes after quantization and meshopt decoding', () => {
  it('has a 6.48 m face with approximately 38 percent open area', async () => {
    const [hub, spoke, roller] = await Promise.all([asset('hub'), asset('spoke'), asset('roller')])
    expect(diameter(spoke)).toBeCloseTo(shield.diameter, 2)
    expect(openness(hub, spoke, roller)).toBeCloseTo(0.38, 2)
  })
  it('keeps the moulded edges of all six decoded blocks paired with a narrow gasket seam', async () => {
    const blocks = await Promise.all(['key', 'right', 'standard', 'standard', 'standard', 'left'].map(asset))
    for (const x of [-0.597, 0.597]) {
      const arcs = blocks.map((g, i) => {
        const p = g.getAttribute('position')
        const angles: number[] = [],
          seal: number[] = []
        for (let k = 0; k < p.count; k++) {
          if (Math.abs(p.getX(k) - x) > 0.0001 || Math.hypot(p.getY(k), p.getZ(k)) > 3.09) continue
          const angle = centerAngle(i) + Math.atan2(p.getZ(k), p.getY(k))
          seal.push(angle)
          if (g.getAttribute('kind').getX(k) === 3) angles.push(angle)
        }
        const start = Math.min(...angles),
          end = Math.max(...angles)
        expect(start).toBeCloseTo(bounds(i, x).start + 0.00135, 4)
        expect(end).toBeCloseTo(bounds(i, x).end - 0.00135, 4)
        return { start, end, gasketStart: Math.min(...seal), gasketEnd: Math.max(...seal) }
      })
      for (let i = 0; i < 6; i++) {
        const seam = arcs[(i + 1) % 6].start + (i === 5 ? circle : 0) - arcs[i].end
        expect(seam).toBeCloseTo(0.0027, 4)
        const gasket = arcs[(i + 1) % 6].gasketStart + (i === 5 ? circle : 0) - arcs[i].gasketEnd
        expect(gasket).toBeCloseTo(0.0027 - 0.00081 * 2, 4)
      }
    }
  })
  it('fits the flight length to the inclined path and the liner under the tail seals', async () => {
    const flight = await asset('flight')
    flight.computeBoundingBox()
    expect(diameter(flight)).toBeCloseTo(shield.screwDiameter, 2)
    const incline = Math.hypot(...screwFrom.map((x, i) => screwTo[i] - x))
    // 64 mm blade thickness, centred on each end of the path.
    expect(flight.boundingBox!.max.x - flight.boundingBox!.min.x).toBeCloseTo(incline + 0.064, 2)
    for (const name of ['lining', 'offsetLining']) {
      const lining = await asset(name)
      expect(diameter(lining)).toBeCloseTo(shield.liningOD, 2)
    }
  })
})
