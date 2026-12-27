import { CatmullRomCurve3, Vector3, type BufferGeometry } from 'three'
import { cord, oval, rings, signedPower, type Point } from './mesh'

export type Tissue = 'skin' | 'lung' | 'viscera' | 'bone' | 'section'
export type AddPart = (part: BufferGeometry, tissue: Tissue, tint: number, grey?: number) => void
type Side = -1 | 1
const sides = [-1, 1] as const
const bone = 0xf5e4bf, cartilage = 0xaed8cc, airway = 0xe6e2bd
const arterial = 0xe76e55, venous = 0x4396ae
const square = (x: number) => x * x

/** Smooth neighbouring cross-sections. The first element in each row is its height. */
function blend(rows: number[][], y: number) {
  let i = 0
  while (i + 2 < rows.length && rows[i + 1][0] < y) i++
  const a = rows[Math.max(i - 1, 0)], b = rows[i], c = rows[i + 1], d = rows[Math.min(i + 2, rows.length - 1)]
  const span = c[0] - b[0]
  const t = Math.max(0, Math.min(1, (y - b[0]) / span)), u = 1 - t
  return b.map((v, j) => v * u * u * (1 + 2 * t) + c[j] * t * t * (1 + 2 * u)
    + span * t * u * (u * (c[j] - a[j]) / (c[0] - a[0]) - t * (d[j] - b[j]) / (d[0] - b[0])))
}

// y, lateral radius, anterior/posterior radius, x centre, z centre.
function loft(profile: number[][], rows = 28, columns = 30, exponent = .88) {
  const lower = profile[0][0], upper = profile[profile.length - 1][0]
  const table = Array.from({ length: rows }, (_, i) => blend(profile, lower + (upper - lower) * i / (rows - 1)))
  return rings(rows, columns, (row, a) => {
    const [y, width, depth, x, z] = table[row]
    const lateral = width * signedPower(Math.cos(a), exponent)
    const longitudinal = -depth * signedPower(Math.sin(a), exponent)
    const relief = rows >= 32 ? (
      -.095 * Math.exp(-square(lateral / .148)) + .025 * Math.exp(-square((Math.abs(lateral) - .441) / .267))
    ) * Math.exp(-square((y - .42) / 1.11)) : 0
    return [x + lateral, y, z + longitudinal * (1 + relief)]
  })
}

const envelope = [
  [-1.755, 1.08, .759, 0, -.026], [-1.35, 1.158, .814, 0, -.024],
  [-.86, 1.315, .867, 0, -.024], [-.31, 1.405, .918, 0, -.018],
  [.22, 1.472, .909, 0, -.025], [.66, 1.494, .864, 0, -.043],
  [1.02, 1.548, .803, 0, -.088], [1.175, 1.512, .757, 0, -.096],
  [1.308, 1.293, .696, 0, -.105], [1.475, .772, .573, 0, -.112],
  [1.612, .521, .501, 0, -.11], [1.755, .461, .463, 0, -.097],
]

function thorax(add: AddPart) {
  add(loft(envelope, 52, 50, .82), 'skin', 0x75dcd9, 108)
  // Soft tissues that appear in the greyscale image but are suppressed in the 3-D rendering.
  add(loft(envelope.map(([y, rx, rz, x, z]) => [y, rx * .935, rz * .916, x, z]), 32, 32, .83), 'section', 0, 137)
  for (const s of sides) {
    add(oval([s * .323, -.12, -.672], [.238, 1.09, .117], 18, [0, 0, s * .047]), 'section', 0, 152)
    add(oval([s * .587, .583, .561], [.525, .415, .108], 20, [-.12, s * .327, 0]), 'section', 0, 155)
    add(oval([s * .634, -.07, -.688], [.279, .893, .056], 18, [-.012, -s * .212, 0]), 'section', 0, 119)
    add(oval([s * .374, .092, -.739], [.159, 1.045, .062], 18, [0, -s * .083, 0]), 'section', 0, 164)
    add(oval([s * 1.213, .111, -.159], [.086, .652, .331], 16, [.087, s * .188, -.084 * s]), 'section', 0, 155)
    add(oval([s * .628, -.151, .575], [.396, .826, .096], 20, [.053, s * .181, -.057 * s]), 'section', 0, 151)
    add(oval([s * .209, -.931, .681], [.136, .67, .056], 16, [-.043, s * .089, 0]), 'section', 0, 149)
    add(oval([s * 1.207, 1.01, -.09], [.24, .29, .333], 16, [.1, 0, s * .21]), 'section', 0, 152)
  }
  add(oval([-.46, -1.36, -.01], [.62, .753, .619], 22, [0, .23, -.25]), 'section', 0, 158)
  add(oval([.49, -1.414, -.18], [.464, .61, .424], 16), 'section', 0, 146)
}

