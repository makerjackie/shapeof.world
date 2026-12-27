import { Batch, type Point } from '../imaging/mesh'
import { mix, smooth } from '../model'
import { loft, section, surface, piping, white, type Section } from './surfaces'

const skull: Section[] = [
  [-.119, .009, .009, .051], [-.114, .034, .043, .043], [-.094, .057, .07, .026],
  [-.066, .073, .089, .012], [-.042, .08, .103, .004], [-.027, .085, .107, 0],
  [-.011, .088, .109, -.003], [.004, .089, .11, -.006], [.027, .09, .108, -.008],
  [.056, .086, .102, -.008], [.082, .077, .09, -.007], [.105, .059, .066, -.006],
  [.12, .034, .038, -.005], [.126, .001, .001, -.005],
]
const simple = skull.filter((_, i) => i === 13 || !(i % 2))

function nose(y: number, c: number) {
  return smooth(.932, 1, c) * .016 * smooth(-.055, -.027, y) * (1 - smooth(-.027, .025, y))
}

function skinZ(x: number, y: number) {
  const [w, d, z] = section(skull, y)
  const c = Math.sqrt(Math.max(0, 1 - (x / w) ** 2))
  return z + c * d + nose(y, c)
}

export function head(fine: boolean) {
  const b = new Batch()
  // A continuous jaw, cheek and bridge profile. The lips and brows lie on the skin.
  loft(b, fine ? skull : simple, fine ? 28 : 12, white, 1, ([x, y, z], a) =>
    [x, y, z + nose(y, Math.cos(a))])
  loft(b, [[-.191, .065, .065, -.008], [-.146, .054, .054, -.01], [-.073, .052, .054, -.008],
    [-.047, .061, .059, -.008]], fine ? 14 : 8, 0xf4e5df)
  for (const side of [-1, 1]) {
    b.ball([side * .084, -.025, -.003], [.013, .026, .019], 0xffede9, fine ? 9 : 5)
    const x = side * .034
    b.ball([x, .002, skinZ(x, .002)], [.0093, .0057, .0044], 0x2b2627, fine ? 9 : 5, [0, .44 * side, 0])
    if (!fine) continue
    b.ball([side * .093, -.027, .001], [.0045, .014, .01], 0xeaaba1, 7)
    const brow: Point[] = []
    for (const [d, y] of [[.018, .021], [.037, .025], [.052, .019]]) brow.push([side * d, y, skinZ(d, y) + .001])
    piping(b, brow, .0027, 0x463c36, 5)
  }
  if (fine) {
    const lip: Point[] = [-2, -1, 0, 1, 2].map(k => {
      const x = k * .009, y = -.062 + .001 * k ** 2
      return [x, y, skinZ(x, y) + .001]
    })
    piping(b, lip, .002, 0xac6357, 6)
  }
  return b.geometry()
}

/** The mesh starts just inside the skin and folds out over a curved hairline.
 * No skull/hairstyle overlap along the silhouette. */
export function hair(fine: boolean, style: 'short' | 'bun' | 'cap') {
  const b = new Batch(), cap = style === 'cap', tied = style === 'bun'
  const steps = fine ? 10 : 6
  const scalp = (a: number, f: number): Point => {
    const c = Math.cos(a), s = Math.sin(a)
    const front = smooth(.17, .74, c), back = smooth(-.09, .72, -c)
    const fringe = cap ? 0 : .008 * Math.sin(a * 4 - .6) * front - .012 * smooth(.79, .97, s) * Math.max(0, c)
    const line = (cap ? .011 : -.003) + front * (cap ? .05 : tied ? .073 : .057)
      - back * (cap ? .064 : tied ? .074 : .061) + fringe
    const y = mix(line, .126, Math.sin(Math.max(0, f) * Math.PI / 2))
    const [w, d, z] = section(skull, y)
    const edge = f < 0 ? -.004 : (.009 + (cap ? .013 : .002) + (tied ? back * .005 : 0)) *
      Math.cos(f * Math.PI / 2) * (.49 + .51 * smooth(0, .14, f))
    const crown = (cap ? .018 : .01) * smooth(.01, .82, f)
    const wave = (cap ? .0021 : .0011) * Math.sin(a * (cap ? 12 : 9) + f * 1.7) * Math.sin(Math.PI * Math.max(0, f))
    return [(w + edge + wave) * s, y + crown + wave, z + (d + edge + wave) * c]
  }
  b.add(surface(steps + 2, fine ? 28 : 14, (i, a) => scalp(a, (i - 1) / steps)), white,
    (x, y, z) => .78 + .22 * smooth(-.055, .11, y) - .04 * Math.sin(x * 102 + z * 43))
  if (cap) {
    const band = surface(3, fine ? 24 : 12, (j, a) => {
      const [x, y, z] = scalp(a, j * .027)
      return [x * 1.034, y - .001, z * 1.034]
    })
    b.add(band, 0xb2ddd9)
    if (fine) {
      for (const side of [-1, 1]) {
        piping(b, [[0, -.027, -.118], [side * .013, -.052, -.112], [side * .018, -.087, -.093]], .005, 0xd3ede6, 5)
      }
    }
  } else if (tied) {
    b.ball([0, .075, -.108], [.057, .055, .056], 0xf7eded, fine ? 14 : 9, [.19, .09, .2])
    if (fine) {
      b.ball([.013, .074, -.128], [.042, .047, .037], 0xe2d9d2, 11, [.25, .15, -.49])
      for (const side of [-1, 1]) {
        const strand: Point[] = []
        for (let k = 0; k < 6; k++) {
          const [x, y, z] = scalp(side * (.56 + k * .409), .073 + k * .072)
          strand.push([x, y, z])
        }
        piping(b, strand, .0033, 0xd5c6c1, 10)
      }
    }
  }
  return b.geometry()
}

export function mask(fine: boolean) {
  const b = new Batch()
  const fold = (f: number, u: number): Point => {
    const x = (u * 2 - 1) * .076, edge = Math.abs(u * 2 - 1)
    const y = mix(-.104 + .042 * edge ** 1.4, -.012 - .01 * edge, f)
    const seam = .115 - edge ** 2 * .061 + Math.sin(f * Math.PI) * .009
    const z = Math.max(seam, skinZ(x, y) + .006)
    return [x, y, z]
  }
  b.add(surface(fine ? 9 : 4, fine ? 15 : 7, (j, u) => fold(j / (fine ? 8 : 3), u), false),
    0xc9eee9, (_, y) => .78 + .22 * smooth(-.107, -.018, y))
  if (fine) {
    // Hem, pleats and ear loops follow the skin rather than the camera.
    for (const f of [0, .33, .57, .82, 1]) {
      const seam: Point[] = []
      for (let i = 0; i < 11; i++) seam.push(fold(f, i / 10))
      piping(b, seam, f === 0 || f === 1 ? .0029 : .0016, 0xedfffc, 12)
    }
    for (const side of [-1, 1]) {
      const u = side < 0 ? 0 : 1
      piping(b, [fold(1, u), [side * .088, -.007, .024], [side * .092, -.002, -.01],
        [side * .093, -.034, -.023], [side * .086, -.059, .008], fold(0, u)], .0022, 0xf4f6ef, 12)
    }
  }
  return b.geometry()
}
