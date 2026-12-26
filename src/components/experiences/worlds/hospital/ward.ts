import * as T from 'three'
import {
  Parts, X, Z, charcoal, ink, ivory, porcelain, rail, signal, steel, teal,
  type Finish, type Tint, type V,
} from './geometry'
import { TAU, mix, smooth } from './model'

const linen = '#fff8ea', pewter = '#8297a4', alloy = '#c0cfd1', gel = '#dbeeea'
const tyre = '#273842', ocean = '#337b8e', amber = '#ffba61'
const gauss = (x: number) => Math.exp(-x * x)

/** Bake a small parametric fabric or skin patch into the same material batch as the room.
 * Order is left to right across the bed, then head to toe. */
function surface(b: Parts, color: Tint, cols: number, rows: number, sample: (u: number, v: number) => V) {
  const pos: number[] = [], idx: number[] = []
  for (let j = 0; j <= rows; j++) {
    for (let i = 0; i <= cols; i++) {
      pos.push(...sample(i / cols, j / rows))
      if (i === cols || j === rows) continue
      const a = j * (cols + 1) + i, next = a + cols + 1
      idx.push(a, next, a + 1, a + 1, next, next + 1)
    }
  }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
  g.setIndex(idx)
  g.computeVertexNormals()
  b.add(g, color, 0, 0, 0, 1, 1, 1, 'matte', undefined, 0)
  g.dispose()
}

function hose(b: Parts, color: Tint, points: V[], radius: number, segments = 14) {
  const path = new T.CatmullRomCurve3(points.map(v => new T.Vector3(...v)))
  const tube = new T.TubeGeometry(path, segments, radius, 5, false)
  b.add(tube, color, 0, 0, 0, 1, 1, 1, 'enamel', undefined, 0)
  tube.dispose()
}

/** A clothed adult resting against the raised backrest. Local +y points out
 * of the face, +z towards the chin. Eyelids and hair follow the skull surface. */
function restingPatient(b: Parts) {
  const skin = '#dba17b', hair = '#352925'
  const pose = new T.Quaternion().setFromEuler(new T.Euler(.435, .024, -.124))
  const local = (x: number, y: number, z: number): V => {
    const v = new T.Vector3(x, y, z).applyQuaternion(pose)
    return [v.x + .006, v.y + 1.12, v.z - .718]
  }
  // Cross-sections from the crown to the chin, in metres.
  const skull = [
    [-.124, .002, .002, -.013], [-.113, .051, .052, -.01], [-.095, .077, .081, -.009],
    [-.067, .092, .094, -.004], [-.033, .095, .099, -.002], [-.014, .094, .096, -.001],
    [.003, .091, .095, 0], [.022, .088, .097, .002], [.04, .081, .093, .005],
    [.063, .072, .084, .011], [.084, .061, .069, .022], [.103, .045, .05, .036],
    [.115, .027, .03, .05], [.119, .002, .002, .059],
  ]
  function face(a: number, t: number, offset = 0): V {
    const index = Math.min(t, skull.length - 1), j = Math.floor(index)
    const A = skull[j], B = skull[Math.min(j + 1, skull.length - 1)]
    const at = (k: number) => mix(A[k], B[k], index - j)
    const z = at(0), x = (at(1) + offset) * Math.sin(a)
    const bridge = (.014 * gauss((z - .018) / .024) + .009 * gauss((z - .034) / .009)) * gauss(x / .014)
    const cheek = .009 * gauss((Math.abs(x) - .045) / .03) * gauss((z - .02) / .023)
    return local(x, (at(2) + offset) * Math.cos(a) + at(3) + (Math.cos(a) > 0 ? bridge + cheek : 0), z)
  }
  surface(b, skin, 32, skull.length - 1, (u, v) => face(TAU * u, v * (skull.length - 1)))
  const hairline = (a: number) => 3.42 + .34 * Math.sin(3 * a) + 5.67 * smooth(.41, 1.86, Math.abs(a))
  surface(b, hair, 24, 7, (u, v) => {
    const a = TAU * (u - .5)
    const p = face(a, hairline(a) * v, .005 + .011 * Math.sin(v * Math.PI) + .003 * Math.sin(7 * a) * v)
    p[2] -= .013 * (1 - v)
    return p
  })
  for (const side of [-1, 1]) {
    const ear = local(side * .091, 0, .024)
    b.ball(skin, ...ear, .031, .036, .054, 'matte', [.45, 0, 0], 7)
    b.ball('#b66f56', ...local(side * .101, .009, .025), .009, .014, .027, 'matte', [.45, 0, 0], 6)
    for (const brow of [false, true]) {
      surface(b, brow ? '#543829' : '#402c24', 7, 1, (u, v) => {
        const a = side * .423 + (u - .5) * (brow ? .49 : .39)
        const t = brow ? 4.84 - .26 * Math.sin(Math.PI * u) : 5.87 + .18 * Math.sin(Math.PI * u)
        return face(a, t + (brow ? .31 : .244) * v, .0026)
      })
    }
  }
  surface(b, '#9e5c4d', 8, 2, (u, v) => face(.49 * (u - .5), 8.94 + .15 * Math.sin(Math.PI * u) + v * .27, .0024))
  b.bar(skin, [.006, 1.04, -.668], [0, .99, -.513], .062, 'matte', 12, 1.13)
  // A turned V-neck sits between the pillow and the folded top sheet.
  b.ball('#45768a', 0, .971, -.474, .494, .224, .31, 'matte', [.18, 0, 0], 14)
  for (const s of [-1, 1]) {
    b.ball('#45768a', .192 * s, .956, -.446, .16, .183, .268, 'matte', [.2, .12 * s, 0], 8)
    b.bar(gel, [.089 * s, 1.055, -.581], [.057 * s, 1.083, -.525], .008, 'matte', 6)
    b.bar(gel, [.057 * s, 1.083, -.525], [0, 1.086, -.464], .008, 'matte', 6)
  }
}

