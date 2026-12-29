import * as T from 'three'
import { Batch, group, painted, panel, pi, random, tau, type XYZ } from './craft'
import { GATE, jetway, LOBBY } from './bridge'
import { lights, materialFor, signTexture, slab } from './pavement'
import { satellites } from './satellites'
import { BENCHES, BOARDS } from './concourse'
import { bagDrop } from './counter'
import { floorFinish, hallDetails } from './hall'
import { isLab, STAND, type Shot } from './model'

const white = '#d7deda', alloy = '#a3afb1', frame = '#5a6b73', dark = '#203844', wall = '#bcbeb7'
const glass = '#548899', yellow = '#ffbc35', lit = '#fff0bd', teal = '#074e60'
const id = (i: number) => 'A' + (i + 12).toString().padStart(2, '0')

/** Long folded canopy with transverse skylights and exposed steel webs. */
function canopy(parent: T.Group, from: number, to: number, near: boolean) {
  const roof = group(parent), shell = new Batch(), legs = new Batch(), front = new Batch()
  const at = (u: number, z: number, dy = 0): XYZ => {
    const x = 27 + 73 * u
    const y = 14.5 + 7.2 * Math.sin(u * pi) + 1.48 * Math.cos(z * tau / 54) + 1.92 * Math.cos(u * tau * 2)
    return [x, y + dy, z]
  }
  const gap = near ? 3 : 4.5, steps = near ? 24 : 14
  for (let z = from; z < to - .1; z += gap) {
    const frameRow = Math.round((z - from) / gap) % (near ? 3 : 2) === 0
    const y0 = at(0, z)[1], y1 = at(0, z + gap)[1]
    for (let i = 0; i < steps; i++) {
      const u = i / steps, v = (i + 1) / steps
      const a = at(u, z), b = at(v, z), c = at(v, z + gap), d = at(u, z + gap)
      const sky = (u >= .3 && v <= .43) || (u >= .72 && v <= .82)
      shell.quad(a, d, c, b, sky ? '#7398a4' : i % 5 ? '#c7d1d2' : '#aababd', sky ? 'glass' : 'steel')
      if (near || frameRow) shell.beam(a, b, .057, alloy, 'steel', true)
      if (frameRow) {
        shell.beam(at(u, z, -.8), at(v, z, -.8), .114, white, 'steel', true)
        shell.beam(at(u, z, -.8), b, .06, white, 'steel', true)
        shell.beam(a, at(v, z, -.8), .043, alloy, 'steel', true)
      }
      if (!near || i % 3) continue
      shell.beam(at(u, z, -.98), at(u, z + gap, -.98), .081, lit, 'lit', true)
      for (let j = 0; j < 4; j++)
        shell.beam(at(u + j / steps / 4, z, -.11), at(u + j / steps / 4, z + gap, -.11), .086, '#b79169', 'paint', true)
    }
    shell.beam(at(0, z, -.32), at(0, z + gap, -.32), .372, white, 'steel', true)
    shell.beam(at(0, z, -.75), at(0, z + gap, -.75), .088, frame, 'paint', true)
    const entrance = Math.abs((z - GATE + 540 + .01) % 54 - 54) < 1.58
    front.box(32, y0 / 2 + 1.7, z, .156, y0 - 5, .139, frame, 'steel')
    front.quad([32, y0 - 1.6, z], [32, entrance ? 7.2 : 4.38, z], [32, entrance ? 7.2 : 4.38, z + gap], [32, y1 - 1.6, z + gap], near ? glass : '#477185', near ? 'glass' : 'steel')
    for (const h of [4.6, 7.4, 10.4, 13.4]) {
      if (h > y0 - .76 || (h < 6 && entrance)) continue
      front.box(31.94, h, z + gap / 2, .19, .121, gap, frame)
    }
    if (!frameRow) continue
    for (const u of [.158, .68, .93]) {
      const top = at(u, z, -1)
      const x = top[0]
      legs.beam([x, LOBBY, z], [x, 10.6, z], .264, white)
      legs.beam([x, LOBBY, z], [x, LOBBY + .73, z], .31, alloy)
      for (const h of [-1, 1]) legs.beam([x, 10, z], at(u + .069 * h, z, -.81), .154, white)
    }
    legs.beam([33.29, LOBBY, z], [33.29, y0 - 1.09, z], .1, white)
    legs.beam([33.29, 9.2, z], [27.36, y0 - 1, z], .139, white)
    legs.beam([33.29, 10.1, z], [36.9, y0 - 1, z], .134, white)
    if (near) {
      for (let j = 0; j < 6; j++) {
        legs.box(70.1, 10.77, z + j * 1.5, .12, 12.8, .16, '#987855')
        legs.box(66, 6.16, z + j * 1.5, .09, 3.43, .12, alloy, 'steel')
      }
      legs.box(67, 8.06, z + 4.5, 3.7, .72, 9, teal)
      legs.box(65.1, 7.76, z + 4.5, .052, .064, 8.85, lit, 'lit')
      legs.box(68, 6.23, z + 4.5, .1, 3.6, 9, '#285361', 'steel')
      legs.box(58.5, 4.42, z + 4.5, 9, .12, 9, '#757e81')
      for (let j = 0; j < 10; j++) legs.box(59 + .7 * j, 4.75, z + 3, .51, .58, 4, '#34475b')
    }
  }
  shell.finish(roof, near, true)
  legs.finish(parent, near)
  return front.finish(parent, false, true).filter(mesh => mesh.name === 'glass')
}

