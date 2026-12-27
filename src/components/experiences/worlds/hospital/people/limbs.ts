import * as T from 'three'
import type { V } from '../geometry'
import { TAU, mix } from '../model'

const capacity = 64
const maxRings = 24
const maxSides = 10
const vertices = maxRings * maxSides * 4 * capacity
type Tint = T.Color

/**
 * Each sleeve and trouser leg is a single continuous sweep. A small rounded
 * path through the joint replaces intersecting pieces at the knee and elbow.
 * One dynamic draw covers all actors, and only the active vertex range is sent.
 */
export function createLimbs() {
  const position = new T.BufferAttribute(new Float32Array(vertices * 3), 3)
  const normal = new T.BufferAttribute(new Float32Array(vertices * 3), 3)
  const color = new T.BufferAttribute(new Uint8Array(vertices * 3), 3, true)
  const index = new T.BufferAttribute(new Uint16Array(vertices * 6), 1)
  const geometry = new T.BufferGeometry()
  geometry.setAttribute('position', position)
  geometry.setAttribute('normal', normal)
  geometry.setAttribute('color', color)
  geometry.setIndex(index)
  const attributes = [position, normal, color, index]
  for (const a of attributes) a.setUsage(T.DynamicDrawUsage)
  const mesh = new T.Mesh(geometry, new T.MeshLambertMaterial({ vertexColors: true }))
  mesh.frustumCulled = false
  mesh.name = 'Articulated clothing'

  const xs = new Float32Array(maxRings), ys = new Float32Array(maxRings), zs = new Float32Array(maxRings)
  const widths = new Float32Array(maxRings), depths = new Float32Array(maxRings)
  const tints: Tint[] = []
  const angles = (n: number) => Array.from({ length: n }, (_, i) => [Math.cos(TAU * i / n), Math.sin(TAU * i / n)])
  const near = angles(maxSides), far = angles(6)
  let directions = near
  let count = 0, total = 0, elements = 0
  let co = 1, si = 0, scale = 1, ox = 0, oy = 0, oz = 0
  const foot = new T.Color(0xd5e0e1)

  function setup(wide: boolean) {
    total = elements = count = 0
    directions = wide ? far : near
  }
  function actor(pos: V, yaw: number, s: number) {
    ox = pos[0]; oy = pos[1]; oz = pos[2]
    scale = s; co = Math.cos(yaw); si = Math.sin(yaw)
  }
  function ring(x: number, y: number, z: number, w: number, d: number, tint: Tint) {
    xs[count] = x; ys[count] = y; zs[count] = z
    widths[count] = w; depths[count] = d; tints[count++] = tint
  }
  function along(a: V, b: V, f: number, w: number, d: number, c: Tint) {
    ring(mix(a[0], b[0], f), mix(a[1], b[1], f), mix(a[2], b[2], f), w, d, c)
  }
  function bend(a: V, b: V, c: V, radius: number, w: number, d: number, tint: Tint) {
    const weight = radius / 4
    ring(
      b[0] + weight * (a[0] + c[0] - b[0] * 2),
      b[1] + weight * (a[1] + c[1] - b[1] * 2),
      b[2] + weight * (a[2] + c[2] - b[2] * 2), w, d, tint,
    )
  }
  function emit() {
    const n = directions.length
    const points = position.array, normals = normal.array, colors = color.array, faces = index.array
    for (let k = 0; k < count; k++) {
      const a = Math.max(0, k - 1), b = Math.min(count - 1, k + 1)
      const x = xs[b] - xs[a], y = ys[b] - ys[a], z = zs[b] - zs[a]
      const length = Math.max(.00001, Math.sqrt(x * x + y * y + z * z))
      const tx = x / length, ty = y / length, tz = z / length
      const q = 1 / Math.max(.00001, Math.sqrt(ty * ty + tz * tz))
      const sy = tz * q, sz = -ty * q
      const rx = sy * tz - sz * ty, ry = sz * tx, rz = -sy * tx
      const dw = (widths[a] - widths[b]) / length, dd = (depths[a] - depths[b]) / length
      const paint = tints[k]
      const red = paint.r * 255 + .5, green = paint.g * 255 + .5, blue = paint.b * 255 + .5
      const start = total
      for (let i = 0; i < n; i++) {
        const u = directions[i][0], v = directions[i][1]
        const r = widths[k] * u, s = depths[k] * v
        const px = xs[k] + rx * r, py = ys[k] + ry * r + sy * s, pz = zs[k] + rz * r + sz * s
        const slot = total * 3
        points[slot] = ox + (px * co + pz * si) * scale
        points[slot + 1] = oy + py * scale
        points[slot + 2] = oz + (-px * si + pz * co) * scale
        // Ellipse normal with the lengthwise slope of this piece of cloth.
        const slope = u * u * dw + v * v * dd
        const h = u * depths[k] / widths[k]
        const nx = rx * h + tx * slope
        const ny = ry * h + sy * v + ty * slope
        const nz = rz * h + sz * v + tz * slope
        const nn = 1 / Math.sqrt(nx * nx + ny * ny + nz * nz)
        normals[slot] = (co * nx + si * nz) * nn
        normals[slot + 1] = ny * nn
        normals[slot + 2] = (-si * nx + co * nz) * nn
        colors[slot] = red; colors[slot + 1] = green; colors[slot + 2] = blue
        if (k !== count - 1) {
          const next = i === n - 1 ? start : total + 1
          faces[elements++] = total; faces[elements++] = next; faces[elements++] = total + n
          faces[elements++] = next; faces[elements++] = next + n; faces[elements++] = total + n
        }
        total++
      }
    }
    count = 0
  }

  function leg(hip: V, knee: V, ankle: V, cloth: Tint, seated: number) {
    if (seated > 0) {
      ring(hip[0] * (1 - .29 * seated), hip[1] + .002 * seated, hip[2] - .074 * seated,
        .046, .04, cloth)
      ring(hip[0], hip[1], hip[2] - .041 * seated, mix(.071, .082, seated), mix(.081, .079, seated), cloth)
    }
    // The upper ring remains inside the hem while the pelvis shifts over a planted foot.
    along(hip, knee, 0, mix(.071, .089, seated), mix(.081, .095, seated), cloth)
    if (seated < 1) along(hip, knee, .164, mix(.076, .0864, seated), mix(.087, .093, seated), cloth)
    along(hip, knee, .32, .084, .091, cloth)
    along(hip, knee, .57, .074, .078, cloth)
    along(hip, knee, .77, .066, .07, cloth)
    bend(hip, knee, ankle, .23, .065, .068, cloth)
    along(knee, ankle, .21, .062, .068, cloth)
    along(knee, ankle, .44, .063, .066, cloth)
    along(knee, ankle, .69, .055, .056, cloth)
    along(knee, ankle, .87, .048, .05, cloth)
    along(knee, ankle, .92, .052, .055, cloth)
    along(knee, ankle, .94, .05, .052, cloth)
    along(knee, ankle, .945, .038, .039, cloth)
    along(knee, ankle, .949, .036, .038, foot)
    along(knee, ankle, 1.065, .035, .034, foot)
    emit()
  }

  function arm(
    shoulder: V, elbow: V, wrist: V, fingers: V, side: number,
    jacket: Tint, skin: Tint, hand: Tint, short: boolean, forward: number,
  ) {
    const sleeve = short ? skin : jacket
    // A broad, dropped shoulder cap falls into a softer sleeve. The inside
    // edge of the cap is under the shoulder seam, avoiding a detached ball.
    ring(shoulder[0] - side * .032, shoulder[1] + .04, shoulder[2], .019, .041, jacket)
    ring(shoulder[0] - side * .007, shoulder[1] + .022, shoulder[2], .044, .069, jacket)
    along(shoulder, elbow, .066, .061, .076, jacket)
    along(shoulder, elbow, .218, .063, .068, jacket)
    along(shoulder, elbow, .451, .059, .062, jacket)
    if (short) {
      along(shoulder, elbow, .619, .061, .064, jacket)
      along(shoulder, elbow, .636, .045, .046, jacket)
      along(shoulder, elbow, .642, .043, .044, skin)
    }
    along(shoulder, elbow, .761, short ? .04 : .054, short ? .043 : .056, sleeve)
    bend(shoulder, elbow, wrist, .239, short ? .038 : .052, short ? .042 : .055, sleeve)
    along(elbow, wrist, .232, short ? .041 : .05, short ? .043 : .051, sleeve)
    along(elbow, wrist, .48, short ? .037 : .047, short ? .04 : .049, sleeve)
    along(elbow, wrist, .808, short ? .03 : .045, short ? .033 : .047, sleeve)
    if (!short) {
      along(elbow, wrist, .844, .041, .041, jacket)
      along(elbow, wrist, .961, .038, .04, jacket)
      along(elbow, wrist, .968, .03, .033, jacket)
    }
    along(elbow, wrist, .983, .027, .031, hand)
    along(wrist, fingers, .113, .026, .03, hand)
    along(wrist, fingers, .357, mix(.027, .042, forward), mix(.043, .024, forward), hand)
    along(wrist, fingers, .566, mix(.024, .04, forward), mix(.039, .021, forward), hand)
    along(wrist, fingers, .898, mix(.019, .034, forward), mix(.031, .014, forward), hand)
    along(wrist, fingers, 1, .004, .006, hand)
    emit()
  }
  function finish() {
    geometry.setDrawRange(0, elements)
    for (const a of attributes) {
      a.clearUpdateRanges()
      a.addUpdateRange(0, a === index ? elements : total * 3)
      a.needsUpdate = true
    }
    mesh.visible = elements > 0
  }
  return { mesh, setup, actor, leg, arm, finish }
}