function bedding(b: Parts, color: string, occupied: boolean) {
  const angle = occupied ? .282 : 0
  const lift = (z: number) => Math.max(0, -.249 - z) * Math.tan(angle)
  const base = (z: number) => .79 + lift(z)
  b.soft(linen, 0, .716, .392, 1.025, .145, 1.302, .057)
  const rise = lift(-.642)
  b.soft(linen, 0, .716 + rise, -.642, 1.024, .145, .816, .052, 'enamel', [angle, 0, 0])
  // Top and underside meet on a pinched seam. The centre sinks into the pillow.
  const pillow = (u: number, v: number, upper: boolean): V => {
    const s = 2 * u - 1, k = 2 * v - 1
    const x = .385 * s * (1 - .106 * k ** 6)
    const z = -.772 + .223 * k * (1 - .092 * s ** 6)
    const loft = ((1 - s ** 4) * (1 - k ** 4)) ** .64
    const dip = occupied ? .062 * gauss(2.8 * s) * gauss(1.68 * k) : 0
    const crease = .01 * gauss((Math.abs(s) - .73) / .14) * Math.cos(12 * k - 6 * s)
    return [x, base(z) + .075 + loft * (upper ? .092 + crease - dip : -.09), z]
  }
  surface(b, linen, 18, 11, (u, v) => pillow(u, v, true))
  surface(b, '#eee7da', 18, 11, (u, v) => pillow(1 - u, v, false))
  if (occupied) restingPatient(b)

  // One surface spans the raised shoulders, knees and hanging edges. Its turned
  // hem and woven stripes are sampled on that same surface so they cannot float.
  const cloth = (u: number, v: number, offset = 0): V => {
    const s = 2 * u - 1, a = Math.abs(s)
    const edge = smooth(.81, 1, a)
    const x = s * (.561 - .043 * edge)
    const top = (occupied ? -.401 : -.311) + .032 * a * a + .013 * Math.sin(s * 5)
    const z = mix(top, 1.017 - .061 * a ** 8, v)
    const lateral = gauss(x / .302)
    const weight = .183 * gauss((z + .262) / .365) * lateral
      + .111 * gauss((z - .14) / .32) * gauss(x / .275)
      + .104 * gauss((z - .412) / .258) * gauss((Math.abs(x) - .115) / .116)
      + .111 * gauss((z - .824) / .149) * gauss((Math.abs(x) - .109) / .114)
    const wrinkle = .008 * Math.sin(29 * x + 7 * z) * Math.cos(11 * z)
      + .012 * Math.sin(27 * z + 18 * a + .67 * s) * (.15 + a)
      + .017 * gauss((v - .165 + .052 * s) / .032)
      + .015 * gauss((v - .677 + .138 * s) / .044)
    const foot = smooth(.92, 1, v)
    const y = base(z) + .071 + (occupied ? weight + wrinkle : .38 * wrinkle)
      - .153 * edge - .086 * foot + offset
    return [x, y, z]
  }
  const cols = occupied ? 26 : 18
  const seam = '#c6ece6'
  const strips: [number, number, string, number][] = [
    [0, .096, linen, 4], [.096, .107, '#ecfff4', 1], [.107, .124, color, 1],
    [.124, .13, seam, 1], [.13, .14, color, 1], [.14, .146, seam, 1],
    [.146, .862, color, occupied ? 20 : 11], [.862, .87, '#a3cdc7', 1], [.87, 1, color, 4],
  ]
  for (const [start, end, tint, n] of strips) {
    surface(b, tint, cols, n, (u, k) => {
      const v = mix(start, end, k)
      const fold = .009 * (1 - smooth(.096, .124, v)) + .023 * Math.sin(Math.PI * Math.min(1, v / .096))
      return cloth(u, v, fold)
    })
  }
  for (const s of [0, 1]) {
    surface(b, color, 1, 16, (u, v) => {
      const p = cloth(s, v)
      p[1] -= .079 * (s ? u : 1 - u)
      p[0] += (s ? 1 : -1) * .012 * (s ? 1 - u : u)
      return p
    })
  }
  // Turn the visible head edge back into the mattress.
  surface(b, linen, cols, 1, (u, v) => {
    const p = cloth(u, 0, .009)
    p[1] = mix(base(p[2]) + .006, p[1], v)
    return p
  })
}

