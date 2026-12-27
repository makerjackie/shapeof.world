import { Batch, rings, signedPower, type Point } from './mesh'

// All positions are relative to the centre of the head, with the table surface at y=.846 m.
type Profile = [z: number, halfWidth: number, low: number, high: number, x?: number]
const whiteBand = 0xf8eee0, skin = 0xca8c68, blush = 0xb9795e, hair = 0x342829
const gown = 0x4ba4aa, seam = 0x296578, trim = 0xb8e2dc, trousers = 0x497c94

function contour(batch: Batch, profile: Profile[], tint: number, sides = 22, exponent = 1, fold = 0) {
  batch.add(rings(profile.length, sides, (row, a) => {
    const [z, width, low, high, x = 0] = profile[row]
    const drape = fold * Math.sin(a * 8 + z * 32) * Math.sin(Math.PI * row / (profile.length - 1))
    return [
      x + width * signedPower(Math.cos(a), exponent) * (1 + drape),
      (low + high) / 2 + (high - low) / 2 * signedPower(Math.sin(a), exponent) * (1 + drape), z,
    ]
  }), tint, (_, y) => Math.min(1, .61 + (y - .845) * 3.9))
}

function head(body: Batch) {
  body.ball([0, .947, .129], [.061, .072, .106], skin, 18)
  const skull: Profile[] = [
    [-.119, 0, .965, .965], [-.114, .022, .931, 1.002], [-.097, .052, .901, 1.029],
    [-.066, .072, .88, 1.055], [-.033, .079, .875, 1.062], [-.018, .08, .878, 1.059],
    [-.004, .079, .886, 1.051], [.011, .078, .895, 1.049], [.032, .074, .911, 1.055],
    [.05, .07, .923, 1.055], [.072, .059, .939, 1.052], [.089, .046, .968, 1.05],
    [.102, .027, .99, 1.044], [.107, 0, 1.015, 1.015],
  ]
  contour(body, skull, skin, 44, .93)

  function skullAt(z: number) {
    const i = Math.max(1, skull.findIndex(r => r[0] >= z))
    const before = skull[i - 1], after = skull[i]
    const t = (z - before[0]) / (after[0] - before[0])
    const sample = (k: 1 | 2 | 3) => before[k] + t * (after[k] - before[k])
    return { width: sample(1), radius: (sample(3) - sample(2)) / 2, centre: (sample(3) + sample(2)) / 2 }
  }
  function front(x: number, z: number, raised = 0): Point {
    const { width, radius, centre } = skullAt(z)
    const t = Math.pow(Math.abs(x / width), 2 / .93)
    return [x, centre + Math.pow(1 - t, .93 / 2) * radius + raised, z]
  }
  function scalp(t: number, a: number): Point {
    const top = Math.sin(a)
    const end = -.052 + .124 * Math.pow(Math.min(1, .762 * (1 - top)), .94) - .005 * Math.cos(4 * a)
    const z = -.119 + t * (end + .119)
    const { width, centre, radius } = skullAt(z)
    const volume = (.012 + .002 * Math.sin(a * 13 + t * 2)) * Math.pow(Math.sin(Math.PI * t), .61)
    return [(width + volume) * signedPower(Math.cos(a), .93),
      centre + (radius + volume) * signedPower(Math.sin(a), .93), z - .008 * (1 - t)]
  }
  body.add(rings(17, 44, (row, a) => scalp(row / 16, a)), hair)
  for (let i = -8; i <= 8; i++) {
    const line = Array.from({ length: 9 }, (_, j) => scalp(.081 + .11 * j, Math.PI / 2 + i * .153 + .164 * Math.cos(.352 * j)))
    body.tube(line, u => .0006 + .0012 * Math.sin(Math.PI * u), 0x493637, 12, 4)
  }

  for (const s of [-1, 1]) {
    body.ball([s * .077, .974, .017], [.011, .019, .031], skin, 12)
    body.ball([s * .081, .985, .014], [.005, .009, .018], blush, 10)
    body.tube([front(s * .014, .008), front(s * .028, .012, .0008), front(s * .037, .011, .0008), front(s * .047, .006)],
      u => .0007 + .001 * Math.sin(Math.PI * u), 0x493431, 10, 5)
    body.tube([front(s * .012, -.008, .001), front(s * .028, -.011, .001), front(s * .039, -.012, .001), front(s * .053, -.006)],
      u => .0036 - .0026 * u, 0x4d3530, 10, 5)
    body.ball([s * .009, 1.056, .042], [.0075, .007, .006], skin, 10)
    body.ball([s * .007, 1.061, .046], [.004, .0018, .0028], 0x8b5143, 8)
  }
  contour(body, [[.002, .005, 1.044, 1.051], [.023, .008, 1.045, 1.064],
    [.036, .011, 1.047, 1.072], [.042, .011, 1.05, 1.069], [.049, .005, 1.05, 1.055]], skin, 10)
  body.ball([0, 1.052, .068], [.02, .0034, .005], 0xb66f60, 12)
  body.tube([[-.022, 1.048, .064], [-.009, 1.054, .065], [0, 1.055, .066],
    [.009, 1.054, .065], [.022, 1.048, .064]], .0011, 0x854735, 8, 5)
}

