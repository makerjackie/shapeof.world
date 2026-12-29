import * as T from 'three'
import { batch, box, circle, dial, group, mount, slab, type Rig } from './fixtures'
import { TIMBER as D, wooden } from './mechanisms'
import { FLOOR, type Point } from './model'

// Kelsey Museum KM 10238: a vertical lock case, a horizontal bolt in a
// lower mortise and a second channel ABOVE it for the key. Three shoulders
// reach out over the key. The original catalogue shows a restored mechanism.
export function karanis(rig: Rig) {
  const root = group(),
    wood = rig.wood
  const sides: T.BufferGeometry[] = []
  const { pins, width, height, thick, bottom } = D
  const cap = bottom + D.bolt,
    half = width / 2
  const rear = -24
  function beam(
    l: number,
    r: number,
    b: number,
    t: number,
    z0: number,
    z1: number,
    kind = 34,
    id = -3.1,
    bevel = 1.04,
  ) {
    sides.push(box(r - l, t - b, z1 - z0, bevel, kind, id).translate((r + l) / 2, (t + b) / 2, (z0 + z1) / 2))
  }
  // The case is shown open at the front down to the three peg channels.
  beam(-half, half, 0, height, -thick, rear, 35, -3.1, 1.86)
  beam(-half, half, 0, bottom - 0.56, rear, 0, 34, -3.1, 1.39)
  beam(-half, half, 129.1, height, rear, 0, 34, -3.1, 1.31)
  const gap = 5.91
  for (let i = 0; i <= pins.length; i++) {
    const l = i === 0 ? -half : pins[i - 1] + gap,
      r = i === 3 ? half : pins[i] - gap
    beam(l, r, cap + 0.51, 80.37, rear, 0)
    beam(l, r, 80.37, 118.93, rear, -9.35, 35)
    beam(l, r, 118.93, 129.1, rear, 0)
  }
  for (const x of pins) {
    // Darker exposed end grain at the back of the mortises.
    beam(x - gap, x + gap, cap + 0.5, 129.1, rear, rear + 0.36, 37, -1.8, 0.16)
  }
  // Socket on the fixed jamb. It remains stationary when the bolt slides.
  const right = -77,
    left = right - 31
  beam(left, right, 0, 69, -41, -24, 35, -18.3, 1.86)
  beam(left, right, 0, bottom - 0.64, -24, -1, 35, -18.3, 1.29)
  beam(left, right, cap + 0.65, 69, -24, -1, 35, -18.3, 1.27)
  beam(left, right, 0, 69, -1, 5.8, 35, -18.3, 1.7)
  beam(left + 3, right - 3, 5, 64, 5.8, 7.3, 34, -18.3, 0.68)
  // End-grain plugs and dowels in the case and jamb.
  for (const [x, y, z, r] of [
    [-16, 122.9, 0, 3.68],
    [19.42, 10.4, 0, 4.22],
    [-22.72, 11.76, 0, 4.24],
    [-92, 13.2, 7.3, 4.11],
    [-92, 54.2, 7.3, 4.27],
  ]) {
    sides.push(dial(r + 0.68, 0.65, 37, 7, 36).translate(x, y, z), dial(r, 2.26, 35, 12, 42).translate(x, y, z + 0.55))
  }
  const housing = mount(batch(sides), root, wood)
  housing.castShadow = true
  const pins3D = pins.map((x, i) => {
    const base = cap - D.notch
    const peg = batch([
      box(8.67, 114.46 - base, 10.02, 0.73, 38, -1.53 - i * 2.17).translate(0, (base + 114.46) / 2, -15.17),
      box(8.64, 10.46, 9.41, 0.76, 38, -1.53 - i * 2.17).translate(0, 109.23, -5.45),
    ])
    return mount(peg, root, wood, x)
  })
  const bar: Point[] = [
    [right - D.capture, bottom],
    [99, bottom],
    [103, bottom + 2.91],
    [103, cap - 2.71],
    [100, cap],
  ]
  for (const x of [...pins].reverse())
    bar.push([x + 5.4, cap], [x + 5.4, cap - D.notch - 1.53], [x - 5.4, cap - D.notch - 1.53], [x - 5.4, cap])
  bar.push([right - D.capture, cap])
  const bolt = mount(slab(bar, 19.03, 0.47, 35), root, wood, 0, 0, -12.73)
  // Light does not reach the back of the open sockets. The shadow sits
  // inside each cut and travels with the bolt, never with the pegs.
  for (const x of pins) mount(box(10.02, 8.56, 1.3, 0.23, 37, 7.22), bolt, wood, x, cap - 4.64, -10.41)
  bolt.geometry.getAttribute('polish').array.fill(7.3)
  const stick: Point[] = [
    [-36, 0],
    [75, 3.18],
    [79, 5.13],
  ]
  for (let j = 0; j <= 46; j++) {
    const a = -2.62 + (j * 5.24) / 46
    stick.push([87.2 + 9.46 * Math.cos(a), 10.23 + 9.46 * Math.sin(a)])
  }
  stick.push([75, 15.62], [48, 12.9], [41, 11.76], [36, 8.15])
  for (const x of [...pins].reverse())
    stick.push([x + 3.39, 8.15], [x + 2.93, 17.2], [x - 2.94, 17.2], [x - 3.26, 8.15])
  stick.push([-36, 8.15])
  const key = mount(slab(stick, 7.56, 0.53, 36, [circle(87.2, 10.23, 3.67, 42)]), root, wood, 0, 0, -4.74)
  key.geometry.getAttribute('polish').array.fill(9.26)

  // On a narrow display the museum piece stands on the shelf behind the
  // cylinder. A ledge and two uprights keep the key and the bolt visible.
  const shelf = mount(
    batch([
      box(221, 7.26, 49.61, 1.65, 35, 4.72).translate(-4.3, -3.63, -21.4),
      ...[-96, 21].map(x => box(21, 146.08, 30, 1.58, 37, -5 + x * 0.01).translate(x, -80.3, -23.45)),
      box(188, 146.08, 7.3, 1.4, 37, -2.33).translate(-32, -80.3, -39.59),
    ]),
    root,
    wood,
  )
  function update(time: number, tall: boolean) {
    const a = wooden(time)
    shelf.visible = tall
    root.scale.setScalar(tall ? 0.26 : 0.243)
    root.position.set(tall ? -4.59 : -67.4, tall ? 28.07 : FLOOR, tall ? -22 : 0.5)
    root.rotation.y = tall ? 0.041 : 0.097
    key.position.set(D.keyX * (1 - a.insert), 104 - D.play - 17.73 + a.rise, -4.74)
    for (const peg of pins3D) peg.position.y = a.lift
    bolt.position.x = a.bolt
  }
  return { root, update }
}
