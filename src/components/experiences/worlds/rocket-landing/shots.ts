/**
 * Camera shots for the landing, after the C0 storyboard (section 8.3), adjusted where the
 * storyboard and the hardware disagree:
 * - "top" (desktop 1): beside a grid fin at the top of the interstage, looking down the body.
 *   22 mm equivalent (24 mm in the storyboard) so the fin, the stage and the sea fit. The sun glint cannot sit under the droneship from here (the sun is 7° up;
 *   its mirror point lies near the horizon, far outside a view 50-100° below horizontal), so the
 *   deck reads against dark water and the thruster wash instead.
 * - "legs" (desktop 2): from the bow corner of the deck, 105 mm, looking up at the engines. The
 *   storyboard's 55 m does not fit on a 91 x 52 m deck; the corner is 48 m from the target, and
 *   the legs are half open about 190 m up (not 125 m), so a longer lens than 85 mm.
 * - "deck" (desktop 3): a fixed camera on a mast behind the stern blast wall, 17 mm, so the whole
 *   47 m stage fits a 16:9 frame at touchdown from 44 m away (the wall top itself is only 34 m from
 *   the target).
 * - "phone": from a support boat 90 m off the starboard quarter, just above deck height; nothing on
 *   the deck is 70-90 m from the target, and only from there do the stage, the plume and the
 *   deck all fit the portrait frame with the horizon in the lower quarter.
 */

import * as T from 'three'

import { BODY_RADIUS, BOOSTER_LENGTH, STATIONS } from './rocket-geometry'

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
  /** Portrait screens: a different aim and roll (frame coordinates). */
  portrait?: { target: T.Vector3; up: T.Vector3 }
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
  // 17° round from the fin, 1.75 m off the skin, level with the top of the interstage: the fin
  // sits in the top-right corner.
  const a = fin - 17 * DEG
  const radial = new T.Vector3(Math.cos(a), 0, Math.sin(a))
  const tangent = new T.Vector3(-Math.sin(a), 0, Math.cos(a))
  const position = radial.clone().multiplyScalar(BODY_RADIUS + 1.75).setY(BOOSTER_LENGTH + 0.2)
  // Look down the body, tilted 20° outboard so the stage runs down the right of the frame.
  // (radial, up, tangent) is right-handed, so a positive turn about the tangent tips -Y outboard.
  const forward = new T.Vector3(0, -1, 0).applyAxisAngle(tangent, 20 * DEG)
  const target = position.clone().addScaledVector(forward, 40)
  // On a portrait screen, roll so the stage runs down from the top edge with the flame near the
  // middle (a landscape roll would push the stage off the narrow frame).
  const forwardPortrait = new T.Vector3(0, -1, 0).applyAxisAngle(tangent, 9 * DEG)
  return {
    frame: 'rocket',
    position,
    target,
    targetFrame: 'rocket',
    up: tangent,
    portrait: { target: position.clone().addScaledVector(forwardPortrait, 40), up: radial.clone().negate() },
    // 22 mm rather than the storyboard's 24 mm: the fin, the stage and the sea below all fit.
    hfov: focalToHfov(22),
    vfovPortrait: 80,
    shake: 0.0009,
  }
}

export const SHOTS: Record<ShotId, ShotSpec> = {
  top: topShot(),
  legs: {
    frame: 'ship',
    position: new T.Vector3(-20, 1.5, 43.5),
    target: new T.Vector3(0, 3, 0),
    targetFrame: 'rocket',
    // 105 mm: the stage is still 190 m up when the legs are half open in the simulation.
    hfov: focalToHfov(105),
    vfovPortrait: 34,
    shake: 0,
  },
  deck: {
    frame: 'ship',
    position: new T.Vector3(6, 9.6, -43.6),
    target: new T.Vector3(0, BOOSTER_LENGTH * 0.46, 0),
    targetFrame: 'ship',
    hfov: focalToHfov(17),
    vfovPortrait: 76,
    shake: 0,
  },
  phone: {
    frame: 'ship',
    // Below deck level, so the hull side and deck edge frame the gap under the flame.
    position: new T.Vector3(-66, -1.4, 61),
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
  const frame = (code: string): 'ship' | 'rocket' => (code === 's' ? 'ship' : 'rocket')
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
