import { CANALS, FLOOR, FORK, MOLAR, ROOF, canalAt, clamp, mix, ramp, rootAxis, softMax, softMin, square } from './model'

/** The volume and the visible surfaces share one coordinate system, in mm. */
export const DX = .1, NX = 121, NY = 227, NZ = 117
export const X0 = -6, Y0 = -14.5, Z0 = -5.8
const STRIDE = NX * NY
const exp = Math.exp, abs = Math.abs, sin = Math.sin, sqrt = Math.sqrt

// The central groove turns twice before it branches onto the cheek side.
// Short, shallower lines between triangular ridges end inside the crown.
const fissures = [
  [-3.7, -.21, -2.97, -.07], [-2.97, -.07, -1.65, -.34], [-1.65, -.34, -.46, .1],
  [-.46, .1, .67, -.28], [.67, -.28, 2.45, -.18], [2.45, -.18, 3.68, -.97],
  [-.46, .1, -.36, 1.41], [-.36, 1.41, -.63, 2.15], [-.63, 2.15, -.52, 4.95],
  [-.46, .1, .23, -1.54], [.23, -1.54, .04, -2.64], [.04, -2.64, .25, -4.73],
  [2.45, -.18, 2.97, 1.49], [2.97, 1.49, 3.83, 3.62],
]
const accessory = [
  [-3, -.08, -3.97, 1.55], [-3, -.08, -3.98, -1.33], [-1.65, -.34, -1.52, -1.41],
  [-.46, .1, -1.69, 1.34], [2.45, -.18, 1.97, -1.22], [.68, -.28, .97, .97],
  [3.34, -.74, 3.86, -1.76], [-.52, 2.24, .14, 2.93], [-.2, -.36, -1.22, -.81],
]
function groove(x: number, z: number, lines: number[][]) {
  let d = 100
  for (const [x0, z0, x1, z1] of lines) {
    const dx = x1 - x0, dz = z1 - z0
    const t = clamp(((x - x0) * dx + (z - z0) * dz) / (dx * dx + dz * dz))
    d = Math.min(d, square(x - x0 - dx * t) + square(z - z0 - dz * t))
  }
  return d
}

/** A height field sculpted from the five cusp positions, their ridges and fossae. */
export function occlusal(x: number, z: number) {
  let hills = 0, ridge = 0
  for (const [cx, cz, tip, wx, wz] of MOLAR.cusps) {
    const u = x - cx, v = z - cz
    const r = square(u / wx) + square(v / wz)
    const slope = exp(-r * .84)
    hills = softMax(hills, (tip - 5.88) * slope, .17)
    // A triangular ridge leading into the central fossa, split by fine sulci.
    ridge += .19 * exp(-square((u - v * cx * .142) / .58) - square(v / 2.2)) * ramp(.07, 1.06, abs(v))
  }
  const r = square(x * .19) + square(z * .196)
  const outside = ramp(.68, 1.49, r)
  const f = groove(x + .035 * sin(z * 8.4 + x) + .014 * sin(17 * z), z + .045 * sin(x * 5.6) + .018 * sin(11.9 * x), fissures)
  const a = groove(x, z, accessory)
  const pits = exp(-square((x + .46) / .34) - square((z - .1) / .4))
    + .76 * exp(-square((x + 3.03) / .28) - square(z / .36))
    + .7 * exp(-square((x - 2.45) / .28) - square((z + .17) / .37))
  const furrow = (.285 * exp(-f / .083) + .076 * exp(-f / .011) + .122 * exp(-f / .52)
    + .089 * exp(-a / .04)) * (1 - .72 * outside)
  const marginal = .51 * exp(-square((abs(x) - 4.32) / .59) - square(z / 2.58))
  const height = 5.88 + hills + ridge + marginal - furrow - .103 * pits - outside * 1.65
    + .033 * sin(x * 4.7 + z * .37) * sin(z * 4.2 - .47 * x) + .015 * sin(9 * x + 10 * z)
  return {
    height,
    junction: 4.39 + .73 * hills + .25 * marginal - outside * .94 - .18 * furrow,
    stain: clamp(.41 * exp(-f / .27) + .52 * exp(-f / .0077) + .34 * pits + .21 * exp(-a / .031)),
  }
}