/** Patient-facing boards have open grips, separate from the coloured infill. */
function endBoard(b: Parts, s: number, color: string) {
  const z = s * 1.087, h = s > 0 ? .912 : 1.044
  b.soft(ivory, 0, (h + .581) / 2, z, 1.107, h - .581, .082, .038)
  b.soft(color, 0, h - .145, z + .043, .857, .202, .012, .006)
  b.box(alloy, 0, h - .263, z + .043, .783, .012, .009, 'alloy')
  for (const side of [-1, 1]) {
    b.box(ivory, side * .377, h + .016, z, .289, .094, .078)
    b.box(steel, side * .488, .659, z + .038, .021, .083, .014, 'alloy')
  }
  b.soft(ivory, 0, h + .078, z, 1.079, .057, .085, .027)
  b.box(steel, 0, h + .052, z + .011, .475, .021, .061, 'alloy')
  if (s < 0) return
  b.box('#315769', .177, .775, z + .052, .372, .104, .009)
  b.box('#14404b', .099, .774, z + .058, .154, .069, .006)
  b.box(signal, .081, .782, z + .062, .087, .009, .003, 'lamp')
  b.box('#a9dfdd', .094, .758, z + .062, .11, .007, .003, 'lamp')
  for (let i = 0; i < 3; i++) b.cyl(i === 2 ? amber : ivory, .211 + i * .055, .775, z + .06, .019, .011, 'enamel', X, 8)
  b.box(linen, -.235, .778, z + .053, .206, .101, .011)
  for (let i = 0; i < 3; i++) b.box(pewter, -.251, .801 - .022 * i, z + .06, .127 - .014 * i, .007, .003)
}

