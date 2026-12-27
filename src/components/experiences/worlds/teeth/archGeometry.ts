import { BufferGeometry, Float32BufferAttribute, Uint8BufferAttribute, Vector3 } from 'three'

/**
 * Paired dental arches, with the origin on the cervical line of 36.
 * All lengths are in mm. The two width columns are rounded modelling
 * choices informed by Tables 1–2 of PMCID PMC12126891. The second molars,
 * crown heights, cusp fields and gingival margins are illustrative.
 * The static bite follows the relationships described in NCBI NBK570625.
 */
type Crown = readonly [width: number, depth: number, height: number, tipY: number]
const mandibular: Crown[] = [
  [5.65, 6.2, 9.0, 8.5],
  [6.1, 6.5, 9.5, 8.45],
  [6.94, 7.5, 10.7, 8.85],
  [7.25, 8.0, 8.6, 7.9],
  [7.45, 8.7, 8.1, 7.45],
  [11.0, 10.5, 7.5, 7.5],
  [10.55, 10.2, 7.2, 8.05],
]
const maxillary: Crown[] = [
  [8.8, 7.4, 10.65, 6.28],
  [6.94, 6.8, 9.3, 6.97],
  [7.95, 8.1, 10.9, 6.55],
  [7.26, 9.4, 8.6, 6.85],
  [7.05, 9.6, 8.15, 6.41],
  [10.4, 11.5, 7.7, 6.631],
  [10.0, 11.1, 7.3, 7.22],
]

const sq = (x: number) => x * x
const bell = (x: number, w: number) => Math.exp(-sq(x / w))
const mix = (a: number, b: number, t: number) => a + (b - a) * t
const ramp = (t: number) => Math.min(1, Math.max(0, t))
const ease = (t: number) => ramp(t) ** 2 * (3 - 2 * ramp(t))

// Arc-length landmarks and tangent angles. Each segment is a circular arc
// tangent to the next. The wider upper arch is an offset curve; measuring
// along its own perimeter naturally staggers opposing pairs.
const stations = [
  [0, 0],
  [3.5, 8.4],
  [9, 26],
  [15.3, 49.5],
  [22.3, 65.5],
  [29.7, 73.5],
  [38.9, 81],
  [49.7, 86.5],
  [64, 90],
]

function archPoint(distance: number, upper: boolean) {
  const offset = upper ? 2.15 : 0
  let x = -offset,
    z = 0,
    a = 0
  for (let i = 1; i < stations.length; i++) {
    const start = stations[i - 1][0]
    const endAngle = (stations[i][1] * Math.PI) / 180
    const radius = (stations[i][0] - start) / (endAngle - a) + offset
    const next = Math.min(endAngle, a + (Math.abs(distance) - start - offset * a) / radius)
    x += radius * (Math.cos(a) - Math.cos(next))
    z += radius * (Math.sin(next) - Math.sin(a))
    a = next
    if (a < endAngle) break
  }
  return { x, z: z * Math.sign(distance), a: a * Math.sign(distance) }
}

const molar = archPoint(mandibular.slice(0, 5).reduce((s, c) => s + c[0], 0) + mandibular[5][0] / 2, false)
const ca = Math.cos(molar.a),
  sa = Math.sin(molar.a)
export const transverse = new Vector3(ca, 0, sa)
export const hinge = new Vector3(44 * sa - molar.z * ca, 31, -44 * ca - molar.z * sa)

function frame(s: number, upper: boolean) {
  const p = archPoint(s, upper)
  return {
    x: (p.x - molar.x) * sa + (p.z - molar.z) * ca,
    z: (p.z - molar.z) * sa - (p.x - molar.x) * ca,
    tx: Math.cos(molar.a - p.a),
    tz: Math.sin(molar.a - p.a),
  }
}

type Frame = ReturnType<typeof frame>
function vertex(f: Frame, u: number, y: number, v: number) {
  return new Vector3(f.x + f.tx * u - f.tz * v, y, f.z + f.tz * u + f.tx * v)
}