// The left lung is narrower, with a concavity to accommodate the heart.
// Each pair of lung bases reaches farther down at the back than at the front.
const lungRows = [
  [-1.16, .587, .587, -.474, 0], [-1.077, .343, .805, -.451, .11],
  [-.936, .237, .94, -.413, .179], [-.747, .167, 1.021, -.279, .358],
  [-.551, .114, 1.084, -.131, .523], [-.308, .102, 1.119, -.058, .596],
  [-.035, .107, 1.128, -.041, .629], [.25, .117, 1.09, -.041, .598],
  [.474, .144, 1.018, -.066, .545], [.724, .175, .946, -.087, .464],
  [.94, .209, .797, -.134, .368], [1.078, .273, .686, -.164, .26],
  [1.179, .338, .55, -.154, .127], [1.21, .44, .44, -.163, 0],
]

function lungPoint(s: Side, profile: number[], angle: number): Point {
  const [y, inner, outer, cz, depth] = profile
  const u = (signedPower(Math.cos(angle), .845) + 1) / 2
  const front = -signedPower(Math.sin(angle), .81)
  const notch = Math.exp(-square((y + .275) / .527))
  const offset = (s === 1 ? .48 : .19) * notch * Math.exp(-square((front - .48) / .786)) + .087 * square(front)
  const x = inner * (1 - u) + outer * u + offset * Math.pow(1 - u, 1.38) * Math.min(1, depth * 5)
  return [s * x, y, cz + front * depth * (1 - .108 * square(u)) - .033 * notch * (1 - u)]
}

function lungs(add: AddPart) {
  const rows = Array.from({ length: 44 }, (_, i) => blend(lungRows, -1.16 + i * 2.37 / 43))
  for (const s of sides) {
    add(rings(rows.length, 36, (i, a) => lungPoint(s, rows[i], a), s === -1), 'lung', s === -1 ? 0x2494b4 : 0x37b5be, 36)
    const fissure = (start: number, end: number, top: number, bottom: number) => {
      const line = Array.from({ length: 14 }, (_, i) => {
        const u = i / 13
        return lungPoint(s, blend(lungRows, top + (bottom - top) * u), start * (1 - u) + end * u)
      })
      add(cord(line, .008, 22, 4), 'lung', 0x88dedc, 49)
    }
    fissure(1.83, -1.51, .675, -.697)
    if (s === -1) fissure(.08, -1.86, -.026, -.165)
  }
}

function diaphragm(add: AddPart) {
  // A thin, closed double dome beneath the lungs, dipping down towards the spine.
  add(rings(26, 56, (i, a) => {
    const r = Math.min(i, 25 - i) / 12
    const x = 1.043 * r * Math.cos(a), z = -.669 * r * Math.sin(a)
    const y = -.687 - .331 * r * r + .364 * z - .227 * z * z
      - .133 * Math.exp(-square(x / .233)) - .071 * x + (i > 12 ? -.026 : 0)
    return [x, y, z]
  }, true), 'lung', 0xad7a89, 164)
}

function vessels(add: AddPart) {
  const tube = (path: Point[], r: number, tint: number, grey = 158) =>
    add(cord(path, r, path.length * 4, 10), 'viscera', tint, grey)
  // Descending aorta at the patient's left, with its arch curving backwards.
  tube([[.168, -1.752, -.261], [.206, -.63, -.264], [.215, .188, -.267], [.162, .587, -.2],
    [.084, .652, -.012], [-.019, .533, .149], [-.055, .13, .166], [.061, -.079, .157]], .085, arterial)
  for (let i = 0; i < 3; i++) {
    const x = (i - 1) * .16
    tube([[.043 + i * .043, .604, .092 - .102 * i], [x, .888, .11 - .12 * i],
      [x * 1.29, 1.32, .047 - .093 * i], [x * 1.07, 1.756, .041 - .066 * i]], .03, arterial)
  }
  tube([[-.125, -1.69, -.163], [-.149, -.851, -.115], [-.13, -.277, .079],
    [-.172, .055, .135], [-.199, .462, .109], [-.264, .932, .083]], .071, venous, 149)
  tube([[-.201, .736, .106], [.122, .829, .193], [.322, .962, .142]], .049, venous, 148)
  for (const s of sides) {
    tube([[.068, -.11, .339], [.148, .146, .253], [s * .239, .198, .089], [s * .48, .061, -.023]], .067, venous)
    tube([[.005, -.202, .11], [s * .206, -.013, .052], [s * .449, -.058, -.115]], .045, arterial)
  }
}

