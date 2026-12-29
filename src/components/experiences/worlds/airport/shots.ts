import * as T from 'three'
import { pi, vec, type XYZ } from './craft'
import { LOBBY } from './bridge'
import { COUNTER } from './counter'
import { clamp, fade, flight, lerp, smooth, type Shot } from './model'

export type Frame = {
  center: T.Vector3
  boom: T.Vector3
  fov: number
  /** Desired position of the story subject in the visible frame. */
  x: number
  y: number
}
type Plane = ReturnType<typeof flight>
function viewpoint(shot: Shot, u: number, pose: Plane, bag: T.Vector3, cut: number, aspect: number, immersive: boolean): Frame {
  const portrait = aspect < .93, wide = aspect > 1.87
  const narrow = clamp((1.44 - aspect) / .88)
  const hero = vec(pose.x, pose.y, pose.z)
  const h = smooth(u)
  // On narrow screens prefer extra camera distance, except in front of
  // the terminal. Keep the eye on the apron there and widen the lens instead.
  const frame = (center: T.Vector3, offset: XYZ, fov = 35, x = .598, y = .48, fit = 1, dolly = 1): Frame => {
    const boom = vec(...offset)
    const v = (1 + (Math.max(1, 1.39 / aspect) - 1) * fit)
    const extension = lerp(1, Math.min(2.15, v), dolly)
    boom.multiplyScalar(extension)
    const field = 360 / pi * Math.atan(Math.tan(fov * pi / 360) * v / extension)
    return {
      center, boom, fov: field,
      x: immersive ? .5 : lerp(x, .5, narrow),
      y: immersive ? .5 : portrait ? .53 : wide ? y + .013 : y,
    }
  }
  const onPlane = (at: XYZ, boom: XYZ, fov = 35, x = .59, y = .483, fit = 1, dolly = 1): Frame => {
    const quaternion = new T.Quaternion().setFromAxisAngle(vec(0, 1, 0), pose.yaw)
    const focus = hero.clone().add(vec(...at).applyQuaternion(quaternion))
    return frame(focus, vec(...boom).applyQuaternion(quaternion).toArray(), fov, x, y, fit, dolly)
  }
  if (cut && (shot === 'push' || shot === 'climb')) return onPlane([1.75, 3.54, 0], [8.3, 23.2, 24.6], 44, .594, .48, .85)
  switch (shot) {
    case 'counter': {
      // The case in front of the window, and right behind it the jet it is going to.
      return frame(vec(COUNTER.x, LOBBY + .6, COUNTER.z), [5.7 - .5 * h, 1.24 - .1 * h, .34], 41, .605, .7, .3, 0)
    }
    case 'sort': {
      if (cut > .5) return frame(bag.clone(), [4.5, 13.4, 4.5], 43, .572, .51, .32)
      const over = fade(u, .44, .71)
      // Run through the scanner aperture behind the tag. The lens has to
      // clear both uprights and the low, suspended A12 sign after the bend.
      const reader = fade(u, .15, .296) * (1 - fade(u, .415, .524))
      const sign = fade(u, .643, .725) * (1 - fade(u, .799, .895))
      return frame(bag.clone(), [1.51 - 1.35 * reader + .37 * over,
        .92 - .26 * reader + .68 * over - .59 * sign, -1.7 - .12 * reader + .78 * over],
        43 + 6 * over, .58, .51, .22, 0)
    }
    case 'delay': case 'fuel': {
      // Low enough to keep the sky in view. When the on-time outline sets off,
      // step back and pan with it, so the gap between the two jets is seen.
      const fuel = shot === 'fuel', gone = -(pose.lead * .6 + pose.x * .4), back = 1 + gone * .011
      if (portrait) {
        // End-on from the tail. The whole stand fits in a narrow picture.
        return frame(vec(3 - gone * .62, 2.6, fuel ? 6 : 3), [-26 * back, (fuel ? lerp(6, 13.7, narrow) : 10.8) * back, 23.6 * back],
          41, .5, fuel ? .47 : .5, .95)
      }
      return frame(vec((fuel ? 1.5 : 5.4) - gone * .55, 2.8, fuel ? 7 : 2),
        fuel ? [-14 * back, 17.4 * back, 46 * back] : [-13.2 * back, 12.6 * back, 45 * back], 41,
        .585, fuel ? .52 : .55, .84)
    }
    case 'load': {
      // Look over the near safety rail, then align with the open hold.
      const lower = fade(u, .63, .96)
      return frame(bag.clone(), [1.83 - lower * 1.02 + cut * .56, 2.54 - 1.78 * lower, 2.19 + 1.32 * lower],
        41, .587, .53, .38)
    }
    case 'push': {
      const away = fade(u, .16, .81)
      // Hold close to the tug until the aircraft has backed clear of the
      // apron light mast. Then lift and widen out over the taxiway.
      return onPlane([lerp(15.25, 6, away), 2.74, 0],
        [lerp(11.4, 15, away), 4.33 + 11 * away, lerp(18.8, 42, away)],
        41, .594, .49, .57, fade(u, .16, .48))
    }
    case 'climb': {
      // From the terminal side, looking out over the bay into the last light.
      const up = fade(u, .47, .92), swing = fade(u, .05, .97)
      return onPlane([1.3, 3.4 + 1.2 * up, 0], [-20 + 30 * swing, 1.6 + 3.4 * up, -(51 + 9 * h)], 37, .575, .52, .97)
    }
  }
}