export type ToothRange = {
  fdi: number
  firstFace: number
  endFace: number
  anchor: Vector3
}

// One indexed buffer per tissue and jaw. Ring seams share vertices so their
// specular highlights run across the seam as the viewer circles the model.
class Surface {
  xyz: number[] = []
  rgb: number[] = []
  contact: number[] = []
  index: number[] = []

  point(p: Vector3, r: number, g: number, b: number, shade = 1, margin = 2, depth = 0) {
    this.xyz.push(p.x, p.y, p.z)
    this.rgb.push(r, g, b)
    this.contact.push(shade, margin, depth)
  }

  connect(start: number, count: number, flip: boolean) {
    for (let k = 0; k < count; k++) {
      const i = start + k,
        j = start + ((k + 1) % count)
      if (flip) this.index.push(i, j, i + count, j, j + count, i + count)
      else this.index.push(i, i + count, j, j, i + count, j + count)
    }
  }

  cap(start: number, count: number, flip: boolean) {
    const tip = this.xyz.length / 3 - 1
    for (let k = 0; k < count; k++) {
      const i = start + k,
        j = start + ((k + 1) % count)
      if (flip) this.index.push(tip, j, i)
      else this.index.push(tip, i, j)
    }
  }

  geometry() {
    const g = new BufferGeometry()
    g.setAttribute('position', new Float32BufferAttribute(this.xyz, 3))
    g.setAttribute('color', new Float32BufferAttribute(this.rgb, 3))
    g.setAttribute('contact', new Float32BufferAttribute(this.contact, 3))
    g.setIndex(this.index)
    g.computeVertexNormals()
    return g
  }
}

type Unit = {
  upper: boolean
  side: number
  kind: number
  fdi: number
  width: number
  depth: number
  height: number
  neck: number
  center: number
  f: Frame
}

function row(upper: boolean, side: number): Unit[] {
  const crowns = upper ? maxillary : mandibular
  let s = 0
  return crowns.map(([width, depth, height, tip], kind) => {
    const center = s + width * 0.5
    s += width
    const quadrant = upper ? (side > 0 ? 2 : 1) : side > 0 ? 3 : 4
    return {
      upper,
      side,
      kind,
      fdi: 10 * quadrant + kind + 1,
      width,
      depth,
      height,
      neck: tip + (upper ? height : -height) - (upper && side > 0 && kind === 5 ? 0.066 : 0),
      center,
      f: frame(side * center, upper),
    }
  })
}

// u always points distally, v always labially/buccally. A slight mesiodistal
// bow conforms the labial walls of the anterior teeth to the curve.
const curvature = [0.041, 0.054, 0.043, 0.026, 0.016, 0.009, 0.005]
function crownPoint(q: Unit, u: number, h: number, v: number) {
  const k = curvature[q.kind]
  const tilt = q.side * Math.sin(q.fdi * 9.37) * 0.022
  return vertex(
    q.f,
    q.side * (u * (1 + v * k * 0.83) + (h - q.height * 0.57) * tilt),
    q.neck + (q.upper ? -h : h),
    v - 0.42 * u * u * k,
  )
}

function oval(k: number, n: number, exponent: number): [number, number] {
  const a = (Math.PI * 2 * k) / n
  const x = Math.cos(a),
    z = Math.sin(a)
  const scale = (Math.abs(x) ** exponent + Math.abs(z) ** exponent) ** (-1 / exponent)
  return [x * scale, z * scale]
}

// The enamel and soft tissue use the same scalloped margin. Ambient
// occlusion is applied to specular as well as diffuse light in the crevice.
function scalloping(x: number) {
  const edge = Math.sin(0.5 * Math.PI * ramp(Math.abs(x)))
  return 0.54 * edge ** 4 + 0.46 * edge ** 13
}

