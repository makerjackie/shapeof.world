import { Group, Vector3 } from 'three'

import type { Beat, Frame, Lens, Shot, Vec } from './lens'
import { appendix, ease, makeBolus, makeChyme, makeGlands, makeWater } from './tract-meal'
import { gastricSections, tissueWall, tubeSections, weave } from './tract-tissue'

// Subject's right is at screen left. The four shots share the same abdominal space.
const shots = {
  swallow: { eye: [2.16, 3.8, 11.9], look: [.12, 2.91, 0], dive: [-.155, .2, .02], min: 1.63 },
  stomach: { eye: [1.21, -.02, 9.45], look: [.22, -1.43, .11], dive: [-1.9, -2.24, .01], min: 1.6 },
  intestine: { eye: [-1.3, -4.06, 14.24], look: [-.4, -4.91, 0], dive: [1.82, -5.67, .46], min: 1.38 },
  colon: { eye: [1.8, -5.89, 13.81], look: [-.05, -6.84, .14], dive: [.79, -5.94, .31], min: 1.35 },
} satisfies Partial<Record<Beat, Shot>>

const oesophagealPath: Vec[] = [
  [.12, 6.62, -.12], [.056, 6.06, -.09], [-.11, 5.34, -.15],
  [-.15, 4.22, -.19], [.015, 3.32, -.16], [.01, 2.53, -.12],
  [-.27, 1.49, -.045], [-.34, .79, -.03], [-.155, .2, 0],
]

// C-loop, jejunal coils, distal ileum and ileocaecal junction. The loops and
// relative calibres are abbreviated to keep their continuity visible in one view.
const smallPath: Vec[] = [
  [-2.12, -2.24, 0], [-2.48, -2.21, -.05], [-2.84, -2.43, -.16], [-3.05, -2.96, -.22],
  [-3.02, -3.72, -.2], [-2.63, -4.25, -.12], [-1.64, -4.41, -.14], [-.74, -4.38, -.18],
  [.1, -4.18, -.2], [.72, -4.45, -.3], [1.6, -4.5, -.29], [2.28, -4.3, -.19],
  [2.76, -4.57, .16], [2.87, -5.18, .39], [2.68, -5.76, .41], [2.22, -5.97, .46],
  [1.85, -5.64, .49], [1.61, -5.19, .51], [.95, -5.04, .53], [.49, -5.41, .44],
  [.68, -5.98, .41], [1.33, -6.28, .31], [1.55, -6.91, .1], [1.24, -7.4, .12],
  [.66, -7.44, .21], [.18, -7, .19], [.1, -6.36, .01], [-.2, -5.95, -.07],
  [-.5, -5.02, .04], [-1.04, -4.99, .13], [-1.61, -5.21, .21], [-1.55, -5.73, .15],
  [-.98, -6.05, .47], [-.72, -6.66, .61], [-1.08, -7.11, .58], [-1.55, -7.17, .51],
  [-1.96, -6.56, .46], [-2.19, -6.19, .39], [-2.19, -5.62, .12], [-2.35, -5.12, -.01],
  [-2.87, -4.99, .08], [-3.1, -5.4, .22], [-2.99, -6.11, .15], [-2.9, -6.93, .06],
  [-2.61, -7.51, .28], [-1.98, -7.95, .54], [-1.24, -7.95, .35], [-.63, -7.41, -.16],
  [-.07, -7.49, -.42], [.48, -7.8, -.46], [1.1, -8.1, -.3], [1.82, -7.82, -.14],
  [2.08, -7.22, -.23], [2.08, -6.47, -.12], [2.57, -6.39, .12], [2.98, -6.86, .13],
  [2.86, -7.67, .02], [2.34, -8.43, .29], [1.79, -8.88, .37], [1.19, -8.77, .43],
  [.52, -8.38, .51], [-.12, -8.24, .43], [-.81, -8.43, .35], [-1.42, -8.92, .27],
  [-2.09, -9.06, .25], [-2.64, -8.72, .29], [-3.39, -8.42, -.078],
]
const colonPath: Vec[] = [
  [-3.48, -8.97, .035], [-3.66, -8.36, .08], [-3.78, -7.42, .1],
  [-3.8, -6.13, .14], [-3.86, -4.85, .35], [-3.71, -3.97, .44],
  [-3.19, -3.52, .66], [-2.43, -3.76, .72], [-1.23, -4.25, .91],
  [-.14, -4.42, .93], [1.07, -4.22, .98], [2.1, -3.84, .82],
  [2.88, -3.29, .64], [3.42, -3.28, .44], [3.67, -3.85, .25],
  [3.69, -5.22, .19], [3.62, -6.31, .26], [3.63, -7.61, .29],
  [3.5, -8.54, .27], [2.92, -9.31, .19], [2.08, -9.75, .24],
  [.99, -9.54, .28], [.17, -9.74, .18], [-.06, -10.4, 0], [.03, -11.01, -.26],
]

