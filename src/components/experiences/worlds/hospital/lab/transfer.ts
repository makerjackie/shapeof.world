import * as T from 'three'
import { Parts, place, type V, ivory, ink, steel, signal, rail, teal } from '../geometry'
import { FLOOR, LAB_X, LAB_Z, mix, smooth } from '../model'
import { LAB, sampleX } from './path'

export const pickup = .865, landed = .972
const fromX = -13.361, fromZ = .212
export const sampleEnd: V = [LAB_X + sampleX(0), FLOOR + LAB.tubeY + .113, LAB_Z + LAB.laneZ]
const dx = sampleEnd[0] - fromX, dz = sampleEnd[2] - fromZ
const span = Math.hypot(dx, dz)
const travel = (p: number) => smooth(.876, .947, p)

/** Tube centre in building coordinates. Rise out of the terminal, clear the
 * belt rails, then descend vertically into the already waiting carrier. */
export function receiveAt(p: number) {
  const u = travel(p)
  const lift = mix(.543, 1.18, smooth(.784, .838, p)) + .272 * smooth(.866, .89, p)
  return new T.Vector3(fromX + dx * u, mix(FLOOR + lift, sampleEnd[1], smooth(.947, landed, p)), fromZ + dz * u)
}

export function transferPose(p: number) {
  const down = smooth(.851, .86, p) - smooth(.98, 1, p)
  const grip = smooth(.859, pickup, p) - smooth(landed, .98, p)
  return {
    station: span * (travel(p) - smooth(1, 1.085, p)),
    height: mix(1.728, receiveAt(p).y - FLOOR + .094, down),
    opening: mix(.062, .022, grip),
  }
}

/** A fictional two-axis transfer unit. Only the sealed tube moves between
 * the pneumatic terminal and the lab line. The highlighted route is a guide. */
export function createTransfer() {
  const root = new T.Group()
  root.name = 'Specimen handoff'
  root.position.set(fromX, FLOOR, fromZ)
  root.rotation.y = -Math.atan2(dz, dx)
  const beam = new Parts(), mid = span / 2
  beam.soft(steel, -.032, 1.487, -.297, .113, 1.033, .102, .011, 'alloy')
  beam.box(ink, -.032, 1.476, -.242, .048, .931, .009)
  beam.soft(ivory, -.032, 2.027, -.154, .163, .121, .422, .019)
  beam.soft(ivory, mid, 2.046, 0, span + .35, .152, .153, .024)
  beam.box(ink, mid, 2.018, .077, span + .31, .05, .008)
  beam.box(steel, mid, 2.013, .082, span + .28, .009, .01, 'alloy')
  for (const x of [-.15, span + .15]) {
    beam.soft(rail, x, 2.04, 0, .041, .161, .168, .01, 'alloy')
    beam.box(teal, x, 2.079, .085, .025, .042, .004)
  }
  for (let i = 0; i < 8; i++) beam.box(rail, 1.04 + i * .028, 2.08, .078, .012, .031, .006)
  beam.finish(root)

  const gantry = new Parts()
  gantry.soft(rail, 0, 2.008, 0, .184, .138, .197, .018, 'alloy')
  gantry.soft(ivory, 0, 2.023, .093, .165, .118, .056, .015)
  gantry.box(ink, 0, 2.029, .122, .108, .041, .006)
  gantry.box(signal, -.014, 2.029, .126, .062, .011, .003, 'lamp')
  gantry.cyl(ink, 0, 1.932, 0, .064, .046, 'matte')
  const carriage = gantry.finish(root)

  const slide = new Parts()
  for (const side of [-1, 1]) slide.cyl(steel, .029 * side, -.5, 0, .012, 1, 'alloy')
  slide.cyl(rail, 0, -.5, 0, .013, 1, 'alloy')
  const shafts = slide.finish(carriage, 0, 1.92)
  const tool = new Parts()
  tool.soft(ivory, 0, .066, 0, .154, .058, .075, .012)
  tool.box(ink, 0, .038, 0, .13, .012, .042)
  tool.box(teal, 0, .065, .038, .065, .015, .003)
  const head = tool.finish(carriage)
  const jaws = [-1, 1].map(side => {
    const finger = new Parts()
    finger.soft(steel, side * .011, .016, 0, .014, .052, .033, .004, 'alloy')
    finger.box(ink, side * .004, 0, 0, .008, .023, .028, 'matte')
    return finger.finish(head)
  })
  function update(p: number) {
    const { station, height, opening } = transferPose(p)
    carriage.position.x = station
    head.position.y = height
    shafts.scale.y = 1.92 - height - .09
    jaws[0].position.x = -opening
    jaws[1].position.x = opening
  }
  update(0)
  return { root, head, update }
}
