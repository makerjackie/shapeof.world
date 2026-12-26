import * as T from 'three'
import { LINE } from './model'

const TAIL = .42, TURNS = 11.5 + TAIL / (2 * Math.PI), INNER = .52, OUTER = 2.95, HALF = .017, LOW = 3.24, HIGH = 3.38, STEPS = 1100
/** The outer end is pinned to the stud on the balance cock. */
export const INDEX = (LINE + 118) * Math.PI / 180
const STUD = INDEX + TAIL

/** Two curb pins straddle the outer coil. The arm lifts in the close-up,
 * the lower ends of the pins still have to reach the live spring. */
export function indexPins(arm: T.Object3D, steel: T.Material, hairspring: T.Object3D, collet: T.Material) {
  const pin = new T.CylinderGeometry(.042, .042, 1, 14).rotateX(Math.PI / 2)
  const pins = [2.84, 3.035].map(r => {
    const mesh = new T.Mesh(pin, steel)
    mesh.position.set(r * Math.cos(INDEX), r * Math.sin(INDEX), 0)
    arm.add(mesh)
    return mesh
  })
  const stud = new T.Mesh(new T.CylinderGeometry(.11, .085, .48, 20).rotateX(Math.PI / 2), collet)
  stud.position.set(OUTER * Math.cos(STUD), OUTER * Math.sin(STUD), 3.43)
  hairspring.add(stud)
  return {
    lift: (z: number) => {
      for (const p of pins) { p.scale.z = 1.34 + z; p.position.z = 4.54 - p.scale.z * .5 }
    },
    dispose: () => { pin.dispose(); stud.geometry.dispose() },
  }
}

/** A flat spiral with real edges. The inner end follows the balance staff, the outer end stays put. */
export class Hairspring {
  readonly mesh: T.Mesh
  private readonly position: T.BufferAttribute
  private readonly normal: T.BufferAttribute
  constructor(material: T.Material) {
    const geometry = new T.BufferGeometry(), index: number[] = []
    // Four faces, two vertices each, so the edges stay crisp.
    this.position = new T.BufferAttribute(new Float32Array((STEPS + 1) * 8 * 3), 3).setUsage(T.DynamicDrawUsage)
    this.normal = new T.BufferAttribute(new Float32Array((STEPS + 1) * 8 * 3), 3).setUsage(T.DynamicDrawUsage)
    for (let i = 0; i < STEPS; i++) for (let f = 0; f < 4; f++) {
      const a = i * 8 + f * 2, b = a + 8
      index.push(a, b, a + 1, a + 1, b, b + 1)
    }
    geometry.setAttribute('position', this.position); geometry.setAttribute('normal', this.normal); geometry.setIndex(index)
    this.mesh = new T.Mesh(geometry, material); this.mesh.frustumCulled = false; this.mesh.castShadow = true
    this.set(0)
  }
  set(angle: number) {
    const p = this.position.array as Float32Array, n = this.normal.array as Float32Array, end = STUD
    for (let i = 0; i <= STEPS; i++) {
      const t = i / STEPS
      // The twist spreads evenly along the length; the coils tighten or open to match.
      const a = end - TURNS * Math.PI * 2 * (1 - t) + angle * (1 - t)
      const breathe = angle / (TURNS * Math.PI * 2) * Math.sin(Math.PI * t) * .42
      const r = INNER + (OUTER - INNER) * Math.pow(t, .94) + breathe
      const c = Math.cos(a), s = Math.sin(a), at = i * 24
      const put = (k: number, radius: number, z: number, nr: number, nz: number) => {
        const o = at + k * 3
        p[o] = c * radius; p[o + 1] = s * radius; p[o + 2] = z; n[o] = c * nr; n[o + 1] = s * nr; n[o + 2] = nz
      }
      put(0, r + HALF, LOW, 1, 0); put(1, r + HALF, HIGH, 1, 0)
      put(2, r + HALF, HIGH, 0, 1); put(3, r - HALF, HIGH, 0, 1)
      put(4, r - HALF, HIGH, -1, 0); put(5, r - HALF, LOW, -1, 0)
      put(6, r - HALF, LOW, 0, -1); put(7, r + HALF, LOW, 0, -1)
    }
    this.position.needsUpdate = true; this.normal.needsUpdate = true
  }
  dispose() { this.mesh.geometry.dispose() }
}