function heart(add: AddPart) {
  const model = [
    [-.762, 0, 0, .319, .363], [-.727, .125, .074, .305, .359],
    [-.614, .272, .171, .245, .318], [-.431, .381, .262, .163, .286],
    [-.235, .411, .315, .105, .243], [-.061, .349, .278, .065, .222],
    [.078, .246, .18, .049, .175], [.119, 0, 0, .037, .152],
  ]
  add(loft(model, 33, 32, .993), 'viscera', 0xd85548, 168)
  add(oval([-.156, -.125, .132], [.192, .219, .184], 20), 'viscera', 0xaf4940, 156)
  add(oval([.157, -.066, .057], [.212, .187, .155], 20), 'viscera', 0xc35141, 161)
  // Follow the loft itself so the coronary branches stay on its surface in every view.
  const coronary: [number, number][][] = [
    [[.096, .077], [-.086, .267], [-.268, .34], [-.43, .313], [-.625, .372], [-.728, .112]],
    [[-.086, .267], [-.137, -.18], [-.181, -.586], [-.247, -.96]],
    [[-.268, .34], [-.324, .123], [-.412, -.091], [-.489, -.511]],
    [[-.43, .313], [-.538, .083], [-.63, -.413]],
    [[-.268, .34], [-.31, .639], [-.382, .853], [-.496, .923]],
    [[-.137, -.18], [-.218, -.247], [-.346, -.498]],
    [[-.43, .313], [-.481, .692], [-.552, .813]],
  ]
  coronary.forEach((path, i) => {
    const points: Point[] = path.map(([y, u]) => {
      const [, w, d, x, z] = blend(model, y)
      return [x + u * w, y, z + d * Math.sqrt(1 - u * u) + .001]
    })
    add(cord(points, u => (i === 0 ? .023 : .016) * (1 - .77 * u), 12, 6), 'viscera', 0xfba771, 177)
  })
}

