import { type Sample, Skin, Surface, oval, tone, useNormal, vec } from './mesh'
import { mix, PI, random, smooth } from './model'

type Rand = () => number
export type Detail = 'scout' | 'neighbour'

/** One worker viewed dorsally, face towards +y. Each abdominal tergite has
 * its own rolling lip, pigmentation and row of trailing hairs. */
function* abdomen(skin: Skin, rng: Rand, fine: boolean) {
  // top edge of a plate, widest radius near this edge, centre height
  const rings = [
    [.26, .60, .06], [-1.10, 1.89, .04], [-2.48, 2.08, -.02], [-3.76, 1.99, -.09],
    [-4.98, 1.63, -.22], [-6, 1.02, -.36], [-6.85, .035, -.6],
  ]
  for (let i = 0; i < 6; i++) {
    const [y, r, z] = rings[i], [ny, nr, nz] = rings[i + 1]
    const plate: Sample = (u, v) => {
      const a = (u - .5) * 2 * PI, s = Math.sin(a), c = Math.cos(a)
      const lip = .05 * Math.sin(PI * v) - .085 * smooth((v - .87) / .14) - .16 * (1 - smooth(v * 10))
      const radius = Math.max(.014, mix(r, nr, v) + (i === 0 ? .385 : .038) * Math.sin(v * PI) + lip)
      const bend = (.16 * s ** 2 - .10 * c) * (i === 5 ? 1 - v : 1)
      return vec(s * radius, mix(y + .05, ny - .025, v) + bend, mix(z, nz, v) + radius * c * .83)
    }
    skin.grid(fine ? 72 : 18, fine ? 26 : 7, plate, (u, v) => {
      const a = (u - .5) * 2 * PI
      const spots = Math.exp(-((a * 3.9) ** 2)) * .17 + .075 * Math.cos(a * 4) + .04 * Math.sin(a * 10 + i)
      const edge = [.69, .72, .60, .45, .28, -.4][i] - spots
      const dark = smooth((v - edge) * 22) * .94
      const amber = [0xb8621d, 0xe89331, 0xd6882c, 0x98531e, 0x5e341f, 0x38231c][i]
      const shade = (.92 + .14 * rng()) * (.66 + .34 * smooth(v * 6)) * (1 - .52 * smooth((v - .88) * 8))
      return tone(amber, 0x211712, dark, shade)
    }, Surface.Shell, -1)

    yield
    const total = fine ? 1240 : 132
    for (let k = 0; k < total; k++) {
      const u = .5 + (rng() - .5) * .72
      const fringe = k < total * .58 && i !== 0 && i !== 5
      const v = fringe ? .71 + .24 * rng() : .03 + .93 * rng()
      const n = useNormal(plate, u, v), p = plate(u, v)
      const dir = n.clone().multiplyScalar(.22 + .29 * rng()).add(vec((p.x * .16 + rng() - .49) * .5, -1, .03))
      const length = (.09 + rng() * .22) * (i > 3 ? 1.25 : 1)
      const color = fringe ? tone(0x765638, 0xf3dab0, rng()) : tone(0x422a1f, 0xc18b54, rng())
      skin.seta(p, n, dir.multiplyScalar(length), fine ? .007 : .021, color, -1, fine, fringe)
    }
    yield
  }
}

/** A coat is made of tapered, swept guard hairs and a shorter undercoat.
 * Sparse at the centre of the scutum where the cuticle shows through. */