export const encodeDistance = (d: number) => clamp(Math.round(d * 56 + 128), 0, 255)
export function distanceAt(field: Uint8Array, x: number, y: number, z: number, channel = 0) {
  const u = (x - X0) / DX, v = (y - Y0) / DX, w = (z - Z0) / DX
  if (u < 0 || u > NX - 1 || v < 0 || v > NY - 1 || w < 0 || w > NZ - 1) return 2
  const i = Math.min(NX - 2, Math.floor(u)), j = Math.min(NY - 2, Math.floor(v)), k = Math.min(NZ - 2, Math.floor(w))
  const n = 4 * (i + j * NX + k * STRIDE) + channel
  const row = (a: number) => mix(field[a], field[a+4], u-i)
  const layer = (a: number) => mix(row(a), row(a+4*NX), v-j)
  return (mix(layer(n),layer(n+4*STRIDE),w-k) - 128) / 56
}

/** Channel order: signed outer surface, dentin boundary, pulp, occlusal occlusion.
 * The two meshes and all the possible living sections come from exactly these samples.
 * Iterating over y slices lets every column reuse its expensive cusp calculation.
 */
export function makeVolume() {
  const field = new Uint8Array(NX * NY * NZ * 4)
  const surface = new Float32Array(NX * NZ), junction = new Float32Array(NX * NZ)
  const stains = new Uint8Array(NX * NZ), bevel = new Float32Array(NX * NZ)
  const pulpTop = new Float32Array(NX * NZ)
  for (let k = 0; k < NZ; k++) {
    const z = Z0 + k * DX
    for (let i = 0; i < NX; i++) {
      const x = X0 + i * DX, m = k * NX + i
      const crown = occlusal(x, z)
      surface[m] = crown.height
      junction[m] = crown.junction
      stains[m] = Math.round(crown.stain * 255)
      bevel[m] = (.18 * exp(-square((x + .52) / .55)) + .115 * exp(-square((x - 3.12) / .56))) * ramp(2.8, 4.8, z)
        + .155 * exp(-square((x - .06) / .53)) * ramp(-2.74, -4.73, z)
      let y = ROOF
      for (const [cx, cz, tip] of MOLAR.cusps) {
        y += (tip - 5.52) * exp(-square((x - cx * .74) / .79) - square((z - cz * .55) / .89))
      }
      pulpTop[m] = y
    }
  }
  for (let j = 0; j < NY; j++) {
    const y = Y0 + j * DX
    const flare = ramp(-1.47, 3.7, y), narrow = ramp(4.37, 7.93, y)
    const width = MOLAR.neck * .5 + .92 * flare - .72 * narrow
    const depth = MOLAR.neck * .5 + .81 * flare - .83 * narrow
    const tilt = -.1 - .43 * narrow - .09 * ramp(.2, 5.5, y)
    const trunk = FORK + .19 - y
    const xc = rootAxis(true, y), xd = rootAxis(false, y)
    const um = clamp((-y - 2.14) / 11.86), ud = clamp((-y - 2.22) / 10.82)
    const mx = 2.08 - 1.53 * um + .05 * sin(um * 7), mz = 3.92 - 2.98 * um
    const dx = 2.17 - 1.49 * ud, dz = 3.65 - 2.9 * ud
    const canals = CANALS.map(id => canalAt(id, y))
    const enamel = .03 + 1.04 * ramp(-.18, 5.5, y)
    for (let k = 0; k < NZ; k++) {
      const z = Z0 + k * DX, col = k * STRIDE + j * NX
      const q = (z - tilt) / depth
      const flute = .269 * exp(-square((z + .17) / .91))
      const curve = .043 * sin(3.35 * z + y * .86) * sin(2.3 * y - .4 * z)
      const mesialFlute = (z + .07 + .1 * um) / mz, distalFlute = (z + .05 - .2 * ud) / dz
      const bx = 1 - .069 * square(q) + .029 * q
      const lateral = .05 * q - .13 * flare + .06 * sin(y * .61)
      for (let i = 0; i < NX; i++) {
        const x = X0 + i * DX, m = k * NX + i, n = (col + i) * 4
        let body = 8, wall = 8
        if (y > -4.6) {
          const u = (x - lateral) / (width * bx), v = q * (1 + .035 * u + .054 * u * u)
          const r2 = u * u + v * v
          const side = (sqrt(sqrt(u * u * u * u + v * v * v * v + .55 * u * u * v * v)) - 1) * width
          wall = side + bevel[m] * flare + .053 * sin(x * 2.7 - z * 2.08) * (.4 + .42 * r2)
            + .021 * sin(3.2 * z + .85 * y + .6 * x) + .042 * sin(y * 1.71 + 1.07 * x)
          body = softMax(wall, trunk, 1.27)
          body = softMax(body, y - surface[m], 1.43)
        }
        if (y < 1.1) {
          const a = (x - xc) / mx, b = (x - xd) / dx
          const mr = (sqrt(a * a + mesialFlute * mesialFlute) - 1) * mx
            + (a > 0 ? flute : flute * .43) * (1 - um) + curve * .7
          const dr = (sqrt(b * b + distalFlute * distalFlute) - 1) * dx
            + (b < 0 ? flute * .64 : .01) * (1 - ud) - curve * .6
          const roots = softMin(softMax(mr, -MOLAR.root - y, .84), softMax(dr, -13.04 - y, .93), .66)
          body = softMin(body, softMax(roots, y + 1.1, 1.2), 1.14)
        }
        field[n] = encodeDistance(body)
        const dentin = y > .16 ? softMax(wall + enamel, y - junction[m], 1.19) : body + .105
        field[n + 1] = encodeDistance(dentin)
        field[n + 3] = y > 3.25 ? stains[m] : 0
        let lumen = 4
        if (y < 3.3 && body < .21) {
          if (y > -2) {
            const chamberWall = (sqrt(square(x / 2.93) + square(z / 2.24)) - 1) * 2.4
            const base = FLOOR + .143 * Math.cos(x * 1.16) + .048 * sin(z * 3) - y
            lumen = softMax(softMax(chamberWall, y - pulpTop[m], .53), base, .74)
          }
          if (y < .17) {
            for (let c = 0; c < 3; c++) {
              const canal = canals[c]
              const d = sqrt(square(x - canal.x) + square((z - canal.z) * (c === 2 ? .79 : 1))) - canal.radius
              lumen = softMin(lumen, Math.max(d, y + .42), .31)
            }
          }
        }
        field[n + 2] = encodeDistance(Math.max(lumen, body + .032))
      }
    }
  }
  // A narrow diagonal furrow can touch itself at a grid corner. Keep the
  // valley connected by shaving the shallower of the two isolated peaks.
  // This resolves ambiguous checkerboards before placing dual vertices.
  for (let j = 184; j < NY; j++) {
    for (let pass = 0; pass < 8; pass++) {
      let changed = false
      for (let k = 0; k < NZ - 1; k++) for (let i = 0; i < NX - 1; i++) {
        const a = 4 * (i + j * NX + k * STRIDE), b = a + 4, c = a + STRIDE * 4, d = c + 4
        const inside = field[a] < 128
        if (inside === (field[b] < 128) || inside === (field[c] < 128) || inside !== (field[d] < 128)) continue
        const m = inside ? a : b, n = inside ? d : c
        const peak = field[m] > field[n] ? m : n
        for (let t = peak; t < field.length && field[t] < 128; t += 4 * NX) field[t] = 128
        changed = true
      }
      if (!changed) break
    }
  }
  return field
}
