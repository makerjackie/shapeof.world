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
        ? make(13.8, 6.3, 23.2 / a, 0.5, 0.538, -0.042, 0.158)
        : make(
            13.8,
            6.3,
            Math.max(32.3 / a, low ? 25.3 : 19.8),
            low ? 0.664 : 0.564,
            low ? 0.532 : 0.555,
            -0.133,
            0.193,
          )
    case 'spool':
      // In short landscape windows the top bar would cover the spring.
      // Keep the whole cap below it and both contacts above the steps.
      return t
        ? make(
            13.74,
            6.34,
            Math.max(11.8 / a, 23.1, 9.3 / Math.max(0.23, 0.581 - 201 / h)),
            0.495,
            0.581,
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
    case 'wood':
      return t
        ? make(
            -3.3,
            20,
            Math.max(77.5 / a, 127, (90 * h) / Math.max(184, h - 328)),
            0.5,
            small ? 0.581 : 0.553,
            -0.047,
            0.187,
            -7,
          )
        : make(-30.4, 5.7, Math.max(139 / a, low ? 91 : 78), 0.501, 0.562, -0.016, 0.162)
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
