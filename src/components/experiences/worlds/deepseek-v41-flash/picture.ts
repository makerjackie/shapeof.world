import type { ImageGrid } from './contract'
import { imagePosition, imageTypes, planGrid } from './evidence'
import { IMAGE_END, IMAGE_ROW, IMAGE_START } from './mini/spec'

export interface Picture {
  width: number
  height: number
  source: HTMLCanvasElement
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

/** Original still life. Only the cropped canvas and transient scalar features leave this module. */
export function stillLife(): Picture {
  const width = 840, height = 588
  const c = surface(width, height)
  const fill = (d: string, colour: string | CanvasGradient) => {
    c.fillStyle = colour
    c.fill(new Path2D(d))
  }
  const ellipse = (x: number, y: number, a: number, b: number, colour: string | CanvasGradient) => {
    c.fillStyle = colour
    c.beginPath()
    c.ellipse(x, y, a, b, 0, 0, Math.PI * 2)
    c.fill()
  }
  const backdrop = c.createLinearGradient(0, 0, width, height)
  backdrop.addColorStop(0, '#ffe3aa')
  backdrop.addColorStop(0.42, '#eeab64')
  backdrop.addColorStop(1, '#9f5047')
  c.fillStyle = backdrop
  c.fillRect(0, 0, width, height)
  ellipse(710, 122, 283, 283, '#f9c982')
  fill('M0 345L840 305V588H0Z', '#186473')
  fill('M0 398L550 354L840 588H0Z', '#3e9491')
  for (let x = -460; x < 840; x += 68) {
    fill('M' + x + ' 399l18 -1 250 190h-20Z', '#87c4a96e')
  }
  ellipse(472, 489, 293, 54, '#16424bb0')
  ellipse(410, 483, 185, 32, '#181e33a6')
  const red = c.createRadialGradient(293, 197, 20, 380, 238, 293)
  red.addColorStop(0, '#ffac54')
  red.addColorStop(0.34, '#ff5d35')
  red.addColorStop(0.67, '#d02131')
  red.addColorStop(1, '#641833')
  fill('M408 155C294 95 177 173 199 313C215 420 283 531 370 487Q404 473 436 487C542 529 635 345 603 230C581 150 497 113 408 155Z', red)
  fill('M220 320C247 427 320 474 415 444C521 412 578 321 592 243C611 323 551 503 458 482Q394 453 363 481C297 500 244 412 220 320', '#97132d70')
  fill('M330 200C271 205 243 256 248 313Q261 345 278 292Q283 239 340 219Q359 204 330 200', '#fff3c2bf')
  ellipse(302, 264, 8, 12, '#fff6e4')
  fill('M356 172Q402 204 464 168Q391 182 356 172Z', '#8c2428')
  fill('M411 183Q413 114 355 57L383 46Q428 102 423 182Z', '#633025')
  fill('M413 127Q464 11 594 61Q535 157 413 127Z', '#0d5946')
  fill('M416 127Q504 74 594 61Q537 139 416 127Z', '#499041')
  fill('M411 130Q499 67 579 65Q481 85 411 137Z', '#c4ce64')
  return { source: c.canvas, width, height }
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

/** One luminance per patch, then the mean of a zero-padded 3 × 3 group.
 * This teaching projection uses browser resampling. It is independent of ViT weights. */
export function featuresFromPixels(grid: ImageGrid, rgba: Uint8ClampedArray, types: readonly number[]) {
  const columns = grid.width / 14, rows = grid.height / 14
  if (rgba.length !== rows * columns * 4 || types.length !== grid.count) throw new RangeError('grid mismatch')
  const light = new Float64Array(grid.w * grid.h)
  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < columns; col++) {
      const offset = 4 * (row * columns + col)
      const y = 0.2126 * rgba[offset] + 0.7152 * rgba[offset + 1] + 0.0722 * rgba[offset + 2]
      light[Math.floor(row / 3) * grid.w + Math.floor(col / 3)] += (y / 127.5 - 1) / 9
    }
  }
  let cell = 0
  return Array.from(types, t => t === 0 ? IMAGE_START : t === 2 ? IMAGE_ROW : t === 3 ? IMAGE_END
    : Math.min(1, Math.max(-1, light[cell++])))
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
  c.drawImage(source, (source.width - trim) / 2, 0, trim, source.height,
    Math.round((w - drawnW) / 2), Math.round((h - drawnH) / 2), drawnW, drawnH)
  const patches = document.createElement('canvas')
  patches.width = grid.width / 14
  patches.height = grid.height / 14
  const small = patches.getContext('2d', { willReadFrequently: true })!
  small.imageSmoothingQuality = 'high'
  small.drawImage(c.canvas, 0, 0, patches.width, patches.height)
  const rgba = small.getImageData(0, 0, patches.width, patches.height).data
  const features = featuresFromPixels(grid, rgba, types)
  return { grid, picture: c.canvas, original: [width, height], cropped: [kept, height], types, features }
}

/** Grid index → expanded image slot. Start and each completed row cost one extra slot. */
export function slotOf(grid: ImageGrid, patch: number) {
  const index = patch < 0 ? Math.floor(grid.h * .37) * grid.w + Math.floor(grid.w * .35) : Math.min(patch, grid.w * grid.h - 1)
  const row = Math.floor(index / grid.w), col = index % grid.w
  return { index, row, col, slot: imagePosition(grid, row, col) }
}
