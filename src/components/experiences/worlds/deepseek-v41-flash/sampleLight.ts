/** Mean R′G′B′ luma on an axis-aligned rectangle in source-pixel coordinates. */
export type AreaMean = (x0: number, y0: number, x1: number, y1: number) => number

/**
 * Only the 840 × 588 opaque public illustration uses this table. Summing
 * integer channel weights stays below 2^53 even for a solid white canvas.
 * Memory is bounded independently of the dimensions of any private file.
 */
export function luminanceIndex(rgba: Uint8ClampedArray, width: number, height: number): AreaMean {
  if (rgba.length !== width * height * 4 || width < 1 || height < 1) throw new RangeError('raster size')
  const stride = width + 1
  const sums = new Float64Array(stride * (height + 1))
  for (let y = 1, i = 0; y <= height; y++) {
    let line = 0
    for (let x = 1; x <= width; x++, i += 4) {
      line += 2126 * rgba[i] + 7152 * rgba[i + 1] + 722 * rgba[i + 2]
      sums[y * stride + x] = sums[(y - 1) * stride + x] + line
    }
  }
  // The integral of piecewise constant pixels is bilinear inside each pixel.
  const integral = (x: number, y: number) => {
    x = Math.max(0, Math.min(x, width))
    y = Math.max(0, Math.min(y, height))
    const col = Math.min(width - 1, Math.floor(x))
    const row = Math.min(height - 1, Math.floor(y))
    const u = x - col, v = y - row, i = row * stride + col
    const a = sums[i] * (1 - u) + sums[i + 1] * u
    const b = sums[i + stride] * (1 - u) + sums[i + stride + 1] * u
    return a * (1 - v) + b * v
  }
  return (x0, y0, x1, y1) => {
    const total = integral(x1, y1) - integral(x0, y1) - integral(x1, y0) + integral(x0, y0)
    return total / (10000 * (x1 - x0) * (y1 - y0))
  }
}

/**
 * Clip each patch to the destination rectangle before mapping back through
 * the centre crop. Grey letterboxing is distinct from the zero padding that
 * an incomplete 3 × 3 group receives later.
 */
export function patchSampler(mean: AreaMean, width: number, height: number, kept: number,
  left: number, top: number, drawnW: number, drawnH: number) {
  const sx = (x: number) => (width - kept) / 2 + (x - left) * kept / drawnW
  const sy = (y: number) => (y - top) * height / drawnH
  return (row: number, col: number) => {
    const x0 = Math.max(left, col * 14), x1 = Math.min(left + drawnW, (col + 1) * 14)
    const y0 = Math.max(top, row * 14), y1 = Math.min(top + drawnH, (row + 1) * 14)
    if (x1 <= x0 || y1 <= y0) return 127
    const luma = mean(sx(x0), sy(y0), sx(x1), sy(y1))
    return 127 + (luma - 127) * ((x1 - x0) * (y1 - y0) / 196)
  }
}
