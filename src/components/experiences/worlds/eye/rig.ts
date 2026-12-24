/** Carries the camera: each place says what to look at and from how far, and the visitor may turn the picture around that. */
import { Vector3, type PerspectiveCamera } from 'three'
import { clamp, damp, mix } from './math'

export type Shot = {
  at: Vector3; distance: number; yaw: number; pitch: number
  /** Where the subject should stand, in parts of the picture. */
  x: number; y: number
  /** Height of the view in degrees. */
  fov: number
  pace?: number
  /** How wide the lens is open; more means a shallower picture. */
  open?: number
  /** Which distance is sharp, if not the subject. */
  focus?: number
  /** How far a hand may turn it: sideways, down and up; and how much closer or further it may go. */
  turn?: readonly [number, number, number]; near?: readonly [number, number]
  /** Stand at `at` and look around, instead of circling it. */
  inside?: boolean
}
export function createRig() {
  const now = { at: new Vector3(), distance: 30, yaw: 0, pitch: 0, x: 0.5, y: 0.5, open: 0, focus: 30, fov: 32 }, hand = { yaw: 0, pitch: 0, near: 0, aimYaw: 0, aimPitch: 0, aimNear: 0 }, away = new Vector3(), to = new Vector3()
  let fresh = true, limits: Shot | null = null
  return {
    now, hand,
    /** Next shot at once, or carried on from where another left off. */
    cut(from?: Partial<typeof now>) { fresh = !from; Object.assign(now, from); Object.assign(hand, { yaw: 0, pitch: 0, near: 0, aimYaw: 0, aimPitch: 0, aimNear: 0 }) },
    still() { hand.aimYaw = hand.aimPitch = hand.aimNear = 0 },
    turn(dx: number, dy: number) { const s = limits?.inside ? -1 : 1; hand.aimYaw -= dx * s; hand.aimPitch += dy * s },
    zoom(by: number) { hand.aimNear += by },
    update(delta: number, shot: Shot, camera: PerspectiveCamera, width: number, height: number) {
      limits = shot; const k = fresh ? 1 : 1 - Math.exp(-delta * (shot.pace ?? 2.2)); fresh = false
      now.at.lerp(shot.at, k); now.distance = Math.exp(mix(Math.log(now.distance), Math.log(shot.distance), k))
      for (const key of ['yaw', 'pitch', 'x', 'y', 'fov'] as const) now[key] = mix(now[key], shot[key], k)
      now.open = mix(now.open, shot.open ?? 0, k); now.focus = mix(now.focus, shot.focus ?? shot.distance, k)
      const [side, down, up] = shot.turn ?? [0.5, 0.4, 0.4], [out, close] = shot.near ?? [-0.3, 0.6]
      hand.aimYaw = clamp(hand.aimYaw, -side, side); hand.aimPitch = clamp(hand.aimPitch, -down, up); hand.aimNear = clamp(hand.aimNear, out, close)
      hand.yaw = damp(hand.yaw, hand.aimYaw, 7, delta); hand.pitch = damp(hand.pitch, hand.aimPitch, 7, delta); hand.near = damp(hand.near, hand.aimNear, 6, delta)
      const yaw = now.yaw + hand.yaw, pitch = clamp(now.pitch + hand.pitch, -1.4, 1.4), far = now.distance * Math.exp(-hand.near)
      away.set(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch))
      if (shot.inside) { camera.position.copy(now.at); camera.lookAt(to.copy(now.at).sub(away)) } else { camera.position.copy(now.at).addScaledVector(away, far); camera.lookAt(now.at) }
      camera.fov = shot.inside ? clamp(now.fov * Math.exp(-hand.near), 18, 100) : now.fov
      camera.setViewOffset(width, height, (0.5 - now.x) * width, (0.5 - now.y) * height, width, height)
      camera.updateMatrixWorld()
      return shot.inside ? now.focus : now.focus + far - now.distance
    },
  }
}