function enamel(s: Surface, p: Vector3, q: Unit, h: number, x: number, line = 0) {
  const root = 1 - ease(h * 2.2)
  const edge = ease((h - 0.82) * 6)
  const proximal = ramp(Math.abs(x)) ** 4 * (1 - edge * 0.42)
  const margin = h * q.height - 0.55 - (2.92 - (0.15 * q.depth) / 2) * scalloping(x)
  const shade = (1 - 0.51 * proximal) * (1 - line * 0.18)
  const amber = 0.085 * root + (q.kind === 2 ? 0.047 : 0) + line * 0.09
  const variation = 0.014 * Math.cos(q.fdi * 3) - 0.064 * root
  s.point(
    p,
    0.919 - edge * 0.043 + variation,
    0.881 - amber + variation,
    0.814 - 1.55 * amber + edge * 0.072 + variation,
    shade,
    margin,
    (1 - h) * q.height,
  )
}

// Height, width, labiolingual radius, labial shift. Incisors are blades:
// a cervical cingulum and lingual fossa taper to a gently scalloped edge.
const blade = [
  [-0.2, 0.6, 0.7, -0.05],
  [-0.06, 0.68, 0.81, -0.04],
  [0.02, 0.73, 0.89, -0.03],
  [0.11, 0.79, 0.956, -0.02],
  [0.19, 0.84, 0.961, 0.015],
  [0.27, 0.878, 0.92, 0.078],
  [0.34, 0.91, 0.835, 0.16],
  [0.43, 0.942, 0.73, 0.25],
  [0.53, 0.971, 0.621, 0.332],
  [0.65, 0.992, 0.482, 0.42],
  [0.76, 1.001, 0.353, 0.487],
  [0.85, 1.0, 0.255, 0.528],
  [0.92, 0.99, 0.186, 0.542],
  [0.961, 0.973, 0.146, 0.545],
  [0.985, 0.944, 0.11, 0.543],
  [0.997, 0.908, 0.063, 0.54],
  [1, 0.873, 0.022, 0.538],
]

function anterior(s: Surface, q: Unit, flip: boolean) {
  const n = 40,
    canine = q.kind === 2
  const first = s.xyz.length / 3
  const lateral = q.kind === 1
  for (const [t, scale, radius, offset] of blade) {
    const base = s.xyz.length / 3
    for (let j = 0; j < n; j++) {
      const [x, z] = oval(j, n, mix(2.12, canine ? 2.55 : 3.42, ease(t * 1.6)))
      const xv = x * scale * (1 + z * 0.031 + (0.014 + 0.06 * bell(t - 0.32, 0.24)) * x ** 4)
      const cusp = Math.sqrt(sq(xv + 0.095) + 0.018) - 0.134
      const corner = (lateral ? 1.13 : 0.73) * xv ** 8 * (0.87 + 0.38 * xv)
      const drop = canine
        ? (q.upper ? 2.46 : 2.02) * cusp + 0.36 * xv ** 6
        : corner + 0.14 * xv ** 2 + (lateral ? 0.12 : 0.018) * xv - 0.038 * Math.cos(8.6 * xv)
      const h = t * q.height - drop * ease((t - 0.38) / 0.64)
      const facial = ramp(z) * bell(t - 0.54, 0.39)
      const lobes = canine
        ? 0.32 * bell(x, 0.39) - 0.084 * bell(Math.abs(x) - 0.56, 0.19)
        : 0.041 * Math.cos(8.6 * x + 0.15) - 0.09 * x ** 2
      const fossa =
        ramp(-z) *
        (0.4 * bell(t - 0.56, 0.19) * bell(x, 0.58) -
          0.21 * bell(t - 0.24, 0.115) -
          0.2 * bell(Math.abs(x) - 0.67, 0.13) * bell(t - 0.57, 0.26))
      const v = q.depth * 0.5 * (offset + z * radius * (canine ? 1 + t * 0.26 : 1)) + facial * lobes + fossa
      const p = crownPoint(q, (xv * q.width) / 2, h, v)
      enamel(s, p, q, t, xv)
    }
    if (base !== first) s.connect(base - n, n, flip)
  }

  // Stitch against corresponding points on the opposite edge instead of
  // capping with a fan, preserving the pointed ridge of each canine.
  const last = s.xyz.length / 3 - n
  for (let k = 0; k < n / 2; k++) {
    const a = last + k,
      b = a + 1
    const c = last + ((n - k) % n),
      d = last + n - k - 1
    if (a !== c) flip ? s.index.push(a, b, c) : s.index.push(a, c, b)
    if (b !== d) flip ? s.index.push(b, d, c) : s.index.push(b, c, d)
  }
}

