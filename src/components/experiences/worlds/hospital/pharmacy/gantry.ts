import * as THREE from 'three'
import { Batch } from '../imaging/mesh'
import { drum, gasket, glow, ivory, lit, nickel, powder, sea, slate } from './parts'
import { dispense } from './motion'

/** A rail on each end of the vertical mast, a lift saddle, a telescoping arm and a pair of jaws. */
export function createGantry(root: THREE.Group) {
  const alloy = powder(0.36, 0.31)
  const shell = powder()
  const ladder = new Batch()
  const mastX = -0.36
  for (const y of [0.555, 2.675]) {
    ladder.box([mastX, y, -0.328], [0.372, 0.153, 0.197], gasket, 0.02)
    ladder.box([mastX, y, -0.214], [0.327, 0.127, 0.056], sea, 0.014)
    for (const x of [mastX - 0.117, mastX + 0.117]) {
      drum(ladder, [x, y, -0.184], 0.04, 0.02, nickel, 'z', 16)
      drum(ladder, [x, y, -0.171], 0.017, 0.012, slate, 'z', 8)
    }
  }
  ladder.box([mastX, 1.605, -0.333], [0.186, 2.07, 0.162], 0x8097a0, 0.012)
  ladder.box([mastX, 1.605, -0.244], [0.062, 2.07, 0.027], gasket)
  for (const x of [mastX - 0.058, mastX + 0.058]) {
    drum(ladder, [x, 1.605, -0.247], 0.017, 2.07, 0xc3d3d4, 'y')
  }
  for (let k = 0; k < 51; k++) {
    ladder.box([mastX, 0.637 + 0.039 * k, -0.227], [0.049, 0.013, 0.012], slate)
  }
  const mast = ladder.mount(root, alloy, 'Belt-driven vertical mast')
  const carriage = new THREE.Group()
  root.add(carriage)
  const saddle = new Batch()
  saddle.box([mastX, 0, -0.292], [0.28, 0.317, 0.24], slate, 0.013)
  saddle.box([mastX, 0, -0.196], [0.25, 0.27, 0.049], ivory, 0.022)
  saddle.box([mastX, 0, -0.169], [0.195, 0.04, 0.012], 0x197a7d, 0.005)
  for (const s of [-1, 1]) {
    for (const flip of [-1, 1]) {
      drum(saddle, [mastX + s * 0.093, flip * 0.101, -0.169], 0.01, 0.011, nickel, 'z', 8)
    }
    saddle.box([mastX, 0.134 * s, -0.371], [0.247, 0.035, 0.136], sea, 0.008)
  }
  // Offset the servo to one side so the package label remains visible during transfer.
  saddle.box([-0.224, 0.061, -0.377], [0.212, 0.084, 0.141], slate, 0.009)
  saddle.box([-0.155, 0.055, -0.414], [0.136, 0.134, 0.201], 0xd8e4e6, 0.014)
  saddle.box([-0.155, 0.04, -0.309], [0.106, 0.062, 0.017], gasket, 0.003)
  for (let k = 0; k < 6; k++) saddle.box([-0.19 + k * 0.014, 0.04, -0.298], [0.006, 0.036, 0.008], nickel)
  saddle.mount(carriage, shell, 'Servo saddle')

  // The length of the exposed slides varies while the gripper enters and leaves a channel.
  const shafts = new Batch()
  for (const x of [-0.141, -0.109]) drum(shafts, [x, 0.041, -0.5], 0.012, 1, nickel, 'z')
  shafts.box([-0.125, 0.021, -0.5], [0.047, 0.024, 1], 0x405969)
  const extension = shafts.mount(carriage, alloy, 'Extension slide')
  extension.position.z = -0.465

  // A low crossbar stays clear of the belt while the jaws straddle the carton.
  const gripper = new THREE.Group()
  carriage.add(gripper)
  const bridge = new Batch()
  bridge.box([-0.125, 0.015, 0.13], [0.062, 0.086, 0.046], sea, 0.006)
  bridge.box([0, -0.019, 0.125], [0.294, 0.032, 0.056], sea, 0.006)
  bridge.box([0, -0.019, 0.155], [0.258, 0.018, 0.009], gasket)
  bridge.box([0, -0.021, 0.161], [0.232, 0.007, 0.008], nickel)
  bridge.mount(gripper, alloy, 'Gripping head')
  const lights = new Batch()
  lights.box([0, -0.014, 0.162], [0.102, 0.006, 0.013], glow)
  lights.mount(gripper, lit(), 'Grip indicator')
  const pads = [-1, 1].map(s => {
    const b = new Batch()
    b.box([s * 0.01, 0.009, 0.027], [0.014, 0.065, 0.19], 0xb6c5c8, 0.004)
    b.box([s * 0.01, 0.002, 0.102], [0.017, 0.058, 0.026], 0xb6c5c8, 0.003)
    b.box([s * 0.002, 0, -0.011], [0.005, 0.042, 0.086], gasket, 0.001)
    drum(b, [s * 0.01, -0.019, 0.16], 0.009, 0.008, slate, 'z')
    return b.mount(gripper, alloy, 'Side grip')
  })

  return (frame: ReturnType<typeof dispense>) => {
    mast.position.x = frame.mast
    carriage.position.set(frame.mast, frame.carriage, 0)
    extension.scale.z = -frame.claw - 0.13 + extension.position.z
    gripper.position.z = frame.claw
    pads[0].position.x = -frame.gap
    pads[1].position.x = frame.gap
  }
}
