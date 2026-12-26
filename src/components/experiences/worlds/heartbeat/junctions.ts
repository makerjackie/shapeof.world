/**
 * A cut through a bent vessel can leave its tip hanging in midair. Find the
 * first depth at which each piece is connected to the heart again. Work in
 * the resting volume. As the walls move, the shader samples the field at the
 * same anatomical point, including on the face cut by the stencil.
 *
 * Flood the volume once from the ventricular mass in increasing order of
 * depth. Each occupied voxel enters one bucket. Its level is the highest
 * plane needed anywhere along its easiest path back to the ventricle.
 */
export const DEPTH_BIAS = 100

export function junctionDepths(
  volume: Uint8Array, size: readonly number[], origin: readonly number[],
  step: number, normal: readonly number[],
) {
  const [width, height, depth] = size, layer = width * height, count = layer * depth
  const [ox, oy, oz] = origin, [nx, ny, nz] = normal
  const seen = new Uint8Array(count), next = new Int32Array(count), buckets = new Int32Array(256)
  const map = new Uint8Array(count * 2)
  const altitude = (i: number) => {
    const x = i % width, y = Math.floor(i / width) % height, z = Math.floor(i / layer)
    return DEPTH_BIAS + Math.round(
      nx * (ox + (x + .5) * step) +
      ny * (oy + (y + .5) * step) +
      nz * (oz + (z + .5) * step),
    )
  }
  const visit = (i: number, level: number) => {
    // The red channel spans the first 14 mm inside the outer surface.
    // Ignore bridges thinner than a millimetre in this 1.5 mm grid.
    if (seen[i] || volume[i * 4] < 18) return
    const at = Math.min(255, Math.max(level, altitude(i)))
    seen[i] = at
    next[i] = buckets[at]
    buckets[at] = i + 1
  }
  const x = Math.floor(-ox / step), y = Math.floor((-36 - oy) / step), z = Math.floor(-oz / step)
  if (x < 0 || x >= width || y < 0 || y >= height || z < 0 || z >= depth) return map
  visit(x + width * y + layer * z, 1)
  for (let level = 1; level < DEPTH_BIAS + 60; ++level) {
    while (buckets[level]) {
      const i = buckets[level] - 1
      buckets[level] = next[i]
      const x = i % width, y = Math.floor(i / width) % height
      if (x > 0) visit(i - 1, level)
      if (x + 1 < width) visit(i + 1, level)
      if (y > 0) visit(i - width, level)
      if (y + 1 < height) visit(i + width, level)
      if (i >= layer) visit(i - layer, level)
      if (i + layer < count) visit(i + layer, level)
    }
  }

  // Extend through the rim and into air. A cut can sample just beyond
  // the last occupied voxel. Three separable passes replace a 9³ search
  // around every branch. Reuse the bucket links as scratch space.
  const core = new Uint8Array(next.buffer, 0, count).fill(0)
  const wide = new Uint8Array(next.buffer, count, count).fill(0)
  const tall = new Uint8Array(next.buffer, 2 * count, count).fill(0)
  const halo = new Uint8Array(next.buffer, 3 * count, count).fill(0)
  for (let i = 0; i < count; ++i) {
    const at = seen[i]
    if (at >= DEPTH_BIAS - 17 && at < DEPTH_BIAS + 60 && at - altitude(i) >= 2) core[i] = at
  }
  function spread(from: Uint8Array, to: Uint8Array, stride: number, length: number) {
    for (let i = 0; i < count; ++i) {
      const level = from[i]
      if (!level) continue
      const at = Math.floor(i / stride) % length
      const first = i - Math.min(at, 4) * stride
      const last = i + Math.min(length - 1 - at, 4) * stride
      for (let j = first; j <= last; j += stride) to[j] = Math.max(level, to[j])
    }
  }
  spread(core, wide, 1, width)
  spread(wide, tall, width, height)
  spread(tall, halo, layer, depth)
  for (let i = 0; i < count; ++i) {
    const at = seen[i] ? core[i] : halo[i]
    // Keep the level accurate at the edge under trilinear filtering.
    if (at) { map[i * 2] = at; map[i * 2 + 1] = 255 }
  }
  return map
}
