import type { LabFrame } from '../frame'
import { snow } from './calcite'
import { ease, field, lerp, microPhase, mix, radial, spectators, tau } from './field'
import type { Field, Vector } from './field'

export const surfaceY = -.35

/** Carboxyl group with a tetrahedral methyl group. The acid's proton is
 * separate so it keeps its identity as it becomes part of the water molecule. */
function carboxyl(scene: Field, id: string, center: Vector, angle: number, size: number, acid: boolean) {
  const { atom, link, label } = scene
  const cc = atom(id + '.C', 'C', center, .068 * size)
  const methyl = atom(id + '.CH3', 'C', radial(center, .18 * size, angle), .076 * size)
  link(cc, methyl)
  for (let i = 0; i < 3; i++) {
    const phase = tau * (i / 3 + .09)
    const axis = radial(methyl.p, .047 * size, angle)
    const h = radial(axis, .122 * size * Math.cos(phase), angle + Math.PI / 2, .122 * size * Math.sin(phase))
    link(methyl, atom(id + '.mH' + i, 'H', h, .042 * size))
  }
  const oxygen = atom(id + '.O', 'O', radial(center, .154 * size, angle + tau / 3), .067 * size)
  const acceptor = atom(id + '.OH', 'O', radial(center, .166 * size, angle - tau / 3), .067 * size)
  link(cc, oxygen, acid ? 'double' : 'single')
  link(cc, acceptor)
  label(cc, acid ? 'CH₃COOH' : 'CH₃COO⁻')
  return acceptor
}

function gas(scene: Field) {
  const { cup, atom, label, link, p, t, drift } = scene
  const reacted = cup.gas > 0 || cup.escaped > 0
  const escaped = cup.escaped > 0
  const form = reacted ? ease(.32, .49, p) : 0
  const free = microPhase(cup, p) !== 'bicarbonate'
  const float = reacted ? ease(.43, .78, p) : 0
  // This carbon remains the same atom through a change in geometry and phase.
  function carbonAt(q: number) {
    const bend = reacted ? ease(.32, .49, q) : 0
    const rise = reacted ? ease(.43, .78, q) : 0
    const leave = escaped ? ease(.78, 1, q) : 0
    return drift([
      -.32 + .105 * bend + .21 * rise + .072 * leave,
      .125 - .04 * bend - (escaped ? .435 : .205) * rise - .335 * leave,
      0,
    ], 3, .68 * (1 - rise))
  }
  const c = carbonAt(p)
  if (reacted) scene.trace('C', .43, 1, carbonAt)
  if (cup.ions.C > 0 || reacted) {
    const carbon = atom('tracked-carbon', 'C', c, .095, 'C')
    label(carbon, free ? 'CO₂' : 'HCO₃⁻', 'C')
    const rotate = .09 * Math.cos(t * .39) + form * .13
    for (const sign of [-1, 1]) {
      const angle = sign * mix(tau / 3, Math.PI / 2, form) + rotate + form * (1.43 - .35 * float)
      const o = atom('retained' + sign, 'O', radial(c, .225, angle), .09, 'C')
      link(carbon, o, free ? 'double' : 'single')
    }
    const oh = lerp(radial(c, .233, rotate), drift([.045, .424, .12], 4), form)
    const o = atom('water-oxygen', 'O', oh, .077, free ? undefined : 'C')
    const h = atom('water-hydrogen', 'H', radial(oh, .112, 1.035), .053, free ? undefined : 'C')
    link(o, h)
    if (form < 1) link(carbon, o, 'single', 1 - form)
    if (reacted) {
      const meet = Math.sin(ease(.02, .61, p) * Math.PI)
      const center = drift([.465 - .206 * meet, .249 + .078 * form, -.07], 6, .52)
      const donor = carboxyl(scene, 'acid', center, -.06, .92, !free)
      const transfer = ease(.285, .450, p)
      const proton = atom('acid-proton', 'H', lerp(radial(donor.p, .102, Math.PI), radial(oh, .112, -.79), transfer), .049)
      if (transfer < 1) link(donor, proton, 'single', 1 - transfer)
      if (transfer > 0) link(o, proton, 'single', transfer)
      if (free) label(o, 'H₂O')
    }
  }
  spectators(scene, [-.587, .634, -.12], [.653, -.105, 0])
}

