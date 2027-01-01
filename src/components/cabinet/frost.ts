import * as T from 'three'
import type { News, Order } from '~/components/experiences/worlds/snowflake/grower'
import { specimen } from '~/lib/cabinet'
import { savedIce, saveIce } from '~/lib/cabinet-storage'
import { loadBytes } from './stock'

/** The browser adapter asks the same grower as Snowflake for the final
 * hexagonal wedge. No weather, dates or collection go to a server. */
export type Ice = { thickness: ArrayLike<number>; wide: number }
const density = (amount: number) => Math.max(1, Math.round((255 * amount) / (amount + 1.2)))

// The finished crystal already lives on the grower's triangular lattice.
// Repack that same sector for the short trip without launching a worker.
export function fromCells({ thickness, wide }: Ice) {
  const radius = wide - 2
  const mask = new Uint8Array(((radius + 2) ** 2) >> 2)
  for (let r = 0; r <= radius; r++)
    for (let j = 0; j <= r >> 1; j++) {
      const offset = 2 * (j * wide + r)
      if (thickness[offset + 1] < 1e8) mask[(((r + 1) ** 2) >> 2) + j] = density(thickness[offset])
    }
  return mask
}

export async function frost(sky: string, signal: AbortSignal, ice?: Ice) {
  if (ice) {
    const mask = fromCells(ice)
    saveIce(sky, mask)
    return negative(mask, 384)
  }
  if (import.meta.env.DEV && sky === specimen) {
    const { default: sample } = await import('./art/sample.bin?url')
    return negative(await loadBytes(sample, signal))
  }
  const cached = savedIce(sky)
  if (cached) return negative(cached)
  const { default: Grower } = await import('~/components/experiences/worlds/snowflake/grower?worker&inline')
  signal.throwIfAborted()
  const worker = new Grower()
  return new Promise<T.DataTexture>((resolve, reject) => {
    const cancel = () => {
      worker.terminate()
      reject(signal.reason)
    }
    signal.addEventListener('abort', cancel, { once: true })
    worker.onerror = e => {
      signal.removeEventListener('abort', cancel)
      worker.terminate()
      reject(e)
    }
    worker.onmessage = ({ data }: MessageEvent<News>) => {
      signal.removeEventListener('abort', cancel)
      worker.terminate()
      const { cells, ice } = data.parts[0]
      const mask = new Uint8Array(181 * 181)
      for (let i = 0; i < cells.length; i++) mask[cells[i]] = density(ice[i])
      saveIce(sky, mask)
      resolve(negative(mask))
    }
    worker.postMessage({ kind: 'grow', id: 1, skies: [sky], radius: 360, until: 30, once: true } satisfies Order)
  })
}

// Unfold a twelfth onto the hexagonal lattice. Interpolate occupancy and
// ice separately, so that an almost transparent, thin arm is never lost.
function negative(mask: Uint8Array, n = 1024) {
  const stride = 960,
    grid = new Uint8Array(stride * stride),
    base = (stride + 1) * (stride / 2)
  let tip = 1
  for (let k = 0; k < mask.length; k++) {
    if (!mask[k]) continue
    const ring = Math.floor(Math.sqrt(4 * k + 1)) - 1
    let v = k - (((ring + 1) ** 2) >> 2),
      u = ring - v
    tip = Math.max(tip, Math.sqrt(u * u + u * v + v * v))
    for (let r = 0; r < 6; r++) {
      grid[base + u + v * stride] = grid[base + v + u * stride] = mask[k]
      const x = -v
      v += u
      u = x
    }
  }
  const raw = new Uint8Array(2 * n * n),
    pitch = (2.055 * tip) / n
  for (let j = 0; j < n; j++) {
    const y = ((j + 0.5 - n / 2) * pitch * 2) / Math.sqrt(3)
    const v = Math.floor(y),
      row = base + v * stride
    for (let i = 0; i < n; i++) {
      const x = (i + 0.5 - n / 2) * pitch - 0.5 * y,
        u = Math.floor(x)
      let a = x - u,
        b = y - v,
        origin = row + u
      if (Math.abs(x) > 475) continue
      const dir = a + b > 1 ? -1 : 1
      if (dir < 0) {
        a = 1 - a
        b = 1 - b
        origin += stride + 1
      }
      const A = grid[origin + dir],
        B = grid[origin + dir * stride],
        C = grid[origin]
      const k = 2 * (j * n + i)
      raw[k] = 255 * ((A ? a : 0) + (B ? b : 0) + (C ? 1 - a - b : 0))
      raw[k + 1] = A * a + B * b + C * (1 - a - b)
    }
  }
  const map = new T.DataTexture(raw, n, n, T.RGFormat)
  map.magFilter = T.LinearFilter
  map.minFilter = T.LinearMipmapLinearFilter
  map.generateMipmaps = map.needsUpdate = true
  return map
}

// Pen paths in a ten by sixteen cell. Lifts and a slightly wandering baseline
// keep the date legible without shipping a font.
const marks: Record<string, string> = {
  '0': 'M7 1 C1 -1 -2 18 4 16 C9 15 12 1 6 1 L5 2',
  '1': 'M2 5 L7 1 Q4 11 4 16',
  '2': 'M1 5 C4 -3 13 0 7 7 Q4 11 0 15 Q6 14 10 15',
  '3': 'M2 3 Q12 -2 7 5 L4 8 C14 7 7 21 0 14',
  '4': 'M7 0 L0 11 L10 10 M8 6 L6 16',
  '5': 'M10 1 L3 1 L1 8 C12 2 9 19 0 15',
  '6': 'M10 1 C3 2 -3 17 4 16 C10 16 12 5 2 9',
  '7': 'M0 2 Q3 0 10 1 Q6 6 3 16 M3 8 L8 7',
  '8': 'M5 8 C-2 4 6 -1 8 1 C14 6 -1 9 1 14 C3 19 14 14 5 8',
  '9': 'M8 7 C-2 13 0 0 7 1 Q13 4 3 16',
  '-': 'M2 10 L7 9',
}

export function handwriting(day: string) {
  const c = document.createElement('canvas')
  c.width = 512
  c.height = 128
  const pen = c.getContext('2d')!
  pen.lineCap = pen.lineJoin = 'round'
  for (let i = 0; i < day.length; i++) {
    pen.save()
    pen.translate(19 + 49 * i, 32 + 3.15 * Math.sin(i * 1.725))
    pen.rotate(0.064 * Math.cos(i * 2.1) - 0.037)
    pen.scale(3.7, 3.94 + 0.27 * Math.cos(2 * i))
    pen.lineWidth = 1.18 + 0.15 * Math.sin(i * 2.33)
    pen.stroke(new Path2D(marks[day[i]]))
    pen.restore()
  }
  return new T.CanvasTexture(c)
}
