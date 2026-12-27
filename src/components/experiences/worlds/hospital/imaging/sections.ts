import type { BufferGeometry } from 'three'
import { buildAnatomy, type AddPart } from './anatomy'
import { heightAt, LAYER_STEP, SLICE_COUNT, sliceIndex } from './layers'

type Section = { grey: number; edges: Float32Array }
let slices: Section[][] | undefined
let pending: WeakRef<Parameters<AddPart>[]> | undefined

/**
 * Intersect each triangle only with levels that actually cross its y interval.
 * A half-open edge convention gives one crossing where adjacent faces share a vertex.
 * Coordinates stay in model space until the last pass at the selected resolution.
 */
function cut(geometry: BufferGeometry, grey: number, levels: Section[][]) {
  const positions = geometry.getAttribute('position').array, index = geometry.index?.array
  if (!index) return
  const segments: number[][] = []
  const start = heightAt(0)
  for (let i = 0; i < index.length; i += 3) {
    let a = 3 * index[i], b = 3 * index[i + 1], c = 3 * index[i + 2]
    if (positions[a + 1] > positions[b + 1]) [a, b] = [b, a]
    if (positions[b + 1] > positions[c + 1]) [b, c] = [c, b]
    if (positions[a + 1] > positions[b + 1]) [a, b] = [b, a]
    const y0 = positions[a + 1], y1 = positions[b + 1], y2 = positions[c + 1]
    const first = Math.max(0, Math.ceil((y0 - start) / LAYER_STEP))
    const stop = Math.min(SLICE_COUNT, Math.ceil((y2 - start) / LAYER_STEP))
    for (let level = first; level < stop; level++) {
      const y = heightAt(level)
      const p = y < y1 ? a : b, q = y < y1 ? b : c
      const u = (y - y0) / (y2 - y0)
      const v = (y - positions[p + 1]) / (positions[q + 1] - positions[p + 1])
      const line = segments[level] ??= []
      line.push(
        positions[a] + u * (positions[c] - positions[a]),
        positions[a + 2] + u * (positions[c + 2] - positions[a + 2]),
        positions[p] + v * (positions[q] - positions[p]),
        positions[p + 2] + v * (positions[q + 2] - positions[p + 2]),
      )
    }
  }
  segments.forEach((line, i) => levels[i].push({ grey, edges: new Float32Array(line) }))
}

/**
 * Projection and volume panels are requested together, in either order. If the
 * 2-D view gets here first the volume can adopt its triangles before collection.
 */
export function compilePhantom(collect?: AddPart) {
  const ready = pending?.deref()
  if (ready && collect) {
    pending = undefined
    for (const part of ready) collect(...part)
    return
  }
  const parts: Parameters<AddPart>[] = []
  const levels = slices ? undefined : Array.from({ length: SLICE_COUNT }, () => [] as Section[])
  buildAnatomy((shape, tissue, tint, grey) => {
    if (levels && grey !== undefined) cut(shape, grey, levels)
    if (tissue === 'section') return
    if (collect) collect(shape, tissue, tint)
    else parts.push([shape, tissue, tint])
  })
  if (levels) slices = levels
  if (!collect) pending = new WeakRef(parts)
}

export function releaseSections() {
  pending = undefined
  slices = undefined
}

/** Even-odd scanline rasterisation. Anterior is up, patient left is screen right. */
export function rasterLayer(level: number, width: number, height: number) {
  if (!slices) compilePhantom()
  const plane = new Uint8Array(width * height)
  const rows: number[][] = Array.from({ length: height }, () => [])
  const scale = width / 3.2
  for (const { grey, edges } of slices![level]) {
    let top = height, bottom = 0
    for (let i = 0; i < edges.length; i += 4) {
      const y0 = (height - 1) / 2 - edges[i + 1] * scale, y1 = (height - 1) / 2 - edges[i + 3] * scale
      const first = Math.max(0, Math.ceil(Math.min(y0, y1))), last = Math.min(height, Math.ceil(Math.max(y0, y1)))
      if (first >= last) continue
      const x0 = width / 2 + edges[i] * scale, slope = (edges[i + 2] - edges[i]) * scale / (y1 - y0)
      top = Math.min(top, first)
      bottom = Math.max(bottom, last)
      for (let row = first; row < last; row++) rows[row].push(Math.round(x0 + (row - y0) * slope))
    }
    for (let row = top; row < bottom; row++) {
      const xs = rows[row]
      if (xs.length === 2 && xs[0] > xs[1]) [xs[0], xs[1]] = [xs[1], xs[0]]
      else if (xs.length > 2) xs.sort((a, b) => a - b)
      for (let x = 0; x + 1 < xs.length; x += 2) {
        plane.fill(grey, row * width + Math.max(0, xs[x]), row * width + Math.min(width, xs[x + 1]))
      }
      xs.length = 0
    }
  }
  return plane
}

