import { Street, Skin, randomSequence } from './architecture-batch'
import { panels } from './architecture-signs'

const iron = 0x344553
const bronze = 0x96745d
const silver = 0x9caab0

/** The recess is three metres deep. Merchandise, pendant lights and seats have real parallax. */
function shop(s: Street, x: number, w: number, front: number, style: number, mobile: boolean) {
  const book = style === 0
  const brass = book || style === 2 ? bronze : iron
  const stone = [0xb19b83, 0x8d786c, 0xb89979, 0x89a4a0][style]
  const z = front
  const bayCount = Math.max(3, Math.round(w / 1.94))
  const bay = w / bayCount
  const door = Math.floor(bayCount / 2)

  s.box(x, 2.37, z - 7.3, w - .05, 4.48, 8.5, stone)
  s.box(x, .195, z - 1.47, w, .075, 3.48, 0x846b59, .61)
  s.box(x, 3.82, z - 1.47, w, 1.58, 3.26, brass)
  s.box(x, 3.02, z - 1.48, w - .12, .035, 3.1, 0xffd397, .83)
  s.box(x, 3.07, z + .86, w - .05, .19, 1.92, 0x475761)
  s.box(x, 3.04, z + 1.83, w - .08, .05, .04, 0xffd694, 1.77)
  s.box(x, 3.17, z + 1.76, w - .05, .09, .21, 0x87a2a1)
  for (const side of [-1, 1]) {
    const edge = x + side * (w / 2 - .13)
    s.box(edge, 1.68, z - 1.31, .26, 3.09, 3.5, stone)
    s.box(edge, 1.67, z + .45, .1, 2.78, .04, 0xffcb86, .95)
    s.rod([edge, 3.81, z + .18], [edge, 3.14, z + 1.62], .022, silver)
    s.box(edge, 3.83, z + .17, .2, .15, .1, iron)
  }
  const signWidth = Math.min(5.5, w * .75)
  s.box(x, 3.86, z + .21, signWidth + .128, 1.13, .15, 0x232e33)
  s.displays.front(x, 3.86, z + .293, signWidth, 1.04, 0xffffff, panels.shops[style], 1.68)
  s.spill.front(x, 3.87, z + .32, signWidth * 1.56, 2.5, style === 3 ? 0x73e4cd : 0xffb05e, undefined, .079)
  for (const side of [-1,1]) {
    const edge = x + side * (signWidth * .5 + (w - signWidth) * .25)
    const count = Math.floor((w - signWidth) / .43)
    for (let i = 1; i < count; i++) {
      s.box(edge + (i - count * .5) * .181, 3.85, z + .176, .045, 1.21, .061, 0x263641)
    }
  }
  s.box(x, 4.53, z + .16, w, .06, .21, 0x80664a)
  s.box(x, 4.49, z + .18, w - .27, .025, .05, 0xffde97, 1.42)
  s.displays.front(x, 1.65, z - 3, w - .38, 2.82, 0xffdcad, book ? panels.wall : panels.blinds, book ? 1.93 : .49)
  s.shopGlass.front(x, 1.65, z + .06, w - .36, 2.81, 0xffffff)

  for (let i = 0; i <= bayCount; i++) {
    const m = x - w / 2 + (i + .5) * bay
    s.box(m - bay / 2, 1.58, z + .085, .069, 2.87, .16, brass)
    if (i === bayCount) continue
    s.box(m, 2.57, z + .084, bay, .07, .13, brass)
    s.box(m, 2.97, z + 1.25, .37, .067, .16, 0xffdc93, 3.3)
    s.footprint(m, z + 1.34, 1.91, 3.1, 1, 1)
    s.footprint(m, z + .06, 2.04, .79, 1.3)
    s.spill.front(m, 2.96, z + 1.93, 2.9, 1.17, 0xffb052, undefined, .26)
    if (i === door) {
      s.box(m, 1.41, z + .087, .042, 2.33, .12, brass)
      for (const side of [-1, 1]) s.box(m + side * .115, 1.25, z + .22, .041, .61, .046, 0xc6a178)
      continue
    }

    s.box(m, .36, z + .03, bay, .26, .3, brass)
    s.box(m, .93, z - 1.38, bay - .26, .097, .76, 0xb1875c, .78)
    s.box(m, .58, z - 1.44, .125, .71, .43, bronze)
    const hasDetails = !mobile || Math.abs(m) < 23
    if (book) {
      if (i === 0 || i === bayCount - 1) {
        s.displays.front(m + .14, 1.967, z - 2.84, .718, 1.28, 0xffece0, i ? panels.wave : panels.poster, 1.42)
      }
      for (let k = 0; k < 4; k++) {
        const u = m - .48 + .3 * k
        const colors = [0xbd5931, 0x473231, 0xeaad5b, 0x4d716b]
        const layers = 2 + (k + i) % 5
        s.box(u, .97 + .016 * layers, z - 1.32, .239, .034 * layers, .36, colors[(k + i) % 4], .91)
        if (hasDetails) s.box(u, .978 + .034 * layers, z - 1.32, .207, .018, .36, 0xffd597)
      }
    } else if (style === 3) {
      if (hasDetails) bouquets(s, m, z, i)
    } else {
      for (const side of [-1, 1]) {
        s.box(m + side * .42, .65, z - .69, .44, .07, .39, 0x815239)
        s.box(m + side * .42, .871, z - .53, .44, .41, .055, 0xb38d68)
        s.box(m + side * .42, .442, z - .69, .06, .424, .06, iron)
        if (!hasDetails) continue
        s.rod([m + side * .44, .98, z - 1.19], [m + side * .44, 1.084, z - 1.19], .061, 0xffdda5)
        s.rod([m + side * .44, 1.081, z - 1.19], [m + side * .44, 1.087, z - 1.19], .048, 0x372413)
        s.rod([m + side * .29, .979, z - 1.32], [m + side * .29, 1.005, z - 1.32], .106, 0xb18b6a)
      }
      if (hasDetails) {
        s.box(m, 1.736, z - 2.81, bay - .37, .09, .37, bronze)
        s.box(m, 1.687, z - 2.75, bay - .43, .031, .07, 0xffad47, 1.45)
        for (let j = 0; j < 6; j++) {
          const px = m - .54 + j * .18
          const h = 1.87 + .032 * ((j + i) % 5)
          s.rod([px, 1.78, z - 2.75], [px, h, z - 2.75], .067, j % 2 ? 0x4c4538 : 0x956448)
          s.rod([px, h, z - 2.75], [px, h + .09, z - 2.75], .031, 0x765c39)
        }
      }
    }
    if (mobile && Math.abs(x) > 20) continue
    s.rod([m, 3, z - .92], [m, 2.26, z - .92], .009, iron)
    s.spill.front(m, 2.02, z - .52, 1.73, 2.06, 0xff9836, undefined, .37)
    s.rod([m, 2.25, z - .92], [m, 2.12, z - .92], .17, bronze)
    s.rod([m, 2.12, z - .92], [m, 2.05, z - .92], .145, 0xffdea4, false, 2)
  }
}