type Cusp = [x: number, z: number, rise: number, rx: number, rz: number]
const upperFirstP: Cusp[] = [
  [-0.03, 0.5, 1.9, 0.5, 0.39],
  [-0.13, -0.48, 1.34, 0.54, 0.39],
]
const upperSecondP: Cusp[] = [
  [0.02, 0.46, 1.9, 0.55, 0.42],
  [-0.03, -0.46, 1.73, 0.55, 0.41],
]
const lowerFirstP: Cusp[] = [
  [-0.08, 0.44, 1.9, 0.54, 0.51],
  [0.02, -0.46, 0.54, 0.48, 0.41],
]
const lowerSecondP: Cusp[] = [
  [-0.07, 0.45, 1.9, 0.52, 0.43],
  [-0.33, -0.43, 1.59, 0.43, 0.4],
  [0.42, -0.4, 1.32, 0.35, 0.36],
]
const upperFirstM: Cusp[] = [
  [-0.393, 0.445, 2.23, 0.39, 0.36],
  [0.43, 0.41, 1.59, 0.38, 0.36],
  [-0.39, -0.38, 1.81, 0.46, 0.43],
  [0.42, -0.45, 1.24, 0.37, 0.32],
]
const upperSecondM: Cusp[] = [
  [-0.43, 0.42, 1.9, 0.4, 0.37],
  [0.42, 0.4, 1.55, 0.39, 0.34],
  [-0.33, -0.38, 1.84, 0.47, 0.43],
  [0.45, -0.46, 0.87, 0.33, 0.3],
]
const lowerFirstM: Cusp[] = [
  [-0.48, 0.43, 1.64, 0.37, 0.39],
  [0.22, 0.43, 1.56, 0.32, 0.4],
  [0.71, 0.22, 1.17, 0.25, 0.28],
  [-0.42, -0.47, 1.9, 0.42, 0.4],
  [0.38, -0.44, 1.7, 0.38, 0.38],
]
const lowerSecondM: Cusp[] = [
  [-0.42, 0.4, 1.67, 0.4, 0.41],
  [0.41, 0.4, 1.48, 0.39, 0.37],
  [-0.42, -0.45, 1.9, 0.43, 0.4],
  [0.41, -0.43, 1.66, 0.39, 0.36],
]
const upperCusps = [upperFirstP, upperSecondP, upperFirstM, upperSecondM]
const lowerCusps = [lowerFirstP, lowerSecondP, lowerFirstM, lowerSecondM]

function relief(q: Unit, x: number, z: number) {
  const cusps = (q.upper ? upperCusps : lowerCusps)[q.kind - 3]
  let rise = 0
  for (const [u, v, scale, rx, rz] of cusps) {
    const next = scale * Math.exp(-sq((x - u) / rx) - sq((z - v) / rz))
    // Smooth union leaves a saddle between cusps.
    rise = Math.max(rise, next) + 0.035 * sq(ramp(1 - Math.abs(rise - next) / 0.14))
  }
  const molar = q.kind >= 5
  const central = z + 0.038 * Math.sin(x * 11) - 0.021 * Math.cos(x * 18)
  const branch = x + (q.kind === 5 && !q.upper ? 0.12 : -0.03) + 0.07 * Math.sin(4 * z)
  const oblique = q.upper && molar ? bell(x - z, 0.2) * bell(x + z, 0.68) : 0
  const pit = bell(Math.abs(x) - 0.53, 0.089) * bell(z, 0.093)
  let groove = bell(central, 0.059) * ease((0.68 - Math.abs(x)) * 6)
  if (molar) {
    groove += bell(branch, 0.058) * (1 - 0.74 * z * z)
    if (!q.upper && q.kind === 5) groove += bell(x - 0.47 - 0.12 * z, 0.05) * bell(z - 0.37, 0.34)
  } else if (!q.upper && q.kind === 4) {
    groove += bell(branch, 0.065) * bell(z + 0.32, 0.32)
  }
  groove = ramp(groove * (1 - 0.9 * oblique) + pit)
  const marginal = 0.78 * bell(Math.abs(x) - 0.75, 0.13) * bell(z, 0.41)
  const h = q.height - 1.9 + rise + marginal + 0.53 * oblique - 0.19 * groove
  return { h, groove }
}

