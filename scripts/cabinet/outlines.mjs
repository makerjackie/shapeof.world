import { Euler, Vector3 } from 'three'
import { execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { bays } from '../../src/lib/cabinet.ts'
import { seat, margin, tray, spanOf } from '../../src/components/cabinet/placement.ts'

// Orthographic contact print, one tile per compartment. Draw the same
// triangles as in the close-up, before decimation. Scale is encoded in
// the tile pitch, never inferred from the size of the opening.
const tile = 256,
  width = 4 * tile,
  height = 3 * tile
function project(id, model, pitch, paint) {
  const { tilt, turn, roll, scale } = seat(id, [0, 0, 0, spanOf(id)])
  const pose = tray(id) ? new Euler(0, 0, roll) : new Euler(tilt, turn, roll, 'YXZ')
  for (const [name, batch] of Object.entries(model)) {
    if (['fuzz', 'spark', 'style', 'ash'].includes(name)) continue
    const vertices = batch.vertices.map(([x, y, z]) => {
      const p = new Vector3(x, y, z).applyEuler(pose).multiplyScalar((pitch * scale) / batch.precision)
      return [p.x + tile / 2, tile / 2 - p.y]
    })
    const indices = batch.index
    for (let i = 0; i < indices.length; i += 3) {
      const [x, y] = vertices[indices[i]],
        [b, d] = vertices[indices[i + 1]],
        [e, f] = vertices[indices[i + 2]]
      const den = (b - x) * (f - y) - (d - y) * (e - x)
      if (!den) continue
      const x0 = Math.ceil(Math.min(x, b, e) - 0.5),
        x1 = Math.floor(Math.max(x, b, e) - 0.5)
      const y0 = Math.ceil(Math.min(y, d, f) - 0.5),
        y1 = Math.floor(Math.max(y, d, f) - 0.5)
      for (let v = y0; v <= y1; v++)
        for (let u = x0; u <= x1; u++) {
          const p = u + 0.5 - x,
            q = v + 0.5 - y
          const a = (p * (f - y) - q * (e - x)) / den,
            c = (q * (b - x) - p * (d - y)) / den
          if (a >= -1e-7 && c >= -1e-7 && a + c <= 1.0000001) paint(u, v)
        }
    }
  }
}

// Items not made yet. Dimensions, including the connector and stopper,
// are in millimetres. See the catalogue selections in PLAN.md.
function future(id, x, y) {
  switch (id) {
    case 'eye':
      return Math.hypot(x, y) < 19 || (Math.abs(x) < 2.4 && y > 18 && y < 25.27)
    case 'hospital':
      return Math.abs(x) < (y > 25.4 ? 7.43 : 6.5) && y <= 37.5 && (y > -31 || Math.hypot(x, y + 31) < 6.5)
    case 'ev-battery':
      return (
        Math.abs(x) < 10.775 &&
        Math.abs(y) < 35.075 &&
        (Math.abs(y) < 34.2 || Math.abs(x) < (y > 0 ? 6.32 : 10.27)) &&
        (Math.abs(y - 31.82) > 1.11 || Math.abs(x) < 9.94)
      )
    case 'radio-spectrum': {
      const a = 0.177,
        u = x * Math.cos(a) - y * Math.sin(a),
        v = y * Math.cos(a) + x * Math.sin(a)
      return (
        v > -26.75 &&
        v < 26.75 &&
        Math.abs(u) <
          (v < -20
            ? 3.15
            : v < -10.8
              ? 8.3
              : v < -8.1
                ? 4.94
                : v < -4.65
                  ? 6.64
                  : v < 22
                    ? 4.83
                    : Math.sqrt(Math.max(0, 4.83 ** 2 - (v - 21.92) ** 2)))
      )
    }
  }
}

export function outlines(chest, models) {
  const rgb = Buffer.alloc(width * height * 3)
  bays[chest].forEach((id, i) => {
    const origin = ((i % 4) + Math.floor(i / 4) * width) * tile
    const paint = (u, v) => {
      if (u < 0 || v < 0 || u >= tile || v >= tile) throw Error('Clipped ' + id)
      const k = 3 * (origin + u + v * width)
      rgb[k] = rgb[k + 1] = rgb[k + 2] = 255
    }
    const pitch = tile / (spanOf(id) * margin)
    if (models[id]) project(id, models[id], pitch, paint)
    else
      for (let v = 0; v < tile; v++)
        for (let u = 0; u < tile; u++) {
          if (future(id, (u + 0.5 - tile / 2) / (pitch * 4), (tile / 2 - v - 0.5) / (pitch * 4))) paint(u, v)
        }
  })
  const path = fileURLToPath(new URL('../../src/components/cabinet/art/' + chest + '.webp', import.meta.url))
  const input = Buffer.concat([Buffer.from('P6\n' + width + ' ' + height + '\n255\n'), rgb])
  execFileSync('cwebp', ['-quiet', '-lossless', '-m', '6', '-o', path, '--', '-'], { input })
}
