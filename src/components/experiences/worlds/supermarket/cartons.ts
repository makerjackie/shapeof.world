import * as THREE from 'three'
import { DEEP, LANES, clamp, randomStream, smooth } from './model'
import { FLOOR, ROW, laneX } from './shelf'

const FRONT = 0.026
const HERE = LANES * DEEP
const FLYING = 26
type Leaving = { x: number; z: number; u: number; slow: boolean; spin: number }

/**
 * The cartons on the shelf. They are told only how many stand in each lane and
 * work out the rest: taken from the front, the next one rolls up, a new load
 * comes in from behind.
 */
export function createCartons(geometry: THREE.BufferGeometry, material: THREE.Material) {
  const mesh = new THREE.InstancedMesh(geometry, material, HERE + FLYING)
  mesh.castShadow = mesh.receiveShadow = true
  mesh.frustumCulled = false
  const lanes: number[][] = Array.from({ length: LANES }, () => Array.from({ length: DEEP }, (_, i) => -i * ROW))
  const leaving: Leaving[] = []
  const random = randomStream(31)
  const matrix = new THREE.Matrix4(), turn = new THREE.Euler(), place = new THREE.Vector3(), size = new THREE.Vector3(), q = new THREE.Quaternion()
  const yaw = Array.from({ length: LANES }, () => (random() - 0.5) * 0.05)
  let primed = false

  return {
    mesh,
    /** Returns what happened, for the sound, and whether anything still moves. */
    update(want: readonly number[], dt: number, slow: boolean, still: boolean) {
      let taken = 0, added = 0, moving = false
      for (let lane = 0; lane < LANES; lane++) {
        const row = lanes[lane]
        while (row.length > want[lane]) {
          const z = row.shift()!
          taken++
          if (primed && !still && leaving.length < FLYING) leaving.push({ x: laneX(lane), z, u: 0, slow, spin: (random() - 0.5) * 0.9 })
        }
        while (row.length < want[lane]) {
          added++
          // Fresh cartons roll in one after another from the cold room.
          row.push(primed && !still ? Math.min(-0.62, (row.at(-1) ?? 0) - ROW) - ((lane * 5) % LANES) * 0.035 : -row.length * ROW)
        }
        for (let i = 0; i < row.length; i++) {
          const goal = -i * ROW, gap = goal - row[i]
          if (still || Math.abs(gap) < 0.0006) row[i] = goal
          else {
            row[i] += Math.sign(gap) * Math.min(Math.abs(gap), Math.max(Math.abs(gap) * 9, 0.3) * dt)
            moving = true
          }
        }
      }
      primed = true
      let n = 0
      for (let lane = 0; lane < LANES; lane++)
        for (const z of lanes[lane]) {
          q.setFromEuler(turn.set(0, yaw[lane], 0))
          mesh.setMatrixAt(n++, matrix.compose(place.set(laneX(lane), FLOOR, FRONT + z), q, size.setScalar(1)))
        }
      for (let i = leaving.length - 1; i >= 0; i--) {
        const c = leaving[i]
        c.u += dt / (c.slow ? 0.95 : 0.34)
        if (c.u >= 1 || still) {
          leaving.splice(i, 1)
          continue
        }
        moving = true
        const out = smooth(c.u * 1.5), u = c.u
        if (c.slow) {
          // Lifted over the lip, then down into somebody's basket below the picture.
          const fall = clamp((u - 0.38) / 0.62)
          place.set(c.x + out * 0.05, FLOOR + out * 0.035 - fall * fall * 1.5, FRONT + c.z + out * 0.3)
          q.setFromEuler(turn.set(-0.16 * out + fall * 0.5, c.spin * out, 0.12 * c.spin * out))
          size.setScalar(1)
        } else {
          place.set(c.x, FLOOR + out * 0.03, FRONT + c.z + out * 0.2)
          q.setFromEuler(turn.set(-0.1 * out, 0, 0))
          size.setScalar(Math.max(0.001, 1 - smooth((u - 0.35) / 0.65)))
        }
        mesh.setMatrixAt(n++, matrix.compose(place, q, size))
      }
      mesh.count = n
      mesh.instanceMatrix.needsUpdate = true
      return { taken, added, moving }
    },
  }
}