function departureBoard() {
  return painted(768, 512, (g, w, h) => {
    g.fillStyle = '#111d2b'; g.fillRect(0, 0, w, h)
    g.fillStyle = '#fcb840'; g.fillRect(0, 0, w, 80)
    g.fillStyle = '#14242d'; g.font = 'bold 42px Helvetica Neue, Arial'; g.fillText('↗   Departures', 25, 54)
    g.font = 'bold 29px Menlo'; g.fillText('TERMINAL   A', 522, 52)
    const names = ['Sandport', 'Eastridge', 'Harbor City', 'Bluehaven', 'Port Alba', 'Nova Bay', 'Oak Island']
    for (let i = 0; i < names.length; i++) {
      const y = 124 + i * 55
      g.fillStyle = i === 3 ? '#194858' : i % 2 ? '#1c2b37' : '#14232e'; g.fillRect(0, y - 37, w, 52)
      g.fillStyle = '#dce7ed'; g.font = '28px Menlo, monospace'
      g.fillText(['17:13','17:20','17:35','17:46','17:55','18:05','18:22'][i], 20, y)
      g.fillText(['LE 731','SR 030','BV 216','BY 218','BV 049','SF 138','TT 426'][i], 146, y)
      g.font = 'bold 27px Helvetica Neue, Arial'; g.fillText(names[i], 302, y)
      g.fillStyle = '#ffd259'; g.fillText(['A09','A07','A15','A12','A16','A14','A18'][i], 551, y)
      g.fillStyle = i < 2 ? '#7de3c4' : '#abadb7'; g.font = '23px Helvetica Neue, Arial'
      g.fillText(i < 2 ? 'Boarding' : 'Gate', 632, y)
    }
  })
}

function seats(b: Batch, x: number, z: number, yaw: number) {
  const X = (u: number) => x + u * Math.cos(yaw)
  const Z = (u: number) => z - u * Math.sin(yaw)
  b.box(X(0), 4.71, Z(0), 2.96, .082, .083, frame, 'steel', yaw)
  for (const u of [-1.13, 1.13]) b.box(X(u), 4.57, Z(u), .095, .35, .47, alloy, 'steel', yaw)
  for (let i = -2; i <= 2; i++) {
    const u = i * .61
    b.box(X(u), 4.825, Z(u), .54, .122, .53, '#395161', 'paint', yaw)
    b.box(X(u) - Math.sin(yaw) * .23, 5.096, Z(u) - Math.cos(yaw) * .23, .54, .585, .094, '#395161', 'paint', yaw, 0, -.129)
    b.box(X(u - .28), 4.969, Z(u - .28), .034, .039, .42, alloy, 'steel', yaw)
  }
}