function stop(s: Street, x: number) {
  s.footprint(x, -8.45, 6.16, 1.57, .72)
  s.footprint(x, -7.94, 5.72, 1.9, 1, 2)
  for (const dx of [-3.72, 0, 3.72]) {
    s.footprint(x + dx, -8.72, .63, .62, .9)
    s.box(x + dx, 1.61, -8.72, .12, 2.9, .18, iron)
    s.rod([x + dx, 2.64, -8.72], [x + dx, 3.02, -7.39], .055, iron, true)
    s.box(x + dx, .25, -8.72, .28, .2, .35, silver)
  }
  s.spill.front(x, 2.93, -7.005, 9.4, 1.66, 0x99ddea, undefined, .22)
  s.box(x, 3.05, -8.06, 8.1, .145, 2.02, iron)
  s.box(x, 3.065, -7.031, 8.12, .061, .032, 0x6bcbd9, 1.58)
  s.box(x, 2.943, -7.66, 7.16, .045, .16, 0xdff7ff, 2)
  s.box(x + .1, 2.72, -7.137, 3.7, .586, .159, iron)
  s.displays.front(x + .1, 2.723, -7.052, 3.58, .51, 0xffffff, panels.stop, 1.31)
  s.shopGlass.front(x, 1.657, -8.72, 7.41, 2.48, 0xffffff)
  for (const dx of [-2.92, 2.92]) {
    s.footprint(x + dx, -8.19, 1.27, 1.78, 1.16, dx < 0 ? 1 : 2)
    s.spill.front(x + dx, 1.614, -8.46, 2.8, 3.52, dx < 0 ? 0xffae67 : 0xa3e8ff, undefined, .17)
    s.box(x + dx, 1.614, -8.586, 1.381, 2.21, .174, iron)
    s.displays.front(x + dx, 1.612, -8.49, 1.28, 2.087, 0xffffff, dx < 0 ? panels.poster : panels.map, 1.12)
  }
  for (const y of [.66, 1.033]) s.box(x, y, y > 1 ? -8.49 : -8.206, 3.53, y > 1 ? .205 : .075, y > 1 ? .08 : .486, 0x906348)
  for (const dx of [-1.354, 1.354]) s.box(x + dx, .44, -8.206, .079, .53, .39, silver)
}