function chassis(b: Parts) {
  b.soft('#ccd9da', 0, .249, 0, .927, .115, 1.865, .051)
  b.box(rail, 0, .208, 0, .844, .06, 1.791, 'alloy')
  b.soft(rail, 0, .582, 0, 1.028, .101, 2.058, .041)
  b.box(alloy, 0, .628, 0, .985, .049, 2.035, 'alloy')
  for (const i of [-1, 1]) {
    b.box('#98acb4', i * .391, .308, 0, .055, .009, 1.533, 'alloy')
    for (const j of [-1, 1]) {
      const x = i * .399, z = j * .806
      b.cyl(tyre, x, .076, z, .076, .066, 'matte', Z, 12)
      b.cyl(alloy, x, .076, z, .049, .076, 'alloy', Z, 10)
      b.cyl(rail, x, .076, z, .022, .084, 'alloy', Z, 8)
      b.box(steel, x, .156, z, .049, .13, .057, 'alloy', [.166 * j, 0, 0])
      b.box(j > 0 ? '#e28469' : ocean, x, .151, z + j * .085, .072, .025, .062, 'enamel', [.18 * j, 0, 0])
      b.bar(steel, [.319 * i, .301, .571 * j], [.319 * i, .558, .169 * j], .045, 'alloy')
      b.cyl(charcoal, .351 * i, .305, .556 * j, .042, .043, 'alloy', Z, 8)
      b.cyl('#a3b5b7', .499 * i, .616, j * .956, .074, .051, 'alloy', undefined, 10)
    }
    b.bar(pewter, [.171 * i, .367, -.362], [.171 * i, .453, .237], .037, 'alloy')
  }
}

export function bed(b: Parts, x: number, z: number, color = '#6cb3bf', occupied = false) {
  b.at(x, 0, z)
  chassis(b)
  bedding(b, color, occupied)
  for (const i of [-1, 1]) {
    endBoard(b, i, color)
    for (const s of [-1, 1]) {
      const zz = s * .516, top = s < 0 && occupied ? 1.047 : .946
      b.soft(ivory, i * .552, top, zz, .057, .086, .803, .026)
      b.box(color, i * .581, top - .003, zz, .009, .031, .588)
      b.box(pewter, i * .55, .705, zz, .045, .077, .826, 'alloy')
      for (const a of [-1, 1]) {
        const dock = zz + .314 * a
        b.bar(alloy, [i * .551, .667, dock - a * .039], [i * .551, top, dock], .022)
        b.cyl(rail, .562 * i, .695, dock - a * .039, .038, .046, 'alloy', Z, 8)
      }
      b.bar(ivory, [i * .549, .727, zz], [i * .549, top - .021, zz], .014, 'enamel', 6)
      b.box(ivory, .552 * i, .623, zz, .053, .065, .217)
      b.box(ocean, .58 * i, .627, zz, .009, .03, .139)
    }
  }
  b.back()
}

export function bedsideCabinet(b: Parts, x: number, z: number) {
  b.at(x, 0, z)
  b.box(rail, 0, .083, 0, .571, .085, .486)
  b.soft('#829d9c', 0, .483, 0, .609, .794, .553, .027)
  b.soft('#d9c3a1', 0, .927, 0, .666, .064, .638, .027)
  b.box(porcelain, 0, .96, 0, .593, .011, .552)
  for (let i = 0; i < 3; i++) {
    const y = .228 + .264 * i
    b.soft(i === 2 ? '#a9cbc7' : ivory, 0, y, .28, .598, .249, .033, .015)
    b.box(rail, 0, y + .055, .299, .235, .027, .014)
    b.box(alloy, 0, y + .054, .312, .193, .016, .022, 'alloy')
  }
  for (const side of [-1, 1]) {
    b.box(pewter, .308 * side, .484, 0, .015, .778, .472, 'alloy')
    b.bar(alloy, [.322 * side, .774, -.179], [.322 * side, .774, .177], .014)
    for (const end of [-1, 1]) b.cyl(tyre, side * .243, .041, .194 * end, .04, .036, 'matte', Z, 8)
  }
  b.cyl(steel, .011, .975, .041, .117, .02, 'alloy', undefined, 16)
  b.cyl(rail, .011, 1.245, .041, .036, .567, 'alloy')
  b.cyl(alloy, .011, 1.086, .041, .041, .017, 'alloy')
  // A water cup and its handle are visible from the head-of-bed camera.
  b.cyl('#4b97a2', -.192, 1.024, .184, .04, .117, 'enamel', undefined, 12, 1.18)
  b.cyl('#cef5e7', -.192, 1.083, .184, .046, .006, 'enamel', undefined, 12)
  b.cyl('#40818d', -.192, 1.087, .184, .039, .003, 'enamel', undefined, 12)
  b.loop('#4b97a2', -.238, 1.025, .184, .027, .007, 'enamel', undefined, 9)
  b.back()
}

