import * as THREE from 'three'

import { DOLLY, dollyPose } from './dolly'
import { clamp, ramp, STAND, TOW } from './model'
import { Part, shadowPaint, tyreGeometry, underbody, vehiclePaint, type V3 } from './vehicle-parts'

export { dollyPose }
export type VehicleKind = 'tug' | 'catering' | 'loader' | 'bags' | 'bus' | 'fuel' | 'clean' | 'van'

/** time in seconds, travel in signed metres. All attachments can be scrubbed backwards. */
export type VehicleState = {
  time: number; work: number; travel: number; night: number
  beltTravel?: number
  /** One yaw per dolly, in radians relative to the tractor. */
  towAngles?: readonly number[]
}
type Pose = (object: THREE.Mesh, work: number, time: number, beltTravel?: number) => void

const white = 0xe9eeed, blue = 0x0a4860, teal = 0x138997, yellow = 0xf6a822
const trim = 0x243541, rubber = 0x191f26, silver = 0xa7b4b9, steel = 0x60727b
const signal = 0xe95613, red = 0xb02b23
const sides = [-1, 1]

// Vertex ranges come from the assembly sequence. One rigid bone per section
// keeps the entire train in a single body draw and a single contact-shadow draw.
function bindSections(geometry: THREE.BufferGeometry, starts: number[]) {
  const count = geometry.getAttribute('position').count
  const joints = new Uint8Array(count * 4)
  const weights = new Uint8Array(count * 4)
  let section = 0
  for (let i = 0; i < count; i++) {
    if (section < starts.length && i === starts[section]) section++
    joints[i * 4] = section
    weights[i * 4] = 255
  }
  geometry.setAttribute('skinIndex', new THREE.Uint8BufferAttribute(joints, 4))
  geometry.setAttribute('skinWeight', new THREE.Uint8BufferAttribute(weights, 4, true))
}

class VehiclePlan {
  readonly frame = new Part()
  readonly axles: { x: number; track: number; radius: number; width: number; section: number }[] = []
  readonly sections: { vertex: number; contact: number }[] = []
  readonly groups: { part: Part; pose: Pose }[] = []
  readonly contacts: [number, number, number, number][] = []
  readonly lamps = new Part()
  flashing = false

  moving(pose: Pose) {
    const part = new Part()
    this.groups.push({ part, pose })
    return part
  }

  axle(x: number, track: number, radius: number, width: number) {
    this.axles.push({ x, track, radius, width, section: this.sections.length })
    this.frame.tube([x, radius, -track], [x, radius, track], radius * 0.27, trim)
    for (const s of sides) {
      this.contacts.push([x, track * s, radius * 3.25, width * 2.55])
      this.contacts.push([x, track * s, radius * 1.48, width * 1.68])
    }
  }

  beacon(x: number, y: number, z = 0) {
    this.flashing = true
    this.frame.tube([x, y, z], [x, y + 0.065, z], 0.115, trim)
    this.frame.tube([x, y + 0.065, z], [x, y + 0.2, z], 0.091, signal, 'paint', 12)
    this.lamps.tube([x, y + 0.064, z], [x, y + 0.206, z], 0.096, 0xffca44, 'amber', 12)
  }

  bake() {
    const groups = this.groups.map(({ part, pose }) => ({ geometry: part.bake(), pose }))
    if (this.flashing) {
      groups.push({
        geometry: this.lamps.bake(),
        pose: (object, _work, time) => { object.visible = Math.sin(time * 9 + object.id * 1.413) > 0.13 },
      })
    }
    const body = this.frame.bake(), shadow = underbody(this.contacts)
    if (this.sections.length) {
      bindSections(body, this.sections.map(s => s.vertex))
      bindSections(shadow, this.sections.map(s => s.contact))
    }
    return { body, shadow, axles: this.axles, groups }
  }
}

function bumper(p: Part, s: number, x: number, y: number, width: number, caution = false) {
  p.box(x, y, 0, 0.15, 0.27, width, trim, 0.032, 'rubber')
  p.end(s, x + s * 0.079, y, width * 0.51, 0.16, caution ? 'warning' : 'reflector')
  for (const k of sides) {
    p.box(x + 0.062 * s, y + 0.035, k * width * 0.36, 0.055, 0.113, width * 0.118,
      s > 0 ? 0xeef2e2 : red, 0, s > 0 ? 'head' : 'brake')
    p.box(x + 0.06 * s, y + 0.035, k * width * 0.445, 0.055, 0.113, width * 0.04, signal, 0, 'amber')
  }
}

