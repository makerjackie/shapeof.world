import * as T from 'three'
import { batch, box, circle, dial, group, mount, slab, turn, type Rig } from './fixtures'
import { spring } from './hardware'
import { FLOOR, PIN, PLUG, STATIONS, WIRE, type Point } from './model'
import { CLEARANCE, clearance, HALF, SPOOL_PROFILE, SPOOL_BORE, binding } from './mechanisms'
import type { Pose } from './pose'

// In the two macro views the flat-head screws need a real recess. Two
// milled semicircles share a dark slot floor and a countersunk brass lip.
function fastener(x: number, y: number, angle: number) {
  const parts = [
    turn(
      [
        [0, 0],
        [0.57, 0],
        [0.57, 0.009],
        [0.512, 0.045],
        [0.469, 0.009],
        [0, 0.009],
      ],
      4,
      56,
    ).rotateX(Math.PI / 2),
    dial(0.464, 0.028, 5, 0, 52),
  ]
  const edge = Math.asin(0.072 / 0.422)
  const top = Array.from({ length: 33 }, (_, i): Point => {
    const a = edge + ((Math.PI - 2 * edge) * i) / 32
    return [0.422 * Math.cos(a), 0.422 * Math.sin(a)]
  })
  for (const a of [angle, angle + Math.PI]) parts.push(slab(top, 0.084, 0.022, 6).rotateZ(a).translate(0, 0, 0.068))
  return parts.map(g => g.translate(x, y, -0.001))
}

// An axial section around the longitudinal X axis. The same real slot
// turns with the cylinder, inside a stationary collar.
function endFace() {
  const keyway: Point[] = [
    [-0.84, -3.88],
    [0.87, -3.88],
    [0.87, 0.28],
    [0.24, 0.96],
    [0.24, 1.56],
    [0.87, 2.2],
    [0.87, 3.94],
    [-0.78, 3.94],
    [-0.78, 2.24],
    [-1.28, 1.62],
    [-1.28, 0.98],
    [-0.84, 0.42],
  ]
  return [
    slab(circle(0, 0, 6.42, 112), 1.39, 0.095, 7, [keyway])
      .rotateY(-Math.PI / 2)
      .translate(-13.56, 0, 0),
    dial(6.4, 0.17, 5, 0, 96)
      .rotateY(-Math.PI / 2)
      .translate(-12.69, 0, 0),
    turn(
      [
        [6.59, -14.16],
        [6.72, -14.16],
        [7.14, -13.77],
        [7.19, -13.6],
        [7.19, -12.82],
        [7.04, -12.66],
        [6.59, -12.66],
        [6.59, -14.16],
      ],
      8,
      128,
    ).rotateZ(-Math.PI / 2),
  ]
}

/** At the sawn face, displacement along the tangent is the projection
 * of a roll about the plug axis. The pin axes are shown in this tangent
 * frame, so all five annular gaps have the very same scale. */
export function bores(rig: Rig) {
  const { metal } = rig
  const middle = STATIONS[2],
    y = 6.3,
    depth = 4.18
  const root = group(),
    axis = group(root, middle, y, -depth)
  const rotor = group(axis),
    face = group(rotor, 0, 0, depth)
  const r = PIN + CLEARANCE,
    bevel = 0.067,
    w = 12.51
  const h = Math.sqrt(PLUG ** 2 - depth ** 2)
  const initial = Math.acos(depth / PLUG)
  // The round back and the two shoulders meet the flat exactly at the saw cut.
  const back: Point[] = Array.from({ length: 95 }, (_, i) => {
    const a = initial + (i * (2 * Math.PI - 2 * initial)) / 94
    return [-PLUG * Math.cos(a), PLUG * Math.sin(a)]
  })
  back.push([-depth, -h + 0.06], [-depth + 2.36, -h + 0.06], [-depth + 2.36, h - 0.06], [-depth, h - 0.06])
  const wall = slab(back, 25.14, 0.044, 2).rotateY(Math.PI / 2)
  const [cap, shade, collar] = endFace()
  const end = dial(6.38, 0.77, 2, 0.25, 96)
    .rotateY(Math.PI / 2)
    .translate(12.66, 0, 0)
  const frame = [
    slab(
      [
        [-w, -h + bevel],
        [w, -h + bevel],
        [w, h - bevel],
        [-w, h - bevel],
      ],
      2.41,
      bevel,
      1,
      STATIONS.map(x => circle(x - middle, 0, r + bevel, 112)),
    ).translate(0, 0, -1.205),
    box(20.55, 4.22, 0.15, 0.064, 5).translate(0, 0, -2.26),
  ]
  for (const side of [-1, 1]) {
    for (const sign of [-1, 1]) frame.push(...fastener(side * 11.22, sign * 3.43, side * 0.53 + sign * 0.94))
  }
  mount(batch(frame), face, metal)
  mount(batch([wall, cap, shade, end]), rotor, metal)
  mount(
    batch([
      collar,
      turn(
        [
          [6.44, 11.84],
          [6.44, 13.57],
          [6.81, 13.57],
          [7.07, 13.29],
          [7.07, 12.16],
          [6.88, 11.84],
          [6.44, 11.84],
        ],
        8,
        104,
      ).rotateZ(-Math.PI / 2),
      box(25.88, 13.58, 3.27, 0.59, 8).translate(0, 0, -8.12),
      box(23.83, 6.92, 7.85, 0.49, 8).translate(0, -10.02, -2.59),
      box(25.47, 3.69, 9.45, 0.26, 8).translate(0, -14.98, -2.17),
      box(26.16, 0.61, 10.66, 0.14, 2).translate(0, FLOOR - y + 0.305, -2.14),
    ]),
    axis,
    metal,
  )
  const pins = STATIONS.map(x => {
    const head = turn(
      [
        [0, 0],
        [PIN, 0],
        [PIN, 1.99],
        [PIN - 0.012, 2.024],
        [PIN - 0.058, 2.057],
        [PIN - 0.13, 2.065],
        [0, 2.065],
      ],
      3,
      112,
    ).rotateX(Math.PI / 2)
    return mount(head, face, metal, x - middle, 0, -2.116)
  })
  function update(p: Pose) {
    const { travel, offsets, distances } = clearance(p.sample, p.pressure)
    rotor.rotation.x = Math.asin(travel / depth)
    for (const [i, pin] of pins.entries()) pin.position.y = offsets[i] + travel
    metal.uniforms.uOn.value = distances.map(d => Number(d <= 1e-8))
  }
  return { root, update }
}