function bronchi(add: AddPart) {
  // Constrain peripheral branches to the same pleural cross-section used by the image stack.
  function internal(s: Side, x: number, y: number, z: number): Point {
    y = Math.max(-1.04, Math.min(1.089, y))
    const row = blend(lungRows, y)
    const u = Math.max(-.803, Math.min(.803, (z - row[3]) / row[4]))
    const a = Math.asin(-signedPower(u, 1 / .81))
    const [outside, , zo] = lungPoint(s, row, a)
    const [inside, , zi] = lungPoint(s, row, Math.PI - a)
    const f = Math.max(.112, Math.min(.872, (x * s - inside) / (outside - inside)))
    return [inside + f * (outside - inside), y, zi + f * (zo - zi)]
  }
  const passage = (path: Point[], r: number, rEnd: number, sides = 10) => {
    const size = (u: number) => r + (rEnd - r) * u
    const steps = path.length * 3
    add(cord(path, size, steps, sides), 'viscera', airway, 164)
    if (r > .04) add(cord(path, u => size(u) * .716, steps, sides), 'section', 0, 15)
  }
  passage([[-.01, 1.79, .026], [-.008, 1.18, -.025], [.015, .716, -.073], [0, .364, -.081]], .079, .085, 16)
  for (let i = 0; i < 21; i++) {
    const y = 1.72 - .062 * i
    const z = .026 - .109 * Math.min(1, (1.8 - y) / 1.22)
    const x = Math.sin((1.162 - y) * 3.17) * .012
    add(oval([x, y, z], [.086, .012, .089], 11), 'viscera', 0xb0cebf)
  }
  for (const s of sides) {
    const mirror = (p: Point): Point => [p[0] * s, p[1], p[2]]
    const fork: Point = [.374, s === -1 ? .093 : .163, -.126]
    passage([[0, .371, -.084], mirror([.18, s === -1 ? .238 : .274, -.099]), mirror(fork)], .073, .055)
    for (let branch = 0; branch < 11; branch++) {
      const a = branch * 2.397 + s * .439, depth = Math.sin(a)
      const x = .627 + .326 * Math.cos(a), z = -.073 + .455 * depth
      const up = branch % 2 === 0
      const origin: Point = [s * .44, up ? .045 : .019, -.085]
      const bend = internal(s, .551 + .175 * Math.cos(a), -.054 + .07 * depth, -.121 + .306 * depth)
      const crossing = internal(s, x, up ? .079 : -.226, z)
      const end = internal(s, x + .067 * Math.sin(a), up ? .523 : -.582, z + .064 * Math.cos(a))
      add(cord([origin, bend, crossing, end], u => .024 - .018 * u, 10, 6), 'viscera', 0x62bbcc, 153)
      for (const direction of sides) {
        const offset = internal(s, x + direction * .076, .107 * direction, z + direction * .134)
        const tail = internal(s, x + direction * .148, up ? .259 : -.376, z + direction * .202)
        add(cord([bend, offset, tail], u => .014 - .01 * u, 7, 4), 'viscera', 0xa5d8d8, 139)
      }
    }
    const twigs: [Point, Point, Point, Point][] = [
      [[.471, .472, -.11], [.456, 1.047, -.149], [.659, .846, -.229], [.314, .799, -.041]],
      [[.606, .261, .161], [.822, .401, .131], [.631, .514, .276], [.693, .051, .409]],
      [[.739, .048, -.298], [.841, .258, -.366], [.977, -.138, -.192], [.599, .054, -.532]],
      [[.654, -.228, .104], [.945, -.211, .146], [.756, -.476, .229], [.855, -.068, .313]],
      [[.619, -.422, -.237], [.928, -.613, -.257], [.711, -.803, -.086], [.452, -.703, -.323]],
      [[.541, -.328, -.434], [.388, -.834, -.492], [.711, -.938, -.393], [.816, -.391, -.415]],
    ]
    for (const [branch, tip1, tip2, tip3] of twigs) {
      const mid: Point = [(branch[0] + fork[0]) / 2 - .031, (branch[1] + fork[1]) / 2, (branch[2] + fork[2]) / 2]
      passage([mirror(fork), mirror(mid), mirror(branch)], .039, .024, 7)
      add(cord([mirror([.361, .025, -.071]), mirror([mid[0] - .07, mid[1], mid[2] - .046]),
        mirror([branch[0] - .061, branch[1] - .025, branch[2] - .041])], u => .033 - .016 * u,
      9, 7), 'viscera', venous, 156)
      for (const tip of [tip1, tip2, tip3]) {
        const bend: Point = [(branch[0] + tip[0]) / 2, (branch[1] + tip[1]) / 2, (branch[2] + tip[2]) / 2 + .033]
        passage([mirror(branch), mirror(bend), mirror(tip)], .022, .006, 6)
        const vascular: Point[] = [
          [branch[0] - .061, branch[1] - .025, branch[2] - .041],
          [bend[0] - .065, bend[1] + .051, bend[2] - .062],
          [tip[0] - .051, tip[1], tip[2] + .02],
        ]
        add(cord(vascular.map(mirror), u => .014 - .007 * u, 8, 6), 'viscera', 0x50a8bc, 149)
        // Small branches give the axial plane cross-sections of varying diameter and angle.
        for (let twig = 0; twig < 3; twig++) {
          const a = tip[0] * 25 + tip[1] * 19 + tip[2] * 37 + twig * 2.1
          const f = .153 + .297 * twig
          const base = vascular[1].map((v, k) => v + f * (vascular[2][k] - v)) as Point
          const close = internal(s, base[0] + .091 * Math.cos(a), base[1] + .108 * Math.sin(a), base[2] + .087 * Math.sin(a + 1))
          const far = internal(s, base[0] + .236 * Math.cos(a), base[1] + .22 * Math.sin(a), base[2] + .176 * Math.sin(a + .74))
          add(cord([mirror(base), close, far], u => .012 - .009 * u, 4, 4), 'viscera', 0x85c9cf, 139)
          const tail = internal(s, tip[0] + .051 * Math.sin(a), base[1] + .094 * Math.cos(a), base[2] - .12 * Math.cos(a))
          add(cord([close, tail], u => .008 - .006 * u, 2, 3), 'viscera', 0xb2e0d5, 123)
        }
        for (const direction of sides) {
          const outer: Point = [tip[0] + direction * .071, tip[1] * .907, tip[2] * .834 - direction * .077]
          const origin: Point = [bend[0] * .475 + tip[0] * .525, bend[1] * .475 + tip[1] * .525, bend[2] * .475 + tip[2] * .525]
          add(cord([mirror(origin), mirror(outer)], u => .011 - u * .008, 3, 4), 'viscera', 0x9ccfc4, 138)
        }
      }
    }
  }
}