/** Industrial cab with an inclined windshield, door seams, wipers, sight mirrors and a sun visor. */
function cab(p: Part, x: number, floor: number, z: number, l: number, h: number, w: number, color: number) {
  const top = floor + h
  const sill = floor + h * 0.35
  const glassH = h * 0.58
  const nose = x + l / 2
  const rear = x - l / 2
  p.box(x, floor + h * 0.19, z, l, h * 0.38, w, color, 0.068)
  p.box(x - 0.09, sill + glassH / 2, z, l - 0.23, glassH, w - 0.07, trim, 0.055)
  p.box(x - 0.045, top - 0.06, z, l - 0.075, 0.147, w + 0.035, color, 0.058)
  p.box(x - 0.1, top + 0.023, z, l * 0.68, 0.057, w * 0.8, 0xcbd5d6, 0.024)
  // Painted seams, black rubber mouldings and a low-profile roof vent.
  p.box(x - 0.22, top + 0.052, z, l * 0.36, 0.009, w * 0.43, 0x879ba4)
  p.box(x - 0.22, top + 0.069, z, l * 0.336, 0.033, w * 0.417, white, 0.016)
  for (let j = -2; j <= 2; j++) {
    p.box(x - 0.22, top + 0.087, z + j * w * 0.064, l * 0.239, 0.012, w * 0.035, silver)
  }
  p.decal([nose - 0.088, sill + glassH * 0.52, z], [0, 0, -w * 0.94], [-0.205, glassH * 0.89, 0], 'glass')
  p.decal([rear + 0.016, sill + glassH * 0.56, z], [0, 0, w * 0.79], [0, glassH * 0.61, 0], 'glass')
  for (const s of sides) {
    const outside = z + s * w / 2
    p.decal([x - 0.09, sill + glassH * 0.51, outside - s * 0.021],
      [s * (l - 0.33), 0, 0], [0, glassH * 0.87, 0], 'glass')
    p.tube([nose - 0.033, sill, outside - 0.035 * s],
      [nose - 0.228, top - 0.088, outside - 0.035 * s], 0.045, color, 'paint')
    p.box(rear + 0.082, sill + glassH / 2, outside - 0.034 * s, 0.139, glassH, 0.08, color)
    p.box(x + l * 0.16, sill + glassH / 2, outside - 0.008 * s, 0.032, glassH, 0.036, trim)
    p.box(rear + 0.16, floor + h * 0.195, outside, 0.015, h * 0.3, 0.012, steel)
    p.box(nose - 0.251, floor + h * 0.195, outside, 0.014, h * 0.31, 0.01, steel)
    p.box(x - 0.045, floor + h * 0.061, outside, l - 0.399, 0.016, 0.013, steel)
    p.box(x - 0.08, sill + 0.013, outside - s * 0.009, l - 0.201, 0.052, 0.043, trim)
    p.box(rear + 0.38, sill - 0.072, outside, 0.19, 0.039, 0.041, trim)
    p.tube([nose - 0.23, top - 0.18, outside], [nose - 0.111, top - 0.19, outside + s * 0.145], 0.021, trim)
    p.box(nose - 0.11, top - 0.315, outside + s * 0.145, 0.115, 0.29, 0.12, trim, 0.035)
    p.box(nose - 0.172, top - 0.314, outside + s * 0.145, 0.016, 0.237, 0.09, silver, 0, 'steel')
    p.tube([nose + 0.039, sill + 0.064, z + s * w * 0.31],
      [nose - 0.027, sill + 0.22, z + s * w * 0.059], 0.014, rubber, 'rubber')
    p.box(nose - 0.15, top - 0.066, z + s * w * 0.352, 0.2, 0.033, 0.145, yellow, 0, 'amber')
  }
}

/** Front-facing coupling point (+5.78, .42, 0) with the articulated towbar deployed. */
function pushback(v: VehiclePlan) {
  const p = v.frame
  v.contacts.push([0, 0, 7.1, 4.5])
  for (const x of [-1.66, 1.67]) v.axle(x, 1.055, 0.505, 0.42)
  p.box(0, 0.57, 0, 5.25, 0.62, 1.74, trim, 0.12)
  p.box(0, 1.065, 0, 5.18, 0.235, 2.58, yellow, 0.082)
  p.box(0.95, 1.232, 0, 3.17, 0.166, 2.25, white, 0.07)
  p.box(0.83, 1.315, 0, 2.32, 0.039, 1.54, silver, 0.019, 'steel')
  for (let i = 0; i < 8; i++) p.box(0.32 + 0.16 * i, 1.347, 0, 0.086, 0.025, 1.29, trim)
  cab(p, -1.542, 1.138, 0, 1.843, 1.22, 2.32, white)
  v.beacon(-1.9, 2.409, 0.71)
  p.tube([-2, 2.33, -0.53], [-2.13, 2.907, -0.53], 0.012, rubber)
  for (const s of sides) {
    p.box(0, 0.66, s * 1.04, 1.87, 0.739, 0.488, yellow, 0.048)
    p.side(s, 0, 0.68, 1.288, 1.6, 0.257, 'tow')
    for (const dx of [-0.882, 0.882]) {
      p.box(dx, 0.654, s * 1.281, 0.022, 0.455, 0.024, 0xb5641e)
      p.box(dx, 0.461, s * 1.291, 0.066, 0.086, 0.036, steel)
    }
    p.box(0, 0.322, s * 1.23, 1.83, 0.051, 0.138, silver, 0, 'steel')
    for (const x of [-2.398, 2.398]) {
      p.box(x, 0.675, s * 1.029, 0.428, 0.714, 0.433, yellow, 0.043)
      p.box(x, 0.887, s * 1.244, 0.173, 0.066, 0.043, signal, 0, 'amber')
    }
    bumper(p, s, s * 2.624, 0.7, 2.537, true)
    p.end(s, s * 2.597, 1.038, 1.41, 0.134, 'grille')
  }
  p.box(2.666, 0.42, 0, 0.58, 0.24, 0.391, steel, 0.042, 'steel')
  const tow = v.moving((o, f) => {
    o.visible = f > 0.002
    o.position.x = TOW.hitch * f
  })
  tow.tube([0, 0.42, 0], [2.48, 0.42, 0], 0.085, yellow, 'paint')
  for (const z of [-0.095, 2.08, 2.29]) tow.tube([z, 0.42, 0], [z + 0.13, 0.42, 0], 0.112, steel)
  for (const s of sides) {
    tow.tube([2.44, 0.42, 0], [TOW.arm, 0.42, s * 0.041], 0.022, trim)
    tow.tube([1.62, 0.42, s * 0.06], [1.71, 0.167, s * 0.224], 0.045, silver)
    tow.tube([1.71, 0.156, s * 0.197], [1.71, 0.156, s * 0.295], 0.151, rubber, 'rubber', 12)
  }
}

