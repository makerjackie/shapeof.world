import { add, around, beam, bolts, box, drum, ellipsoid, F, frame, hose, norm, pair, range, rim, section, shaft, turn, Y, Z } from './workshop.mjs'
import { M } from '../../src/components/experiences/worlds/deep-dive/materials.ts'
import { FLOOD_AXIS, INNER_Z, SOURCE_X, SOURCE_Y, SOURCE_Z, TASK_AXIS } from '../../src/components/experiences/worlds/deep-dive/model.ts'

function flood(p, normal, radius) {
  const f = frame(normal)
  turn(p, normal, [[-.18, 0], [-.18, radius * .81], [-.16, radius], [-.012, radius], [.008, radius * .93], [.008, radius * .88], [-.024, radius * .85], [-.024, 0]], M.graphite, 22)
  for (const dx of [-.105, -.065, -.018]) rim(add(p, normal, dx), normal, radius, .005, M.gunmetal, 22, 5)
  range(4, (_, t) => {
    const c = add(p, around(f, t + .65, radius * .532)), r = radius * .315
    turn(c, normal, [[-.023, r], [.003, r], [.005, r * .89], [-.009, r * .54], [-.01, 0]], M.chrome, 12)
    drum(add(c, normal, -.008), normal, r * .74, .008, M.lamp, 12)
  })
}
function cameras() {
  section('lights')
  pair(s => {
    const z = s * .513
    // The paired yokes carry pan-tilt cameras below the four-emitter floodlights.
    beam([-3.68, 2.98, z * 1.1], [-4.154, 2.98, z], .114, .087, M.graphite, .012)
    box([-3.746, 2.99, z * 1.09], [.06, .175, .185], M.gunmetal)
    drum([-4.12, 2.97, z], Y, .086, .20, M.steel)
    drum([-4.12, 2.818, z], Y, .091, .12, M.enamel)
    drum([-4.12, 2.717, z], Y, .077, .084, M.rubber)
    drum([-4.12, 2.58, z], Y, .062, .22, M.steel)
    drum([-4.12, 2.50, z], Z, .071, .491, M.gunmetal)
    for (const d of [-1, 1]) {
      const p = [-4.272, 2.50, z + .188 * d], axis = norm([-1, -.143, d * .105])
      turn(p, axis, [[-.306, 0], [-.306, .069], [-.241, .077], [-.065, .077], [-.053, .093], [-.003, .093], [0, .08], [-.024, .067], [-.026, 0]], M.steel, 18)
      drum(add(p, axis, -.006), axis, .076, .023, M.graphite)
      drum(p, axis, .058, .018, M.glass)
      rim(p, axis, .08, .006, M.rubber, 18)
      shaft([-4.12, 2.97, z], [-4.12, 3.02, z + .17 * d], .028, M.steel)
    }
    const axis = ([x, y, side]) => norm([x, y, side * s])
    flood([SOURCE_X, SOURCE_Y, s * SOURCE_Z], axis(FLOOD_AXIS), .129)
    flood([SOURCE_X, SOURCE_Y, s * INNER_Z], axis(TASK_AXIS), .103)
    for (let i = 0; i < 3; i++) {
      const d = .024 * i
      hose([[-3.7, 2.61 + d, z], [-3.84, 2.44 + d, z * 1.29], [-4.06, 2.355 + d, z * .73], [-4.1, 2.44, z * .61]], .009, i === 2 ? M.cable : M.rubber)
    }
    hose([[-4.11, 3, z], [-4.025, 2.905, z * 1.28], [-3.91, 2.67, z * 1.16], [-4.03, 2.52, z]], .013, M.red)
    hose([[-4.12, 3.03, z], [-4.105, 3.081, z * .52], [-4.085, 3.04, 0]], .009, M.cable)
  })
}