/**
 * Display pass only. Simulated grain, soft-tissue mottling and cortical margins give
 * the selected section some depth. These intensities are not calibrated CT numbers.
 */
export function displayLayer(level: number, width: number, height: number, dest = new Uint8Array(width * height)) {
  const grey = rasterLayer(level, width, height)
  let seed = 51 + level * 101
  function noise() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return ((seed & 255) + ((seed >> 8) & 255) - 255) / 255
  }
  const pitch = Math.max(2, Math.round(width / 53))
  const nx = Math.ceil(width / pitch) + 1
  const texture = Float32Array.from({ length: nx * (Math.ceil(height / pitch) + 1) }, noise)
  const margin = Math.max(1, Math.round(width / 260))
  for (let y = 0; y < height; y++) {
    const row = Math.floor(y / pitch), v = y / pitch - row
    for (let x = 0; x < width; x++) {
      const i = y * width + x, tone = grey[i]
      if (!tone) {
        dest[i] = 0
        continue
      }
      const col = Math.floor(x / pitch), u = x / pitch - col
      const j = row * nx + col
      const a = texture[j] * (1 - u) + texture[j + 1] * u
      const b = texture[j + nx] * (1 - u) + texture[j + nx + 1] * u
      const tissue = a * (1 - v) + b * v
      const blur = ((grey[i - width] ?? 0) + (grey[i + width] ?? 0) + grey[i - 1] + grey[i + 1]) * .25
      const grain = noise() * 18
      if (tone > 210) {
        const density = ((grey[i - margin * width] ?? 0) + (grey[i + margin * width] ?? 0)
          + grey[i + margin] + grey[i - margin]) * .25
        const edge = Math.max(0, Math.min(1, (tone - density) / 28))
        dest[i] = Math.min(255, 197 + edge * 46 + tissue * 21 + grain)
      } else {
        const mix = tone > 80 ? 17 : 8
        dest[i] = Math.max(4, tone * .674 + blur * .326 + tissue * mix + grain)
      }
    }
  }
  return dest
}

function paint(canvas: HTMLCanvasElement, layer: number, decorated: boolean) {
  const { width, height } = canvas
  const ctx = canvas.getContext('2d')
  if (!ctx || !width || !height) return
  const level = sliceIndex(layer)
  const grey = (decorated ? displayLayer : rasterLayer)(level, width, height)
  const pixels = ctx.createImageData(width, height)
  for (let i = 0; i < grey.length; i++) {
    const j = i * 4
    pixels.data[j] = pixels.data[j + 1] = pixels.data[j + 2] = grey[i]
    pixels.data[j + 3] = 255
  }
  ctx.putImageData(pixels, 0, 0)
  if (!decorated) return
  ctx.save()
  ctx.textAlign = 'center'
  ctx.font = '600 ' + Math.round(Math.min(width, height) * .062) + 'px ui-monospace, monospace'
  ctx.textBaseline = 'middle'
  ctx.fillStyle = '#b5ddd9'
  ctx.fillText('R', width * .073, height * .11)
  ctx.fillText('L', width * .927, height * .11)
  ctx.restore()
}

export const drawSlice = (canvas: HTMLCanvasElement, layer: number) => paint(canvas, layer, true)
export const drawDensity = (canvas: HTMLCanvasElement, layer: number) => paint(canvas, layer, false)
