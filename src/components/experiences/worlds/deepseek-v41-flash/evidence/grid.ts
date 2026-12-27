import type { ImageGrid } from '../contract'
import { vision } from './manifest'

const patch = vision.patch_size
const stride = vision.downsample_ratio
const capacity = vision.max_image_tokens

/** Equivalent to llm_grid and num_image_tokens. A partial 3×3 group is zero-padded by Aligner. */
function layout(width: number, height: number): ImageGrid {
  const h = Math.ceil(Math.floor(height / patch) / stride)
  const w = Math.ceil(Math.floor(width / patch) / stride)
  return { width, height, h, w, count: h * (w + 1) + 2 }
}

/**
 * Reproduces the integer operations of inference/image_processor.py at the pinned revision.
 * The max_wh_ratio option is null. The initial ceil and the budget fallback floor differ.
 * Width includes no separator: the extra position belongs to the language sequence only.
 */
export function planGrid(width: number, height: number): ImageGrid {
  if (!Number.isSafeInteger(width) || !Number.isSafeInteger(height) ||
    width <= 0 || height <= 0 || !Number.isSafeInteger(width * height)) {
    throw new RangeError('Expected positive integer pixel dimensions')
  }

  if (width * height < vision.min_pixels) {
    const factor = Math.sqrt(vision.min_pixels / (width * height))
    width = Math.trunc(width * factor)
    height = Math.trunc(height * factor)
  }
  const initial = layout(Math.ceil(width / patch) * patch, Math.ceil(height / patch) * patch)
  if (initial.count <= capacity) return initial

  // Solve h × (w + 1) + 2 ≤ capacity for w with h/w fixed.
  const aspect = height / width
  const columns = Math.sqrt((capacity - 2) / aspect + 0.25) - 0.5
  const rows = columns * aspect
  const cell = patch * stride
  if (columns < 1) return layout(cell, Math.floor((capacity - 2) / 2) * cell)
  if (rows < 1) return layout((capacity - 3) * cell, cell)
  const factor = Math.min(Math.floor(columns) * cell / width, Math.floor(rows) * cell / height)
  return layout(Math.floor(width * factor / patch) * patch, Math.floor(height * factor / patch) * patch)
}

/** Every image slot has the same token ID. Types decide which embeddings replace those positions. */
export const slot = { text: -1, start: 0, feature: 1, newline: 2, end: 3 } as const
type ImageType = Exclude<(typeof slot)[keyof typeof slot], -1>

export function imageTypes(grid: ImageGrid): readonly ImageType[] {
  const { h, w, count } = grid
  if (!Number.isInteger(h) || !Number.isInteger(w) || h <= 0 || w <= 0 ||
    count !== h * (w + 1) + 2 || count > capacity) throw new RangeError('Inconsistent image grid')
  const types = new Array<ImageType>(count).fill(slot.feature)
  types[0] = slot.start
  for (let row = 1; row <= h; row++) types[row * (w + 1)] = slot.newline
  types[count - 1] = slot.end
  return types
}

/** Row-major grid coordinates → position within the image span, including its opening slot. */
export function imagePosition(grid: ImageGrid, row: number, column: number): number {
  if (!Number.isInteger(row) || !Number.isInteger(column) ||
    row < 0 || row >= grid.h || column < 0 || column >= grid.w) throw new RangeError('Outside image grid')
  return 1 + row * (grid.w + 1) + column
}
