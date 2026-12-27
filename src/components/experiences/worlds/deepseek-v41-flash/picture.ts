import { artHeight, artWidth, paintStillLife } from './artwork'
import type { ImageGrid } from './contract'
import { luminanceIndex, patchSampler, type AreaMean } from './sampleLight'
import { imagePosition, imageTypes, planGrid } from './evidence'
import { IMAGE_END, IMAGE_ROW, IMAGE_START } from './mini/spec'

export interface Picture {
  width: number
  height: number
  source: HTMLCanvasElement
  mean?: AreaMean
}
export interface Vision {
  grid: ImageGrid
  picture: HTMLCanvasElement
  original: readonly [number, number]
  cropped: readonly [number, number]
  features: readonly number[]
  types: readonly number[]
}

function surface(w: number, h: number) {
  const canvas = document.createElement('canvas')
  const scale = Math.min(1, 2048 / Math.max(w, h))
  canvas.width = Math.max(1, Math.round(w * scale))
  canvas.height = Math.max(1, Math.round(h * scale))
  // These surfaces are source textures. CPU backing avoids a GPU round-trip when
  // reading the tiny feature grid or redrawing through the software renderer.
  const c = canvas.getContext('2d', { alpha: false, willReadFrequently: true })
  if (!c) throw new Error('2D canvas unavailable')
  return c
}

/** Original still life. Display and measurement share one opaque RGB raster. */
export function stillLife(): Picture {
  const width = artWidth, height = artHeight
  const c = surface(width, height)
  const image = c.createImageData(width, height)
  paintStillLife(image.data)
  c.putImageData(image, 0, 0)
  return { source: c.canvas, width, height, mean: luminanceIndex(image.data, width, height) }
}

/** A component-local cache for the original drawing only. A private file
 * never enters this object. Replaying a render cannot rasterize it twice. */
export function sampleCache(draw: () => Picture = stillLife) {
  let value: Picture | undefined
  return {
    read() { return value ??= draw() },
    clear() { value = undefined },
  }
}

/** Decode locally. Never create a data URL, persist a File, or send metadata to the page shell. */
export async function localPicture(file: File): Promise<Picture> {
  if (!file.type.startsWith('image/') || /svg/i.test(file.type)) throw new Error('Unsupported raster')
  const copy = (image: CanvasImageSource, width: number, height: number): Picture => {
    if (width <= 0 || height <= 0) throw new Error('No pixels')
    const c = surface(width, height)
    c.fillStyle = '#7f7f7f'
    c.fillRect(0, 0, c.canvas.width, c.canvas.height)
    c.drawImage(image, 0, 0, c.canvas.width, c.canvas.height)
    return { width, height, source: c.canvas }
  }
  if (typeof createImageBitmap === 'function') {
    const bitmap = await createImageBitmap(file)
    try { return copy(bitmap, bitmap.width, bitmap.height) } finally { bitmap.close() }
  }
  const url = URL.createObjectURL(file)
  try {
    const image = new Image()
    image.src = url
    await image.decode()
    return copy(image, image.naturalWidth, image.naturalHeight)
  } finally {
    URL.revokeObjectURL(url)
  }
}

/** One luma per patch, then the mean of a zero-padded 3 × 3 group.
 * This teaching projection is independent of ViT weights. */
function groupFeatures(grid: ImageGrid, types: readonly number[], luma: (row: number, col: number) => number) {
  const columns = grid.width / 14, rows = grid.height / 14
  if (types.length !== grid.count) throw new RangeError('grid mismatch')
  const light = new Float64Array(grid.w * grid.h)
  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < columns; col++) {
      const y = luma(row, col)
      light[Math.floor(row / 3) * grid.w + Math.floor(col / 3)] += (y / 127.5 - 1) / 9
    }
  }
  let cell = 0
  return Array.from(types, t => t === 0 ? IMAGE_START : t === 2 ? IMAGE_ROW : t === 3 ? IMAGE_END
    : Math.min(1, Math.max(-1, light[cell++])))
}

export function featuresFromPixels(grid: ImageGrid, rgba: Uint8ClampedArray, types: readonly number[]) {
  const columns = grid.width / 14, rows = grid.height / 14
  if (rgba.length !== rows * columns * 4) throw new RangeError('grid mismatch')
  return groupFeatures(grid, types, (row, col) => {
    const offset = 4 * (row * columns + col)
    return 0.2126 * rgba[offset] + 0.7152 * rgba[offset + 1] + 0.0722 * rgba[offset + 2]
  })
}

/** Local files only. Let the browser downsample to a small transient buffer. */
function localFeatures(grid: ImageGrid, types: readonly number[], canvas: HTMLCanvasElement) {
  const patches = document.createElement('canvas')
  patches.width = grid.width / 14
  patches.height = grid.height / 14
  const small = patches.getContext('2d', { willReadFrequently: true })!
  small.imageSmoothingQuality = 'high'
  small.drawImage(canvas, 0, 0, patches.width, patches.height)
  const rgba = small.getImageData(0, 0, patches.width, patches.height).data
  return featuresFromPixels(grid, rgba, types)
}

export function makeVision(pic: Picture, percent: number): Vision {
  const { width, height, source } = pic
  const kept = Math.max(1, Math.round(width * percent / 100))
  const grid = planGrid(kept, height)
  const types = imageTypes(grid)
  const c = surface(grid.width, grid.height)
  const { width: w, height: h } = c.canvas
  const scale = Math.min(w / kept, h / height)
  const drawnW = Math.max(1, Math.round(scale * kept)), drawnH = Math.max(1, Math.round(scale * height))
  c.fillStyle = '#7f7f7f'
  c.fillRect(0, 0, w, h)
  const trim = source.width * kept / width
  const left = Math.round((w - drawnW) / 2), top = Math.round((h - drawnH) / 2)
  c.drawImage(source, (source.width - trim) / 2, 0, trim, source.height, left, top, drawnW, drawnH)
  const features = pic.mean
    ? groupFeatures(grid, types, patchSampler(pic.mean, width, height, kept, left, top, drawnW, drawnH))
    : localFeatures(grid, types, c.canvas)
  return { grid, picture: c.canvas, original: [width, height], cropped: [kept, height], types, features }
}

/** Grid index → expanded image slot. Start and each completed row cost one extra slot. */
export function slotOf(grid: ImageGrid, patch: number) {
  const index = patch < 0 ? Math.floor(grid.h * .37) * grid.w + Math.floor(grid.w * .35) : Math.min(patch, grid.w * grid.h - 1)
  const row = Math.floor(index / grid.w), col = index % grid.w
  return { index, row, col, slot: imagePosition(grid, row, col) }
}
