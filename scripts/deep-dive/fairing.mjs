import { add, around, beam, bolts, box, cos, drum, ellipsoid, frame, hose, norm, pair, PI, range, rim, section, shaft, sin, surface, turn, X, Y, Z } from './workshop.mjs'
import { M } from '../../src/components/experiences/worlds/deep-dive/materials.ts'

import { TUNNELS } from '../../src/components/experiences/worlds/deep-dive/model.ts'

// Stations inferred from the fore and oblique photographs in SOURCES.md.
// Height, leading edge, after edge, half beam, length of rounded forebody.
const lines = [
  [.21, -1.68, 2.47, .04, .25], [.235, -2.03, 2.73, .39, .58],
  [.33, -2.38, 3.05, .76, .98], [.55, -2.73, 3.48, 1.05, 1.22],
  [.88, -3.02, 3.93, 1.31, 1.43], [1.32, -3.19, 4.37, 1.49, 1.58],
  [1.77, -3.28, 4.69, 1.57, 1.62], [2.14, -3.34, 4.77, 1.60, 1.63],
  [2.50, -3.51, 4.69, 1.58, 1.63], [2.93, -3.81, 4.52, 1.49, 1.56],
  [3.26, -3.94, 4.22, 1.36, 1.43], [3.49, -3.93, 3.99, 1.23, 1.35],
  [3.70, -3.83, 3.77, 1.08, 1.24], [3.91, -3.59, 3.52, .89, 1.07],
  [4.05, -3.24, 3.3, .65, .86], [4.13, -2.84, 3.18, .43, .62],
  [4.16, -2.54, 3.10, .21, .46], [4.17, -2.43, 3.02, .001, .40],
]
function station(y) {
  const i = lines.findIndex(row => row[0] >= y)
  if (i === 0) return lines[0]
  if (i < 0) return lines.at(-1)
  const [a, b, c, d] = [lines[Math.max(i - 2, 0)], lines[i - 1], lines[i], lines[Math.min(lines.length - 1, i + 1)]]
  const delta = c[0] - b[0], t = (y - b[0]) / delta
  return b.map((v, k) => v + (c[k] - v) * t * t * (3 - 2 * t) + delta * t * (1 - t)
    * ((1 - t) * (c[k] - a[k]) / (c[0] - a[0]) - t * (d[k] - v) / (d[0] - b[0])))
}