/** A bored channel cut lengthways, including the actual semicircular
 * wall. The moving half below the shear line carries the brass key pin. */
function channel(lower: boolean) {
  const bevel = 0.064
  const r = SPOOL_BORE + bevel
  const shape: Point[] = [
    [-6.63, -4.16],
    [6.63, -4.16],
    [6.77, -4.02],
    [6.77, -bevel],
  ]
  for (let j = 0; j <= 84; j++) {
    const a = (j * Math.PI) / 84
    shape.push([r * Math.cos(a), Math.min(-bevel, -r * Math.sin(a))])
  }
  shape.push([-6.77, -bevel], [-6.77, -4.02])
  const block = slab(shape, 5.685, bevel, lower ? 13 : 12).rotateX(Math.PI / 2)
  return batch([block, ...fastener(-5.43, 0, lower ? 0.87 : -0.22), ...fastener(5.43, 0, lower ? 0.32 : -1.12)])
}

export function spool(rig: Rig) {
  const root = group()
  const fixed = group(root),
    lower = group(root)
  const x = STATIONS[2],
    y = 6.34,
    bottom = y - 5.76
  mount(channel(false), fixed, rig.metal, x, y + 2.92)
  mount(channel(true), lower, rig.metal, x, y - 2.92)
  const pedestal = [
    box(13.39, bottom - FLOOR, 5.63, 0.19, 8).translate(x, (bottom + FLOOR) / 2, -4.61),
    box(13.68, 1.52, 7.47, 0.14, 8).translate(x, FLOOR + 0.76, -2.96),
    box(14.31, 0.718, 8.55, 0.125, 2).translate(x, FLOOR + 0.359, -2.96),
    box(13.51, 1.3, 4.66, 0.21, 2).translate(x, y + 7.86, -0.86),
    box(13.39, 1.71, 1.23, 0.075, 8).translate(x, y + 6.5, -3.26),
    box(13.48, 11.97, 2.35, 0.28, 8).translate(x, y, -5.48),
  ]
  for (const s of [-1, 1]) pedestal.push(box(5.03, 2.35, 2.61, 0.114, 8).translate(x + s * 4.4, bottom - 1.187, -1.35))
  mount(batch(pedestal), fixed, rig.metal)
  const stem = group(root, x, y)
  mount(turn(SPOOL_PROFILE, 10, 112, 0.2), stem, rig.metal)
  const foot = mount(
    turn(
      [
        [0, -5],
        [PIN, -5],
        [PIN, -0.15],
        [PIN - 0.03, -0.055],
        [PIN - 0.13, 0],
        [0, 0],
      ],
      9,
      96,
    ),
    lower,
    rig.metal,
    x,
    y - HALF,
  )
  const coil = mount(spring(6), fixed, rig.metal)
  coil.frustumCulled = false
  function update(p: Pose) {
    const { tilt, x: half, base, slack } = binding(p.spool)
    lower.position.x = 2 * half
    foot.position.x = x - half + HALF * Math.sin(tilt)
    foot.position.y = y - base
    stem.position.x = x + half
    stem.rotation.z = tilt
    const seat = HALF * Math.cos(tilt) + 1.095 * Math.cos(0.57) * Math.tan(tilt)
    coil.position.set(x + half - HALF * Math.sin(tilt), y + seat, 0)
    coil.scale.y = 7.21 - seat - WIRE
    rig.metal.uniforms.uBlock.value = Number(slack === 0)
  }
  return { root, update }
}