function lounge(parent: T.Group) {
  const b = new Batch(), rand = random(144)
  const board = departureBoard()
  const logo = signTexture('BAY AIR', '#07576a', '#ffe3af', 77, '', 4)
  const direction = signTexture('A12  ↑      A13–18  ↑', '#172633', '#ffbf35', 74, '', 7)
  const transit = signTexture('↑    Transfers', '#f2b440', '#19212a', 68, '', 5)
  const portal = signTexture('Boarding pass', '#0a495e', '#e2f8ff', 64, '', 4)
  for (const { x, z } of BENCHES) for (const side of [-1, 1])
    seats(b, x, z + .37 * side, side === 1 ? 0 : pi)
  for (const i of [-1, 0]) {
    const z = i * STAND.pitch + GATE
    for (const k of [-1, 1]) b.box(31.95, 6.36, z + 1.63 * k, .38, 3.94, .51, '#18303f', 'steel')
    b.box(32.25, 7.56, z, .24, .93, 3.89, dark)
    panel(parent, signTexture(id(i) + '   →', '#192f3c', '#ffcb54', 92, '', 4), 3.79, .91, [32.387, 7.56, z], pi / 2, 0, true)
    for (const k of [-1, 1]) {
      b.box(37.8, 4.939, z + k * 2.17, 1.21, 1.052, 2.19, white)
      b.box(37.8, 5.462, z + k * 2.17, 1.38, .087, 2.31, frame)
      panel(parent, logo, 1.84, .473, [38.415, 4.98, z + k * 2.17], pi / 2)
      for (let j = 0; j < 5; j++) {
        const x = 38.8 + j * 1.13
        b.beam([x, 4.42, z + k * .78], [x, 5.36, z + k * .78], .044, alloy)
        b.beam([x, 4.42, z + k * .78], [x, 4.46, z + k * .78], .16, frame)
        if (j) b.box(x - .55, 5.26, z + k * .78, 1.14, .08, .02, teal)
      }
    }
  }
  for (const z of BOARDS) {
    b.box(48.08, 6.953, z, .24, 2.38, 3.58, frame)
    panel(parent, board, 3.46, 2.31, [47.935, 6.953, z], -pi / 2, 0, true)
    b.box(48.08, 5.13, z, .23, 1.58, .33, alloy)
    const x = 43.75
    b.box(x, 8.56, z, 6.03, .96, .19, dark)
    for (const k of [-2.1, 2.1]) b.beam([x + k, 8.99, z], [x + k, 18, z], .031, frame)
    for (const k of [-1, 1])
      panel(parent, z < -29 ? transit : direction, 5.98, .921, [x, 8.56, z + .102 * k], k < 0 ? pi : 0, 0, true)
  }
  for (let j = 0; j < 5; j++) {
    const x = 41 + 1.46 * j
    b.box(x, 4.94, -39, .38, 1.04, 2.44, alloy, 'steel')
    b.box(x, 5.48, -39, .39, .066, 2.45, '#173a43')
    b.box(x, 5.53, -40.15, .318, .055, .27, '#7ce8c6', 'lit')
    b.box(x, 5.76, -39.7, .23, .48, .138, frame)
    b.box(x, 5.33, -38.63, .053, 1.71, .8, '#54a9af', 'glass')
  }
  b.box(43.92, 7.65, -39, 7.58, .89, .236, teal)
  for (const k of [40.3, 47.55]) b.box(k, 5.93, -39, .26, 3.43, .25, alloy, 'steel')
  panel(parent, portal, 3.26, .796, [43.92, 7.65, -39.13], pi, 0, true)
  for (let i = 0; i < 15; i++) {
    const z = -74 + 6.6 * i, x = 54.5
    b.box(x, 4.7, z, .87, .57, 1.58, '#a99273')
    for (let j = 0; j < 13; j++) {
      const y = 5.3 + rand()
      b.beam([x, 4.91, z], [x + rand() - .5, y, z + rand() * 1.7 - .85], .081, j % 2 ? '#397465' : '#637e4d', 'matte')
    }
  }
  hallDetails(parent, b)
  b.finish(parent, true)
}