function indicator(scene: Field) {
  const { cup, drift, t, atom, label, link } = scene
  const acidSide = (cup.ph ?? 7) < 7
  if (cup.acetic > 0) {
    const angle = .16 + .2 * Math.sin(t * .41)
    const donor = carboxyl(scene, 'acid', drift([.26, -.397, 0], 7), angle, 1.08, true)
    link(donor, atom('acid-proton', 'H', radial(donor.p, .116, angle + Math.PI), .049))
  }
  if (cup.acetate > 0) carboxyl(scene, 'acetate', drift([-.238, .42, -.25], 5), 2.92 + .17 * Math.cos(t * .26), 1.03, false)

  // This view samples the available species, including trace quantities.
  // No colour interpolation or independent acid/base calculation occurs here.
  if (cup.ions.H > 0) {
    const scale = acidSide || scene.selected === 'H' ? 1 : .8
    const point = drift([-.32, -.22, .18], 8)
    const o = atom('hydronium', 'O', point, .118 * scale, 'H')
    label(o, 'H₃O⁺', 'H')
    for (let i = 0; i < 3; i++) {
      const h = radial(point, .175 * scale, tau / 3 * i + t * .15 + .217, .062 * scale)
      link(o, atom('hydrogen' + i, 'H', h, .068 * scale, 'H'))
    }
  }
  if (cup.ions.OH > 0) {
    const scale = !acidSide || scene.selected === 'OH' ? 1 : .8
    const point = drift([.323, .255, .09], 10)
    const o = atom('hydroxide', 'O', point, .119 * scale, 'OH')
    label(o, 'OH⁻', 'OH')
    link(o, atom('hydroxide-H', 'H', radial(point, .172 * scale, -.416 + .31 * Math.cos(.35 * t)), .066 * scale, 'OH'))
  }
  spectators(scene, [-.692, .131, -.02], [.663, -.11, -.063], .95)
}

function dissolved(scene: Field) {
  const { atom, link, p, t, cup } = scene
  const spread = cup.impacts.some(impact => impact.reagent === 'water') ? ease(0, 1, p) : .5
  const x = .282 + .136 * spread
  spectators(scene, [-x, -.127, 0], [x, .129, 0], 1.48)
  // Neighbouring water molecules orient their O end toward Na⁺ and the H
  // end toward Cl⁻. This sparse selection is not a hydration number.
  for (const ion of [...scene.atoms]) {
    const positive = ion.track === 'Na'
    for (let i = 0; i < 3; i++) {
      const angle = i * tau / 3 + (positive ? 1 : 0) * Math.PI + Math.sin(.325 * t + i) * .24
      const center = radial(ion.p, positive ? .264 : .34, angle, i === 1 ? .164 : -.115)
      const head = angle + (positive ? 0 : Math.PI) + .16 * Math.cos(.61 * t + i)
      const id = ion.id + i
      const o = atom(id + '.water', 'O', center, .064, undefined, .83)
      for (const sign of [-1, 1]) {
        const position = radial(center, .106, head + sign * .912)
        link(o, atom(id + '.H' + sign, 'H', position, .041, undefined, .83))
      }
    }
  }
}

export function sampleField(frame: LabFrame) {
  const scene = field(frame)
  switch (scene.cup.experiment) {
    case 'snow': snow(scene); break
    case 'gas': gas(scene); break
    case 'ph': indicator(scene); break
    case 'blank': dissolved(scene); break
  }
  return scene
}