const shoulder = [
  [-0.26, 0.674],
  [-0.12, 0.741],
  [0, 0.81],
  [0.08, 0.868],
  [0.18, 0.926],
  [0.31, 0.968],
  [0.44, 0.992],
  [0.55, 1.001],
  [0.63, 0.996],
  [0.7, 0.975],
  [0.74, 0.943],
  [0.75, 0.908],
]

function posterior(s: Surface, q: Unit, flip: boolean) {
  const isMolar = q.kind >= 5
  const n = isMolar ? 56 : 44
  const first = s.xyz.length / 3
  const rings = isMolar ? 16 : 13
  for (let i = 0; i < shoulder.length + rings; i++) {
    const base = s.xyz.length / 3
    const [t, r] = shoulder[i] ?? [0.75, 0.87 * (1 - (i - shoulder.length) / rings)]
    const cap = ease((i - 8) / 4)
    const shape = mix(2.18, isMolar ? 3.08 : 2.4, ease(t * 2.35))
    for (let j = 0; j < n; j++) {
      const [a, b] = oval(j, n, shape)
      const x = a * r,
        z = b * r
      // Developmental grooves continue onto the cheek face. The rhomboid
      // upper molars also narrow at the distolingual corner.
      let flute = bell(a + (isMolar && !q.upper && q.kind === 5 ? 0.11 : 0), 0.1)
      if (!q.upper && q.kind === 5 && b > 0) flute += 0.72 * bell(a - 0.56, 0.1)
      if (!isMolar) flute = -0.58 * bell(a, 0.29) + 0.36 * bell(Math.abs(a) - 0.48, 0.13)
      flute *= ease((t - 0.16) * 1.95) * ease((Math.abs(z) - 0.54) / 0.35)
      const rhombus = q.upper && isMolar ? 0.105 * z * (1 - x * x) : 0
      const distal = q.upper && q.kind === 6 ? 0.19 : 0.075
      const u = ((x * (1 - 0.07 * ramp(-z)) + rhombus) * q.width) / 2
      const v = ((z * (1 - distal * ramp(x) ** 2 - 0.074 * flute) + (q.upper ? 0.015 : -0.041) * t) * q.depth) / 2
      const top = cap > 0 ? relief(q, x, z) : { h: 0, groove: 0 }
      const h = mix(q.height * t, top.h - 0.14 * ease((r - 0.84) * 11), cap)
      enamel(s, crownPoint(q, u, h, v), q, h / q.height, x, top.groove * cap + 0.48 * ramp(flute))
    }
    if (base !== first) s.connect(base - n, n, flip)
  }
  const last = s.xyz.length / 3 - n
  const top = relief(q, 0, 0)
  enamel(s, crownPoint(q, 0, top.h, q.depth * (q.upper ? 0.015 : -0.041) * 0.375), q, top.h / q.height, 0, top.groove)
  s.cap(last, n, !flip)
}