function* coat(skin: Skin, patch: Sample, rng: Rand, count: number, face: boolean, fine: boolean) {
  for (let i = 0; i < count; i++) {
    if (i % 830 === 0) yield
    const u = .5 + (rng() - .5) * .69, v = Math.acos(rng() * 1.96 - .98) / PI
    const p = patch(u, v), n = useNormal(patch, u, v)
    const scutum = face ? 0 : Math.exp(-(.95 * p.x ** 2 + 1.2 * (p.y - 2.24) ** 2)) * Math.max(n.z, 0)
    if (rng() < scutum * .95) continue
    const fringe = Math.abs(p.x) > 1.2 || n.z < .5
    const guard = rng() < .29
    const l = (guard ? .38 + rng() * .44 : .10 + rng() * .37) * (face ? .54 : 1) * (1 - .76 * scutum)
    const back = face ? Math.tanh(5.24 - p.y) : .5 + .27 * Math.sin(p.x * 2.7 - p.y)
    const dir = n.clone().add(vec((rng() - .5) * 1.06 + .25 * p.x, -back - rng() * .75, rng() * .4 - .34))
    const edge = fringe ? .21 : 0, pigment = rng() * .77 + edge - scutum * .61
    const c = face ? tone(0x382723, 0xefca80, pigment * .88) : tone(0x502a0c, 0xffcd73, pigment, .82 + .36 * rng())
    skin.seta(p.addScaledVector(n, -.022), n, dir.setLength(l), (fine ? .004 + .008 * rng() : .019) * (face ? .85 : 1), c, 0, fine, guard)
  }
}

function* head(skin: Skin, rng: Rand, fine: boolean) {
  const base = oval(0, 5.12, .02, 1.63, 1.34, 1.43)
  const face: Sample = (u, v) => {
    const p = base(u, v)
    p.x *= .96 - .16 * (p.y - 5.45)
    p.z -= .27 * (p.y - 5.2)
    return p
  }
  skin.grid(fine ? 50 : 15, fine ? 32 : 10, face, () => tone(0x2a211a, 0x141317, rng()), Surface.Shell)
  yield* coat(skin, face, rng, fine ? 3400 : 300, true, fine)
  for (const s of [-1, 1]) {
    yield
    const bulge = oval(1.205 * s, 5.16, .37, .592, 1.098, .999, -.28 * s)
    const eye: Sample = (u, v) => {
      const p = bulge(u, v)
      p.x -= s * .18 * (p.y - 5.05) ** 2
      p.z -= .23 * (p.y - 5.1)
      return p
    }
    skin.grid(fine ? 52 : 14, fine ? 48 : 10, eye, () => tone(0x241d18), Surface.Eye)
    if (fine) for (let i = 0; i < 540; i++) {
      const u = .5 + rng() * .39 * s - .12 * s, v = .1 + .8 * rng()
      const p = eye(u, v), n = useNormal(eye, u, v)
      skin.seta(p, n, n.clone().multiplyScalar(.052 + rng() * .113).add(vec(.026 * s, -.05, 0)), .0058, tone(0x382616, 0xbf965a, rng()), 0, false)
    }
    // Scape, pedicel, then a flexible, ringed flagellum.
    const joint = s === -1 ? -2 : -3
    skin.tube([[s * .43, 5.92, .42, .15], [s * .41, 6.38, .61, .102], [s * .9, 7.24, .95, .071], [s * .98, 7.37, .99, .104]], 0x362217, joint, fine ? 12 : 5)
    const segs = fine ? 10 : 4
    for (let i = 0; i < segs; i++) {
      const point = (t: number, r: number): [number, number, number, number] => [
        s * (.98 + .4 * t + t * t * 1.06), 7.36 + 1.74 * t - .92 * t ** 2 + .28 * t * s, .99 + .39 * t - .52 * t ** 2, r * (1 - .32 * t),
      ]
      skin.tube([point(i / segs, .082), point((i + .23) / segs, .102), point((i + 1) / segs, i === segs - 1 ? .031 : .087)], 0x261b15, joint, fine ? 9 : 4)
    }
    skin.tube([[.6 * s, 5.97, -.42, .285], [.46 * s, 6.46, -.48, .215], [.08 * s, 6.64, -.69, .055]], 0x362113, 0, 8)
  }
  if (fine) for (const x of [-.33, 0, .33]) {
    skin.grid(14, 10, oval(x, x === 0 ? 5.18 : 4.94, 1.417, .134, .132, .112), () => tone(0x211a13), Surface.Glass)
  }
}