// Shoulder, parallel links, elbow, wrist rotator and a two-finger gripper, folded for descent.
function manipulators() {
  section('arms')
  pair(s => {
    const at = (x, y, dz = 0) => [x, y, s * (.943 + dz)]
    drum(at(-3.337, .46), Y, .172, .087, M.gunmetal)
    bolts(at(-3.337, .51), Y, .146, 10, .014, M.steel)
    drum(at(-3.337, .585), Y, .128, .171, M.graphite)
    drum(at(-3.337, .634), Z, .113, .295, M.alloy)
    const lean = s > 0 ? .095 : -.025
    const elbow = at(-3.493 + lean, 1.752, .016)
    beam(at(-3.337, .63), elbow, .128, .182, M.gunmetal, .025)
    for (const d of [-1, 1]) {
      const off = .109 * d
      beam(at(-3.339, .64, off), add(elbow, Z, off * s), .029, .158, M.graphite, .012)
      const a = at(-3.213, .69, .083 * d), b = at(-3.234 + lean, 1.605, .087 * d)
      shaft(a, b, .031, M.chrome)
      shaft(a, at(-3.224 + .62 * lean, 1.272, .087 * d), .051, M.gunmetal)
      drum(at(-3.224 + .62 * lean, 1.272, .087 * d), Y, .054, .031, M.steel)
    }
    for (const hinge of [at(-3.347, .643), elbow, at(-3.664 + lean, 1.136)]) {
      drum(hinge, Z, .118, .253, M.graphite)
      drum(add(hinge, Z, .129 * s), Z, .09, .021, M.gunmetal)
      bolts(add(hinge, Z, .142 * s), Z, .073, 6, .01, M.steel)
      drum(add(hinge, Z, .149 * s), Z, .039, .011, M.rubber)
    }
    const wrist = at(-3.694 + lean, 1.105)
    shaft(elbow, wrist, .087, M.graphite)
    shaft(at(-3.659 + lean, 1.256), wrist, .093, M.gunmetal)
    const jaw = at(-3.808 + lean, .906, -.097)
    const dir = norm(add(jaw, wrist, -1))
    turn(wrist, dir, [[-.046, .063], [.029, .106], [.167, .089], [.173, .072], [.219, .072]], M.gunmetal)
    for (const d of [.028, .161, .210]) rim(add(wrist, dir, d), dir, d < .08 ? .101 : .081, .011, M.chrome, 16, 5)
    drum(jaw, Z, .062, .142, M.alloy)
    for (const d of [-1, 1]) {
      const a = add(jaw, Z, .046 * d)
      const b = add(add(jaw, dir, .156), Z, .083 * d)
      const c = add(add(jaw, dir, .235), Z, .026 * d)
      beam(a, b, .045, .043, M.steel)
      beam(b, c, .046, .04, M.alloy)
      shaft(add(c, dir, -.04), c, .023, M.graphite, 8)
      drum(b, Z, .024, .056, M.chrome, 9)
    }
    for (let j = 0; j < 4; j++) {
      const u = j * .022, d = .081 + u
      hose([at(-3.12, .35, -u), at(-3.02 + u, .55, d * .66), at(-3.08, .872, d), at(-3.14 + lean, 1.36, d),
        at(-3.29 + lean, 1.734, d), at(-3.464 + lean, 1.807, d), at(-3.551 + lean, 1.594, d), at(-3.644 + lean, 1.116, d * .5)], .012, j === 0 ? M.cable : M.rubber)
      drum(at(-3.128 + lean, 1.36, d), Y, .014, .052, M.steel, 8)
      hose([at(-3.27, .516, d), at(-3.07, .657, d), at(-2.9 + u, .51 + u, -.06), at(-2.69, .392, -.12)], .012, M.rubber)
    }
  })
}