export function crowns(upper: boolean) {
  const s = new Surface()
  const teeth: ToothRange[] = []
  const classes: number[] = []
  for (const side of [-1, 1]) {
    for (const q of row(upper, side)) {
      if (q.fdi === 36) continue // the one continuous hero mesh occupies this socket
      const firstFace = s.index.length / 3
      const flip = side > 0 === upper
      const first = s.xyz.length / 3
      const front = q.kind < 3
      if (front) anterior(s, q, flip)
      else posterior(s, q, flip)
      enamel(s, crownPoint(q, 0, -2.5, 0), q, 0, 0)
      s.cap(first, front ? 40 : q.kind < 5 ? 44 : 56, flip)
      const type = q.kind < 2 ? 1 : q.kind === 2 ? 2 : q.kind < 5 ? 3 : 4
      while (classes.length < s.xyz.length / 3) classes.push(type)
      teeth.push({
        fdi: q.fdi,
        firstFace,
        endFace: s.index.length / 3,
        anchor: crownPoint(q, 0, q.height * 0.53, q.depth * 0.49),
      })
    }
  }
  const geometry = s.geometry()
  geometry.setAttribute('toothType', new Uint8BufferAttribute(classes, 1))
  return { geometry, teeth }
}

// A continuous sweep follows each cervical line. Its two free margins rise
// into interdental papillae; the root bulges fade into the attached gingiva.
// No separate cylinders under the teeth, and no seams at the midline.
function gumSection(q: Unit, neighbour: Unit, t: number, roundEnd: number) {
  const distance = q.center + q.width * 0.5 * t
  const mixNeighbour = q.width / (q.width + neighbour.width)
  const distanceToCentre = Math.abs(t) / 2
  const blend = ease(2 * distanceToCentre * mixNeighbour)
  const neck = (q.upper ? -1 : 1) * mix(q.neck, neighbour.neck, blend)
  const radius = 0.5 * mix(q.depth, neighbour.depth, blend)
  const endFade = 1 - ease(roundEnd * 1.9)
  const distal = q.kind === 6 && t > 0
  const scallop = scalloping(t) * endFade * (distal ? 0.23 : 1)
  const margin = neck + 0.55 + (3.14 - 0.13 * radius) * scallop
  // Shallow pairs of ridges from the molar roots, a stronger eminence
  // beneath each canine and narrow valleys between the neighbouring roots.
  const offset = Math.sin(q.fdi * 1.78) * 0.09
  const root =
    q.kind < 5 ? bell(t - offset, 0.52) * (q.kind === 2 ? 1.18 : 0.86) : 0.63 * (bell(t - 0.37, 0.34) + bell(t + 0.37, 0.34))
  const ridge = (root * ease((1 - Math.abs(t)) / 0.38) - 0.39 * scallop) * endFade
  const back = ease((distance - 13) / 24)
  const base = (q.upper ? -26.25 : -11.45) - 4.6 * back + 0.45 * Math.sin(distance * 0.14)
  const centre = mix(neck, base, 0.47)
  const end = (roundEnd * Math.PI) / 2
  const f = frame(q.side * (distance + 5.3 * Math.sin(end)), q.upper)
  // The interdental col fills the embrasure up to the proximal contact.
  // Its deepest points are sheltered from both the lights and reflections.
  const col = margin - 0.14 + (1.74 - 0.82 * back) * scallop
  const crest = col + 0.36 * back * scallop
  // [buccolingual offset, elevation, relative brightness, red saturation]
  const section: [number, number, number, number][] = [[0, col, 0.62, 1.22]]
  for (const sign of [1, -1]) {
    const lip = 0.875 * radius + 0.02 - (0.26 * radius + 0.21) * scallop
    const bulge = (sign > 0 ? 0.91 : 0.53) * ridge
    const width = 0.81 * radius + 1.14 + 0.2 * sign + bulge
    const wall = 3.45 + 0.45 * radius + 0.49 * back + 0.18 * sign
    const cross: [number, number, number, number][] = [
      [0.45 * lip, crest, 0.68, 1.18],
      [0.69 * lip, mix(crest, margin, 0.24), 0.77, 1.12],
      [lip - 0.18, margin - 0.03 + 0.37 * scallop, 0.62 + 0.18 * scallop, 1.12],
      [lip + 0.025, margin + 0.02 + 0.18 * scallop, 0.65 + 0.14 * scallop, 1.13],
      [lip + 0.17, margin + 0.12 + 0.085 * scallop, 0.8, 1.05],
      [lip + 0.37, margin + 0.14, 0.97, 0.98],
      [lip + 0.58, margin + 0.07, 1.04, 0.92],
      [lip + 0.75, margin - 0.115, 1.09, 0.88],
      [lip + 0.83, margin - 0.36, 1.06, 0.88],
      [lip + 0.84, margin - 0.63, 1.015, 0.92],
      [lip + 0.79, margin - 0.9, 0.94, 0.96],
      [mix(lip + 0.73, width, 0.13), margin - 1.18, 0.885, 1],
      [mix(lip + 0.74, width, 0.39), mix(margin - 1.32, neck - 1.62, 0.35), 0.93, 0.98],
      [mix(lip + 0.83, width, 0.78), neck - 1.54 + scallop * 0.71, 1, 0.94],
      [width, mix(neck, base, 0.219) + scallop * 0.38, 1.025, 0.92],
      [mix(width, wall + bulge, 0.46), mix(neck, base, 0.31) + scallop * 0.3, 0.985, 0.98],
      [wall + 0.95 * bulge, mix(neck, base, 0.412) + scallop * 0.24, 0.9, 1.14],
      [wall + 0.78 * bulge, mix(neck, base, 0.525), 0.84, 1.19],
      [wall + 0.24 + 0.54 * bulge, mix(neck, base, 0.655), 0.81, 1.19],
      [wall + 0.39 + 0.24 * bulge, mix(neck, base, 0.795), 0.77, 1.16],
      [wall + 0.11, mix(neck, base, 0.898), 0.71, 1.15],
      [wall - 0.61, mix(neck, base, 0.965), 0.64, 1.12],
      [wall - 1.95, mix(neck, base, 0.994), 0.56, 1.1],
    ]
    if (sign === 1) section.push(...cross, [0, base, 0.49, 1])
    else
      for (const [v, h, brightness, red] of cross.reverse()) {
        section.push([-v, h, brightness * 0.95, red])
      }
  }
  return { f, section, centre, end, ridge, neck }
}