/** Low-profile tow tractor followed by three linked dollies. Front cart has an empty shelf. */
function baggageTrain(v: VehiclePlan) {
  const p = v.frame
  v.contacts.push([0, 0, 4.7, 2.7])
  v.axle(-1.015, 0.679, 0.354, 0.247)
  v.axle(0.975, 0.679, 0.321, 0.235)
  p.box(0, 0.51, 0, 3.14, 0.519, 1.137, blue, 0.077)
  p.box(0, 0.777, 0, 3.116, 0.199, 1.595, white, 0.077)
  p.box(1.016, 0.902, 0, 1.047, 0.347, 1.485, white, 0.069)
  p.end(1, 1.546, 0.925, 0.93, 0.146, 'grille')
  cab(p, -0.335, 0.797, 0, 1.577, 1.35, 1.44, white)
  v.beacon(-0.668, 2.195)
  for (const s of sides) {
    bumper(p, s, s * 1.566, 0.5, 1.553, true)
    p.box(0, 0.513, s * 0.7, 1.064, 0.468, 0.183, teal)
    p.side(s, 0, 0.543, 0.796, 0.913, 0.189, 'tractor')
    p.box(-0.093, 0.34, s * 0.763, 0.922, 0.058, 0.112, silver, 0, 'steel')
  }
  const cases = [0x245970, 0x853a36, 0x383d51, 0x849396, 0x25313d, 0x805c4c]
  for (let n = 0; n < DOLLY.count; n++) {
    v.sections.push({ vertex: p.vertexCount, contact: v.contacts.length * 4 })
    const x = dollyPose([], n).x
    v.contacts.push([x, 0, 4.08, 2.6])
    v.axle(x - 0.799, 0.687, 0.234, 0.182)
    v.axle(x + 0.799, 0.687, 0.234, 0.182)
    p.box(x, 0.542, 0, 2.55, 0.181, 1.62, steel, 0.034, 'steel')
    p.box(x, 0.654, 0, 2.488, 0.086, 1.6, silver)
    for (const sign of sides) {
      for (const dx of [-0.94, 0, 0.94]) {
        p.box(x + dx, 0.58, sign * 0.818, 0.069, 0.159, 0.038, trim)
      }
    }
    p.decal([x, 0.7, 0], [2.478, 0, 0], [0, 0, -1.599], 'floor')
    for (const s of sides) {
      p.side(s, x, 0.55, 0.816, 2.44, 0.079, 'reflector')
      const end = x + 1.209 * s
      p.box(end, 1.134, 0, 0.074, 0.893, 1.567, teal)
      for (const dz of [-0.57, -0.32, 0, 0.32, 0.57]) {
        p.box(end + s * 0.042, 0.881, dz, 0.021, 0.325, 0.039, 0x107784)
        p.box(end + s * 0.042, 1.429, dz, 0.021, 0.208, 0.039, 0x107784)
      }
      for (const z of [-0.755, 0.755]) {
        p.box(end, 1.18, z, 0.092, 1.055, 0.074, silver, 0, 'steel')
        p.tube([end, 0.46, z], [end - s * 0.36, 0.238, z], 0.038, trim)
      }
      p.box(end, 1.589, 0, 0.091, 0.071, 1.626, silver, 0, 'steel')
      p.end(s, end + s * 0.04, 1.176, 1.268, 0.214, n === 0 ? 'cart1' : n === 1 ? 'cart2' : 'cart3')
      p.tube([x + 1.142, 0.37, s * 0.383], [x + DOLLY.eye, 0.369, 0], 0.034, yellow, 'paint')
    }
    p.tube([x + DOLLY.eye, 0.313, 0], [x + DOLLY.eye, 0.439, 0], 0.064, trim)
    if (n !== 0) {
      p.box(x, 1.735, 0, 2.533, 0.116, 1.654, blue, 0.044)
      for (const s of sides) {
        p.tube([x - 1.167, 1.64, s * 0.754], [x + 1.167, 1.64, s * 0.754], 0.067, teal, 'paint')
        for (const dx of [-0.58, 0.58]) p.box(x + dx, 1.174, s * 0.779, 0.031, 0.94, 0.032, trim)
      }
    }
    for (let i = 0; i < 6; i++) {
      if (n === 0 && i !== 0 && i !== 5) continue
      // Leave clearance for the transfer case's diagonal as it turns on the open cart.
      const pos = x + (i % 3 - 1) * (n === 0 ? 0.817 : 0.767)
      const z = i < 3 ? 0.352 : -0.352
      const height = 0.509 + 0.108 * ((i * 7 + n) % 3)
      p.box(pos, 0.7 + height / 2, z, 0.672, height, 0.555, cases[(i + 2 * n) % 6], 0.065)
      p.box(pos, 0.7 + height / 2, z, 0.684, height + 0.008, 0.034, rubber, 0, 'rubber')
      p.box(pos, 0.734 + height, z, 0.214, 0.031, 0.036, trim)
      for (const s of sides) {
        p.box(pos + s * 0.092, 0.72 + height, z, 0.021, 0.036, 0.026, trim)
      }
      const out = z > 0 ? 1 : -1
      p.box(pos, 0.726 + height * 0.5, z + out * 0.276, 0.498, 0.017, 0.016, trim)
      p.box(pos - 0.109, 0.651 + height, z + out * 0.279, 0.091, 0.061, 0.013, 0xe5ddc1)
    }
  }
}