function sampleGear() {
  section('samples')
  // The red specimen case is a demonstrator. The original front rack accepts different payloads.
  box([-4.467, .49, .33], [1.04, .411, .766], M.marker, .055)
  box([-4.467, .711, .33], [1.065, .079, .79], M.marker, .035)
  box([-4.467, .67, .33], [1.054, .025, .774], M.rubber, .011)
  for (const x of [-4.923, -4.018]) {
    for (const z of [-.019, .679]) box([x, .481, z], [.075, .386, .087], M.red, .019)
  }
  for (let n = 0; n < 4; n++) box([-4.467, .749, .111 + .146 * n], [.80, .021, .055], M.red)
  for (const z of [.098, .559]) {
    box([-4.996, .66, z], [.047, .13, .095], M.gunmetal)
    box([-5.022, .658, z], [.013, .082, .067], M.steel, .005)
    drum([-5.024, .681, z], F, .012, .016, M.rubber, 7)
  }
  for (const x of [-4.795, -4.103]) {
    box([x, .626, .727], [.095, .118, .022], M.steel)
    shaft([x - .052, .651, .749], [x + .052, .651, .749], .023, M.gunmetal)
  }
  // Rack of corers, with handles, retainers and a transfer hose.
  for (const x of [-4.72, -4.394, -4.073]) {
    for (const z of [-.537, -.234]) {
      const p = [x, .301, z]
      drum(add(p, Y, .208), Y, .116, .416, M.gunmetal)
      for (const dy of [.051, .267, .39]) drum(add(p, Y, dy), Y, .125, .031, M.steel)
      drum(add(p, Y, .418), Y, .114, .056, M.alloy)
      rim(add(p, Y, .483), Z, .064, .016, M.chrome, 18, 6)
      shaft(add(p, Y, .42), add(p, Y, .505), .022, M.gold, 9)
    }
  }
  for (const z of [-.683, -.091]) {
    box([-4.415, .473, z], [.972, .309, .026], M.graphite)
    for (let i = 0; i < 6; i++) box([-4.806 + i * .16, .473, z + .013], [.019, .319, .016], M.gunmetal)
  }
  for (let j = 0; j < 11; j++) {
    const z = -.70 + j * .14, x = -3.632 + .054 * Math.sin(j * 2.17)
    drum([x, .449, z], Y, .064, .299, j % 3 ? M.steel : M.gunmetal)
    drum([x, .593, z], Y, .059, .042, M.graphite)
    drum([x, .634, z], Y, .033, .052, j % 4 ? M.gold : M.red)
    hose([[x, .654, z], [x + .083, .743, z], [x + .239, .642, z + .103], [-3.203, .411, z + .121], [-2.549, .379, z]], .013, j % 3 ? M.rubber : M.cable)
  }
  const h = [[-3.971, .314, -.07], [-3.836, .569, -.052], [-3.805, .815, .231], [-3.544, .667, .73], [-3.388, .389, .753]]
  hose(h, .045, M.alloy, 9, 24)
  hose([[-4.942, .256, -.691], [-4.157, .31, -.732], [-3.822, .669, -.611], [-3.514, .526, -.672], [-3.053, .398, -.78]], .028, M.cable)
  ellipsoid([-3.155, .458, 0], [.19, .163, .419], M.graphite)
}

function basket() {
  section('chassis')
  box([-3.835, .193, 0], [2.624, .065, 1.594], M.vent, .014)
  for (let i = 0; i < 8; i++) box([-5.087 + i * .35, .241, 0], [.082, .063, 1.592], M.alloy, .013)
  for (const x of [-5.106, -3.852, -2.725]) {
    box([x, .244, 0], [.088, .116, 1.63], M.steel, .017)
    for (let i = 0; i < 12; i++) drum([x - .043, .246, -.764 + i * .139], F, .013, .009, M.gunmetal, 7)
  }
  pair(s => {
    box([-3.814, .265, s * .792], [2.634, .121, .063], M.steel, .012)
    box([-2.971, .347, s * .92], [1.453, .128, .403], M.gunmetal, .025)
    box([-2.97, .412, s * .948], [1.436, .041, .352], M.steel)
    beam([-3.81, .27, s * .75], [-2.3, .712, s * .882], .077, .063, M.graphite)
    for (let i = 0; i < 9; i++) drum([-5.012 + i * .229, .267, s * .824], Z, .012, .014, M.gunmetal, 7)
    for (const x of [-4.98, -4.358, -3.841]) {
      shaft([x, .307, s * .796], [x, .419, s * .796], .017, M.chrome)
      drum([x, .327, s * .796], Y, .033, .045, M.gunmetal, 9)
    }
    shaft([-5.021, .414, s * .795], [-3.762, .414, s * .795], .017, M.chrome)
  })
}
export function foredeck() { cameras(); manipulators(); basket(); sampleGear() }
