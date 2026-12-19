import { BufferAttribute, BufferGeometry, ShapeUtils, Vector2 } from 'three'

/** A single batch per mask. GDS XY becomes X/-Z; Y is a display extrusion.
 * Top and sides only: bottom faces are hidden by the substrate/underlying mask.
 *
 * Written straight into typed arrays sized in a first pass. The open layout has about 93,000
 * polygons (420,000 corners); building it through number arrays and a Vector2 per corner left
 * 300 MB of garbage on the heap for seconds. Rectangles, most of the layout, skip triangulation.
 * The top and the walls share their corners (indexed) and the material shades flat, so no
 * normals are stored. UVs (GDS micrometres, one grain tile per 4 µm) only where a grain map is used.
 */
export function maskGeometry(polygons: number[][], center: [number, number], scale: number, thickness: number, withUv = true) {
  let corners = 0, indices = 0
  for (const c of polygons) {
    const n = c.length >> 1
    if (n < 3) continue
    corners += n
    indices += (n - 2) * 3 + n * 6
  }
  const position = new Float32Array(corners * 2 * 3)
  const uv = withUv ? new Float32Array(corners * 2 * 2) : null
  const index = corners * 2 > 65535 ? new Uint32Array(indices) : new Uint16Array(indices)
  let v = 0, k = 0
  const xs: number[] = [], ys: number[] = []
  for (const c of polygons) {
    const n = c.length >> 1
    if (n < 3) continue
    // Corners in µm, made counter-clockwise (the faces below are wound for that).
    xs.length = n; ys.length = n
    for (let i = 0; i < n; i++) { xs[i] = c[i * 2] / 1000; ys[i] = c[i * 2 + 1] / 1000 }
    let area = 0
    for (let i = 0; i < n; i++) { const j = (i + 1) % n; area += xs[i] * ys[j] - xs[j] * ys[i] }
    if (area < 0) { xs.reverse(); ys.reverse() }
    // Corner i at the bottom is vertex `bottom + i`; at the top, `bottom + n + i`.
    const bottom = v
    for (let level = 0; level < 2; level++) {
      const y = level ? thickness : 0
      for (let i = 0; i < n; i++, v++) {
        position[v * 3] = (xs[i] - center[0]) * scale
        position[v * 3 + 1] = y
        position[v * 3 + 2] = -(ys[i] - center[1]) * scale
        if (uv) { uv[v * 2] = xs[i] / 4; uv[v * 2 + 1] = ys[i] / 4 }
      }
    }
    const top = bottom + n
    if (n === 4 && convexQuad(xs, ys)) {
      index[k++] = top; index[k++] = top + 1; index[k++] = top + 2
      index[k++] = top; index[k++] = top + 2; index[k++] = top + 3
    } else {
      const points: Vector2[] = []
      for (let i = 0; i < n; i++) points.push(new Vector2(xs[i], ys[i]))
      for (const [a, b, d] of ShapeUtils.triangulateShape(points, [])) { index[k++] = top + a; index[k++] = top + b; index[k++] = top + d }
    }
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n
      index[k++] = bottom + i; index[k++] = bottom + j; index[k++] = top + j
      index[k++] = bottom + i; index[k++] = top + j; index[k++] = top + i
    }
  }
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new BufferAttribute(position, 3))
  if (uv) geometry.setAttribute('uv', new BufferAttribute(uv, 2))
  // Degenerate outlines triangulate to fewer faces than were allowed for.
  geometry.setIndex(new BufferAttribute(k < index.length ? index.slice(0, k) : index, 1))
  geometry.computeBoundingSphere()
  return geometry
}

/** Four corners, counter-clockwise: convex when no turn goes right. */
function convexQuad(xs: number[], ys: number[]) {
  for (let i = 0; i < 4; i++) {
    const a = i, b = (i + 1) % 4, c = (i + 2) % 4
    if ((xs[b] - xs[a]) * (ys[c] - ys[b]) - (ys[b] - ys[a]) * (xs[c] - xs[b]) < 0) return false
  }
  return true
}

/** One geometry per mask for the page's lifetime: leaving the open layout and coming back (or
 * StrictMode's second render) reuses it; unmounting only frees the GPU copy. */
const built = new WeakMap<number[][], Map<string, BufferGeometry>>()
function cacheKey(center: [number, number], scale: number, thickness: number, withUv: boolean) {
  return `${center[0]},${center[1]},${scale},${thickness},${withUv ? 1 : 0}`
}
export function peekMaskGeometry(polygons: number[][], center: [number, number], scale: number, thickness: number, withUv: boolean) {
  return built.get(polygons)?.get(cacheKey(center, scale, thickness, withUv)) ?? null
}
export function cachedMaskGeometry(polygons: number[][], center: [number, number], scale: number, thickness: number, withUv: boolean) {
  const key = cacheKey(center, scale, thickness, withUv)
  let forMask = built.get(polygons)
  if (!forMask) built.set(polygons, (forMask = new Map()))
  let geometry = forMask.get(key)
  if (!geometry) forMask.set(key, (geometry = maskGeometry(polygons, center, scale, thickness, withUv)))
  return geometry
}