export function monitor(b: Parts, x: number, y: number, z: number) {
  b.at(x, y, z)
  b.box(pewter, 0, -.232, -.059, .162, .126, .153, 'alloy')
  b.box(rail, 0, -.104, -.109, .214, .283, .089, 'alloy')
  b.soft('#a2bcc1', 0, 0, -.034, .692, .487, .153, .048)
  b.soft(ivory, 0, 0, .027, .736, .521, .127, .043)
  // The independently animated vital canvas sits at (-.026, 0, .111).
  b.soft(charcoal, -.026, 0, .094, .628, .433, .023, .01)
  b.box('#041825', -.026, 0, .106, .602, .393, .004)
  for (let i = 0; i < 4; i++) {
    const yy = .138 - i * .061
    b.box(rail, .322, yy, .093, .047, .042, .016)
    b.box(i ? alloy : '#56d7af', .322, yy, .102, .032, .021, .009)
  }
  b.cyl(rail, .319, -.144, .096, .038, .037, 'alloy', X, 12)
  b.cyl('#7ba6aa', .319, -.144, .118, .028, .011, 'enamel', X, 12)
  b.box(ivory, .319, -.129, .125, .004, .016, .004)
  b.box(signal, -.279, -.233, .091, .068, .009, .003, 'lamp')
  for (let i = 0; i < 7; i++) {
    b.box(steel, .085 + i * .021, -.234, .091, .011, .013, .003)
    b.box(rail, -.109 + i * .036, .077, -.111, .012, .106, .004)
  }
  b.box(teal, 0, .259, -.017, .272, .023, .057)
  b.box('#93f3dd', 0, .261, .014, .229, .009, .007, 'lamp')
  for (const i of [-1, 1]) b.box(pewter, .157 * i, .264, -.054, .032, .091, .045, 'alloy')
  b.box(alloy, 0, .31, -.054, .346, .022, .045, 'alloy')
  b.back()
}

export function stand(b: Parts, x: number, z: number, h: number, bag = true) {
  b.at(x, 0, z)
  b.cyl(alloy, 0, h / 2, 0, .016, h, 'alloy', undefined, 10)
  b.cyl(rail, 0, .601, 0, .023, 1.042, 'alloy', undefined, 10)
  b.cyl(steel, 0, .146, 0, .046, .085, 'alloy', undefined, 10)
  b.cyl(ocean, 0, 1.122, 0, .031, .063, 'enamel', undefined, 10)
  for (let i = 0; i < 5; i++) {
    const xx = .245 * Math.cos(i * TAU / 5), zz = .245 * Math.sin(i * TAU / 5)
    b.bar(steel, [0, .141, 0], [xx, .073, zz], .017, 'alloy', 6)
    b.cyl(ink, xx, .037, zz, .037, .032, 'matte', X, 8)
  }
  b.cyl(ocean, 0, h - .009, 0, .033, .053, 'enamel', undefined, 10)
  b.box(alloy, 0, h, 0, .397, .018, .025, 'alloy')
  for (const side of [-1, 1]) {
    b.box(steel, side * .187, h - .025, 0, .014, .058, .019, 'alloy')
    b.box(steel, side * .164, h - .053, 0, .054, .012, .019, 'alloy')
    b.box(steel, side * .14, h - .046, 0, .011, .023, .019, 'alloy')
  }
  if (bag) {
    b.box('#d8edeb', .16, h - .072, 0, .026, .068, .009)
    b.soft('#e4f7f5', .16, h - .225, 0, .173, .259, .071, .03, 'window')
    b.soft('#b8deda', .16, h - .257, 0, .155, .182, .061, .029)
    b.box(gel, .16, h - .104, 0, .141, .019, .067)
    b.box(linen, .156, h - .185, .038, .121, .104, .005)
    for (let i = 0; i < 3; i++) b.box(i ? pewter : teal, .15, h - .156 - i * .02, .041, .079 - i * .015, .006, .003)
    b.cyl(steel, .16, h - .372, 0, .018, .043, 'alloy', undefined, 8)
    b.cyl('#82b6c1', .16, h - .428, 0, .014, .077, 'enamel', undefined, 8)
    hose(b, '#8bb4bc', [[.16, h - .461, 0], [.173, h - .534, .012],
      [.155, h - .591, .039], [.096, h - .633, .065]], .006, 7)
    hose(b, '#9cb8b8', [[-.074, h - .866, .025], [-.114, h - 1.03, -.03],
      [-.095, h - 1.158, -.076], [-.004, h - 1.194, -.074], [.008, h - .989, -.041]], .006, 10)
    b.box(pewter, 0, h - .755, -.023, .117, .155, .051, 'alloy')
    b.soft(ivory, 0, h - .755, .071, .253, .292, .153, .027)
    b.soft('#307386', -.008, h - .751, .147, .21, .234, .019, .009)
    b.box(ink, -.012, h - .695, .162, .161, .076, .013)
    b.box(signal, -.032, h - .683, .17, .092, .009, .003, 'lamp')
    b.box('#cce5ec', -.046, h - .704, .17, .064, .006, .003, 'lamp')
    b.box(amber, .044, h - .702, .17, .019, .018, .003, 'lamp')
    for (let i = 0; i < 4; i++) {
      b.box(i === 3 ? '#a4ecdf' : ivory, -.076 + i * .042, h - .771, .161, .03, .022, .01)
    }
    b.box(charcoal, -.048, h - .823, .16, .087, .028, .01)
    b.box(alloy, -.05, h - .817, .17, .072, .011, .013, 'alloy')
    b.cyl(linen, .053, h - .823, .166, .023, .022, 'enamel', X, 10)
    b.box(teal, .11, h - .758, .145, .015, .15, .026)
  }
  b.back()
}

