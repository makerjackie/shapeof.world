import * as T from 'three'
import { Batch, colors as C, identity, light } from './mesh'
import { ease, LAB } from './path'

function furniture(body: Batch, metal: Batch) {
  const x = 2.773
  body.box(x, 0.81, -0.021, 1.558, 0.087, 1.154, C.white, 0.028)
  body.box(x, 0.764, -0.025, 1.516, 0.024, 1.103, C.sea)
  body.box(x, 0.611, -0.486, 1.47, 0.271, 0.052, C.shade, 0.018)
  for (const px of [2.077, 3.464]) {
    body.box(px, 0.404, -0.095, 0.102, 0.702, 0.791, C.shell, 0.018)
    body.box(px, 0.047, -0.072, 0.115, 0.078, 0.846, C.bezel, 0.018)
    for (const z of [-0.431, 0.279]) {
      metal.disc(px, 0.012, z, 0.052, 0.024, C.rubber, 12)
    }
  }
  // Pedestal, cable exit and the ventilated back of the review workstation.
  body.box(2.78, 0.866, -0.075, 0.361, 0.029, 0.281, C.bezel, 0.013)
  metal.box(2.78, 1.075, -0.087, 0.092, 0.407, 0.064, C.chrome, 0.015)
  body.box(2.78, 1.216, -0.065, 0.109, 0.169, 0.12, C.bezel, 0.013)
  body.box(2.78, 1.3, 0.004, 0.762, 0.442, 0.067, C.graphite, 0.028)
  body.box(2.78, 1.301, 0.037, 0.736, 0.416, 0.019, C.black, 0.008)
  body.box(2.78, 1.301, -0.046, 0.384, 0.236, 0.039, C.bezel, 0.019)
  for (let i = 0; i < 21; i++) {
    body.box(2.637 + i * 0.0143, 1.397, -0.066, 0.007, 0.035, 0.003, C.black)
  }
  body.box(2.811, 0.93, -0.142, 0.021, 0.161, 0.027, C.black)
  body.box(2.811, 0.861, -0.327, 0.021, 0.013, 0.362, C.black)

  // Keys are separated by small gutters. The wide space bar sits in the nearest row.
  body.box(2.701, 0.868, 0.309, 0.533, 0.028, 0.186, C.bezel, 0.011)
  for (let row = 0; row < 5; row++) {
    for (let col = 0; col < 15; col++) {
      if (row === 0 && col >= 4 && col < 10) continue
      const px = 2.468 + col * 0.033
      const enter = col === 14 && row === 2
      const pz = 0.375 - row * 0.033
      const keycap = enter ? C.sea : row === 4 || col === 0 || col === 14 ? C.rail : C.shell
      body.box(px, 0.887, pz, 0.029, 0.013, 0.028, keycap)
      const l = px - 0.008, r = l + (col % 3 === 1 ? 0.01 : 0.006)
      body.quad([l, 0.894, pz - 0.006], [l, 0.894, pz - 0.002],
        [r, 0.894, pz - 0.002], [r, 0.894, pz - 0.006], enter ? C.white : C.bezel)
    }
  }
  body.box(2.683, 0.887, 0.375, 0.196, 0.013, 0.028, C.shell)
  body.box(3.137, 0.856, 0.309, 0.241, 0.005, 0.294, C.shade)
  body.box(3.145, 0.88, 0.3, 0.081, 0.042, 0.132, C.white, 0.021)
  body.box(3.145, 0.901, 0.273, 0.009, 0.012, 0.032, C.bezel, 0.004)

  body.box(3.383, 0.979, -0.138, 0.251, 0.251, 0.458, C.shell, 0.022)
  body.box(3.383, 1.096, -0.138, 0.249, 0.036, 0.457, C.white, 0.014)
  body.box(3.383, 1.007, 0.093, 0.222, 0.034, 0.014, C.black, 0.006)
  metal.box(3.383, 0.936, 0.094, 0.179, 0.02, 0.006, C.rail)
  body.box(3.383, 1.071, 0.092, 0.233, 0.004, 0.004, C.bezel)
  body.box(3.383, 1.115, -0.17, 0.178, 0.004, 0.214, C.rail)
  body.box(3.383, 1.118, -0.17, 0.154, 0.003, 0.188, C.bezel)
  for (let i = 0; i < 9; i++) {
    body.box(3.257, 0.918, -0.274 + i * 0.015, 0.003, 0.054, 0.006, C.shade)
  }
  for (const sign of [-1, 1]) {
    body.box(3.383 + 0.092 * sign, 1.007, 0.1, 0.006, 0.02, 0.006, C.rail)
  }
  // A holding bay immediately after the analyzer.
  body.box(1.59, 0.952, -0.171, 0.622, 0.182, 0.827, C.shell, 0.03)
  body.box(1.59, 1.037, -0.171, 0.555, 0.057, 0.765, C.graphite, 0.017)
  for (let j = 0; j < 6; j++) {
    for (let i = 0; i < 4; i++) {
      const px = 1.394 + 0.129 * i, pz = 0.126 - 0.121 * j
      body.disc(px, 1.066, pz, 0.043, 0.003, C.black, 10)
      metal.ring(px, 1.068, pz, 0.046, 0.036, C.shade, 10)
      if (j < 2 || (j + i) % 3 === 1) continue
      body.turn(px, 1.069, pz, [
        [0, 0.016], [0.027, 0.016, 0x75102d], [0.081, 0.016, C.white],
        [0.102, 0.016, C.rail], [0.102, 0.02, C.sea], [0.133, 0.02, C.sea], [0.133, 0, C.sea],
      ], 10)
    }
  }
  body.box(1.59, 0.947, 0.245, 0.442, 0.077, 0.01, C.bezel)
  for (let i = 0; i < 8; i++) {
    body.box(1.444 + i * 0.042, 0.947, 0.251, 0.023, 0.031, 0.004, C.sea)
  }
}

