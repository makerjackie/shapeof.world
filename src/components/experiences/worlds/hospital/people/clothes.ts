import * as T from 'three'
import { Batch, type Point } from '../imaging/mesh'
import { mix, smooth } from '../model'
import { section, piping, loft, white, type Section } from './surfaces'

const torso: Section[] = [
  [-.069, .195, .154, .005], [-.051, .199, .153, .005],
  [.021, .191, .139, .003], [.108, .17, .12, 0], [.194, .161, .113, -.002],
  [.248, .166, .116, .002], [.335, .178, .126, .008],
  [.398, .19, .126, .006], [.437, .19, .117, .001],
  [.468, .173, .103, -.001], [.49, .144, .09, -.004],
  [.507, .102, .079, -.004], [.515, .068, .062, -.005], [.512, .037, .03, -.005],
]
const exponent = .87

function fabric(x: number, y: number, back = false, clearance = .005): Point {
  const [w, d, z] = section(torso, y)
  const outset = Math.max(0, 1 - Math.abs(x / w) ** (2 / exponent)) ** (exponent / 2) * d
  return [x, y, z + (back ? -1 : 1) * (outset + clearance)]
}

/** The front hem gathers above the thighs. The back still covers the waist. */
function gather([x, y, z]: Point): Point {
  const low = Math.max(0, (.242 - y) / .311)
  const front = smooth(-.134, .114, z)
  return [x * (1 - .037 * low), y + low * (.026 + .122 * front), z * (1 - .056 * low)]
}

export function top(fine: boolean, seated: boolean, long: boolean, folded = false) {
  const b = new Batch()
  const rows = fine ? torso : torso.filter((_, i) => i % 2 === 0 || i === torso.length - 1)
  const hem = seated ? .074 : long ? -.205 : -.069
  const sections: Section[] = [[hem + .001, .15, .114, .005]]
  if (long && !seated) {
    sections.push([hem, .224, .161, .01], [hem + .014, .226, .164, .01])
  }
  if (seated) sections.push([hem, .182, .123, .003], [hem + .012, .183, .123, .003])
  const usable = seated ? rows.filter(row => row[0] > .1) : rows
  const all = sections.concat(usable)
  loft(b, all, fine ? 20 : 12, white, exponent, ([x, y, z], angle) => {
    const s = Math.sin(angle), c = Math.cos(angle)
    const tuck = seated ? (1 - smooth(.077, .199, y)) * (.044 * c - .041) : 0
    const drape = fine ? .0028 * Math.sin(angle * 7 + y * 3.7) * (1 - smooth(.12, .37, y)) : 0
    const p: Point = [x + drape * s, y + tuck, z + drape * c]
    return folded ? gather(p) : p
  })
  return b.geometry()
}

/** Narrow piping and a curved badge stay tangent to the chest in every pose. */
export function staff(fine: boolean, coat: boolean) {
  const b = new Batch()
  const trim = coat ? 0xb7c8ce : 0x186e76
  const points = (xy: [number, number][], lift = .006): Point[] => xy.map(([x, y]) => fabric(x, y, false, lift))
  for (const side of [-1, 1]) {
    piping(b, points([[side * .061, .506], [side * .064, .481], [side * .032, .434], [0, .398]]),
      coat ? .014 : .009, trim, fine ? 7 : 4)
  }
  if (coat) {
    piping(b, points([[0, .407], [0, .31], [0, .219], [0, .097]]), .0036, 0xafc3c6, 6)
    if (fine) for (let j = 0; j < 3; j++) b.ball(fabric(.011, .145 + j * .086), [.005, .005, .004], 0x81a0ac, 6)
  }
  const [x, y, z] = fabric(-.091, .348, false, .009)
  b.box([x, y, z], [.064, .082, .009], 0x24627b, 0, [0, -.31, 0])
  b.box([x - .002, y - .01, z + .006], [.055, .05, .004], 0xeef7ee, 0, [0, -.31, 0])
  if (fine) {
    b.box([x, y + .045, z], [.019, .026, .01], 0xb3c0ba)
    b.box([x - .015, y - .008, z + .005], [.018, .022, .005], 0x7ab7b1, 0, [0, -.31, 0])
    for (const dy of [0, .011]) b.box([x + .009, y - dy, z + .014], [.017, .004, .003], 0x638e94, 0, [0, -.31, 0])
    piping(b, points([[.04, .202], [.099, .202], [.143, .202]]), .004, trim, 5)
    piping(b, points([[.04, .199], [.042, .124], [.102, .118], [.14, .13], [.143, .199]]), .002, trim)
    piping(b, points([[.093, .187], [.093, .241]]), .006, 0x4a7fa4, 3)
    if (coat) {
      // Rubber stethoscope tubing, ear olives and metal chestpiece.
      piping(b, points([[-.087, .317], [-.125, .407], [-.096, .483], [-.069, .512]], .027), .005, 0x304861, 8)
      piping(b, points([[.06, .512], [.105, .448], [.126, .388], [.1, .33]], .017), .005, 0x304861, 8)
      for (const sign of [-1, 1]) {
        piping(b, points([[.1, .33], [.1 + sign * .026, .3], [.1 + sign * .019, .275]], .017), .0034, 0xb4c7cd)
      }
      b.ball(fabric(-.087, .315, false, .027), [.021, .021, .008], 0x39586b, 10, [0, -.3, 0])
      b.ball(fabric(-.087, .315, false, .034), [.016, .016, .005], 0xc2ced0, 10, [0, -.3, 0])
    }
  }
  return b.geometry()
}