/** Local +z points to the table. The tilted housings, individual lenses and
 * optional explanatory light paths are all registered in this same frame. */
function opticalFrame(x: number, y: number, z: number, side: number) {
  const origin: V = [x, y, z - .215]
  const target: V = [x - side * .539, 1.117, z - side * .287 + .802]
  const axis = new T.Vector3(...target).sub(new T.Vector3(...origin)).normalize()
  const rotation = new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 0, 1), axis)
  const point = (u: number, v: number, w: number): V => {
    const p = new T.Vector3(u, v, w).applyQuaternion(rotation)
    return [p.x + origin[0], p.y + origin[1], p.z + origin[2]]
  }
  const units = Array.from({ length: 7 }, (_, i) => {
    const a = (i + side * .17) * TAU / 7
    return [.29 * Math.cos(a), .29 * Math.sin(a)]
  })
  const emitters = units.map(([u, v]) => point(u, v, .101))
  return { origin, target, emitters, units, rotation, point }
}

/** Arguments are the table centre. Every point uses the room's local floor as y=0. */
export function theatreBeams(x: number, z: number) {
  return [-1, 1].map(side => {
    const { origin, target, emitters } = opticalFrame(x + side * .539, 2.429 + .112 * side, z + side * .287, side)
    return { side, origin, target, emitters }
  })
}

