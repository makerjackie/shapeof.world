/** Carries the camera: each place says what to look at and how much of it to show, and the visitor may turn the picture around that. */
import { MathUtils, Vector3, type PerspectiveCamera } from 'three'
import { clamp, mix } from './math'

export type Shot = {
  at: Vector3
  /** Height of the picture at the subject. */
  tall: number
  yaw: number; pitch: number
  /** Where the subject should stand, in parts of the picture. */
  x: number; y: number
  fov?: number
  /** How quickly the camera follows; more is quicker. */
  pace?: number
  /** How far a hand may turn it: sideways, down and up. */
  turn?: readonly [number, number, number]
  near?: readonly [number, number]
}
export function createRig() {
  const now = { at: new Vector3(), tall: 1, yaw: 0, pitch: 0, x: 0.5, y: 0.5, fov: 36 }, hand = { yaw: 0, pitch: 0, near: 0, aimYaw: 0, aimPitch: 0, aimNear: 0 }
  let fresh = true, range: readonly [number, number] = [-0.6, 0.9]
  return {
    now, hand,
    /** How far the camera stands from the subject. */
    distance: 1,
    cut() { fresh = true; Object.assign(hand, { yaw: 0, pitch: 0, near: 0, aimYaw: 0, aimPitch: 0, aimNear: 0 }) },
    still() { hand.aimYaw = hand.aimPitch = hand.aimNear = 0 },
    turn(dx: number, dy: number) { hand.aimYaw -= dx; hand.aimPitch += dy },
    zoom(by: number) { hand.aimNear = clamp(hand.aimNear + by, range[0], range[1]) },
    update(delta: number, shot: Shot, camera: PerspectiveCamera, width: number, height: number, exact = false) {
      const k = fresh || exact ? 1 : 1 - Math.exp(-delta * (shot.pace ?? 2.4)); fresh = false
      now.at.lerp(shot.at, k); now.tall = Math.exp(mix(Math.log(now.tall), Math.log(shot.tall), k)); now.yaw = mix(now.yaw, shot.yaw, k); now.pitch = mix(now.pitch, shot.pitch, k); now.x = mix(now.x, shot.x, k); now.y = mix(now.y, shot.y, k); now.fov = mix(now.fov, shot.fov ?? 36, k)
      const [side, down, up] = shot.turn ?? [9, 0.5, 0.7]; hand.aimYaw = clamp(hand.aimYaw, -side, side); hand.aimPitch = clamp(hand.aimPitch, -down, up)
      range = shot.near ?? [-0.6, 0.9]; hand.aimNear = clamp(hand.aimNear, range[0], range[1])
      hand.yaw = MathUtils.damp(hand.yaw, hand.aimYaw, 7, delta); hand.pitch = MathUtils.damp(hand.pitch, hand.aimPitch, 7, delta); hand.near = MathUtils.damp(hand.near, hand.aimNear, 6, delta)
      const far = this.distance = now.tall / 2 / Math.tan(now.fov * Math.PI / 360) * Math.exp(-hand.near), yaw = now.yaw + hand.yaw, pitch = clamp(now.pitch + hand.pitch, -1.4, 1.4)
      camera.position.set(now.at.x + Math.sin(yaw) * Math.cos(pitch) * far, now.at.y + Math.sin(pitch) * far, now.at.z + Math.cos(yaw) * Math.cos(pitch) * far)
      camera.fov = now.fov; camera.lookAt(now.at)
      camera.setViewOffset(width, height, (0.5 - now.x) * width, (0.5 - now.y) * height, width, height)
      camera.updateMatrixWorld()
    },
  }
}
