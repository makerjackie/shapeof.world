import * as T from 'three'
import { Batch, ceramic, colors as C, glazing, light, type XYZ } from './mesh'
import { ease, LAB } from './path'

function wheel(root: T.Group, side: number, finish: T.Material) {
  const hub = new Batch()
  hub.turn(0, 0, 0, [
    [0, 0], [0, 0.32, C.black], [0.02, 0.35, C.shade], [0.043, 0.35, C.graphite],
    [0.046, 0.343, C.rail], [0.05, 0.331, C.chrome], [0.049, 0.322, C.sea],
    [0.048, 0.223, C.shell], [0.049, 0.216, C.white], [0.05, 0.21, C.bezel],
    [0.055, 0.197, C.graphite], [0.058, 0.19, C.shade], [0.061, 0.129, C.shell],
    [0.068, 0.121, C.rail], [0.089, 0.113, C.bezel], [0.097, 0.101, C.white],
    [0.097, 0.046, C.graphite], [0.106, 0.04, C.rail], [0.106, 0, C.chrome],
  ], 44)
  for (let i = 0; i < 19; i++) {
    const a = i * 2 * Math.PI / 19
    const sx = Math.sin(a), cz = Math.cos(a)
    const x = sx * 0.272, z = cz * 0.272
    hub.disc(x, 0.049, z, 0.033, 0.005, C.black, 10)
    hub.ring(x, 0.052, z, 0.034, 0.027, C.shade, 10)
    if ((i + 2 * side) % 5 !== 0) {
      const h = side < 0 ? 0.038 : 0.065
      hub.disc(x, 0.049 + h / 2, z, 0.022, h, C.white, 10)
      hub.disc(x, 0.05 + h, z, 0.023, 0.013, i % 5 === 1 ? 0xf2a257 : C.sea, 10)
    }
    hub.box(sx * 0.339, 0.037, cz * 0.339, 0.015, 0.019, 0.025, i === 0 ? C.amber : C.snow, 0, 0, a)
  }
  for (let i = 0; i < 10; i++) {
    const a = i * Math.PI / 5
    hub.disc(Math.sin(a) * 0.079, 0.097, Math.cos(a) * 0.079, 0.008, 0.004, C.chrome, 8)
  }
  const mesh = hub.finish(root, finish, 'Analyzer / indexing carousel')
  mesh.position.set(0.587 * side, 0.98, -0.122)
  return mesh
}

function enclosure(body: Batch, metal: Batch, leds: Batch, root: T.Group) {
  body.box(0, 0.902, -0.163, 2.414, 0.084, 0.909, C.shell, 0.021)
  body.box(0, 0.95, -0.144, 2.384, 0.038, 0.872, C.graphite, 0.013)
  body.box(0, 1.286, -0.552, 2.376, 0.808, 0.116, C.shell, 0.033)
  body.box(0, 1.283, -0.496, 2.24, 0.591, 0.021, C.bezel, 0.009)
  body.box(0, 1.605, -0.264, 2.41, 0.102, 0.634, C.white, 0.03)
  body.box(0, 1.584, 0.081, 2.36, 0.066, 0.088, C.black, 0.015)
  leds.box(0, 1.547, 0.065, 2.086, 0.011, 0.062, C.aqua)
  // Motor supports and bearing races are separate from the moving turrets.
  for (const side of [-1, 1]) {
    const x = side * 0.587
    metal.disc(x, 0.974, -0.122, 0.361, 0.012, C.shade, 40)
    body.ring(x, 0.981, -0.122, 0.366, 0.358, C.rubber, 40)
    body.box(x, 1.304, -0.445, 0.183, 0.478, 0.087, C.black, 0.013)
    metal.box(x, 1.372, -0.293, 0.104, 0.081, 0.296, C.chrome, 0.012)
    body.box(x, 1.385, -0.165, 0.174, 0.161, 0.175, C.white, 0.025)
    body.disc(x, 1.282, -0.165, 0.07, 0.064, C.graphite, 16)
    metal.disc(x, 1.229, -0.165, 0.046, 0.055, C.rail, 16)
    leds.disc(x, 1.203, -0.165, 0.049, 0.008, C.aqua, 16)
    for (let i = 0; i < 4; i++) {
      metal.disc(x - 0.048 + i * 0.032, 1.501, -0.165, 0.009, 0.082, C.rail, 8)
    }
    for (let i = 0; i < 11; i++) {
      body.box(x + side * (0.184 + i * 0.024), 1.344, -0.483, 0.009, 0.237, 0.005, C.black)
    }
    const end = side * 1.147
    body.box(end, 1.261, -0.152, 0.133, 0.787, 0.917, C.white, 0.049)
    body.box(end, 1.261, 0.303, 0.076, 0.624, 0.019, C.graphite, 0.009)
    leds.box(end, 1.467, 0.313, 0.009, 0.174, 0.004, C.mint)
    for (const y of [1.011, 1.249, 1.545]) {
      metal.disc(end, y, 0.315, 0.012, 0.005, C.rail, 8, 'z')
      body.box(end, y, 0.318, 0.013, 0.003, 0.001, C.black, 0, 0, 0, side * 0.78)
    }
  }

  // Curved smoked acrylic lid, narrow polished edges and two hinge bars.
  const lid = new Batch()
  const path = [[0.928, 0.286], [1.243, 0.247], [1.484, 0.199], [1.553, 0.171], [1.601, 0.125], [1.629, 0.042]]
  for (let i = 1; i < path.length; i++) {
    const [y, z] = path[i - 1], [yy, zz] = path[i]
    const point = (x: number, end: boolean, shift = 0): XYZ => [x, end ? yy : y, (end ? zz : z) + shift]
    lid.quad(point(-1.10, false), point(1.10, false), point(1.10, true), point(-1.10, true), 0x55b4d5)
    for (const x of [-1.076, 0, 1.076]) {
      metal.quad(point(x - 0.006, false, 0.002), point(x + 0.006, false, 0.002),
        point(x + 0.006, true, 0.002), point(x - 0.006, true, 0.002), C.chrome)
    }
  }
  lid.finish(root, glazing(0.19), 'Analyzer / safety hood')
  for (const x of [-0.554, 0.554]) {
    metal.box(x, 1.003, 0.295, 0.346, 0.019, 0.03, C.rail, 0.008)
    for (const sign of [-1, 1]) {
      body.box(x + sign * 0.154, 1.003, 0.278, 0.026, 0.029, 0.044, C.bezel, 0.006)
    }
  }
  // External read head and linear guide. Its travel clears the stopper.
  body.box(0, 1.423, 0.273, 2.32, 0.099, 0.094, C.graphite, 0.018)
  metal.disc(0, 1.427, 0.33, 0.014, 2.154, C.chrome, 12, 'x')
  metal.box(0, 1.395, 0.324, 2.145, 0.009, 0.011, C.rail)
  for (let i = 0; i < 48; i++) {
    const x = -1.023 + i * 0.0435
    metal.box(x, 1.455, 0.321, 0.003, i % 5 ? 0.011 : 0.021, 0.002, C.rail)
  }
  for (let i = 0; i < 8; i++) {
    const x = -0.934 + i * 0.267
    body.box(x, 1.658, -0.417, 0.183, 0.004, 0.152, C.shade, 0.001)
    for (let j = 0; j < 6; j++) {
      body.box(x, 1.661, -0.476 + 0.023 * j, 0.158, 0.003, 0.011, C.graphite)
    }
  }
}

