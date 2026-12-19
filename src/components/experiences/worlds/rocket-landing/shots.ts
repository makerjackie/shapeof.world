/**
 * Camera shots for the landing, after the C0 storyboard (section 8.3), adjusted where the
 * storyboard and the hardware disagree:
 * - "top" (desktop 1): beside a grid fin at the top of the interstage, looking down the body.
 *   24 mm equivalent. The sun glint cannot sit under the droneship from here (the sun is 7° up;
 *   its mirror point lies near the horizon, far outside a view 50-100° below horizontal), so the
 *   deck reads against dark water and the thruster wash instead.
 * - "legs" (desktop 2): from the bow corner of the deck, 85 mm, looking up at the engines. The
 *   storyboard's 55 m does not fit on a 91 x 52 m deck; the corner is 48 m from the target.
 * - "deck" (desktop 3): a fixed camera on a mast behind the stern blast wall, 18 mm, so the whole
 *   47 m stage fits at touchdown from 44 m away (the wall top itself is only 34 m from the target).
 * - "phone": from a support boat 90 m off the starboard quarter, just above deck height; nothing on
 *   the deck is 70-90 m from the target, and only from there do the stage, the plume and the
 *   deck all fit the portrait frame with the horizon in the lower quarter.
 */

import * as T from 'three'

import { BODY_RADIUS, BOOSTER_LENGTH, GRID_FIN, STATIONS } from './rocket-geometry'

export type ShotId = 'top' | 'legs' | 'deck' | 'phone'
export type CameraMode = ShotId | 'orbit'

export const SHOT_IDS: ReadonlyArray<ShotId> = ['top', 'legs', 'deck', 'phone']

export type ShotSpec = {
  /** Frame of the camera position. */
  frame: 'rocket' | 'ship'
  position: T.Vector3
  /** Look-at point and its frame. */
  target: T.Vector3
  targetFrame: 'rocket' | 'ship'
  /** Up vector in the camera frame; world up if absent. */
  up?: T.Vector3
  /** Horizontal field of view for landscape (36 mm width), degrees. */
  hfov: number
  /** Vertical field of view for portrait screens, degrees. */
  vfovPortrait: number
  /** Keep the horizon at this share of the frame height from the bottom (ship shots only). */
  horizonAt?: number
  /** Camera vibration amplitude, radians. */
  shake: number
}

const DEG = Math.PI / 180

/** Full-frame equivalent focal length to horizontal field of view (36 mm wide). */
export function focalToHfov(mm: number) {
  return (2 * Math.atan(18 / mm)) / DEG
}

function topShot(): ShotSpec {
  // The fin on the sun side, so its lattice throws a shadow on the body below the camera.
  const fin = STATIONS[2]
  const a = fin - 21 * DEG
  const radial = new T.Vector3(Math.cos(a), 0, Math.sin(a))
  const tangent = new T.Vector3(-Math.sin(a), 0, Math.cos(a))
  const position = radial.clone().multiplyScalar(BODY_RADIUS + 1.55).setY(GRID_FIN.hingeHeight + 0.85)
  // Look down the body, tilted 14° outboard so the stage runs down the right of the frame.
  // (radial, up, tangent) is right-handed, so a positive turn about the tangent tips -Y outboard.
  const forward = new T.Vector3(0, -1, 0).applyAxisAngle(tangent, 14 * DEG)
  const target = position.clone().addScaledVector(forward, 40)
  return {
    frame: 'rocket',
    position,
    target,
    targetFrame: 'rocket',
    up: tangent,
    hfov: focalToHfov(24),
    vfovPortrait: 78,
    shake: 0.0009,
  }
}

export const SHOTS: Record<ShotId, ShotSpec> = {
  top: topShot(),
  legs: {
    frame: 'ship',
    position: new T.Vector3(-20, 1.5, 43.5),
    target: new T.Vector3(0, 4, 0),
    targetFrame: 'rocket',
    hfov: focalToHfov(85),
    vfovPortrait: 34,
    shake: 0,
  },
  deck: {
    frame: 'ship',
    position: new T.Vector3(6, 9.6, -43.6),
    target: new T.Vector3(0, BOOSTER_LENGTH * 0.42, 0),
    targetFrame: 'ship',
    hfov: focalToHfov(18),
    vfovPortrait: 76,
    shake: 0,
  },
  phone: {
    frame: 'ship',
    position: new T.Vector3(-66, 0.8, 61),
    target: new T.Vector3(0, 30, 0),
    targetFrame: 'rocket',
    hfov: focalToHfov(24),
    vfovPortrait: 70,
    horizonAt: 0.23,
    shake: 0,
  },
}

/**
 * The shot for a mode. A development override, `?rlcam=r,px,py,pz,s,tx,ty,tz,hfov`, replaces the
 * position, target (frames r = rocket, s = ship) and lens, to try framings without a rebuild.
 */
export function shotSpec(mode: ShotId): ShotSpec {
  const base = SHOTS[mode]
  if (typeof window === 'undefined') return base
  const raw = new URLSearchParams(window.location.search).get('rlcam')
  if (!raw) return base
  const parts = raw.split(',')
  if (parts.length < 9) return base
  const num = parts.map(Number)
  const frame = (code: string) => (code === 's' ? 'ship' : 'rocket') as const
  return {
    ...base,
    frame: frame(parts[0]),
    position: new T.Vector3(num[1], num[2], num[3]),
    targetFrame: frame(parts[4]),
    target: new T.Vector3(num[5], num[6], num[7]),
    hfov: Number.isFinite(num[8]) ? num[8] : base.hfov,
    up: parts[0] === base.frame[0] ? base.up : undefined,
  }
}

/** Vertical field of view for a viewport, from the shot's lens. */
export function shotVfov(spec: ShotSpec, aspect: number) {
  if (aspect < 1) return spec.vfovPortrait
  const h = spec.hfov * DEG
  return (2 * Math.atan(Math.tan(h / 2) / aspect)) / DEG
}
