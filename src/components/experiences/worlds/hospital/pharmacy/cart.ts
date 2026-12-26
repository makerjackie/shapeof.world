import { Group } from 'three'
import { Batch } from '../imaging/mesh'
import { drum, gasket, glow, ivory, lit, nickel, plus, powder, sea, slate, warm } from './parts'

/** Locked supply drawers above a separate sensor deck and bumper.
 * The parent animates the route and elevator. The front sensor window faces +Z.
 */
export function createCart() {
  const cart = new Group()
  cart.name = 'Supply shuttle'
  const shell = new Batch(), hardware = new Batch(), lamps = new Batch()
  for (const direction of [-1, 1]) {
    for (const z of [-0.23, 0.23]) {
      drum(hardware, [direction * 0.264, 0.099, z], 0.099, 0.072, 0x243038, 'x', 16)
      drum(hardware, [direction * 0.301, 0.099, z], 0.057, 0.01, nickel, 'x')
      drum(hardware, [direction * 0.308, 0.099, z], 0.024, 0.009, gasket, 'x')
    }
    // Indicator strips remain visible when the robot faces away from the camera.
    lamps.box([direction * 0.302, 0.25, 0], [0.012, 0.018, 0.624], glow)
    hardware.box([direction * 0.307, 0.405, 0], [0.011, 0.1, 0.38], slate)
    for (let k = -5; k <= 5; k++) hardware.box([direction * 0.314, 0.405, k * 0.031], [0.009, 0.068, 0.012], gasket)
    hardware.box([direction * 0.292, 0.852, 0], [0.008, 0.03, 0.636], nickel)
    hardware.box([0, 0.24, direction * 0.397], [0.4, 0.089, 0.037], gasket, 0.014)
    for (const side of [-1, 1]) {
      drum(hardware, [side * 0.132, 0.24, direction * 0.419], 0.027, 0.011, nickel, 'z')
      drum(hardware, [side * 0.132, 0.24, direction * 0.426], 0.021, 0.006, 0x0c2033, 'z')
      drum(lamps, [side * 0.132 - 0.006, 0.249, direction * 0.43], 0.0045, 0.003, 0x89cee6, 'z', 8)
    }
    lamps.box([0, 0.24, direction * 0.417], [0.125, 0.011, 0.009], direction === 1 ? glow : warm)
  }
  hardware.box([0, 0.146, 0], [0.649, 0.075, 0.85], 0x344550, 0.035)
  hardware.box([0, 0.215, 0], [0.604, 0.11, 0.794], 0x13222c, 0.04)
  shell.box([0, 0.381, 0], [0.633, 0.22, 0.838], ivory, 0.064, undefined, 2)
  shell.box([0, 0.49, 0], [0.592, 0.029, 0.781], sea, 0.013)
  shell.box([0, 0.785, 0], [0.585, 0.57, 0.752], 0xdee7e3, 0.047)
  shell.box([0, 0.782, 0.368], [0.538, 0.52, 0.032], gasket, 0.011)
  for (let j = 0; j < 3; j++) {
    const h = 0.615 + j * 0.167
    shell.box([0, h, 0.389], [0.505, 0.156, 0.038], ivory, 0.013)
    hardware.box([0, h + 0.027, 0.409], [0.27, 0.032, 0.012], slate, 0.005)
    hardware.box([0, h + 0.041, 0.415], [0.244, 0.011, 0.009], nickel)
    lamps.box([0.201, h, 0.41], [0.028, 0.011, 0.005], j === 2 ? glow : 0x6ba9ad)
  }
  shell.box([0, 1.071, 0], [0.586, 0.05, 0.75], sea, 0.023)
  shell.box([0, 1.146, 0], [0.605, 0.142, 0.779], ivory, 0.052, undefined, 2)
  shell.box([0, 1.145, 0.383], [0.276, 0.092, 0.035], slate, 0.015)
  for (let k = 0; k < 5; k++) lamps.box([0.016 + k * 0.016, 1.145, 0.402], [0.01, 0.031, 0.005], k === 4 ? 0x438087 : glow)
  plus(lamps, -0.075, 1.145, 0.402, 0.05, glow)
  drum(hardware, [0, 1.22, -0.22], 0.078, 0.025, gasket, 'y', 16)
  drum(lamps, [0, 1.237, -0.22], 0.074, 0.01, glow, 'y', 16)
  drum(hardware, [0, 1.248, -0.22], 0.074, 0.012, slate, 'y', 16)
  shell.mount(cart, powder(), 'Enamel and sealed drawers')
  hardware.mount(cart, powder(0.35, 0.36), 'Drive, handles and sensors')
  lamps.mount(cart, lit(), 'Navigation and drawer indicators')
  return cart
}