export function surgicalLight(b: Parts, x: number, y: number, z: number, side: number) {
  const { units, rotation, point } = opticalFrame(x, y, z, side)
  const tilt = (q: T.Quaternion): V => {
    const e = new T.Euler().setFromQuaternion(q)
    return [e.x, e.y, e.z]
  }
  const pose = tilt(rotation)
  const along = tilt(rotation.clone().multiply(new T.Quaternion().setFromAxisAngle(new T.Vector3(1, 0, 0), Math.PI / 2)))
  const disc = (color: Tint, w: number, radius: number, depth: number, finish: Finish = 'enamel', ratio = 1, n = 28) =>
    b.cyl(color, ...point(0, 0, w), radius, depth, finish, along, n, ratio)

  disc('#dbe9e6', -.064, .318, .074, 'enamel', 1.248)
  disc(ivory, .001, .403, .107, 'enamel', 1.164)
  disc(teal, .049, .47, .021)
  disc('#244053', .064, .454, .023, 'alloy')
  b.loop(alloy, ...point(0, 0, .072), .452, .012, 'alloy', pose, 28)
  disc('#d8ebee', .089, .116, .044, 'enamel', .88, 16)
  disc(rail, .119, .074, .039, 'alloy', .81, 16)
  disc('#167e84', .198, .034, .147, 'enamel', 1.137, 12)
  disc('#9fe3df', .271, .044, .017, 'enamel', 1, 12)

  // Each of the seven lens pods has six peripheral emitters plus a central one.
  const pupil = new T.CircleGeometry(1, 8)
  for (const [u, v] of units) {
    b.cyl('#abc2c9', ...point(u, v, .08), .116, .014, 'alloy', along, 16, .943)
    b.add(pupil, '#537383', ...point(u, v, .089), .102, .102, 1, 'enamel', rotation, 0)
    for (let i = 0; i < 7; i++) {
      const a = i * TAU / 6
      const px = u + (i < 6 ? .064 * Math.cos(a) : 0)
      const py = v + (i < 6 ? .064 * Math.sin(a) : 0)
      b.add(pupil, i % 2 ? '#99d9ef' : '#e2dfbb', ...point(px, py, .093), .0287, .0287, 1, 'lamp', rotation, 0)
      b.add(pupil, i === 6 ? '#fff3c3' : '#f4ffff', ...point(px, py, .098), .0215, .0215, 1, 'lamp', rotation, 0)
    }
  }
  pupil.dispose()
  for (const sign of [-1, 1]) {
    const a = point(.499 * sign, -.103, .032), c = point(.499 * sign, .103, .032)
    b.bar(ivory, point(.419 * sign, -.103, .022), a, .014, 'enamel', 6)
    b.bar(ivory, point(.419 * sign, .103, .022), c, .014, 'enamel', 6)
    b.bar(ivory, a, c, .014, 'enamel', 6)
  }

  // A two-link suspension keeps the rear service hub aligned with the lamp.
  const base = point(0, 0, -.138)
  const hinge: V = [x + side * .433, y + .427, z - .34]
  const pivot: V = [x - side * .846, y + .657, z - .616]
  disc(rail, -.118, .102, .117, 'alloy', 1, 14)
  b.bar(ivory, base, hinge, .052, 'enamel', 10)
  b.bar(ivory, hinge, pivot, .059, 'enamel', 10)
  b.bar(steel, [hinge[0], hinge[1] - .07, hinge[2]], [pivot[0], pivot[1] - .07, pivot[2]], .018, 'alloy')
  b.cyl(ivory, ...hinge, .084, .169, 'enamel', X, 14)
  b.cyl(rail, hinge[0], hinge[1], hinge[2] + .085, .057, .014, 'alloy', X, 12)
  b.cyl(steel, hinge[0], hinge[1], hinge[2] + .094, .031, .011, 'alloy', X, 10)
  b.bar(alloy, pivot, [pivot[0], 3.72, pivot[2]], .057, 'alloy', 12)
  b.cyl(ivory, ...pivot, .096, .162, 'enamel', undefined, 14)
  b.cyl(teal, pivot[0], pivot[1] - .065, pivot[2], .098, .016, 'enamel', undefined, 14)
  b.cyl(ivory, pivot[0], 3.716, pivot[2], .168, .12, 'enamel', undefined, 16)
}