const vertebra = (i: number) => 1.225 - .223 * i
const back = (y: number) => -.491 - .042 * Math.cos((y - .37) * 2.15)
  + .168 * Math.min(1, Math.max(0, (y - 1.215) / .422))
function spine(add: AddPart) {
  for (let i = -2; i <= 13; i++) {
    const y = vertebra(i), z = back(y), width = .11 + .0035 * i
    add(loft([
      [y - .095, 0, 0, 0, z], [y - .086, width, .102, 0, z],
      [y, width * .93, .097, 0, z], [y + .086, width, .103, 0, z],
      [y + .095, 0, 0, 0, z],
    ], 9, 12, .7), 'bone', bone, 229)
    if (i < 13) add(oval([0, y - .108, z], [width * .91, .039, .091], 10), 'bone', cartilage, 165)
    for (const s of sides) {
      add(cord([[s * .079, y, z - .011], [s * .099, y, z - .112], [s * .061, y, z - .166],
        [0, y - .019, z - .187]], u => .034 + .006 * u, 7, 6, 1.34), 'bone', bone, 226)
      add(oval([s * .123, y, z - .123], [.096, .044, .043], 10, [0, s * .393, 0]), 'bone', bone, 232)
    }
    add(cord([[0, y, z - .154], [0, y - .059, z - .219], [0, y - .103, z - .251]],
      u => .041 - .013 * u, 5, 6), 'bone', bone, 237)
  }
}

/**
 * The rib is a curved, flattened strip. Carry its superior edge along the
 * thoracic wall, with a wider joint, narrow neck and shallow costal groove.
 */
function ribShape(path: Point[], number: number, s: Side) {
  const curve = new CatmullRomCurve3(path.map(p => new Vector3(...p)))
  const count = 39
  const points = curve.getSpacedPoints(count)
  const frames = points.map((p, i) => {
    const direction = curve.getTangentAt(i / count)
    const superior = new Vector3(0, 1, 0).addScaledVector(direction, -direction.y).normalize()
    const radial = superior.clone().cross(direction)
    return { p, superior, radial }
  })
  return rings(count + 3, 11, (row, a) => {
    const i = Math.max(0, Math.min(count, row - 1)), u = i / count
    const { p, superior, radial } = frames[i]
    const joint = Math.exp(-square(u / .071)) + .74 * Math.exp(-square((u - .126) / .039))
    const neck = Math.exp(-square((u - .073) / .027))
    const end = Math.exp(-square((u - 1) / .087))
    const taper = number > 9 ? 1 - .571 * Math.pow(u, 2) : 1
    const depth = (.024 + .016 * joint - .006 * neck + .007 * end) * (number === 0 ? 1.33 : 1)
    const height = (.046 + .006 * joint + .008 * end) * (number === 0 ? .784 : 1)
    const groove = Math.exp(-square((Math.sin(a) + .527) / .317)) * Math.max(-s * Math.cos(a), 0)
    const radius = row === 0 || row === count + 2 ? 0 : taper
    const horizontal = radius * depth * (Math.cos(a) + s * .289 * groove)
    const vertical = radius * height * signedPower(Math.sin(a), .923)
    return [p.x + horizontal * radial.x + vertical * superior.x, p.y + vertical * superior.y,
      p.z + horizontal * radial.z + vertical * superior.z]
  })
}