function shell() {
  section('fairing')
  const profiles = []
  for (let j = 0; j < lines.length - 1; j++) {
    const [a] = lines[j], [b] = lines[j + 1], steps = Math.max(2, Math.round((b - a) * 20))
    for (let i = 0; i < steps; i++) profiles.push(station(a + i * (b - a) / steps))
  }
  profiles.push(lines.at(-1))
  const rows = profiles.map(([y, fore, aft, w, nose]) => {
    const mid = fore + nose
    const half = [
      ...range(32, i => [mid - nose * cos(i * PI / 64), y, w * sin(i * PI / 64)]),
      ...range(60, i => {
        const t = i / 60
        // Nearly parallel amidships. The casing runs out to a vertical knife edge astern.
        return [mid + (aft - mid) * t, y, w * (1 - .08 * t * t - .92 * t ** 4)]
      }),
    ]
    return [...half, [aft, y, 0], ...half.slice(1).reverse().map(([x, y, z]) => [x, y, -z])]
  })
  surface(rows, M.fairing)
  // Thin fixed tailplane with a rounded leading edge, tapering into the fairing.
  const fin = [[1.94, 3.12, 4.69, .04], [2.18, 2.92, 4.93, .072], [3.89, 2.02, 4.93, .138],
    [4.08, 1.95, 4.91, .128], [4.13, 2.05, 4.87, .096], [4.14, 2.16, 4.78, .002]]
  surface(fin.map(([y, x, end, w]) => range(38, (_, t) => [x + (end - x) * (.5 - .5 * Math.sign(cos(t)) * Math.abs(cos(t)) ** .27), y, w * sin(t)])), M.enamel)
  box([3.52, 4.142, 0], [2.76, .067, .31], M.orange, .03)
  // Hatch, service covers, bail, aerials, rubber gaskets.
  for (const [x, r] of [[-2.31, .47], [.22, .33], [1.95, .24]]) {
    drum([x, 4.119, 0], Y, r, .109, M.graphite, 38)
    drum([x, 4.178, 0], Y, r - .025, .038, x < -2 ? M.enamel : M.orange, 38)
    bolts([x, 4.197, 0], Y, r - .07, 12, .013, M.steel)
  }
  for (const x of [-2.35, -.42, .68, 2.18]) {
    pair(s => {
      const z = s * (x < -2 ? .49 : .68), y = x < -2 ? 4.16 : 4.08
      hose([[x - .16, y - .15, z], [x - .16, y + .095, z], [x - .102, y + .148, z], [x + .118, y + .148, z], [x + .16, y + .105, z], [x + .16, y - .15, z]], .019, M.steel)
      for (const u of [x - .16, x + .16]) drum([u, y - .07, z], Y, .045, .05, M.alloy)
    })
  }
  for (const x of [.11, 1.43, 2.56, 3.03, 3.8, 4.39, 4.74]) {
    const height = x < 2 ? .18 : .227
    drum([x, 4.21, 0], Y, .088, .09, M.graphite)
    drum([x, 4.17 + height / 2, 0], Y, .042, height, M.steel)
    drum([x, 4.17 + height, 0], Y, .049, .006, M.rubber)
  }
  box([-.83, 4.172, 0], [.52, .112, .45], M.gunmetal, .037)
  rim([-.83, 4.225, 0], Z, .139, .036, M.steel, 24)
  box([-3.69, 3.885, 0], [.195, .12, .14], M.alloy, .023)
  rim([-3.70, 3.942, 0], Z, .056, .018, M.chrome, 20)
  pair(s => {
    const z = s * .091
    hose([[-3.71, 3.95, 0], [-3.81, 3.86, z], [-3.98, 3.61, z]], .014, M.cable)
    ellipsoid([-3.944, 3.62, z], [.079, .087, .079], M.red)
  })
  box([-3.931, 3.335, 0], [.051, .071, .293], M.rubber)
}

function windows() {
  section('ports')
  for (const angle of [0, -.90, .90]) {
    const y = 1.29, [, fore, , width, nose] = station(y)
    const axis = norm([-cos(angle) / nose, -.186, sin(angle) / width])
    const p = [fore + nose * (1 - cos(angle)), y, width * sin(angle)]
    const base = angle === 0 ? M.enamel : M.green
    turn(p, axis, [[-.147, .462], [-.052, .46], [.004, .444], [.024, .433], [.026, .386], [.018, .369], [-.061, .327]], base, 60)
    rim(add(p, axis, .013), axis, .44, .009, angle ? M.enamel : M.alloy, 60)
    turn(p, axis, [[.019, .385], [.035, .38], [.04, .37], [.041, .333], [.034, .329], [.018, .327]], M.gunmetal, 60)
    bolts(add(p, axis, .043), axis, .355, 12, .011, M.chrome)
    // A shallow convex cap above the conical pressure window. The shader draws its interior.
    turn(p, axis, [[.017, .331], [.026, .265], [.035, .15], [.039, .07], [.04, 0]], M.viewport, 60)
    rim(add(p, axis, .025), axis, .329, .005, M.steel, 60)
  }
  pair(s => {
    // Flush row of lights and acoustic heads follows the cheek.
    for (const [i, theta] of [.215, .40, .61, .868, 1.08, 1.36].entries()) {
      const h = 2.41 - .128 * theta
      const [, x, , w, f] = station(h), axis = norm([-cos(theta), .09, s * sin(theta)])
      const p = [x + f * (1 - cos(theta)), h, w * s * sin(theta)]
      const r = [.107, .067, .103, .059, .11, .062][i]
      drum(p, axis, r, .038, M.rubber)
      drum(add(p, axis, .021), axis, r * .81, .01, i % 2 === 1 ? M.glass : M.bezel)
      rim(add(p, axis, .018), axis, r * .89, .006, M.gunmetal, 20, 5)
    }
    for (const [x, y] of [[-.96, 2.93], [1.95, 2.35], [3.49, 1.85]]) {
      const [, a, end, w, r] = station(y), t = Math.max(0, (x - a - r) / (end - a - r))
      const z = s * w * (1 - .08 * t * t - .92 * t ** 4)
      box([x, y, z], [.166, .08, .049], M.steel)
      rim([x, y, z + s * .064], X, .083, .024, M.gunmetal, 18, 6)
    }
  })
}