export function gingiva(upper: boolean) {
  const s = new Surface()
  const pole = upper ? 1 : -1
  let count = 0
  for (const side of [-1, 1]) {
    const units = row(upper, side)
    const steps: [Unit, Unit, number, number][] = []
    for (const q of units) {
      const slices = q.kind >= 5 ? 26 : 20
      for (let j = 0; j < slices; j++) {
        const t = (j * 2) / slices - 1
        if (side > 0 && !q.kind && !j) continue
        const neighbour = units[q.kind + Math.sign(t)] ?? q
        steps.push([q, neighbour, t, 0])
      }
    }
    const last = units[units.length - 1]
    for (let j = 0; j < 11; j++) steps.push([last, last, 1, j / 11])
    if (side < 0) steps.reverse()
    for (const args of steps) {
      const { f, section, centre, end, ridge, neck } = gumSection(...args)
      count = section.length
      const start = s.xyz.length / 3
      for (const [v, h, brightness, red] of section) {
        const p = vertex(f, 0, -pole * mix(centre, h, Math.cos(end)), v * Math.cos(end))
        const light = brightness * (1 + 0.067 * ridge + 0.023 * Math.sin(p.x * 1.33 + p.z * 2.34 + p.y * 0.5))
        s.point(
          p,
          0.765 * light,
          (0.407 * light) / red,
          (0.397 * light) / red,
          0.71 + 0.29 * ease((brightness - 0.5) / 0.4),
          2,
          neck - h,
        )
      }
      if (start > 0) s.connect(start - count, count, !upper)
    }
  }
  const tail = s.xyz.length / 3 - count
  for (const side of [-1, 1]) {
    const units = row(upper, side)
    const last = units[units.length - 1]
    const { f, centre } = gumSection(last, last, 1, 1)
    s.point(vertex(f, 0, -pole * centre, 0), 0.61, 0.308, 0.308)
    s.cap(side < 0 ? 0 : tail, count, side > 0 === upper)
  }
  return s.geometry()
}