function controlTower(parent: T.Scene, x = 102, z = 109, scale = 1) {
  const root = group(parent, x, -.02, z), b = new Batch()
  root.scale.setScalar(scale)
  const radius = [6.1, 5.4, 3.28, 3.6, 6.15, 7.7, 7.7, 6.61, 8.85, 8.83, 9.72, 9.72, 6]
  const heights = [0, 7, 43, 49, 54, 55, 57, 58, 64.4, 64.9, 65.02, 65.96, 66.28]
  const pt = (i: number, j: number, off = 0): XYZ => [Math.cos(i * pi / 12) * (radius[j] + off), heights[j], Math.sin(i * pi / 12) * (radius[j] + off)]
  for (let i = 0; i < 24; i++) {
    for (let j = 0; j < 12; j++) {
      const tint = j === 7 || j === 5 ? '#174356' : j === 8 || j === 3 ? frame : j === 9 ? yellow : i % 3 ? white : '#c4cdce'
      b.quad(pt(i, j), pt(i, j + 1), pt(i + 1, j + 1), pt(i + 1, j), tint, j === 7 ? 'steel' : 'paint')
    }
    if (!(i % 3)) b.beam(pt(i, 0, .09), pt(i, 3, .09), .12, frame)
    b.beam(pt(i, 7, .08), pt(i, 8, .08), .071, dark)
    b.beam(pt(i, 8, .08), pt(i + 1, 8, .08), .083, lit, 'lit')
    if (!(i % 6)) {
      const [x, , z] = pt(i, 2)
      b.beam([x, 66, z], [x, 71 + i * .3, z], .09, alloy)
      b.orb(x, 71 + i * .3, z, .16, .21, .16, '#ff5232', 'lit')
    }
  }
  b.beam([0, 66, 0], [0, 70, 0], 2.24, alloy)
  b.beam([0, 66, 0], [0, 66.4, 0], 6.6, alloy)
  b.finish(root, false, true)
  const radar = group(root, 0, 70.6)
  const r = new Batch()
  r.box(0, 0, 0, 7.2, 1.55, .67, frame)
  r.box(0, 0, .36, 7.1, 1.51, .14, white)
  for (let i = -15; i <= 15; i++) r.box(i * .22, 0, -.39, .05, 1.5, .04, alloy)
  r.finish(radar, false)
  return radar
}

/** The paired airport expressways are visible on final and from the climb.
 * One seed fixes the headway in each lane. Scrubbing reverses all the traffic. */
function expressway(scene: T.Scene, far: Batch) {
  const rng = random(713)
  const fleet: { x: number; offset: number; speed: number; length: number; height: number }[] = []
  const paints = ['#d6d8cf', '#637783', '#376389', '#303b41', '#cb7862', '#a7b1b4', '#f1f1ef', '#56565b']
  for (const i of [0, 1]) {
    const x = 149 + i * 33
    far.box(x, 7.6, 0, 26, 1.16, 3140, '#48555d')
    for (const side of [-1, 1]) {
      far.box(x + side * 12.69, 8.47, 0, .43, .72, 3140, alloy)
      far.box(x + side * 8.42, 8.2, 0, .24, .04, 3140, white)
    }
    for (let j = -78; j < 79; j++) {
      far.box(x, 3.5, j * 20, 2.96, 7.6, 1.77, alloy)
      for (const lane of [-4.1, 0, 4.1]) far.box(x + lane, 8.2, j * 20, .21, .046, 8.2, white)
    }
    for (let lane = 0; lane < 4; lane++) {
      const speed = (i ? -1 : 1) * (13 + lane * 1.97 + rng())
      const count = Math.floor(31 + rng() * 22)
      for (let j = 0; j < count; j++) {
        const bus = lane < 2 && rng() > .87
        fleet.push({ x: x + (lane - 1.5) * 4.1, offset: (j + .72 * rng()) * 3140 / count,
          speed, length: bus ? 10.8 : 4.1 + rng() * 1.4, height: bus ? 2.38 : .86 + .42 * rng() })
      }
    }
  }
  const box = new T.BoxGeometry()
  const bodies = new T.InstancedMesh(box, new T.MeshLambertMaterial(), fleet.length)
  const windows = new T.InstancedMesh(box, new T.MeshLambertMaterial({ color: '#2d3c4a' }), fleet.length)
  const bulbs = new T.BufferGeometry()
  const pos = new T.BufferAttribute(new Float32Array(fleet.length * 6), 3)
  const color: number[] = []
  const tint = new T.Color()
  for (let i = 0; i < fleet.length; i++) {
    bodies.setColorAt(i, tint.set(paints[Math.floor(rng() * paints.length)]))
    color.push(1, .89, .68, 1, .076, .018)
  }
  bulbs.setAttribute('position', pos)
  bulbs.setAttribute('color', new T.Float32BufferAttribute(color, 3))
  const lamp = new T.PointsMaterial({ vertexColors: true, size: 1.92, transparent: true, depthWrite: false })
  const signals = new T.Points(bulbs, lamp)
  bulbs.boundingSphere = new T.Sphere(new T.Vector3(165, 9, 0), 1573)
  bodies.boundingSphere = windows.boundingSphere = bulbs.boundingSphere
  scene.add(bodies, windows, signals)
  const mat = new T.Matrix4()
  return (t: number, night: number) => {
    signals.visible = night > .04
    lamp.opacity = .89 * night
    for (let i = 0; i < fleet.length; i++) {
      const { x, offset, speed, length, height } = fleet[i]
      const z = (3140 * 4 + offset + t * speed) % 3140 - 1570
      const dir = Math.sign(speed), half = dir * (length * .5 + .07)
      const width = length > 7 ? 2.49 : 1.88
      bodies.setMatrixAt(i, mat.makeScale(width, height, length).setPosition(x, 8.3 + height * .5, z))
      windows.setMatrixAt(i, mat.makeScale(width * .94, .58, length * (length > 7 ? .94 : .61)).setPosition(x, 8.57 + height, z - dir * .17))
      if (signals.visible) {
        pos.setXYZ(i * 2, x, 9.1, z + half)
        pos.setXYZ(i * 2 + 1, x, 9.1, z - half)
      }
    }
    bodies.instanceMatrix.needsUpdate = windows.instanceMatrix.needsUpdate = true
    if (signals.visible) pos.needsUpdate = true
  }
}

