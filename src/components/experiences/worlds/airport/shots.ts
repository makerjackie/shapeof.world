import * as T from 'three'
import type { Station } from './stations'
import { pi, vec, type XYZ } from './craft'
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
function viewpoint(shot: Shot, u: number, pose: Plane, person: T.Vector3, bag: T.Vector3, cut: number, aspect: number, immersive: boolean): Frame {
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
  if (cut && ['approach', 'touchdown', 'taxi', 'push', 'queue', 'climb'].includes(shot)) {
    return onPlane([1.75, 3.54, 0], [8.3, 23.2, 24.6], 44, shot === 'approach' ? .669 : .594, .48, .85)
  }
  switch (shot) {
    case 'approach': {
      const swing = Math.sin(u * pi)
      return onPlane([0, 4.15, 0],
        [lerp(-56, -33, h), lerp(11.4, 5.15, h) + 1.56 * swing, lerp(38.6, 54.5, h)],
        portrait ? 32 : 35, .673, .492, .84)
    }
    case 'touchdown':
      return onPlane([lerp(3.3, -.32, h), 3.51, 0], [lerp(17, -21, h), lerp(2.3, 5.6, h), 40.2 + 12 * h], 39.5, .575)
    case 'taxi': {
      const lift = Math.sin(u * pi)
      return frame(hero.add(vec(0, 3.71, 0)), [-78 + 27 * h, 43 + 46 * lift, -59 - 21 * h], 37, .554, .532)
    }
    case 'dock': {
      const a = fade(u, .13, .79)
      const f = frame(vec(lerp(pose.x + 5, 13.78, a), 3.6, -2.2),
        [lerp(25.7, 7.46, a), lerp(11, 3.1, a), lerp(17.8, -7.16, a)],
        42, .605, .48, .47, 0)
      // The arc must fit between the canopy braces and the fixed jetway.
      // Even on a phone, hold the same eye position beside the windows.
      f.boom.x += 2.81 * Math.sin(pi * a) - 4.13 * fade(u, .09, .25) * (1 - fade(u, .47, .64))
      return f
    }
    case 'transfer': {
      if (cut > .5) return frame(person.clone(), [-11, 22, -4.6], 43, .56, .49, .46)
      return frame(person.clone().add(vec(0, .09, .2)), [1.85 - 1.55 * h, .95 + .46 * h, -4.3], 42, .592, .55, .13)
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
    case 'dispatch': {
      if (cut > .5) return frame(vec(lerp(30.6, 18.3, h), .93, lerp(-21, 2.73, h)), [-6.1, 37, 11.7], 43, .582, .489, .78)
      // Travel alongside the cart under the bridge, then crane up as the
      // train leaves the service road and turns towards the belt loader.
      const under = fade(u, .185, .334) * (1 - fade(u, .486, .628))
      return frame(bag.clone(), [-7.42 + 5.55 * h, lerp(3.2 + 4.37 * h, 1.72, under), 3.41 + 5.5 * h],
        41, .595, .521, .46, 0)
    }
    case 'service':
      return frame(vec(0, 3.51, 1.92), [-39 + 24 * h, 20 + 12.1 * h + 16 * cut, 45 + h * 4],
        aspect > 1.7 ? 39 : 37, .603, aspect > 1.7 ? .414 : .47, .83)
    case 'cabin': {
      const x = 9.12 - 8.18 * u
      if (cut < .5) return frame(vec(x, 4, 0), [7, 5, 19], 42, .614, .49, .69)
      return frame(vec(x, 4.22, 0), [2.97 - 2.6 * h, 4.7 + Math.sin(u * pi) * .67, 2.11], 43, .574, .463, .46)
    }
    case 'board': {
      const turn = fade(u, .618, .756)
      if (cut < .5) return frame(vec(19, 4, -8.15), [2 - 5 * h, 8.44, -19], 41, .58, .51, .57, 0)
      // Start the arc on the bridge. By the time Yao crosses L1, the line
      // of sight is inside the cut edge of the roof, clear of the cockpit.
      const reach = fade(u, .75, .97)
      const arc = Math.sin(reach * pi)
      // Move in behind Yao to pass through A12, below its sign and frame.
      const gate = fade(u, .142, .254) * (1 - fade(u, .39, .51))
      return frame(person.clone(), [3.62 - turn * 3.08 + reach * .23 + 1.48 * arc - .41 * gate,
        3.3 + .38 * reach + 1.32 * arc - 2.39 * gate, -2.48 - turn * .67 + 6.48 * reach + 1.84 * gate],
        46, .564, .525, .31, 1 - gate)
    }
    case 'load': {
      // Look over the near safety rail, then align with the open hold.
      const lower = fade(u, .63, .96)
      return frame(bag.clone(), [1.83 - lower * 1.02 + cut * .56, 2.54 - 1.78 * lower, 2.19 + 1.32 * lower],
        41, .587, .53, .38)
    }
    case 'together': {
      if (cut < .5) return frame(vec(10.97, 3.12, 0), [10.51, 3.56, 15.8], 36, .597, .51, .53, .26)
      return frame(vec(10.91, 3.37, 1.04), [2.25 - 3.2 * h, 1.13 - 1.03 * h, 6.07 + .57 * h], 42, .584, .492, .23)
    }
    case 'delay':
      if (cut > .5) return frame(vec(3.9, 3.48, .9), [-5.2, 25, 24.1], 43, .684, .49, .86)
      return frame(vec(1.1, 3.64, 1.3), [-24 + 31 * h, 44 - 9 * h, 49 + 7 * h], 38, .675, .476, .8)
    case 'push': {
      const away = fade(u, .16, .81)
      // Hold close to the tug until the aircraft has backed clear of the
      // apron light mast. Then lift and widen out over the taxiway.
      return onPlane([lerp(15.25, 6, away), 2.74, 0],
        [lerp(11.4, 15, away), 4.33 + 11 * away, lerp(18.8, 42, away)],
        41, .594, .49, .57, fade(u, .16, .48))
    }
    case 'queue': {
      // Look down the runway from behind the hold point. This leaves the
      // preceding departure above the near wing, clear of the information strip.
      const sweep = fade(u, .03, .37), line = fade(u, .52, 1)
      const f = frame(hero.add(vec(-3.4, 4.1, 0)), [
        36 - 19 * sweep + 8 * line + narrow * (11 - 19 * fade(u, 0, .21)) * (1 - line)
          + (10 + 6 * narrow) * (1 - fade(u, .015, .24)),
        19.8 - 5.3 * sweep + 7 * line, -76 + 9 * sweep + 12 * line,
      ], 43, .59, .557, .85)
      if (portrait && !immersive) f.y = .635 - .071 * line
      return f
    }
    case 'climb': {
      const up = fade(u, .47, .92), swing = fade(u, .11, .97)
      return onPlane([1.3, 3.82, 0], [-29 + 57 * swing, 6.8 + up * 12, lerp(43, 56, h)], 37, .574, .505, .94)
    }
  }
}

/** The orbit between two inspections follows the outside of the volume.
 * A linear chord from the hall into a section could cross the floor or roof. */
export function framing(shot: Shot, u: number, pose: Plane, person: T.Vector3, bag: T.Vector3, cut: number, aspect: number, immersive: boolean): Frame {
  const at = (v: number) => viewpoint(shot, u, pose, person, bag, v, aspect, immersive)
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
  const fill = shot === 'touchdown' ? .59 : shot === 'climb' ? .69 : .89
  const span = side ? space.right * fill / height : (space.bottom - headroom) / (.73 * width)
  const scale = lerp(1, clamp(span, .43, 1), t)
  f.x = lerp(f.x, side ? space.right / (2 * width) : .5, t)
  f.y = lerp(f.y, side ? .48 : (space.bottom + headroom) / (2 * height), t)
  f.fov = Math.atan(Math.tan(f.fov * pi / 360) / scale) * 360 / pi
}

/** Close up on the job from the apron side, keeping space for the card. */
export function inspectStation(f: Frame, at: T.Vector3, station: Station, t: number, width: number, height: number) {
  const aspect = width / height
  const portrait = aspect < .93 || (width <= 720 && height > 510)
  const compact = width <= 750 && height <= 510 && width > height
  const target = at.clone()
  const boom = station === 'fuel' ? vec(-8.7, 7.4, 13.6)
    : station === 'loader' ? vec(7.8, 4.9, 10.2)
      : vec(-10.5, 4.8, 10.8)
  if (station === 'fuel') target.z -= 2.57
  if (station === 'loader') target.y += .27
  target.y -= .77
  const mix = smooth(t)
  f.center.lerp(target, mix)
  const elevated = 1 - smooth((height - 585) / 190)
  const scale = compact ? 1.19 : Math.min(2.06, Math.max(1, 1.09 / aspect))
  f.boom.lerp(boom.multiplyScalar(scale), mix)
  f.x = lerp(f.x, portrait ? .5 : compact ? .277 : aspect > 1.87 ? .392 : .425, mix)
  f.y = lerp(f.y, portrait ? .416 - .087 * elevated : .53, mix)
  f.fov = lerp(f.fov, 41, mix)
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
  if (shot === 'transfer') position.y = clamp(position.y, 4.68, cut > .06 ? 180 : 13.1)
  if (shot === 'sort' && cut <= .06) position.y = Math.min(position.y, 3.55)
  if (shot === 'board' && cut > .06) position.y = Math.max(position.y, frame.center.y - .64)
  // When orbiting on the ramp, stop short of the glazed hall and roof.
  // Release the dolly progressively once the sightline clears the roof.
  // The walking and sorting views deliberately look through the building.
  if (frame.center.x < 25 && position.x > 26.75 && shot !== 'transfer' && shot !== 'sort' &&
      shot !== 'dispatch' && !(shot === 'board' && cut > .06)) {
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
