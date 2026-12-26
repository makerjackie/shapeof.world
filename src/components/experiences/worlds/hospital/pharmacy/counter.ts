import * as THREE from 'three'
import { Batch } from '../imaging/mesh'
import type { Finish } from './cabinet'
import { drum, gasket, glow, ivory, lit, nickel, plus, sea, slate, warm } from './parts'

function workstation({ ceramic: c, metal: m, lights: l }: Finish) {
  // The larger monitor faces the pharmacist. Only an anonymous progress indicator faces outward.
  m.box([2.756, 1.017, 1.161], [0.32, 0.031, 0.236], slate, 0.014)
  m.box([2.756, 1.201, 1.154], [0.064, 0.358, 0.075], nickel, 0.012)
  m.box([2.743, 1.4, 1.129], [0.655, 0.395, 0.041], gasket, 0.017, [0.11, 0.19, 0])
  l.box([2.739, 1.403, 1.102], [0.618, 0.347, 0.017], 0x6397ad, 0.006, [0.11, 0.19, 0])
  m.box([2.76, 1.395, 1.159], [0.432, 0.231, 0.056], slate, 0.018, [0.11, 0.19, 0])
  for (let i = -6; i <= 6; i++) {
    m.box([2.76 + i * 0.021, 1.438, 1.197 - i * 0.004], [0.009, 0.074, 0.008], gasket, 0, [0.11, 0.19, 0])
  }
  m.tube([[2.859, 1.294, 1.161], [2.856, 1.128, 1.206], [2.947, 1.022, 1.223], [3.086, 1.014, 1.147]], 0.007, gasket)
  m.box([2.603, 1.016, 0.924], [0.474, 0.023, 0.164], slate, 0.009)
  for (let i = 0; i < 14; i++) {
    for (let j = 0; j < 4; j++) m.box([2.401 + i * 0.031, 1.031, 0.878 + j * 0.031], [0.026, 0.008, 0.026], 0x819199)
  }
  // Label printer, spool door and curled output slip.
  c.box([3.304, 1.112, 1.094], [0.282, 0.216, 0.373], 0xc3d1ce, 0.04)
  m.box([3.304, 1.15, 1.096], [0.286, 0.014, 0.371], gasket)
  m.box([3.304, 1.216, 1.056], [0.207, 0.011, 0.034], slate)
  c.box([3.304, 1.274, 1.037], [0.157, 0.122, 0.006], ivory, 0, [-0.32, 0, 0])
  l.box([3.304, 1.099, 1.28], [0.065, 0.012, 0.009], glow)

  drum(m, [2.182, 1.029, 1.44], 0.105, 0.046, slate, 'y', 18)
  drum(m, [2.182, 1.128, 1.44], 0.028, 0.184, nickel, 'y')
  c.box([2.182, 1.271, 1.442], [0.329, 0.19, 0.053], ivory, 0.022)
  m.box([2.182, 1.271, 1.469], [0.306, 0.171, 0.013], 0x113045, 0.005)
  for (let j = 0; j < 4; j++) l.box([2.225, 1.231 + j * 0.024, 1.479], [j === 0 ? 0.071 : 0.117, 0.009, 0.003], j === 3 ? glow : 0x8da4b2)
}

export function counter(root: THREE.Group, finish: Finish) {
  const { ceramic: c, metal: m, glass: g, lights: l } = finish
  c.box([1.786, 0.078, 1.249], [3.583, 0.158, 0.656], slate, 0.01)
  c.box([1.786, 0.559, 1.24], [3.68, 0.806, 0.737], 0x8e6949, 0.017)
  const oak = [0xc19168, 0xbf8a5c, 0xca9763, 0xb68962, 0xd39b6d]
  for (let i = 0; i < 69; i++) {
    c.box([-0.018 + i * 0.053, 0.56, 1.61], [0.046, 0.782, 0.024], oak[(i * 7 + (i % 3)) % 5])
  }
  m.box([1.786, 0.171, 1.615], [3.666, 0.055, 0.036], nickel)
  c.box([1.786, 0.921, 1.614], [3.676, 0.083, 0.036], sea, 0.004)
  l.box([1.786, 0.94, 1.637], [3.644, 0.012, 0.009], 0xffda9b)
  c.box([1.786, 0.977, 1.243], [3.773, 0.05, 0.817], ivory, 0.016)
  // Glazed wings leave a low central opening. The tray moves under it.
  // Keep the header above the pharmacist's face from the elevated service view.
  const lift = 0.54
  for (const x of [1.028, 3.57]) {
    m.box([x, 1.586 + lift / 2, 1.337], [0.051, 1.188 + lift, 0.055], nickel, 0.007)
    m.box([x, 1.586 + lift / 2, 1.367], [0.022, 1.13 + lift, 0.011], slate)
    m.box([x, 1.015, 1.337], [0.107, 0.032, 0.114], slate, 0.009)
  }
  m.box([2.372, 1.576 + lift / 2, 1.337], [0.024, 1.147 + lift, 0.04], nickel)
  m.box([1.705, 1.467, 1.337], [1.321, 0.024, 0.026], nickel)
  g.box([1.702, 1.791 + lift / 2, 1.337], [1.31, 0.63 + lift, 0.011], 0xadd3e6)
  g.box([2.971, 1.566 + lift / 2, 1.337], [1.178, 1.125 + lift, 0.011], 0xb7dede)
  c.box([2.298, 2.202 + lift, 1.337], [2.685, 0.208, 0.177], ivory, 0.022)
  c.box([2.298, 2.202 + lift, 1.427], [2.643, 0.172, 0.012], sea)
  l.box([2.298, 2.093 + lift, 1.357], [2.511, 0.014, 0.097], 0xffedc8)
  plus(l, 1.184, 2.205 + lift, 1.437, 0.121, 0xe8ffef)
  for (const x of [1.63, 1.694, 1.755]) l.box([x, 2.205 + lift, 1.438], [0.014, 0.112, 0.008], 0xf9faf0)
  for (const y of [2.156 + lift, 2.254 + lift]) l.box([1.662, y, 1.438], [0.064, 0.014, 0.008], 0xf9faf0)
  workstation(finish)
  const check = new Batch(), pending = new Batch()
  check.box([2.071, 1.255, 1.482], [0.039, 0.014, 0.005], glow, 0, [0, 0, -0.802])
  check.box([2.11, 1.277, 1.482], [0.084, 0.014, 0.005], glow, 0, [0, 0, 0.915])
  for (let i = 0; i < 3; i++) drum(pending, [2.071 + i * 0.026, 1.27, 1.482], 0.008, 0.005, warm, 'z')
  for (const b of [check, pending]) {
    b.box([3.282, 2.202 + lift, 1.439], [0.45, 0.033, 0.009], b === check ? glow : warm)
    b.box([1.686, 0.914, 1.639], [0.853, 0.022, 0.009], b === check ? glow : 0xca8f43)
  }
  const done = check.mount(root, lit(), 'Pharmacist verified')
  const amber = lit()
  const wait = pending.mount(root, amber, 'Awaiting review')
  return (t: number, verified: boolean) => {
    done.visible = verified
    wait.visible = !verified
    if (!verified) amber.color.setScalar(0.82 + 0.18 * Math.sin(t * 3.2))
  }
}
