import * as T from 'three'
import { clamp, ease } from './model'
import type { Pose } from './pose'

const mix = T.MathUtils.lerp
export type Shot = {
  yaw: number
  angle: number
  cx: number
  cy: number
  x: number
  y: number
  z: number
  span: number
}
export function shot(p: Pose, w: number, h: number): Shot {
  const a = w / h,
    t = a < 0.9,
    low = h <= 510,
    small = h < 725
  const make = (x: number, y: number, span: number, cx: number, cy: number, yaw: number, angle: number, z = 0) => ({
    x,
    y,
    z,
    span,
    cx,
    cy,
    yaw,
    angle,
  })
  const tallY = small ? 0.59 : 0.551
  switch (p.step) {
    case 'cut':
      return t
        ? make(11.7, 5.4, Math.max(32.4 / a, 56, (34.4 * h) / Math.max(155, h - 311)), 0.5, tallY, -0.094, 0.157)
        : make(5, 5, Math.max(53.2 / a, low ? 52 : 46.8), low ? 0.65 : 0.578, low ? 0.487 : 0.502, -0.13, 0.166)
    case 'gap':
      return t
        ? make(
            12.05,
            6.3,
            Math.max(32.1 / a, (17.5 * h) / Math.max(247, h - 306)),
            0.5,
            small ? 0.565 : 0.542,
            -0.405,
            0.082,
          )
        : make(
            13.05,
            6.3,
            Math.max(38 / a, low ? 28.65 : 24.85),
            low ? 0.668 : 0.598,
            low ? 0.495 : 0.566,
            -0.52,
            0.099,
          )
    case 'spool':
      // In short landscape windows the top bar would cover the spring.
      // Keep the whole cap below it and both contacts above the steps.
      return t
        ? make(
            13.74,
            6.34,
            Math.max(15.86 / a, 22.8, (17.86 * h) / Math.max(220, h - 325)),
            0.495,
            0.5 + 79 / h,
            -0.175,
            0.135,
          )
        : make(13.74, 6.34, Math.max(21 / a, low ? 20.9 : 12.2), 0.657, low ? 0.56 : 0.496, -0.29, 0.14)
    case 'master':
      return t
        ? make(6, 8.2, Math.max(64 / a, 98), 0.49, 0.545, -0.048, 0.312)
        : make(6, 8.6, Math.max(90 / a, low ? 81 : 72), 0.625, low ? 0.414 : 0.445, -0.174, 0.339)
    case 'wafer':
      return t
        ? make(
            13.67,
            6.25,
            Math.max(27.8 / a, 54, (35.8 * h) / Math.max(160, h - 304)),
            0.5,
            tallY + 0.006,
            -0.065,
            0.051,
          )
        : make(13.66, 6.9, Math.max(46 / a, low ? 48.9 : 41), low ? 0.746 : 0.717, low ? 0.459 : 0.454, -0.105, 0.064)
    case 'wood': {
      // Side by side on a phone, keep the wooden lintel below the copy
      // and the feet clear of the controls even on very shallow screens.
      if (!t && low) {
        const span = Math.max(147.3 / a, (34.32 * h) / Math.max(128, h - 192))
        return make(-30.4, 5.7, span, 0.491, 0.5 + (w <= 720 ? 40 : 36) / h, -0.016, 0.142)
      }
      if (!t) return make(-30.4, 5.7, Math.max(139 / a, 78), 0.501, 0.562, -0.016, 0.162)
      // The bow sets the left limit until the key goes in. Then the
      // fixed socket above it takes over. Leave both outer ends in view.
      const seated = ease(p.history / 0.378)
      const compact = clamp(640 - h, 0, 22)
      const room = clamp((h - 720) * 0.29, 0, 74)
      // Flatten the view a little where the shelf and the two locks
      // would otherwise fill the space between the title and the bar.
      const headroom = h - 248 - room + compact
      const tight = clamp((1.035 * w + 18 - headroom) / 28)
      return make(
        0.24 + 1.84 * seated,
        22,
        Math.max((80.85 - 5.32 * seated) / a, (76 * h) / Math.max(222, headroom)),
        0.5,
        0.5 + (69 + room * 0.41 - compact * 0.35 - 10 * tight) / h,
        -0.034,
        0.126 - 0.038 * tight - compact * 0.0012,
        -7,
      )
    }
  }
  const home = clamp(p.view),
    close = clamp(p.view - 1)
  const turned = ease((p.angle * 2) / Math.PI)
  const frame = (first: number, second: number, third: number) => mix(mix(first, second, home), third, close)
  const macroSpan = Math.max(44.2 / a, low ? 38.5 : 37.9)
  const macroX = clamp(1 - 15.1 / (a * macroSpan), 0.656, 0.807)
  return make(
    frame(mix(-10.5, 1.65, turned), 8.81, 13.73),
    frame(1.6 + turned, 6.3, t ? 6.56 : low ? 8.15 : 7.03),
    frame(
      t
        ? Math.max((50 - turned * 6) / a, 128)
        : Math.max((76 - turned * 11) / (0.633 * a), (low ? 89 : 78) - turned * 8),
      t ? Math.max(39.7 / a, 71) : Math.max(48 / (0.657 * a), low ? 57 : 50),
      t ? Math.max(27.9 / a, 56, (34.6 * h) / Math.max(120, h - 301)) : macroSpan,
    ),
    frame(t ? 0.462 : 0.652, t ? 0.56 : 0.598, t ? 0.5 : macroX),
    frame(
      t ? (small ? 0.602 : 0.591) : 0.52,
      t ? (small ? 0.585 : 0.558) : low ? 0.519 : 0.509,
      t ? 0.575 : low ? 0.539 : 0.468,
    ),
    frame(t ? -1.018 : -0.82, -0.224, -0.033),
    frame(t ? 0.73 : 0.446, 0.121, 0.019) + 0.117 * close * p.angle,
  )
}

export function aim(c: T.PerspectiveCamera, w: number, h: number, frame: Shot, zoom: number) {
  const { yaw, angle, cx, cy, x, y, z, span } = frame
  const target = new T.Vector3(x, y, z)
  const length = span / 0.51
  const look = new T.Vector3(Math.sin(yaw) * Math.cos(angle), Math.sin(angle), Math.cos(yaw) * Math.cos(angle))
  c.position.copy(target).addScaledVector(look, length)
  c.lookAt(target)
  c.fov = (2 * Math.atan(0.255 / zoom) * 180) / Math.PI
  c.setViewOffset(w, h, (0.5 - cx) * w, (0.5 - cy) * h, w, h)
  c.updateMatrixWorld()
  return length
}

export function interpolate(a: Shot, b: Shot, t: number) {
  const out = { ...b }
  for (const k of Object.keys(b) as (keyof Shot)[]) out[k] = mix(a[k], b[k], t)
  return out
}