export function patientJacket(fine: boolean, color?: number, folded = false) {
  const b = new Batch()
  if (color !== undefined) b.add(top(fine, false, false, folded), color)
  // The hood lies against the back, with its opening gathered around the shoulders.
  loft(b, [
    [.278, .014, .008, -.107], [.299, .074, .019, -.118], [.346, .118, .031, -.121],
    [.403, .14, .044, -.118], [.46, .132, .049, -.101], [.489, .098, .038, -.082],
    [.493, .056, .02, -.062],
  ], fine ? 20 : 10, 0xd76f2a, .92)
  loft(b, [
    [.473, .084, .087, -.001], [.487, .117, .103, -.002], [.507, .113, .095, -.001],
    [.536, .082, .076, -.005], [.533, .055, .052, -.005],
  ], fine ? 20 : 12, 0xffc45a, .97, ([x, y, z], a) => [x, y + Math.sin(2 * a + 1) * .006, z])
  const line = (xy: [number, number][], back = false, lift = .007) => xy.map(([x, y]) => {
    const p = fabric(x, y, back, lift)
    return folded ? gather(p) : p
  })
  if (fine) {
    piping(b, line([[0, -.05], [0, .035], [0, .134], [0, .24], [0, .341], [0, .415], [0, .49]]), .0048, 0xfcd49c, 12)
    for (const side of [-1, 1]) {
      piping(b, line([[.075 * side, .114], [.122 * side, .158], [.133 * side, .176]]), .0045, 0xbd5b2a)
      piping(b, line([[.05 * side, .48], [.054 * side, .431], [.064 * side, .382]], false, .012), .0028, 0xffefd2)
    }
    b.box([0, .439, .127], [.011, .031, .009], 0xa77640)
  }
  const strap = 0x694331
  const cross: Point[] = line([[-.121, .497], [-.118, .45], [-.072, .355], [.004, .248]], false, .013)
  const back: Point[] = [[-.121, .474, .082], [-.124, .502, -.003], [-.119, .486, -.074],
    [-.105, .435, -.154], [-.07, .367, -.161], [-.013, .263, -.131]]
  if (folded) {
    cross.push([.049, .212, .131], [.075, .194, .153])
    back.push([.106, .185, -.097], [.161, .145, -.036], [.173, .145, .071], [.152, .162, .14])
  } else {
    cross.push(...line([[.102, .115], [.148, .035]], false, .013))
    back.push([.093, .102, -.116], [.167, .009, -.074], [.189, -.007, .035], [.178, -.005, .099])
  }
  piping(b, cross, .013, strap, 14)
  piping(b, back, .012, strap, 20)
  // The bag moves as one rigid piece from the hip onto the lap.
  const bag = (x: number, y: number, z: number): Point => folded ? [x - .067, y + .174, z + .024] : [x, y, z]
  b.box(bag(.15, -.008, .144), [.18, .147, .08], 0x724833, .023, [.016, .246, -.077])
  b.box(bag(.154, .021, .176), [.181, .091, .036], 0x995e3f, .014, [.016, .246, -.077])
  b.box(bag(.162, -.009, .198), [.036, .029, .009], 0xe3b879, .003, [.016, .246, -.077])
  return b.geometry()
}

/** The one moving jacket has matching topology in both poses. Only its
 * positions and normals change during a sit/stand transition. */
export function waitingJacket(fine: boolean, color: number) {
  const geometry = patientJacket(fine, color)
  const folded = patientJacket(fine, color, true)
  const channels = ['position', 'normal'].map(name => {
    const attribute = geometry.getAttribute(name) as T.BufferAttribute
    attribute.setUsage(T.DynamicDrawUsage)
    return { attribute, rest: attribute.array.slice(), target: folded.getAttribute(name).array }
  })
  let last = 0
  function fit(amount: number) {
    if (amount === last) return
    for (const { attribute, rest, target } of channels) {
      const live = attribute.array
      for (let k = 0; k < live.length; k++) live[k] = mix(rest[k], target[k], amount)
      attribute.needsUpdate = true
    }
    last = amount
  }
  return { geometry, fit }
}

export function shoe(fine: boolean) {
  const b = new Batch()
  const rows: Section[] = [
    [0, .049, .121, .049], [.005, .057, .128, .049], [.025, .058, .13, .049],
    [.031, .056, .127, .049], [.05, .055, .12, .048], [.059, .049, .103, .031],
    [.082, .047, .075, .005], [.098, .045, .063, -.004], [.107, .036, .045, -.005],
  ]
  const last = (p: Point, a: number): Point => [p[0] * mix(.88, 1.05, .5 + .5 * Math.cos(a)), p[1] + smooth(.115, .179, p[2]) * .012, p[2]]
  loft(b, fine ? rows.slice(0, 4) : [rows[0], rows[2]], fine ? 12 : 8, 0xbcc5c7, .77, last)
  loft(b, fine ? rows.slice(3) : [rows[2], rows[4], rows[7], rows[8]], fine ? 12 : 8, white, .82, last)
  if (fine) {
    for (const z of [.063, .083, .103]) {
      const h = .105 - .467 * z
      piping(b, [[-.034, h - .009, z], [0, h + .005, z], [.034, h - .009, z]], .0027, 0xc0cbd2, 4)
    }
    for (const side of [-1, 1]) {
      piping(b, [[side * .043, .078, -.021], [side * .055, .046, .039], [side * .053, .045, .081]], .004, 0x8098a5, 4)
    }
  }
  return b.geometry()
}
