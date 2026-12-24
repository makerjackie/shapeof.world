/** Carries the camera: each place says what to look at and from how far, and the visitor may turn the picture around that. */
import { MathUtils, Vector3, type PerspectiveCamera } from 'three'
import { clamp, mix } from './math'

export type Shot = {
  at: Vector3; distance: number; yaw: number; pitch: number
  /** Where the subject should stand, in parts of the picture. */
  x: number; y: number
  /** How quickly the camera follows. */
  pace?: number
  /** How wide the lens is open; more means a shallower picture. */
  open?: number
  /** Which distance is sharp, if not the subject. */
  focus?: number
  /** How far a hand may turn it: sideways, down and up. */
  turn?: readonly [number, number, number]
}
export function createRig() {
  const now = { at: new Vector3(), distance: 90, yaw: 0, pitch: 0, x: 0.5, y: 0.5, open: 0.012, focus: 90 }, hand = { yaw: 0, pitch: 0, near: 0, aimYaw: 0, aimPitch: 0, aimNear: 0 }
  let fresh = true
  return {
    now, hand,
    cut() { fresh = true; Object.assign(hand, { yaw: 0, pitch: 0, near: 0, aimYaw: 0, aimPitch: 0, aimNear: 0 }) },
    still() { hand.aimYaw = hand.aimPitch = hand.aimNear = 0 },
    turn(dx: number, dy: number) { hand.aimYaw -= dx; hand.aimPitch = clamp(hand.aimPitch + dy, -0.9, 0.9) },
    zoom(by: number) { hand.aimNear = clamp(hand.aimNear + by, -0.6, 0.9) },
    update(delta: number, shot: Shot, camera: PerspectiveCamera, width: number, height: number) {
      const pace = shot.pace ?? 2.2, k = fresh ? 1 : 1 - Math.exp(-delta * pace); fresh = false
      now.at.lerp(shot.at, k); now.distance = Math.exp(mix(Math.log(now.distance), Math.log(shot.distance), k)); now.yaw = mix(now.yaw, shot.yaw, k); now.pitch = mix(now.pitch, shot.pitch, k); now.x = mix(now.x, shot.x, k); now.y = mix(now.y, shot.y, k)
      if (shot.turn) { hand.aimYaw = clamp(hand.aimYaw, -shot.turn[0], shot.turn[0]); hand.aimPitch = clamp(hand.aimPitch, -shot.turn[1], shot.turn[2]) }
      now.open = mix(now.open, shot.open ?? 0.012, k); now.focus = mix(now.focus, shot.focus ?? shot.distance, k)
      hand.yaw = MathUtils.damp(hand.yaw, hand.aimYaw, 7, delta); hand.pitch = MathUtils.damp(hand.pitch, hand.aimPitch, 7, delta); hand.near = MathUtils.damp(hand.near, hand.aimNear, 6, delta)
      const far = now.distance * Math.exp(-hand.near), yaw = now.yaw + hand.yaw, pitch = clamp(now.pitch + hand.pitch, -1.35, 1.35)
      camera.position.set(now.at.x + Math.sin(yaw) * Math.cos(pitch) * far, now.at.y + Math.sin(pitch) * far, now.at.z + Math.cos(yaw) * Math.cos(pitch) * far)
      camera.lookAt(now.at)
      camera.setViewOffset(width, height, (0.5 - now.x) * width, (0.5 - now.y) * height, width, height)
      camera.updateMatrixWorld()
      return now.focus * Math.exp(-hand.near)
    },
  }
}
export type Rig = ReturnType<typeof createRig>