export function analyzer(root: T.Group, body: Batch, metal: Batch, leds: Batch) {
  enclosure(body, metal, leds, root)
  const finish = ceramic()
  const left = wheel(root, -1, finish), right = wheel(root, 1, finish)

  const slide = new Batch(), head = new Batch(), signal = new Batch()
  slide.box(0, 1.433, 0.346, 0.218, 0.148, 0.118, C.shell, 0.026)
  slide.box(0, 1.436, 0.41, 0.138, 0.082, 0.018, C.graphite, 0.008)
  slide.box(0, 1.428, 0.421, 0.105, 0.015, 0.005, C.mint)
  for (const s of [-1, 1]) {
    slide.disc(s * 0.087, 1.466, 0.407, 0.009, 0.008, C.shade, 8, 'z')
    head.disc(s * 0.055, 1.387, 0.349, 0.011, 0.145, C.chrome, 10)
  }
  head.box(0, 1.315, 0.395, 0.155, 0.081, 0.184, C.white, 0.021)
  head.disc(0, 1.257, LAB.laneZ, 0.047, 0.04, C.graphite, 24)
  head.disc(0, 1.236, LAB.laneZ, 0.034, 0.01, C.chrome, 24)
  signal.disc(0, 1.243, LAB.laneZ, 0.048, 0.008, C.mint, 24)
  signal.box(0, 1.314, 0.488, 0.081, 0.01, 0.002, C.mint)
  const carriage = slide.finish(root, finish, 'Analyzer / carriage')
  const optics = head.finish(root, finish, 'Analyzer / reader')
  const lamp = signal.finish(root, light(), 'Analyzer / status lamp')

  return (t: number, p: number) => {
    const docking = ease(0.41, LAB.dock, p)
    const release = ease(LAB.transfer - 0.01, 0.83, p)
    const active = ease(LAB.dock, 0.593, p) - ease(0.666, LAB.transfer, p)
    carriage.position.x = -0.797 + 0.917 * docking + 0.604 * release
    optics.position.set(carriage.position.x, -0.033 * active, 0)
    lamp.position.copy(optics.position)
    lamp.visible = active > 0.03
    // Index smoothly from station to station. Never suggest a high-speed spin.
    const step = t * 0.82
    const index = Math.floor(step) + ease(0.18, 0.82, step - Math.floor(step))
    left.rotation.y = -index * 2 * Math.PI / 19
    right.rotation.y = index * 2 * Math.PI / 19 + 0.156
  }
}