function chestWall(add: AddPart) {
  add(loft([
    [-.58, .004, .009, 0, .661], [-.412, .055, .033, 0, .694], [-.287, .091, .052, 0, .697],
    [-.214, .076, .04, 0, .701], [-.169, .079, .049, 0, .715],
    [.024, .07, .046, 0, .71], [.069, .081, .054, 0, .706], [.177, .071, .043, 0, .687],
    [.263, .084, .047, 0, .684], [.421, .071, .05, 0, .681], [.471, .079, .05, 0, .678],
    [.625, .091, .045, 0, .653], [.744, .143, .046, 0, .616],
    [.918, .154, .052, 0, .521], [.961, .082, .044, 0, .494], [.98, 0, 0, 0, .488],
  ], 44, 15, .674), 'bone', bone, 233)
  const widths = [.91, 1.03, 1.135, 1.195, 1.24, 1.252, 1.23, 1.187, 1.13, 1.058, .938, .736]
  for (const s of sides) {
    add(cord([[s * .089, .913, .517], [s * .329, 1.046, .531], [s * .741, 1.161, .425],
      [s * .972, 1.186, .317], [s * 1.196, 1.172, .253]], u => .047 + .023 * Math.pow(Math.cos(Math.PI * u), 4),
      24, 8), 'bone', bone, 238)
    add(loft([
      [.107, 0, 0, s * .769, -.732], [.411, .088, .028, s * .789, -.709],
      [.822, .193, .041, s * .909, -.637], [1.067, .243, .067, s * .94, -.531],
      [1.158, .184, .086, s * .961, -.421], [1.211, 0, 0, s * 1.015, -.29],
    ], 16, 13), 'bone', bone, 224)
    // Acromion, communicating with the lateral end of the clavicle.
    add(cord([[s * .743, .874, -.653], [s * .96, .997, -.626], [s * 1.115, 1.141, -.473],
      [s * 1.229, 1.189, -.244], [s * 1.237, 1.205, .036], [s * 1.186, 1.181, .236]],
    u => .036 + .033 * u, 21, 8, .813), 'bone', bone, 228)
    add(oval([s * 1.12, 1.041, -.32], [.062, .124, .081], 14, [0, s * .744, 0]), 'bone', bone, 229)
    let previousCartilage: Point = [0, 0, 0]
    for (let i = 0; i < 12; i++) {
      const y = vertebra(i), w = widths[i] * s, z = back(y)
      const lift = Math.max(0, 3 - i) * .039
      const rib: Point[] = [
        [s * .091, y, z], [s * .208, y + .018, z - .103], [w * .524, y + .007, -.699 + lift * .2],
        [w * .823, y - .079, -.522 + lift * .09], [w, y - .19, -.124], [w * .965, y - .287, .235 - lift],
        [w * .781, y - .372, .483 - lift], [w * .512, y - .39, .61 - lift],
      ]
      if (i >= 7 && i < 10) {
        rib[6] = [w * (.81 + .022 * (i - 7)), y - .353, .421 - .036 * (i - 7)]
        rib[7] = [w * (.561 + .074 * (i - 7)), y - .398, .588 - .068 * (i - 7)]
      }
      if (i > 9) {
        rib.length = i === 10 ? 5 : 4
        rib.push([w * .96, y - .278, i === 10 ? .023 : -.298])
      }
      add(ribShape(rib, i, s), 'bone', bone, 239)
      if (i >= 10) {
        const tip = rib[rib.length - 1]
        add(oval(tip, [.016, .024, .024], 9), 'bone', cartilage, 181)
        continue
      }
      const end = rib[rib.length - 1]
      const joint: Point = i < 7 ? [s * .062, .868 - .207 * i, [.55, .64, .678, .693, .707, .706, .69][i]] : previousCartilage
      const midway: Point = i < 6 ? [w * .317, y - .354, .657 - lift] :
        [s * (.241 + .104 * (i - 6)), y - .355, .667 - .041 * (i - 6)]
      add(cord([end, midway, joint], u => .025 + .008 * Math.pow(2 * u - 1, 4), 12, 8, 1.47), 'bone', cartilage, 178)
      previousCartilage = midway
    }
  }
}

export function buildAnatomy(add: AddPart) {
  thorax(add)
  lungs(add)
  diaphragm(add)
  heart(add)
  vessels(add)
  bronchi(add)
  chestWall(add)
  spine(add)
}