function arm(body: Batch, s: number) {
  const mirror = (path: Point[]): Point[] => path.map(([x, y, z]) => [x * s, y, z])
  body.tube(mirror([[.154, .937, .252], [.207, .956, .166], [.23, .979, .096], [.253, 1.004, .023]]),
    u => .069 - .019 * u, gown, 10, 14)
  body.tube(mirror([[.249, 1, .035], [.253, 1.004, .022]]), .054, trim, 2, 16)
  body.tube(mirror([[.244, 1.0, .043], [.261, 1.012, -.055], [.228, 1.007, -.126],
    [.168, .973, -.201], [.115, .956, -.249]]), u => .041 - .013 * u + .007 * Math.sin(Math.PI * u), skin, 16, 12)
  if (s < 0) {
    body.tube(mirror([[.145, .965, -.221], [.128, .96, -.237]]), .035, whiteBand, 2, 16)
    body.tube(mirror([[.143, .964, -.223], [.14, .964, -.226]]), .0356, seam, 2, 16)
  }
  body.ball([.085 * s, .947, -.273], [.036, .022, .056], skin, 14, [-.15, s * .71, 0])
  body.ball([.115 * s, .95, -.286], [.012, .014, .032], skin, 10, [-.19, s * .44, 0])
  for (let i = 0; i < 4; i++) {
    const x = .036 + i * .012, z = -.295 - .01 * i
    body.tube(mirror([[x + .013, .946, z + .015], [x, .94, z], [x - .014, .933, z - .018 + Math.abs(i - 1) * .005]]),
      u => .0089 - u * .002, skin, 5, 6)
  }
}

function leg(body: Batch, s: number) {
  const leg: Profile[] = [
    [.64, .082, .865, 1.017, s * .077], [.724, .095, .85, 1.033, s * .085],
    [.801, .088, .852, 1.032, s * .091], [.88, .079, .865, 1.025, s * .093],
    [.97, .071, .887, 1.021, s * .092], [1.022, .073, .895, 1.017, s * .09],
    [1.056, .066, .897, 1.025, s * .088], [1.096, .065, .887, 1.019, s * .086],
    [1.147, .059, .865, .996, s * .085], [1.216, .063, .85, .981, s * .083],
    [1.285, .06, .846, .975, s * .08], [1.385, .052, .854, .96, s * .079],
    [1.454, .05, .859, .954, s * .077], [1.49, .053, .867, .958, s * .075],
    [1.504, .051, .866, .955, s * .074], [1.51, 0, .911, .911, s * .074],
  ]
  contour(body, leg, trousers, 18, .92, .056)
  const edge: Point[] = leg.slice(1, -1).map(([, width, low, high, x], i) =>
    [(x ?? 0) + width * s, (low + high) / 2, leg[i + 1][0]])
  body.tube(edge, .0024, 0x6da3b2, 25, 5)
  body.ball([s * .074, .904, 1.54], [.041, .051, .088], 0xd5dfdf, 16)
  const sock = [
    [.85, 0, 0, 1.567], [.855, .026, .029, 1.567], [.882, .039, .047, 1.57],
    [.915, .041, .049, 1.573], [.951, .038, .04, 1.58], [.98, .039, .034, 1.58],
    [1.003, .043, .033, 1.578], [1.026, .046, .032, 1.57], [1.049, .044, .03, 1.564],
    [1.066, .041, .028, 1.559], [1.082, .029, .022, 1.558], [1.087, .009, .009, 1.557],
    [1.088, 0, 0, 1.557],
  ]
  body.add(rings(sock.length, 18, (i, a) => {
    const [y, w, d, z] = sock[i]
    return [s * (.074 + (y - .863) * .126) + w * signedPower(Math.cos(a), .82), y, z - d * Math.sin(a)]
  }), 0xd2e0e1)
  for (let i = 5; i < 10; i++) {
    const [y, , depth, z] = sock[i]
    const x = s * (.074 + (y - .863) * .126)
    body.tube([[x - .026, y, z + depth - .007], [x, y, z + depth], [x + .026, y, z + depth - .007]], .002, 0x93adb3, 6, 4)
  }
}

export function addPatient(body: Batch) {
  for (const s of [-1, 1]) {
    leg(body, s)
    arm(body, s)
  }
  head(body)
  contour(body, [
    [.134, .057, .91, .995], [.151, .129, .893, 1.007], [.181, .169, .865, 1.02],
    [.211, .193, .85, 1.036], [.265, .186, .847, 1.055], [.315, .16, .847, 1.062],
    [.381, .157, .846, 1.063], [.45, .149, .853, 1.057], [.514, .144, .861, 1.05],
    [.574, .151, .86, 1.052], [.615, .163, .852, 1.045], [.651, .173, .848, 1.043],
    [.674, .172, .848, 1.048], [.715, .181, .851, 1.042], [.726, .177, .855, 1.041],
    [.731, 0, .945, .945],
  ], gown, 26, .87, .025)
  for (const s of [-1, 1]) {
    body.tube([[.068 * s, .971, .136], [.074 * s, 1.005, .159], [.042 * s, 1.033, .205],
      [0, 1.052, .255]], .007, trim, 13)
    body.tube([[.148 * s, .977, .344], [.144 * s, .983, .466], [.138 * s, .983, .545],
      [.159 * s, .984, .675], [.175 * s, .979, .722]], .002, seam, 20, 5)
  }
  body.tube([[0, 1.052, .254], [-.027, 1.062, .352], [-.054, 1.048, .473],
    [-.078, 1.038, .581], [-.104, 1.029, .716]], .0035, trim, 24)
  for (let i = 0; i < 3; i++) body.ball([-.031 - i * .025, 1.063 - i * .012, .34 + i * .115], [.005, .002, .005], trim, 8)
}
