import * as THREE from 'three'
import { Batch } from '../imaging/mesh'
import type { Finish } from './cabinet'
import { dispense, PICK } from './motion'
import { drum, gasket, glow, ivory, lit, nickel, powder, sea, slate } from './parts'

function beltFrame({ ceramic: c, metal: m }: Finish) {
  // Front-to-back and transverse belts meet at a right-angle transfer.
  for (const z of [-0.617, 0.508]) {
    for (const x of [0.286, 0.594]) {
      m.box([x, 0.48, z], [0.05, 0.924, 0.06], nickel)
      drum(m, [x, 0.02, z], 0.055, 0.04, gasket, 'y')
    }
    m.box([0.44, 0.248, z], [0.315, 0.037, 0.045], slate)
  }
  m.box([0.44, 0.975, 0], [0.386, 0.115, 1.748], slate, 0.011)
  m.box([0.44, 1.032, 0.002], [0.346, 0.014, 1.742], 0x233e4c)
  for (const x of [0.25, 0.63]) {
    m.box([x, 1.027, -0.002], [0.037, 0.067, 1.738], nickel, 0.009)
    c.box([x, 1.057, -0.002], [0.023, 0.011, 1.738], ivory)
    for (let k = 0; k < 9; k++) drum(m, [x, 1.063, 0.174 * (k - 4)], 0.007, 0.003, slate, 'y', 6)
  }
  m.box([0.839, 1.018, PICK.windowZ], [1.248, 0.04, 0.322], gasket)
  m.box([0.839, 1.027, 1.202], [1.248, 0.055, 0.027], nickel, 0.005)
  m.box([1.042, 1.027, 0.861], [0.84, 0.055, 0.028], nickel, 0.005)
  for (let i = 0; i < 4; i++) drum(m, [0.3 + 0.09 * i, 1.018, PICK.windowZ], 0.021, 0.3, nickel, 'z')
  m.box([1.047, 1.027, PICK.windowZ], [0.825, 0.023, 0.296], 0x233e4c)
  for (const x of [1.514, 1.848]) {
    m.box([x, 1.006, 1.246], [0.032, 0.018, 0.774], slate, 0.005)
    m.box([x, 1.015, 1.246], [0.014, 0.009, 0.766], nickel)
  }
}

export function conveyor(root: THREE.Group, finish: Finish) {
  beltFrame(finish)
  const transverse = new Batch(), feed = new Batch(), tray = new Batch()
  const material = powder(0.12)
  for (let i = 0; i < 22; i++) feed.box([PICK.beltX, 1.039, -0.858 + i * 0.077], [0.336, 0.002, 0.008], 0x46616a)
  for (let i = 0; i < 10; i++) transverse.box([0.65 + i * 0.079, 1.039, PICK.windowZ], [0.008, 0.002, 0.279], 0x46616a)
  const forwarding = feed.mount(root, material, 'Outfeed belt')
  const crossing = transverse.mount(root, material, 'Transfer belt')
  tray.box([0, 1.027, 0], [0.416, 0.023, 0.293], sea, 0.009)
  tray.box([0, 1.037, 0], [0.375, 0.006, 0.245], 0xc4ded9)
  for (const z of [-0.14, 0.14]) tray.box([0, 1.048, z], [0.414, 0.047, 0.016], sea, 0.007)
  tray.box([0.202, 1.056, 0], [0.016, 0.061, 0.289], sea, 0.007)
  tray.box([0, 1.045, 0.149], [0.188, 0.015, 0.009], nickel)
  const drawer = tray.mount(root, material, 'Release tray')

  return (frame: ReturnType<typeof dispense>) => {
    forwarding.position.z = ((PICK.windowZ - PICK.beltZ) * frame.along) % 0.077
    crossing.position.x = ((PICK.windowX - PICK.beltX) * frame.across) % 0.079
    drawer.position.set(PICK.windowX, 0, PICK.windowZ + frame.deliver)
  }
}

// The luminous line visualizes the reader field while the parcel is held at the counter.
export function reader(root: THREE.Group, finish: Finish) {
  const { ceramic: c, metal: m } = finish
  m.box([1.295, 1.074, 0.838], [0.117, 0.037, 0.092], gasket, 0.013)
  m.box([1.331, 1.151, 0.905], [0.058, 0.202, 0.057], slate, 0.016, [0.617, 0, -0.36])
  c.box([1.397, 1.237, 1.002], [0.176, 0.083, 0.103], ivory, 0.026, [0, -0.13, -0.326])
  m.box([1.472, 1.212, 1.013], [0.028, 0.066, 0.089], gasket, 0.008, [0, -0.13, -0.326])
  m.box([1.488, 1.207, 1.015], [0.009, 0.03, 0.072], 0x3c919c, 0.003, [0, -0.13, -0.326])
  m.tube([[1.29, 1.083, 0.83], [1.239, 1.096, 0.806], [1.182, 1.064, 0.803], [1.155, 0.974, 0.841]], 0.006, slate)

  const fan = new THREE.BufferGeometry()
  fan.setAttribute('position', new THREE.Float32BufferAttribute([
    1.49, 1.21, 1.01, 1.69, 1.142, 0.971, 1.69, 1.142, 1.088,
  ], 3))
  const field = new THREE.Mesh(fan, new THREE.MeshBasicMaterial({
    color: glow, transparent: true, depthWrite: false, side: THREE.DoubleSide, opacity: 0.27, toneMapped: false,
  }))
  field.material.forceSinglePass = true
  field.name = 'Reader field'
  root.add(field)
  const mark = new Batch()
  mark.box([0, 1.142, 1.03], [0.007, 0.002, 0.117], glow)
  const line = mark.mount(root, lit(), 'Reader sweep')

  return (frame: ReturnType<typeof dispense>) => {
    line.visible = field.visible = frame.checking
    if (!field.visible) return
    const x = PICK.windowX - 0.091 + frame.scan * 0.182
    line.position.x = x
    const v = field.geometry.attributes.position
    v.setX(1, x)
    v.setX(2, x)
    v.needsUpdate = true
  }
}