export function makeTract(): Lens {
  const root = new Group()
  root.name = 'Alimentary canal'
  const texture = weave()
  const stomachRows = gastricSections()
  const esophagusRows = tubeSections(oesophagealPath, 108, t => .333 + .117 * Math.exp(-90 * t * t) + .015 * Math.cos(5 * t), .205)
  const bowelRows = tubeSections(smallPath, 738, t => .351 - .046 * t + .017 * Math.sin(56 * t) - .051 * ease((t - .981) * 53), .175)
  const largeRows = tubeSections(colonPath, 480, t => {
    const cecum = .121 * Math.exp(-((t - .038) ** 2) * 330)
    const sigmoid = .079 * ease((t - .72) * 7)
    return (.474 + cecum - sigmoid) * (.02 + .98 * Math.sqrt(ease(t * 59)))
  }, .166)
  // Both the mucosa and the two cut faces meet at exactly the same end sections.
  const last = esophagusRows[esophagusRows.length - 1]
  const outlet = stomachRows[stomachRows.length - 1]
  const length = last.arc
  Object.assign(last, stomachRows[0], { t: 1, arc: length })
  for (const row of esophagusRows) row.arc -= length
  Object.assign(bowelRows[0], outlet, { t: 0, arc: 0 })
  // Keep longitudinal derivatives continuous across the cardia, gastric
  // outlet and the interaction boundary within the antrum.
  last.after = stomachRows[1]
  stomachRows[0].before = esophagusRows[esophagusRows.length - 2]
  outlet.after = bowelRows[1]
  bowelRows[0].before = stomachRows[stomachRows.length - 2]
  stomachRows[114].before = stomachRows[113]
  stomachRows[114].after = stomachRows[115]
  const esophagus = tissueWall('esophagus', esophagusRows, 48, texture)
  const stomach = tissueWall('stomach', stomachRows.slice(0, 115), 88, texture)
  const pylorus = tissueWall('pylorus', stomachRows.slice(114), 88, texture)
  const bowel = tissueWall('intestine', bowelRows, 32, texture)
  const colon = tissueWall('colon', largeRows, 38, texture)
  const chyme = makeChyme(texture), bolus = makeBolus()
  const glands = makeGlands(texture), tail = appendix(), water = makeWater(largeRows)
  root.add(esophagus.mesh, stomach.mesh, pylorus.mesh, bowel.mesh, colon.mesh, tail, water.beads, glands.root, chyme.root, bolus.root)
  const marker = new Vector3(), heading = new Vector3()
  let visible = false

  function frame(f: Frame) {
    const { beat, age, cut, focus, nutrient } = f
    const swallow = beat === 'swallow'
    const churn = beat === 'stomach'
    const small = beat === 'intestine'
    const large = beat === 'colon'
    const swallowing = ((age % 7.6) - .35) / 6
    const peristalsis = (age % 5) / 5
    const t = age % 13
    const intestinal = t < 1.6 ? (t - .3) * .031
      : t < 3.1 ? .0403 + (t - 1.6) * .0798 : .16 + (t - 3.1) * (.84 / 9.3)
    const colonic = .028 + ((age % 16) - .5) * .063
    const gastricTime = churn ? age : f.time
    const background = f.focus === 'pancreas' || f.focus === 'bile'
    const gastricLight = churn ? 1 : swallow ? .7 : small ? .31 : .14
    const intestinalLight = small ? background ? .57 : 1 : churn ? .58 : .245
    esophagus.set(age, swallow ? swallowing : 2, cut, swallow ? 1 : churn ? .72 : .26, focus, gastricLight)
    stomach.set(gastricTime, 0, cut, gastricLight, focus, intestinalLight)
    pylorus.set(gastricTime, 0, cut, gastricLight, focus, intestinalLight)
    bowel.set(age, small ? intestinal : -1, large ? 0 : cut, intestinalLight, focus)
    colon.set(age, colonic, cut, 1, focus)
    tail.visible = colon.mesh.visible = large
    glands.root.visible = small || churn || swallow
    if (glands.root.visible) glands.update(f)
    water.beads.visible = large && cut > .17
    if (water.beads.visible) water.update(age, colonic)
    chyme.root.visible = churn && cut > .016
    bolus.root.visible = cut > .015
    bolus.root.userData.inspect = swallow ? 'bolus' : large ? 'residue' : 'chyme'
    if (swallow) {
      const size = .244 * (1 - ease((swallowing - 1.11) * 11))
      bolus.place(esophagusRows, swallowing, size, nutrient)
      if (swallowing > 1) {
        bolus.root.position.x += (swallowing - 1) * 3.98
        bolus.root.position.y -= (swallowing - 1) * 7.17
      }
    } else if (churn) {
      if (chyme.root.visible) chyme.update(f, peristalsis)
      bolus.setColor(nutrient)
      chyme.recirculate(bolus.root.position, peristalsis - .21)
      bolus.root.rotation.set(.24 * Math.sin(age), age, age * .79)
      bolus.root.scale.setScalar(.074)
    } else if (small) {
      const size = .144 * (1 - .23 * ease(intestinal)) * (1 - ease((intestinal - .998) * 31))
      bolus.place(bowelRows, intestinal, size, nutrient)
    } else {
      bolus.place(largeRows, colonic, .212 - .044 * colonic, 'fibre', true)
    }
    if (f.tracing) {
      if (churn) {
        chyme.recirculate(heading, peristalsis-.20)
        heading.sub(bolus.root.position)
      } else heading.copy(bolus.direction)
    }
    marker.copy(bolus.root.position)
    marker.z += bolus.root.scale.x * .91
    visible = (!!f.tracing || bolus.root.visible) && bolus.root.scale.x > .035
  }
  return {
    root,
    frame,
    shot(beat) { return shots[beat as keyof typeof shots] ?? shots.stomach },
    marker(out, tangent) { out.copy(marker); tangent?.copy(heading); return visible },
  }
}