/** Belt centreline at full lift: (-3.8, .72, 0) to (+3.8, 1.86, 0). */
function beltLoader(v: VehiclePlan) {
  const p = v.frame
  v.contacts.push([0, 0.184, 7.4, 3.39])
  v.axle(-1.848, 0.721, 0.324, 0.217)
  v.axle(1.628, 0.721, 0.342, 0.243)
  p.box(0, 0.394, 0, 5.23, 0.231, 1.218, blue, 0.056)
  p.box(-0.092, 0.582, 0.913, 4.402, 0.159, 0.655, white, 0.058)
  p.box(-0.128, 0.525, -0.669, 4.503, 0.251, 0.274, white, 0.036)
  p.box(-0.189, 0.424, 0.954, 2.652, 0.329, 0.583, teal)
  p.side(1, -0.212, 0.461, 1.252, 1.638, 0.211, 'loader')
  p.side(-1, 0, 0.525, 0.816, 1.638, 0.189, 'loader')
  for (const s of sides) {
    p.tube([-2.183, 0.368, s * 0.436], [-3.8, 0.596, s * 0.436], 0.069, trim)
    p.tube([-3.8, 0.596, s * 0.436], [-2.049, 0.516, s * 0.436], 0.049, steel)
  }
  p.box(-1.182, 0.895, 0.948, 0.517, 0.135, 0.527, rubber, 0.06, 'rubber')
  p.box(-1.428, 1.127, 0.948, 0.146, 0.517, 0.526, rubber, 0.064, 'rubber', 0.18)
  p.tube([-1.183, 0.537, 0.948], [-1.183, 0.896, 0.948], 0.134, steel)
  p.box(-0.525, 0.831, 0.952, 0.261, 0.545, 0.416, white)
  p.tube([-0.54, 1.057, 0.951], [-0.689, 1.27, 0.951], 0.032, trim)
  // Open three-spoke steering wheel in the foreground of the loading shot.
  const hub: V3 = [-0.707, 1.295, 0.951]
  const grip = (theta: number): V3 => [hub[0] + 0.143 * Math.cos(theta), hub[1] + 0.073 * Math.cos(theta),
    hub[2] + 0.161 * Math.sin(theta)]
  for (let i = 0; i < 18; i++) {
    const a = i * Math.PI / 9
    p.tube(grip(a), grip(a + Math.PI / 9), 0.016, rubber, 'rubber', 6)
    if (i % 6 === 3) p.tube(hub, grip(a), 0.016, trim, 'steel', 6)
  }
  p.tube([-0.685, 1.25, 0.951], [-0.721, 1.322, 0.951], 0.052, trim, 'rubber', 12)
  p.tube([-0.721, 1.322, 0.951], [-0.725, 1.33, 0.951], 0.033, silver, 'steel', 12)
  p.box(-0.508, 1.124, 0.952, 0.171, 0.078, 0.373, trim, 0.022, 'paint', 0.47)
  p.decal([-0.527, 1.162, 0.952], [0, 0, 0.327], [0.113, 0.057, 0], 'switches')
  p.tube([-1.003, 0.672, 1.151], [-1.027, 1.003, 1.158], 0.013, steel)
  p.tube([-1.027, 0.976, 1.158], [-1.036, 1.062, 1.158], 0.026, signal, 'paint')
  p.box(1.39, 0.968, 0.919, 1.334, 0.629, 0.584, white, 0.049)
  p.side(1, 1.428, 0.95, 1.218, 0.721, 0.321, 'grille')
  p.side(1, 1.342, 1.185, 1.218, 0.602, 0.109, 'caution')
  p.side(1, 0.868, 0.967, 1.217, 0.212, 0.079, 'switches')
  p.box(1.894, 0.992, 1.213, 0.081, 0.172, 0.038, steel)
  p.box(1.896, 0.99, 1.238, 0.036, 0.115, 0.038, trim)
  p.box(1.979, 1.327, 0.937, 0.251, 0.095, 0.419, trim)
  for (const s of sides) {
    p.tube([1.98, 1.369, 0.939 + s * 0.082], [1.98, 1.417, 0.939 + s * 0.082], 0.047, s < 0 ? red : teal)
  }
  v.beacon(0.925, 1.278, 0.929)
  const rise = STAND.loaderHeight - 0.72
  const length = Math.hypot(7.6, rise)
  function tilt(o: THREE.Mesh, f: number) {
    o.rotation.z = Math.asin(rise * f / length)
    o.position.set(-3.8, 0.72, 0)
  }
  const bed = v.moving(tilt)
  bed.box(length / 2, -0.098, 0, length, 0.144, 1.114, white)
  // The 600 mm moving belt runs between two fixed, non-slip service shoulders.
  bed.box(length / 2, -0.018, 0, length, 0.036, 0.6, rubber, 0, 'rubber')
  for (const end of [0, length]) {
    bed.tube([end, -0.084, -0.529], [end, -0.084, 0.529], 0.078, rubber, 'rubber', 12)
  }
  for (const s of sides) {
    const z = s * 0.546
    bed.box(length / 2, 0.003, z, length, 0.081, 0.054, steel, 0, 'steel')
    bed.box(length / 2, -0.012, 0.411 * s, length, 0.038, 0.211, steel, 0, 'steel')
    for (let j = 0; j < 5; j++) {
      bed.decal([(j + 0.5) * length / 5, 0.008, 0.417 * s], [length / 5, 0, 0], [0, 0, -0.183], 'floor')
    }
    bed.box(length / 2, 0.009, 0.318 * s, length, 0.006, 0.019, yellow)
    bed.side(s, 0.689, -0.077, 0.562, 1.141, 0.111, 'warning')
    bed.side(s, length - 0.689, -0.077, 0.562, 1.141, 0.111, 'warning')
    bed.side(s, length / 2, -0.077, 0.562, 1.44, 0.119, 'loader')
    for (let i = 0; i <= 12; i++) {
      const x = 0.106 + i * (length - 0.212) / 12
      bed.tube([x, -0.093, z], [x, -0.093, z + s * 0.043], 0.031, steel, 'steel', 6)
    }
    for (const x of [1.313, 3.005, 4.785, 6.489]) {
      bed.tube([x, -0.1, z], [x, 0.527, z], 0.024, silver)
    }
    bed.tube([1.313, 0.527, z], [6.489, 0.527, z], 0.032, yellow, 'paint')
    bed.tube([1.313, 0.263, z], [6.489, 0.263, z], 0.019, silver)
  }
  const pitch = length / 24
  const treads = v.moving((object, f, t, distance) => {
    tilt(object, f)
    const phase = distance ?? t * 0.71
    object.translateX(((phase % pitch) + pitch) % pitch)
  })
  for (let i = 0; i < 24; i++) treads.box(i * pitch, 0.005, 0, 0.031, 0.01, 0.598, 0x4a5254, 0, 'rubber')

  // Two telescoping cylinders meet the moving belt at the same local station.
  const rams = v.moving((o, f) => {
    const a = Math.asin(rise * f / length)
    const dx = 5.77 * Math.cos(a) - 3.8 - 0.83
    const dy = 5.77 * Math.sin(a) + 0.72 - 0.158 - 0.354
    o.position.set(0.83, 0.354, 0)
    o.rotation.z = Math.atan2(dy, dx)
    o.scale.x = Math.hypot(dx, dy)
  })
  for (const s of sides) {
    rams.tube([0, 0, 0.365 * s], [1, 0, 0.365 * s], 0.047, silver)
    rams.tube([0, 0, 0.365 * s], [0.548, 0, 0.365 * s], 0.078, blue, 'paint')
  }
}