/** A single visual language links the physical tag, electronic record and review mark.
 * The marks stand for messages and fields. No medical readings are simulated. */
export function terminal(root: T.Group, body: Batch, metal: Batch, leds: Batch) {
  furniture(body, metal)
  const front = (x: number, y: number, w: number, h: number, color: number, z = 0.051) =>
    leds.box(x, y, z, w, h, 0.0008, color)
  front(2.78, 1.30, 0.714, 0.397, 0x0b2434, 0.048)
  front(2.78, 1.448, 0.714, 0.099, 0x114454, 0.049)
  front(2.453, 1.448, 0.005, 0.056, C.mint)
  identity(leds, C.snow, (x, y) => [2.549 + x * 0.048, 1.423 + y * 0.049, 0.052])
  for (let i = 0; i < 24; i++) {
    front(2.68 + i * 0.0076, 1.448, 0.0015 * (1 + i % 3), 0.043, C.aqua)
  }
  front(2.995, 1.448, 0.122, 0.008, 0xb5eeee)
  front(2.977, 1.426, 0.086, 0.005, 0x5ea0ad)
  front(2.575, 1.276, 0.238, 0.19, 0x143a48, 0.049)
  front(2.912, 1.276, 0.36, 0.19, 0x143a48, 0.049)
  for (let i = 0; i < 4; i++) {
    const y = 1.338 - i * 0.04
    front(2.761, y, 0.013, 0.012, i === 3 ? C.amber : C.mint)
    front(2.861 - 0.01 * i, y, 0.147 - 0.02 * i, 0.006, 0x91becd)
    front(3.019, y, 0.093, 0.006, 0x548c9c)
  }
  front(2.78, 1.144, 0.636, 0.011, 0x275063)
  leds.ring(2.575, 1.276, 0.052, 0.077, 0.067, 0x346777, 36, 'z')
  leds.box(3.083, 1.087, 0.041, 0.027, 0.004, 0.003, C.mint)
  leds.box(3.461, 1.053, 0.093, 0.011, 0.011, 0.003, C.mint)

  const waiting = new Batch(), checked = new Batch(), status = new Batch()
  waiting.box(0, 0.025, 0, 0.009, 0.055, 0.001, C.amber)
  waiting.box(0.015, -0.008, 0, 0.01, 0.037, 0.001, C.amber, 0, 0, 0, 1.05)
  const clock = waiting.finish(root, light(), 'Record / waiting')
  clock.position.set(2.575, 1.276, 0.054)
  checked.ring(2.575, 1.276, 0.053, 0.077, 0.067, C.mint, 36, 'z')
  checked.box(2.554, 1.266, 0.054, 0.013, 0.041, 0.001, C.mint, 0, 0, 0, 0.81)
  checked.box(2.586, 1.28, 0.054, 0.013, 0.077, 0.001, C.mint, 0, 0, 0, -0.69)
  checked.box(2.761, 1.218, 0.052, 0.013, 0.012, 0.001, C.mint)
  const check = checked.finish(root, light(), 'Record / checked')
  // The receiver bar lights from left to right while only the record continues.
  const receipt = new Batch()
  for (let i = 0; i < 8; i++) {
    const x = 1.444 + i * 0.042
    receipt.quad([x - 0.009, 0.935, 0.254], [x + 0.009, 0.935, 0.254],
      [x + 0.009, 0.959, 0.254], [x - 0.009, 0.959, 0.254], C.mint)
  }
  const bank = receipt.finish(root, light(), 'Record / messages')
  status.box(0.318, 0, 0, 0.636, 0.011, 0.001, C.mint)
  const progress = status.finish(root, light(), 'Record / delivery')
  progress.position.set(2.462, 1.144, 0.053)
  return (t: number, p: number) => {
    const messages = Math.min(8, Math.floor(8 * ease(LAB.parked, LAB.checked, p) + 0.5))
    bank.visible = messages > 0
    bank.geometry.setDrawRange(0, 6 * messages)
    clock.visible = p < LAB.checked
    check.visible = !clock.visible
    clock.rotation.z = -Math.floor(t * 2) * Math.PI / 12
    progress.scale.x = 0.04 + 0.18 * ease(LAB.reader, LAB.depart, p) +
      0.34 * ease(LAB.dock, LAB.transfer, p) + 0.44 * ease(LAB.parked, LAB.checked, p)
  }
}
