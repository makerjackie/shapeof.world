import { distance, ease, lerp, mix, radial, shift, spectators, tau } from './field'
import type { Atom, Field, Vector } from './field'

// One finite fragment of the calcite structure (Graf, 1961, see SOURCE.md).
// Å, hexagonal setting of R-3c. The model does not predict which phase nucleated.
const a = 4.9900
const c = 17.0615
const co = .2578 * a
const origin: Vector = [0, 0, 0]

/** The centre of each of the six neighbouring carbonates is a/sqrt(3) away
 * in projection. Adjacent layers are offset and the triangles point oppositely. */
export const groups = Array.from({ length: 6 }, (_, i) => {
  const up = i % 2 === 0
  const center = radial(origin, a / Math.sqrt(3), Math.PI / 6 + i * tau / 6, (up ? 1 : -1) * c / 12)
  const angle = up ? Math.PI : 0
  const oxygens = [0, 1, 2].map(j => radial(center, co, angle + j * tau / 3))
  return { center, angle, oxygens }
})
export const sites = [origin, ...[0, 1, 2, 4, 5].map(i => radial(origin, a, i * tau / 6))]

export function snow(scene: Field) {
  const { p, t, cup, atom, label, link, drift } = scene
  const formed = cup.solid > 0
  const attach = formed ? ease(.13, .70, p) : 0
  const growth = formed ? ease(.32, .80, p) : 0
  const tilt = .24 + .065 * Math.cos(t * .23)
  const angle = -.14 + .07 * Math.sin(t * .37) + .12 * attach
  const scale = .118
  function crystal([x, y, z]: Vector): Vector {
    const y1 = x * Math.sin(angle) + y * Math.cos(angle)
    return [
      scale * (x * Math.cos(angle) - y * Math.sin(angle)),
      scale * (y1 * Math.cos(tilt) - z * Math.sin(tilt)),
      scale * (y1 * Math.sin(tilt) + z * Math.cos(tilt)),
    ]
  }
  const calcium: { place: Vector; ion: Atom }[] = []
  const oxygens: { place: Vector; oxygen: Atom }[] = []
  const arc = Math.sin(attach * Math.PI)
  for (let i = 0; i < sites.length; i++) {
    const main = i === 0
    if (main ? !formed && cup.ions.Ca <= 0 : !growth) continue
    const place = sites[i]
    const end = crystal(place)
    const start = main ? drift([-.39, -.12, .26], 1) : drift([end[0] * 1.56, end[1] * 1.5, -.66], i)
    function incoming(q: number) {
      const f = formed ? ease(.13, .70, q) : 0
      const bow = Math.sin(f * Math.PI)
      return shift(lerp(start, end, f), .02 * bow, -.085 * bow, .19 * bow)
    }
    const pos = main ? incoming(p) : lerp(start, end, growth)
    const ion = atom('ca' + i, 'Ca', pos, main ? mix(.15, .113, attach) : .1, 'Ca', main ? 1 : growth)
    calcium.push({ place, ion })
    if (main) label(ion, 'Ca²⁺', 'Ca')
    if (main && formed) scene.trace('Ca', .13, .70, incoming)
  }

  for (let i = 0; i < groups.length; i++) {
    const main = i === 0
    if (main ? !formed && cup.ions.CO3 <= 0 : !growth) continue
    const group = groups[i]
    const end = crystal(group.center)
    const start = main ? drift([.41, .095, .28], 9) : drift([end[0] * 1.67, end[1] * 1.71, -.82], i + 4)
    const f = main ? attach : growth
    const center = main ? shift(lerp(start, end, f), -.04 * arc, .065 * arc) : lerp(start, end, f)
    const alpha = main ? 1 : growth
    const carbon = atom('carbon' + i, 'C', center, mix(.077, .054, f), 'CO3', alpha)
    if (main) label(carbon, 'CO₃²⁻', 'CO3')
    group.oxygens.forEach((place, j) => {
      const local = shift(place, -group.center[0], -group.center[1], -group.center[2])
      const [u, v, w] = crystal(local)
      const turn = (1 - f) * (.58 + .24 * Math.cos(t * .61 + i))
      const expand = mix(1.29, 1, f)
      const pos = shift(center, expand * (u * Math.cos(turn) - v * Math.sin(turn)), expand * (u * Math.sin(turn) + v * Math.cos(turn)), expand * w)
      const oxygen = atom('o' + i + '.' + j, 'O', pos, mix(.081, .060, f), 'CO3', alpha)
      link(carbon, oxygen)
      oxygens.push({ place, oxygen })
    })
  }

  // Contacts are drawn dotted, separately from intramolecular C–O bonds.
  const proximity = ease(.57, .77, p)
  if (formed && proximity) {
    for (const ca of calcium) for (const o of oxygens) {
      if (distance(ca.place, o.place) < 2.4) link(ca.ion, o.oxygen, 'contact', proximity * (ca.place === origin ? 1 : .6))
    }
  }
  spectators(scene, [-.718, .405, .18], [.734, -.458, -.09])
}