function truck(v: VehiclePlan, half: number, fuel: boolean) {
  const p = v.frame
  v.contacts.push([0, 0, half * 2.59, 4.71])
  v.axle(half - 1.084, 1.027, 0.457, 0.312)
  v.axle(-half + (fuel ? 2.598 : 1.884), 1, 0.46, 0.392)
  if (fuel) v.axle(-half + 1.52, 1, 0.46, 0.392)
  p.box(0, 0.632, 0, half * 2 - 0.25, 0.372, 1.459, trim)
  p.box(0, 0.985, 0, half * 2 - 0.196, 0.19, 2.395, white, 0.04)
  p.box(half - 1.147, 0.966, 0, 2.003, 0.249, 2.404, white, 0.063)
  cab(p, half - 1.185, 1.024, 0, 2.039, fuel ? 1.816 : 1.305, 2.345, white)
  p.end(1, half - 0.144, 1.162, 1.323, 0.297, 'grille')
  for (const s of sides) {
    bumper(p, s, s * (half - 0.086), 0.635, 2.398, !fuel)
    p.box(0.147, 0.621, s * 0.932, 2.724, 0.527, 0.497, steel, 0.061, 'steel')
    p.box(0.09, 0.516, s * 1.164, 2.949, 0.119, 0.105, white)
    p.side(s, 0.09, 0.514, 1.223, 2.813, 0.076, 'reflector')
    p.side(s, half - 1.17, 1.176, 1.179, 1.219, 0.142, fuel ? 'pump' : 'lift')
    for (const x of [-half + 0.162, half - 2.509, half - 0.284]) {
      p.box(x, 0.942, s * 1.196, 0.126, 0.062, 0.035, signal, 0, 'amber')
    }
  }
}

/** Fixed-length crossing arms, roller shutter and a sliding bridge that extends only
 * after the platform has cleared the cab. Floor lip at (+4.65, 3.45, 0). */
function cateringLift(v: VehiclePlan) {
  truck(v, 4.25, false)
  const p = v.frame
  const floor = (work: number) => 1.471 + (STAND.sill - 1.471) * ramp(work, 0.1, 0.78)
  v.beacon(3.278, 2.341, -1.034)
  const feet = v.moving((o, f) => { o.position.y = 0.279 * (1 - ramp(f, 0, 0.1)) })
  for (const s of sides) {
    for (const x of [-3.705, 2.03]) {
      p.box(x, 0.727, s * 1.138, 0.212, 0.648, 0.224, blue)
      feet.tube([x, 0.036, s * 1.138], [x, 0.692, s * 1.138], 0.068, silver)
      feet.box(x, 0.047, s * 1.138, 0.303, 0.079, 0.253, trim)
    }
    const arm = v.moving((o, f) => {
      const top = floor(f) - 0.177
      o.position.set(-1.068, (1.14 + top) / 2, 0)
      o.rotation.z = s * Math.asin((top - 1.14) / 5.38)
    })
    for (const side of sides) {
      const z = side * (0.883 + s * 0.088)
      arm.box(0, 0, z, 5.38, 0.166, 0.115, s > 0 ? yellow : teal)
      for (const x of [-2.625, 0, 2.625]) {
        arm.tube([x, 0, z - 0.074], [x, 0, z + 0.074], 0.083, steel)
      }
    }
  }
  const body = v.moving((o, f) => { o.position.y = floor(f) })
  body.box(-1.08, -0.095, 0, 6.069, 0.188, 2.47, steel)
  body.box(-1.08, 2.298, 0, 6.021, 0.137, 2.458, white, 0.055)
  body.box(-1.074, 2.385, 0, 5.59, 0.052, 2.133, 0xc3cbcb)
  body.box(-4.037, 1.114, 0, 0.119, 2.25, 2.426, white)
  body.box(-4.108, 1.381, 0, 0.232, 1.172, 1.764, 0xdce5e5, 0.066)
  body.end(-1, -4.23, 1.411, 1.515, 0.805, 'grille')
  for (const s of sides) {
    body.box(-1.08, 1.117, s * 1.183, 5.993, 2.258, 0.092, white)
    body.box(-1.08, 0.293, s * 1.229, 5.995, 0.483, 0.022, blue)
    body.box(-1.08, 0.584, s * 1.229, 5.99, 0.078, 0.025, yellow)
    body.side(s, -1.054, 1.386, 1.235, 4.483, 0.791, 'bay')
    body.side(s, 1.311, 0.319, 1.249, 0.794, 0.15, 'caution')
    for (const x of [-3.704, 1.485]) body.box(x, 1.416, s * 1.229, 0.024, 1.536, 0.022, silver)
    body.side(s, -1.077, -0.087, 1.241, 5.638, 0.102, 'reflector')
    for (const x of [-4.032, 1.879]) body.box(x, 1.09, s * 1.212, 0.087, 2.361, 0.072, silver, 0, 'steel')
    body.box(1.885, 1.118, s * 0.96, 0.112, 2.285, 0.491, white)
    body.box(1.848, 1.089, s * 0.699, 0.141, 2.226, 0.079, trim)
    for (const x of [-3.805, -1.06, 1.662]) {
      body.box(x, 2.302, s * 1.221, 0.139, 0.051, 0.033, signal, 0, 'amber')
    }
  }
  // Stainless galley carts inside the high-loader.
  for (const z of [-0.332, 0.332]) {
    body.box(1.161, 0.613, z, 1.105, 1.153, 0.532, silver, 0.044, 'steel')
    body.box(1.706, 0.642, z, 0.043, 0.967, 0.442, steel, 0, 'steel')
    body.box(1.732, 1.014, z, 0.035, 0.064, 0.342, trim)
    body.box(1.742, 0.938, z, 0.024, 0.048, 0.328, teal)
  }
  const shutter = v.moving((o, f) => {
    o.position.y = floor(f) + 2.246
    o.scale.y = 1 - 0.93 * ramp(f, 0.64, 1)
  })
  shutter.box(1.901, -1.117, 0, 0.072, 2.242, 1.361, silver)
  for (let i = 1; i < 16; i++) shutter.box(1.939, -i * 0.139, 0, 0.015, 0.009, 1.342, steel)
  const bridge = v.moving((o, f) => {
    const reach = ramp(f, 0.77, 1)
    o.visible = reach > 0.001
    o.position.set(1.927, floor(f), 0)
    o.scale.x = Math.max(0.001, reach)
  })
  bridge.box(1.346, -0.074, 0, 2.695, 0.143, 1.845, silver, 0, 'steel')
  bridge.decal([1.349, 0.003, 0], [2.688, 0, 0], [0, 0, -1.82], 'floor')
  bridge.box(2.681, -0.061, 0, 0.081, 0.149, 1.827, rubber, 0, 'rubber')
  for (const s of sides) {
    bridge.side(s, 1.349, -0.069, 0.928, 2.647, 0.118, 'warning')
    for (const x of [0.055, 1.331, 2.542]) bridge.tube([x, -0.016, s * 0.881], [x, 1.08, s * 0.881], 0.029, yellow, 'paint')
    for (const y of [0.566, 1.08]) bridge.tube([0.055, y, s * 0.881], [2.542, y, s * 0.881], 0.033, yellow, 'paint')
  }
}