/** The orbit between two inspections follows the outside of the volume.
 * A linear chord from the hall into a section could cross the floor or roof. */
export function framing(shot: Shot, u: number, pose: Plane, bag: T.Vector3, cut: number, aspect: number, immersive: boolean): Frame {
  const at = (v: number) => viewpoint(shot, u, pose, bag, v, aspect, immersive)
  if (cut <= 0 || cut >= 1) return at(cut)
  const a = at(0), b = at(1)
  const t = smooth(cut)
  const radius = Math.exp(lerp(Math.log(a.boom.length()), Math.log(b.boom.length()), t))
  const rotation = new T.Quaternion().setFromUnitVectors(a.boom.normalize(), b.boom.normalize())
  const q = new T.Quaternion().slerp(rotation, t)
  return {
    center: a.center.lerp(b.center, t), boom: a.boom.applyQuaternion(q).multiplyScalar(radius),
    x: lerp(a.x, b.x, t), y: lerp(a.y, b.y, t), fov: lerp(a.fov, b.fov, t),
  }
}

export type NoteSpace = { right: number; bottom: number; amount: number }

/** Show the subject beside the source note, or above it on a phone. Change
 * only the sensor framing: moving the camera backwards would hit the walls
 * inside the terminal and change the perspective of the baggage machinery. */
export function frameNote(f: Frame, space: NoteSpace, width: number, height: number, shot: Shot) {
  const t = smooth(space.amount)
  const side = space.right < width
  const headroom = Math.min(68, height * .12)
  // With a low camera the swept near wing projects well past the fuselage.
  const fill = shot === 'climb' ? .69 : .89
  const span = side ? space.right * fill / height : (space.bottom - headroom) / (.73 * width)
  const scale = lerp(1, clamp(span, .43, 1), t)
  f.x = lerp(f.x, side ? space.right / (2 * width) : .5, t)
  f.y = lerp(f.y, side ? .48 : (space.bottom + headroom) / (2 * height), t)
  f.fov = Math.atan(Math.tan(f.fov * pi / 360) / scale) * 360 / pi
}

export type Orbit = { turn: number; lift: number; zoom: number }
export const DEFAULT_ORBIT: Orbit = { turn: 0, lift: 0, zoom: 1 }
export function setLens(camera: T.PerspectiveCamera, frame: Frame, orbit: Orbit, width: number, height: number, shot: Shot, cut: number) {
  const sphere = new T.Spherical().setFromVector3(frame.boom)
  sphere.radius = Math.max(.72, sphere.radius * orbit.zoom)
  sphere.theta += orbit.turn
  sphere.phi = clamp(sphere.phi + orbit.lift, .037, Math.PI - .04)
  const position = vec().setFromSpherical(sphere).add(frame.center)
  position.y = Math.max(.28, position.y)
  if (shot === 'counter') position.y = clamp(position.y, LOBBY + .3, 12.6)
  if (shot === 'sort' && cut <= .06) position.y = Math.min(position.y, 3.55)
  // When orbiting on the ramp, stop short of the glazed hall and roof.
  // Release the dolly progressively once the sightline clears the roof.
  // The walking and sorting views deliberately look through the building.
  if (frame.center.x < 25 && position.x > 26.75 && shot !== 'counter' && shot !== 'sort') {
    const limit = (26.75 - frame.center.x) / (position.x - frame.center.x)
    const z = lerp(frame.center.z, position.z, limit)
    const heightAtEdge = lerp(frame.center.y, position.y, limit)
    const clear = Math.max(fade(heightAtEdge, 23, 33), fade(Math.abs(z), 353, 365))
    position.lerp(frame.center, (1 - limit) * (1 - clear))
    sphere.radius = position.distanceTo(frame.center)
  }
  camera.position.copy(position)
  camera.up.set(0, 1, 0)
  camera.lookAt(frame.center)
  camera.near = Math.min(2.2, sphere.radius / 41)
  camera.fov = frame.fov
  const dx = width * (.5 - frame.x), dy = height * (.5 - frame.y)
  camera.setViewOffset(width, height, dx, dy, width, height)
  camera.updateMatrixWorld()
  return sphere.radius
}