function* legs(skin: Skin, fine: boolean, rng: Rand) {
  // Coxa–trochanter, femur, flattened tibia, basitarsus and segmented foot.
  const knots = [
    [[1, 2.63, -.76], [1.64, 2.71, -.7], [2.64, 3.71, .19], [2.32, 5.16, -1.14], [2.62, 5.98, -1.91], [2.85, 6.86, -2.24]],
    [[1.05, 1.95, -.94], [1.68, 1.79, -.94], [2.78, 1.33, .35], [3.84, 1.96, -.93], [4.39, 1.77, -1.83], [4.89, 2.2, -2.24]],
    [[.89, .88, -.91], [1.26, .25, -.69], [2.64, -.29, -.25], [3.62, -2.68, -.88], [3.63, -4.33, -1.73], [4.12, -5.08, -2.24]],
  ]
  for (const s of [-1, 1]) for (const [i, row] of knots.entries()) {
    yield
    const joint = (s === 1 ? 4 : 1) + i
    const path = row.map(([x, y, z], k) => vec(x * s + (k > 1 ? .11 * Math.sin(k + i) : 0), y + .09 * k * s, z))
    for (let j = 0; j < 5; j++) {
      const from = path[j], to = path[j + 1], hind = i === 2
      const r = [ .26, .234, hind ? .39 : .20, hind ? .286 : .13, .081 ][j]
      const x = (t: number, rad: number): [number, number, number, number] => [ ...from.clone().lerp(to, t).toArray(), r * rad ]
      const thick = j === 2 && hind
      skin.tube([x(-.04, .4), x(.07, thick ? .43 : .83), x(thick ? .72 : .4, 1), x(.88, thick ? 1 : .72), x(1.05, .4)], j > 2 ? 0x623310 : 0x331e12, joint, fine ? 11 : 5, thick ? .45 : .79)
      if (fine) {
        if (j !== 0) {
          const jointR = [.2,.173,.148,hind ? .186 : .119,hind ? .10 : .073][j]
          skin.grid(10,6,oval(from.x,from.y,from.z,jointR,jointR*.96,jointR*.83),
            () => tone(0x462c17), Surface.Leg, joint)
        }
        if (j >= 3) for (let k = 0; k < 4; k++) skin.tube([x(k * .25, .66), x(k * .25 + .115, 1.11), x(k * .25 + .22, .82)], 0x361c0b, joint, 7)
        for (let b = 0; b < (thick ? 170 : 54); b++) {
          const t = rng(), n = vec((rng() - .5) * 2, rng() - .5, rng()).normalize()
          const p = from.clone().lerp(to, t).addScaledVector(n, r * (thick ? .35 + .55 * t : .74))
          const dir = n.clone().multiplyScalar(.045 + (.12 + (thick ? .15 : 0)) * rng()).add(to.clone().sub(from).setLength(.15))
          skin.seta(p, n, dir, .007, tone(0x392113, 0xbf8546, rng()), joint, false)
        }
      }
    }
    const foot = path[5]
    for (const side of [-1, 1]) skin.tube([[...foot.toArray(), .062], [foot.x + side * .085, foot.y + (i === 2 ? -.12 : .12), -2.22, .038],
      [foot.x + side * .068, foot.y + (i === 2 ? -.19 : .19), -2.31, .012]], 0x371b0a, joint, 5)
  }
}

// The site can pause at a plate, leg or patch of fur. The offline atlas
// drains exactly the same generator so the random sequence never changes.
export function* workerSteps(detail: Detail) {
  const skin = new Skin(), fine = detail === 'scout'
  const rng = random(fine ? 6812 : 4015)
  yield* abdomen(skin, rng, fine)
  const thorax = oval(0, 2.02, .04, 1.963, 2.264, 1.883)
  skin.grid(fine ? 56 : 16, fine ? 36 : 12, thorax, (u, v) => tone(0x251b16, 0x88501b, (v - .3) ** 2 + .14 * rng()), Surface.Thorax)
  skin.grid(fine ? 36 : 12, fine ? 18 : 6, oval(0, .65, .96, 1.24, .66, .59), () => tone(0x532b0f), Surface.Thorax)
  yield* coat(skin, thorax, rng, fine ? 18500 : 1650, false, fine)
  yield* head(skin, rng, fine)
  yield* legs(skin, fine, rng)
  yield
  return skin.mesh()
}

export function workerMesh(detail: Detail) {
  const steps = workerSteps(detail)
  let part = steps.next()
  while (!part.done) part = steps.next()
  return part.value
}