function tanker(v: VehiclePlan) {
  truck(v, 4.8, true)
  const p = v.frame
  v.beacon(3.65, 2.889)
  // Cylindrical tank, saddle straps, top walkway and rear equipment locker.
  p.tube([-3.016, 2.133, 0], [2.227, 2.133, 0], 1.043, 0xe2e8e9, 'paint', 24)
  for (const x of [-3.014, -1.917, 0.801, 2.193]) {
    p.tube([x - 0.037, 2.133, 0], [x + 0.037, 2.133, 0], 1.063, silver, 'steel', 24)
  }
  p.box(-0.396, 3.174, 0, 5.54, 0.079, 0.906, steel, 0, 'steel')
  for (const x of [-1.993, 0.123, 1.236]) {
    p.tube([x, 3.167, 0], [x, 3.267, 0], 0.338, trim, 'steel', 16)
    p.tube([x, 3.266, 0], [x, 3.303, 0], 0.31, silver, 'steel', 16)
  }
  p.box(-3.877, 1.508, 0, 1.464, 0.92, 1.997, trim)
  p.box(-3.865, 1.991, 0, 1.531, 0.157, 2.419, white)
  p.box(-4.587, 1.508, 0, 0.15, 0.942, 2.431, white)
  p.end(-1, -4.666, 1.59, 2.037, 0.424, 'jet')
  p.end(-1, -4.666, 1.17, 2.084, 0.142, 'reflector')
  for (const s of sides) {
    p.box(-0.411, 2.135, s * 1.027, 5.245, 0.498, 0.101, red)
    p.side(s, -0.418, 2.128, 1.083, 3.963, 0.47, 'jet')
    p.tube([-3.109, 3.62, s * 0.41], [2.272, 3.62, s * 0.41], 0.021, silver)
    for (const x of [-3.107, -1.365, 0.386, 2.269]) {
      p.tube([x, 3.167, s * 0.41], [x, 3.624, s * 0.41], 0.018, steel)
    }
    p.tube([-3.092, 2.022, s * 0.332], [-3.092, 3.606, s * 0.332], 0.026, silver)
    p.tube([-2.935, 1.237, s * 1.067], [2.187, 1.237, s * 1.067], 0.062, steel)
    p.box(-3.097, 1.493, s * 1.116, 0.162, 0.834, 0.162, white)
    p.side(s, -3.86, 1.997, 1.216, 1.241, 0.113, 'switches')
    p.tube([-3.715, 1.469, s * 1.003], [-3.715, 1.469, s * 1.182], 0.37, rubber, 'rubber', 16)
    p.tube([-3.715, 1.469, s * 1.18], [-3.715, 1.469, s * 1.196], 0.265, teal, 'paint', 16)
    p.tube([-3.715, 1.469, s * 1.195], [-3.715, 1.469, s * 1.243], 0.124, silver)
    p.tube([-3.715, 1.469, s * 1.222], [-3.704, 1.266, s * 1.206], 0.055, trim)
    p.tube([-4.295, 1.138, s * 1.094], [-4.295, 1.712, s * 1.094], 0.092, red, 'paint')
    p.box(-4.297, 1.742, s * 1.097, 0.139, 0.072, 0.131, trim)
  }
  for (let i = 0; i < 5; i++) p.tube([-3.09, 2.202 + i * 0.276, -0.332], [-3.09, 2.202 + i * 0.276, 0.332], 0.018, steel)
}