/** Keep the dropped kerb clear at the crosswalk. */
export function streetLevel(s: Street, pavement: Skin, mobile: boolean) {
  const rnd = randomSequence(479)
  const y = .16
  s.box(0, .0795, -23.255, 120, .159, 31.49, 0x647477)
  pavement.quad([-60, y, -7.51], [60, y, -7.51], [60, y, -39], [-60, y, -39], 0xffffff)
  pavement.quad([-2.6, .02, -6.5], [2.6, .02, -6.5], [2.6, y, -7.51], [-2.6, y, -7.51], 0xffffff)
  for (const side of [-1, 1]) {
    const x = 31.3 * side
    const edge = side * 2.6
    pavement.quad([edge, 0, -7.51], [edge, 0, -6.5], [edge, y, -6.5], [edge, y, -7.51], 0xffffff)
    s.box(x, .0795, -7.11, 57.4, .159, .802, 0x647477)
    pavement.quad([x - 28.7, y, -6.709], [x + 28.7, y, -6.709], [x + 28.7, y, -7.51], [x - 28.7, y, -7.51], 0xffffff)
    for (let i = 0; i < 57; i++) s.box(side * (3.104 + 1.007 * i), .081, -6.605, 1, .162, .21, i % 4 ? 0xa8a9a1 : 0x959f9e)
    for (let i = 0; i < 3; i++) {
      const u = (2.98 + i * .96) * side
      s.footprint(u, -7.03, .5, .38, .94)
      s.rod([u, .16, -7.03], [u, .88, -7.03], .064, iron)
      s.rod([u, .71, -7.03], [u, .79, -7.03], .067, 0xe0dbb2)
    }
  }

  // A pedestrian signal facing the crossing rather than the motor traffic.
  const sx = -2.88
  s.rod([sx, .16, -7.4], [sx, 3.085, -7.4], .056, silver)
  s.box(sx, 2.51, -7.287, .34, .72, .191, 0x152126)
  s.box(sx, 2.907, -7.216, .411, .063, .31, iron)
  s.rod([sx, 2.67, -7.231], [sx, 2.67, -7.178], .124, 0x2e2324)
  s.rod([sx, 2.345, -7.231], [sx, 2.345, -7.178], .124, 0x14262a)
  s.box(sx, 2.67, -7.161, .053, .083, .01, 0xff3017, 2.18)
  for (const side of [-1,1]) {
    s.rod([sx + .018 * side,2.643,-7.165], [sx + .028 * side,2.574,-7.165],.009,0xff3217,true,1.79)
    s.rod([sx + .026 * side,2.699,-7.165], [sx + .052 * side,2.648,-7.165],.008,0xff3217,true,2)
  }
  s.spill.front(sx, 2.676, -7.14, .67, .77, 0xff2912, undefined, .42)
  s.box(sx, 2.744, -7.161, .048, .048, .01, 0xff5443, 2.1)

  stop(s, -12.5)
  shop(s, -49.5, 17.6, -13.22, 3, mobile)
  shop(s, -35.7, 10, -13.22, 1, mobile)
  shop(s, -21.45, 13.1, -12.72, 2, mobile)
  shop(s, -9.95, 9.9, -12.72, 3, mobile)
  shop(s, 0, 10, -12.72, 0, mobile)
  shop(s, 9.2, 8.4, -12.72, 1, mobile)
  shop(s, 45.65, 10.7, -13.6, 2, mobile)
  shop(s, 54.84, 7.63, -13.6, 0, mobile)

  // Small street furniture is kept in a single batch even at the far ends of the block.
  for (const x of [-54, -29, 13.25, 34, 55]) {
    s.footprint(x, -8.01, .89, .71, 1.26)
    s.box(x, .622, -8.01, .55, .91, .41, iron)
    s.box(x, 1.11, -8.01, .59, .077, .449, silver)
    s.box(x, .834, -7.797, .34, .123, .029, 0x10202a)
    s.box(x, .517, -7.799, .199, .153, .029, 0x518e80)
  }
  for (const x of [-46, -33, -22, 6.84, 21, 32, 45]) {
    if (mobile && Math.abs(x) > 25) continue
    const railCount = 2 + Math.round(rnd() * 2)
    for (let i = 0; i < railCount; i++) {
      const u = x + i * .64
      s.rod([u - .21, .16, -7.5], [u - .21, .86, -7.5], .024, silver)
      s.rod([u + .21, .16, -7.5], [u + .21, .86, -7.5], .024, silver)
      s.rod([u - .21, .86, -7.5], [u + .21, .86, -7.5], .024, silver)
    }
  }
}

function bouquets(s: Street, x: number, z: number, aisle: number) {
  const rnd = randomSequence(973 + aisle)
  const petals = [0xff7b5c, 0xffc655, 0xe53554, 0xffe8d5, 0xff976e]
  for (const offset of [-.5, 0, .5]) {
    const cx = x + offset, h = .18 + rnd() * .16
    s.rod([cx, .969, z - 1.24], [cx, .969 + h, z - 1.24], .124, 0x906444)
    s.rod([cx, .94 + h, z - 1.24], [cx, .99 + h, z - 1.24], .139, 0xd4ac83)
    const color = petals[Math.floor(rnd() * petals.length)]
    for (let k = 0; k < 11; k++) {
      const a = k * 2.4, px = cx + Math.cos(a) * .139, py = .97 + h + rnd() * .214
      const sz = .119 + rnd() * .085, pz = z - 1.23 + Math.sin(a) * .16
      s.leaves.front(px, py, pz, .35, .43, 0xb6db91, [.012,.014,.492,.486])
      s.leaves.front(px, py + .089, pz + .076, sz, sz, k % 5 ? color : 0xffe8be, [.509,.001,.603,.088], 2.29)
    }
  }
}