function propeller(p, axis, r, nacelle) {
  const f = frame(axis)
  if (nacelle) {
    turn(p, axis, [[-.107, r * .96], [-.107, r], [-.091, r * 1.04], [.088, r * 1.04], [.108, r], [.108, r * .91], [.088, r * .88], [-.094, r * .88], [-.107, r * .96]], M.gunmetal, 28)
    rim(add(p, axis, .103), axis, r * .97, .009, M.steel, 28)
  }
  drum(p, axis, r * .2, .24, M.gunmetal)
  drum(add(p, axis, .125), axis, .034, .032, M.steel)
  range(5, (_, a) => {
    const rows = range(8, i => {
      const d = i / 7, arc = .31 * Math.sin(d ** .6 * 2.97)
      return range(8, (_, t) => add(add(p, around(f, a + .58 * d * d + arc * cos(t), r * (.13 + d * .72))), axis, (sin(t) * .009 + cos(t) * .035) * (.78 - .24 * d)))
    })
    surface(rows, M.alloy, true)
  })
  range(3, (_, a) => shaft(add(p, axis, -.079), add(add(p, axis, -.079), around(f, a, r * .98)), .01, M.steel, 7))
}

function drive() {
  section('drive')
  // Profile each intake into the compound curve of the casing. Both lips have a rolled edge.
  for (const [x, y, r] of TUNNELS) {
    const bore = [1, .997, .986, .967, .932, .875, .8, .68, .51, 0,
      -.51, -.68, -.8, -.875, -.932, -.967, -.986, -.997, -1].map(d => range(52, (_, t) => {
      const flare = Math.max(0, (Math.abs(d) - .95) * 20)
      const opening = r - .017 + .021 * flare ** 3
      const u = x + opening * cos(t), v = y + opening * sin(t)
      const [, front, back, w, length] = station(v)
      const k = u - front - length, ratio = k / (back - front - length)
      const edge = w * (k < 0 ? Math.sqrt(Math.max(0, 1 - (k / length) ** 2)) : 1 - .08 * ratio ** 2 - .92 * ratio ** 4)
      return [u, v, (edge + .0006) * d]
    }))
    surface(bore, M.recess)
    propeller([x, y, .49], Z, r - .017, false)
  }
  pair(s => {
    for (const h of [2.06, 2.87]) {
      const p = [4.945, h, s * .31], axis = norm([1, h > 2.4 ? .16 : -.16, .23 * s])
      shaft([4.02, h, .20 * s], add(p, axis, -.1), .064, M.steel)
      shaft([4.48, h - .27, .07 * s], add(p, axis, -.12), .032, M.gunmetal)
      hose([[4.21, h - .32, .23 * s], [4.54, h - .16, .27 * s], [4.69, h, .29 * s], p], .013, M.cable)
      propeller(p, axis, .23, true)
    }
    // Segmented landing shoes with isolators and polished wear strips.
    for (const x of [-1.71, 1.83]) {
      const z = .775 * s
      box([x, .132, z], [1.99, .244, .266], M.rubber, .072)
      box([x, .036, z], [1.92, .072, .265], M.gunmetal, .033)
      for (const t of [-.69, -.24, .24, .69]) {
        box([x + t, .196, z], [.414, .291, .275], M.alloy, .026)
        box([x + t, .32, z], [.341, .193, .22], M.graphite, .018)
        for (const dx of [-.16, .16]) drum([x + t + dx, .252, z + .142 * s], Z, .021, .019, M.chrome, 8)
      }
    }
    // Battery bay between the two shoes.
    for (const dx of [-.48, -.12, .24, .60]) {
      box([dx, .672, s * 1.02], [.31, .395, .29], M.rubber, .026)
      box([dx, .761, s * 1.134], [.30, .14, .093], M.red)
      for (const e of [-.098, .098]) drum([dx + e, .56, 1.17 * s], Z, .026, .032, M.steel, 8)
      beam([dx - .179, .36, .85 * s], [dx - .179, .94, 1.34 * s], .023, .051, M.steel)
    }
  })
}
export function fairing() { shell(); windows(); drive() }