/** Low-floor apron bus. The twin doors slide away from the centre at each of three stops. */
function apronBus(v: VehiclePlan) {
  const p = v.frame
  v.contacts.push([0, 0, 17.876, 5.242])
  v.axle(3.51, 1.238, 0.459, 0.336)
  v.axle(-3.808, 1.238, 0.459, 0.346)
  p.box(0, 0.452, 0, 12.818, 0.407, 2.154, trim, 0.132)
  p.box(0, 1.11, 0, 12.817, 0.426, 2.837, white, 0.135)
  p.box(0, 1.952, 0, 12.815, 1.496, 2.794, 0x172633, 0.124)
  p.box(0, 2.801, 0, 12.827, 0.317, 2.856, white, 0.124)
  p.box(0.184, 2.986, 0, 4.89, 0.305, 1.877, 0xd3dbd9, 0.139)
  v.beacon(5.691, 2.954)
  for (const x of [-1.229, 0.243, 1.579]) {
    p.tube([x, 3.094, 0], [x, 3.168, 0], 0.529, steel, 'steel', 16)
    p.tube([x, 3.162, 0], [x, 3.185, 0], 0.479, trim, 'rubber', 16)
    for (let j = -3; j <= 3; j++) {
      const r = Math.sqrt(0.47 ** 2 - (0.121 * j) ** 2)
      p.box(x + j * 0.121, 3.191, 0, 0.029, 0.032, 2 * r, silver)
    }
  }
  for (const [x, l] of [[-5.42, 1.905], [-0.15, 6.01], [5.226, 2.33]]) {
    p.box(x, 0.649, 0, l, 0.639, 2.796, teal, 0.057)
  }
  const openings = [-5.401, -0.258, 5.231]
  for (const s of sides) {
    for (let i = 0; i < 9; i++) {
      const x = -5.525 + 1.379 * i
      p.side(s, x, 1.933, 1.406, 1.322, 1.247, 'glass')
    }
    p.side(s, 0, 1.163, 1.426, 12.27, 0.093, 'reflector')
    for (const x of openings) {
      p.box(x, 1.509, s * 1.431, 1.519, 2.254, 0.065, trim)
      for (const dir of sides) {
        p.tube([x + dir * 0.473, 0.411, s * 1.471], [x + dir * 0.473, 2.59, s * 1.471], 0.028, yellow)
      }
      p.box(x, 0.421, s * 1.474, 1.533, 0.092, 0.106, yellow)
    }
    p.side(s, -1.961, 0.719, 1.406, 1.808, 0.321, 'bay')
    p.side(s, 1.671, 0.721, 1.406, 1.859, 0.298, 'shuttle')
    p.tube([6.042, 2.753, s * 1.301], [6.405, 2.654, s * 1.595], 0.037, trim)
    p.box(6.383, 2.419, s * 1.613, 0.121, 0.529, 0.215, trim, 0.05)
    bumper(p, s, s * 6.421, 0.629, 2.719)
    p.end(s, s * 6.415, 1.899, 2.561, 1.103, 'glass')
    p.end(s, s * 6.419, 2.495, 1.732, 0.275, 'bus')
    p.end(s, s * 6.416, 1.061, 2.018, 0.299, s > 0 ? 'bay' : 'grille')
  }
  for (const dir of sides) {
    const leaf = v.moving((o, f) => { o.position.x = dir * f * 0.716 })
    for (const x of openings) {
      for (const s of sides) {
        const at = x + dir * 0.377
        leaf.box(at, 1.543, s * 1.511, 0.746, 2.168, 0.04, trim)
        leaf.side(s, at, 1.953, 1.537, 0.644, 1.213, 'glass')
        leaf.side(s, at, 0.888, 1.537, 0.644, 0.734, 'glass')
        leaf.box(at, 1.302, s * 1.542, 0.725, 0.059, 0.013, yellow)
      }
    }
  }
}

/** A high-roof service van and a smaller operations vehicle with a checkerboard stripe. */
function supportVan(v: VehiclePlan, clean: boolean) {
  const p = v.frame
  const half = clean ? 3.1 : 2.55
  const w = clean ? 2.173 : 1.958
  const roof = clean ? 2.566 : 2.174
  const tint = clean ? teal : yellow
  v.contacts.push([0, 0, half * 2.703, 3.665])
  v.axle(half - 1.1, w / 2 - 0.148, 0.372, 0.256)
  v.axle(1.167 - half, w / 2 - 0.148, 0.369, 0.261)
  p.box(0, 0.686, 0, half * 2 - 0.35, 0.632, w - 0.597, trim, 0.118)
  p.box(0.021, 0.599, 0, half * 2 - 3.39, 0.56, w - 0.063, tint, 0.05)
  p.box(0, 0.931, 0, half * 2 - 0.209, 0.427, w, white, 0.126)
  p.box(-1.033, 0.858 + roof / 2 - 0.407, 0, 2 * half - 2.274, roof - 0.902, w - 0.015, white, 0.101)
  p.box(-1.083, roof + 0.027, 0, 2 * half - 2.533, 0.077, w - 0.276, 0xd8dfe2, 0.029)
  const cabX = half - 1.319
  cab(p, cabX, 0.803, 0, 1.653, roof - 0.961, w - 0.031, white)
  p.box(half - 0.467, 1.075, 0, 0.713, 0.423, w - 0.101, white, 0.094)
  p.end(1, half - 0.097, 0.944, w * 0.625, 0.241, 'grille')
  v.beacon(cabX, roof - 0.109, 0.477)
  if (!clean) {
    p.box(cabX, roof - 0.062, 0, 0.242, 0.091, 1.364, trim)
    v.beacon(cabX, roof - 0.112, -0.477)
    p.tube([cabX - 0.717, roof - 0.073, -0.612], [cabX - 0.949, roof + 0.407, -0.612], 0.014, trim)
  }
  for (const s of sides) {
    bumper(p, s, s * (half - 0.084), 0.622, w - 0.092, !clean)
    p.box(-1.033, 1.11, s * (w / 2 - 0.004), 2 * half - 2.32, 0.392, 0.033, tint)
    if (clean) {
      p.side(s, -1.021, 1.87, w / 2 + 0.001, 3.138, 0.536, 'bay')
      p.side(s, -1.374, 1.106, w / 2 + 0.017, 1.491, 0.236, 'cabin')
      p.box(-0.229, 1.386, s * (w / 2 - 0.009), 0.2, 0.041, 0.039, trim)
    } else {
      p.side(s, -1.054, 1.704, w / 2 + 0.002, 2.408, 0.584, 'glass')
      p.box(-1.062, 1.692, s * w / 2, 0.095, 0.632, 0.035, trim)
      p.side(s, -1.042, 1.107, w / 2 + 0.017, 2.724, 0.292, 'checker')
      p.side(s, cabX, 1.024, w / 2 + 0.012, 1.106, 0.183, 'ops')
    }
    p.box(-half + 0.117, 1.176, s * (w / 2 - 0.147), 0.073, 0.532, 0.126, red, 0, 'brake')
  }
  p.end(-1, -half + 0.1, 1.763, w * 0.746, 0.457, 'glass')
  p.end(-1, -half + 0.103, 1.187, w * 0.732, 0.183, clean ? 'cabin' : 'checker')
  p.box(-half + 0.089, roof * 0.679, 0, 0.038, roof * 0.512, 0.021, trim)
}