/** Empty pre-use platform. Seams divide the head, trunk, seat and paired leg pads. */
export function theatreTable(b: Parts, x: number, z: number) {
  b.at(x, 0, z)
  b.soft('#263c4d', 0, .128, 0, .824, .184, 1.48, .066, 'alloy')
  b.soft(alloy, 0, .207, 0, .813, .12, 1.472, .053, 'alloy')
  b.soft(rail, 0, .325, -.051, .534, .198, .692, .046, 'alloy')
  b.soft(steel, 0, .525, -.051, .417, .391, .588, .043, 'alloy')
  b.box('#abbfc3', 0, .70, -.051, .333, .168, .49, 'alloy')
  b.box(pewter, 0, .792, -.051, .491, .074, .576, 'alloy')
  b.soft(ink, 0, .912, 0, .741, .19, 2.162, .047)
  b.box(alloy, 0, .982, 0, .774, .044, 2.154, 'alloy')
  for (const [a, c] of [[-1.086, -.672], [-.665, -.009], [.001, .344]]) {
    b.soft('#448b95', 0, 1.055, (a + c) / 2, .785, .105, c - a, .039)
  }
  b.soft('#d6ebe9', 0, 1.147, -.836, .521, .101, .342, .047)
  for (const s of [-1, 1]) {
    b.soft('#448b95', .2 * s, 1.055, .718, .389, .105, .735, .039)
    b.bar(alloy, [.426 * s, .923, -.974], [.426 * s, .923, .972], .019)
    for (const zz of [-.883, -.487, .162, .838]) {
      b.box(steel, .398 * s, .921, zz, .067, .071, .062, 'alloy')
    }
    for (const j of [-1, 1]) {
      b.cyl(tyre, .288 * s, .043, .571 * j, .043, .061, 'matte', Z, 8)
      b.cyl(steel, .361 * s, .883, .346 * j, .056, .055, 'alloy', Z, 12)
      b.cyl(ink, .393 * s, .883, .346 * j, .027, .021, 'alloy', Z, 8)
      b.box(rail, .251 * s, .271, .531 * j, .152, .022, .117, 'alloy')
      b.box(ocean, .251 * s, .287, .531 * j, .124, .012, .089)
    }
  }
  b.box(charcoal, 0, .511, .245, .23, .15, .018)
  b.box('#2f9eaa', 0, .542, .257, .166, .024, .007)
  for (let i = 0; i < 5; i++) b.box(steel, -.072 + .036 * i, .482, .258, .022, .022, .012, 'alloy')
  b.back()
}

/** The cart is centred at the location of the original equipment cabinet.
 * Its display is still drawn by the same vital() helper as the bedside screens. */
export function theatreCart(b: Parts, x: number, z: number) {
  b.at(x, 0, z)
  b.soft(rail, 0, .144, 0, .996, .076, .782, .03)
  b.soft('#b8cdd0', 0, .76, 0, .936, 1.19, .71, .046)
  b.soft(ivory, 0, 1.326, 0, .977, .065, .781, .032)
  b.box(rail, 0, .566, .357, .838, .724, .032)
  for (let i = 0; i < 4; i++) {
    const y = .299 + .176 * i
    b.soft(i === 3 ? '#9fcbd0' : ivory, 0, y, .381, .818, .162, .061, .02)
    b.box(rail, 0, y + .033, .416, .522, .031, .011)
    b.box(alloy, 0, y + .044, .427, .455, .017, .012, 'alloy')
  }
  b.box('#2e5160', 0, 1.122, .364, .843, .277, .045)
  for (let i = 0; i < 4; i++) {
    const px = -.334 + i * .132
    b.cyl(steel, px, 1.111, .393, .055, .025, 'alloy', X, 14)
    b.cyl(i % 2 ? '#467c9c' : ivory, px, 1.111, .42, .043, .043, 'enamel', X, 14)
    b.box(i % 2 ? linen : rail, px + .005, 1.134, .443, .009, .026, .004, 'enamel', [0, 0, -.217])
    b.box(i === 0 ? signal : '#b2d5eb', px, 1.214, .39, .043, .007, .002, 'lamp')
  }
  b.box(ink, .259, 1.124, .391, .204, .203, .014)
  for (let i = 0; i < 7; i++) b.box(steel, .26, 1.052 + i * .024, .4, .142, .008, .004)
  for (const s of [-1, 1]) {
    b.bar(alloy, [s * .528, 1.256, -.288], [s * .528, 1.256, .285], .017)
    for (const j of [-1, 1]) {
      b.bar(alloy, [s * .443, 1.256, .264 * j], [s * .53, 1.256, .264 * j], .014)
      b.cyl(tyre, .395 * s, .065, .298 * j, .065, .053, 'matte', Z, 10)
      b.cyl(steel, .395 * s, .065, .298 * j, .036, .064, 'alloy', Z, 8)
    }
  }
  // The loop returns to the cart. There is no connection to a person.
  for (let i = 0; i < 2; i++) {
    const u = -.508 - i * .047
    hose(b, i ? '#8ab5b9' : '#556d75', [[-.462, 1.117, .157], [u, 1.109, .156],
      [u - .052, .47, .108], [u - .047, .379 - .051 * i, -.071], [u, .905, -.167], [-.459, .962, -.173]], .016, 14)
  }
  b.back()
}