export function terminal(scene: T.Scene, polish: (material: T.Material) => void) {
  const hall = group(scene), main = group(hall), upper = group(main)
  const panes = canopy(upper, -81, 27, true)
  canopy(hall, -351, -81, false); canopy(hall, 27, 351, false)
  const b = new Batch(), high = new Batch()
  const floor = materialFor('floor')
  const hallFloor = slab(upper, floor, 66, LOBBY, -27, 68, 108)
  floorFinish(hallFloor); polish(hallFloor.material)
  high.box(66, LOBBY - .21, -27, 68, .41, 108, frame)
  b.box(66.5, 2.08, -216, 68, 4.3, 270, wall)
  b.box(66.5, 2.08, 189, 68, 4.3, 324, wall)
  b.box(99.61, 7.34, 0, .58, 14.97, 702, '#446377')
  b.box(67, 8, 350.9, 66, 16, .3, '#446377')
  b.box(67, 8, -350.9, 66, 16, .3, '#446377')
  for (let i = 0; i <= 78; i++) {
    const z = -351 + i * 9
    b.box(32.42, 2.06, z, .79, 4.12, .75, white)
    b.box(32.42, .55, z, .82, 1.1, .79, yellow)
    b.box(32.42, 1.24, z, .82, .2, .79, dark)
    b.box(32.39, 3.81, z + 4.5, .46, .47, 9, wall)
    if (z < -81 || z >= 27) b.box(32.08, 1.83, z + 4.52, .1, 3.36, 6.5, frame)
    if (z >= -81 && z < 27) {
      for (const x of [36, 52, 68, 84])
        high.box(x, 3.99, z, 14.85, .073, .14, lit, 'lit')
    }
  }
  const bridge = jetway(hall), neighbor = jetway(hall, false)
  const lamps: Parameters<typeof lights>[1] = []
  const signs = group(upper)
  for (let i = -6; i <= 6; i++) {
    const z = i * STAND.pitch
    if (i) {
      const gate = i === -1 ? neighbor.root : neighbor.root.clone()
      gate.position.z = z
      hall.add(gate)
    }
    const scope = i === 0 || i === -1 ? signs : hall
    const map = signTexture(id(i), '#ffc335', '#1c2730', 109)
    panel(scope, map, 4.08, 2.23, [30.97, 10.15, z], -pi / 2, 0, true)
    const support = scope === signs ? high : b
    support.box(31.35, 10.15, z, .72, 2.43, 4.35, dark)
    support.box(31.24, 8.3, z, .4, 1.24, .94, '#152732')
    support.box(31.01, 8.54, z, .088, .15, .62, '#ffb038', 'lit')
    support.box(31.01, 8.15, z, .088, .42, .07, '#6bbf96', 'lit')
    const x = 19.76, Z = z + 21
    b.beam([x, 0, Z], [x, 22, Z], .146, alloy)
    b.beam([x, 0, Z], [x, 1.36, Z], .29, frame)
    b.box(x, 22, Z, .59, .15, 3.59, frame)
    for (const v of [-1.45, -.49, .49, 1.45]) {
      b.box(x, 21.7, Z + v, .5, .596, .836, dark, 'paint', 0, pi / 6)
      b.box(x - .202, 21.48, Z + v, .138, .512, .763, lit, 'lit', 0, pi / 6)
      lamps.push({ pos: [x - .49, 21.45, Z + v], color: '#ffe7be', size: 4.8 })
    }
    b.box(31.53, 8.45, z, .17, .129, 53.8, lit, 'lit')
  }
  const title = painted(1024, 112, (ctx, w, h) => {
    ctx.fillStyle = '#15374b'; ctx.fillRect(0, 0, w, h)
    ctx.fillStyle = '#ffbc45'; ctx.fillRect(0, 0, 11, h)
    ctx.fillStyle = '#f9f9f4'; ctx.font = 'bold 57px Helvetica Neue, Arial'; ctx.textBaseline = 'middle'
    ctx.fillText('B A Y P O R T    /    I N T E R N A T I O N A L', 39, h / 2, w - 76)
  })
  panel(upper, title, 24.6, 2.67, [29.6, 11.22, -24], -pi / 2, 0, true)
  lounge(upper)
  const desk = bagDrop(upper)
  b.finish(hall); high.finish(upper)
  const beacon = lights(hall, lamps)
  const radar = controlTower(scene), westRadar = controlTower(scene, 52, -939, 1.18)
  const obstacle = lights(scene, [
    { pos: [98.72, 74.6, 109], color: '#ff4325', size: 4.8 },
    { pos: [48.13, 88.03, -939], color: '#ff4325', size: 5.8 },
  ])
  const remote = satellites(scene)
  const far = new Batch()
  // Cargo apron, hangars, elevated access road and terminal annexes.
  for (const k of [-1, 1]) {
    for (let i = 0; i < 7; i++) {
      const x = 58, z = k * (420 + i * 79)
      far.box(x, 7.3, z, 102, 15.2, 68, '#91a3ad')
      // Break the cargo front into loading bays, glazed header strips and
      // recessed apron doors, with equipment waiting out of the taxi lane.
      const shade = i % 3 ? '#405467' : '#576978'
      far.box(x - 51.1, 5.95, z, 1, 12.39, 63.1, shade)
      far.box(x, 15.36, z, 105, 1, 71, '#c4cdcf')
      for (let j = -3; j <= 3; j++) {
        const pos = z + 8.6 * j
        far.box(6.31, 6.31, pos, .32, 12.68, .46, '#a6b3b8')
        far.box(6.2, 10.18, pos, .13, 1.4, 7.81, '#94abaf')
        if ((i + j) % 3) continue
        far.box(5.89, 3.1, pos + 4, .61, 6.24, 6.11, '#243543')
        far.box(-1.2, 1.74, pos + 4, 11.2, 2.7, 3.32, '#98a4a9')
        far.box(-7.84, 1.13, pos + 4, 2.21, 2.29, 3, '#d9dcd6')
      }
      for (let j = -4; j < 5; j++) far.box(x + 10, 16, z + j * 7.2, 66, .31, 2.26, '#728994', 'steel')
      far.box(x - 52, 13, z, 1, .24, 66.7, '#fce4a6', 'lit')
      far.stripe(-32, z - 35, -32, z + 35, .32, '#e5ac45', .038)
      far.stripe(-65, z + 18, -16, z + 18, .29, '#e5ac45', .038)
      for (let j = -2; j <= 2; j++) {
        const offset = z - 11 + j * 3.3
        far.box(-22, .29, offset, 3.6, .52, 2, '#46505c')
        far.box(-22, 1.47, offset, 3.6, 1.99, 2, j % 2 ? '#d8d4cc' : '#647b86')
      }
    }
  }
  const cars = expressway(scene, far)
  for (let i = -3; i <= 3; i++) {
    const z = i * 129
    far.box(247, 8, z, 72, 16, 111, '#415362')
    for (let j = 1; j <= 6; j++) far.box(247, j * 3.3 - 3, z, 76, 1.33, 112, '#9aa8ab')
  }
  far.finish(scene, false)
  return {
    root: hall,
    update(shot: Shot, u: number, time: number, docking: number, cut: boolean, night: number, pixels: number, close: boolean) {
      hall.visible = close
      desk(shot === 'counter', u)
      // From inside, the eye looks through the glass and not at it.
      for (const { material } of panes) (material as T.Material).opacity = shot === 'counter' ? .07 : .46
      remote(close, night, pixels)
      cars(time, night)
      westRadar.rotation.y = .64 * time
      bridge.update(docking, cut && isLab(shot))
      upper.visible = !(shot === 'sort' && cut)
      signs.visible = true
      beacon(night, pixels)
      obstacle(night, pixels)
      radar.rotation.y = .76 * time
    },
  }
}