const builders: Record<VehicleKind, (plan: VehiclePlan) => void> = {
  tug: pushback,
  bags: baggageTrain,
  loader: beltLoader,
  catering: cateringLift,
  fuel: tanker,
  bus: apronBus,
  clean: v => supportVan(v, true),
  van: v => supportVan(v, false),
}
const fleet = new Map<VehicleKind, ReturnType<VehiclePlan['bake']>>()
const straight = [0, 0, 0] as const
const centres = straight.map((_, i) => dollyPose(straight, i).x)

// Most trains in the yard never turn. Only a moving train that actually bends
// needs a skeleton. Its rest geometry and materials stay shared with parked ones.
function articulate(root: THREE.Group, body: THREE.Mesh, shadow: THREE.Mesh, tyres: THREE.InstancedMesh) {
  const bones = Array.from({ length: DOLLY.count + 1 }, () => new THREE.Bone())
  const skeleton = new THREE.Skeleton(bones)
  root.add(...bones)
  // A sphere about the tractor encloses the rear corner even on a tight bend.
  const bounds = new THREE.Sphere(new THREE.Vector3(), 12.4)
  for (const original of [body, shadow]) {
    const mesh = new THREE.SkinnedMesh(original.geometry, original.material)
    mesh.name = original.name
    mesh.castShadow = original.castShadow
    mesh.receiveShadow = original.receiveShadow
    mesh.boundingSphere = bounds.clone()
    mesh.bind(skeleton, new THREE.Matrix4())
    root.remove(original)
    root.add(mesh)
  }
  tyres.boundingSphere = bounds
  return bones
}

/**
 * Metres. The tractor nose points down +X, +Z is the driver's right and tyres meet Y=0.
 * All copies share their geometry, finish and markings. Only wheel matrices and moving
 * assemblies belong to the individual vehicle. Scene teardown owns GPU disposal.
 */
export function createVehicle(kind: VehicleKind) {
  if (!fleet.has(kind)) {
    const plan = new VehiclePlan()
    builders[kind](plan)
    fleet.set(kind, plan.bake())
  }
  const spec = fleet.get(kind)!
  const root = new THREE.Group()
  root.name = 'apron-' + kind
  const paint = vehiclePaint()
  const body = new THREE.Mesh(spec.body, paint)
  body.castShadow = body.receiveShadow = true
  const shadow = new THREE.Mesh(spec.shadow, shadowPaint())
  shadow.name = 'contact'
  const tyres = new THREE.InstancedMesh(tyreGeometry(), paint, spec.axles.length * 2)
  tyres.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
  tyres.receiveShadow = true
  root.add(body, tyres, shadow)
  const moving = spec.groups.map(({ geometry, pose }) => {
    const mesh = new THREE.Mesh(geometry, paint)
    mesh.castShadow = mesh.receiveShadow = true
    root.add(mesh)
    return { mesh, pose }
  })
  let distance = NaN
  const wheel = new THREE.Object3D()
  let bones: THREE.Bone[] | undefined
  function update({ time, work, travel, night, beltTravel, towAngles = straight }: VehicleState) {
    paint.emissiveIntensity = 0.27 + 1.45 * clamp(night)
    for (const { mesh, pose } of moving) pose(mesh, clamp(work), time, beltTravel)
    const turn = kind === 'bags' && straight.some((_, i) => {
      const yaw = Number.isFinite(towAngles[i]) ? towAngles[i] : 0
      return yaw !== (bones?.[i + 1].rotation.y ?? 0)
    })
    if (!turn && travel === distance) return
    if (turn) {
      bones ??= articulate(root, body, shadow, tyres)
      for (let i = 0; i < DOLLY.count; i++) {
        const bone = bones[i + 1]
        const { x, z, yaw } = dollyPose(towAngles, i)
        // Subtract the rotated rest centre: geometry was baked in tractor space.
        bone.position.set(x - centres[i] * Math.cos(yaw), 0, z + centres[i] * Math.sin(yaw))
        bone.rotation.y = yaw
        bone.updateMatrix()
      }
    }
    distance = travel
    let i = 0
    for (const { x, track, radius, width, section } of spec.axles) {
      for (const side of sides) {
        wheel.position.set(x, radius, side * track)
        wheel.rotation.set(0, side < 0 ? Math.PI : 0, -travel / radius, 'ZYX')
        wheel.scale.set(radius, radius, width)
        wheel.updateMatrix()
        if (bones && section) wheel.matrix.premultiply(bones[section].matrix)
        tyres.setMatrixAt(i++, wheel.matrix)
      }
    }
    tyres.instanceMatrix.needsUpdate = true
  }
  update({ time: 0, work: 0, travel: 0, night: 0 })
  return { root, update }
}
