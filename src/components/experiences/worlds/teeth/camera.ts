import * as T from 'three'
import { distanceAt } from './anatomy'
import { MAIN, clamp, mix, ramp, sectionZ, type Gesture, type Shot, type Visit } from './model'

type Aim = {
  x: number
  y: number
  z: number
  yaw: number
  pitch: number
  roll: number
  width: number
  height: number
}
function view(
  x: number,
  y: number,
  z: number,
  yaw: number,
  pitch: number,
  roll: number,
  width: number,
  height: number,
): Aim {
  return { x, y, z, yaw, pitch, roll, width, height }
}

/** Optical framing in mm at the focal plane. The landmark does not move when
 * switching from a surface to a section. The camera moves, never the tooth.
 */
export function aim(v: Visit, time: number, free: boolean, amount = Number(v.section)): Aim {
  const t = v.value,
    // Keep the camera fixed over the two rulers and over the moving parts.
    drift = free || MAIN.some(id => id === v.shot) ? 0 : Math.sin(time * 0.46) * 0.061
  switch (v.shot) {
    case 'pit':
      return view(-0.29, 4.28, 0.08, -0.37, 1.28, -0.11, 12.2, 12.5)
    case 'whole':
      return view(
        0,
        -2.65,
        0,
        -0.34 + 0.32 * Math.sin((free ? 0 : time * 0.31) - 0.63),
        0.39 + drift,
        -0.135 + drift * 0.39,
        16,
        23.9,
      )
    case 'fissure':
      return view(-0.43, 5.44, 0.1, -0.36 + drift, 1.09 + drift * 0.69, -0.115, 10.62, 10.9)
    case 'slice':
      return view(0, -2.86, 0, 0.26 + drift, 0.21, -0.038, 14.7, 23.6)
    case 'pulp':
      return view(-0.34, 0.14, 0.21, -0.16 + drift, 0.2, 0.035, 10.4, 8.95)
    case 'canals':
      return view(0, -3.33, 0.02, mix(-0.22, -0.973, t) + drift, 0.23 + 0.07 * t, -0.055, 15.2, 23.9)
    case 'socket':
      return view(0, -4.14, 0, -0.31 + drift, 0.245, -0.022, 20.25, 26.98)
    case 'mineral':
      return view(-0.46, 5.24, 0.1, 0.36 + drift, 0.71 + drift, 0.051, 6.77, 6.22)
    case 'predict':
    case 'cavity':
      return view(-0.34, 3.36, 0.05, -0.18 + drift, mix(0.82, 0.37, amount), -0.03, 11.8, 10.6)
    case 'filling':
      return view(-0.29, 4.94 - t * 0.8, 0.1, 0.31 + drift, 0.37, -0.03, 13.7, 13.8)
    case 'endo':
      return v.through
        ? view(0, -3.33, 0.02, -0.973 + drift, 0.3, -0.055, 15.2, 23.9)
        : view(0, -2.68, 0.11, -0.15 + drift, 0.14, 0.026, 15.2, 23.8)
    case 'cap':
      return view(0.05, 0.86 - 3.37 * t, 0, -0.43 + drift, 0.269 + drift, -0.095, 16, 32 - 7.9 * t)
    case 'implant':
      return view(0, 1.68 - 5.8 * ramp(0.4, 1, t), 0, 0.35 + drift, 0.21, -0.039, 22, 39 - 12 * ramp(0.4, 1, t))
    case 'arches':
      return view(-7.7, 15.97 - 7.42 * t, -17.61, -0.94 + drift, 0.116 + drift, -0.034, 81, 74 - t * 12.4)
    case 'contact':
      return view(-0.4, 6.96 + (1 - t) * 4.96, 1.87, -0.172 + drift, 0.065, 0.025, 31, 21.3 + (1 - t) * 9.6)
  }
}

export function travelTime(from: Shot, to: Shot) {
  if (from === to) return 0.83
  if (from === 'arches' || to === 'arches' || from === 'contact' || to === 'contact') return 1.54
  return to === 'fissure' || to === 'pulp' || to === 'slice' ? 1.45 : 1.2
}
export function ease(t: number) {
  const f = clamp(t)
  return f * f * f * (f * (f * 6 - 15) + 10)
}

export type Layout = { width: number; height: number; px: number; py: number; safeWidth: number; safeHeight: number }
const by = (el: HTMLElement, sel: string) => el.querySelector<HTMLElement>(sel)?.getBoundingClientRect()
export function layout(stage: HTMLElement, opening: boolean): Layout {
  const r = stage.getBoundingClientRect(),
    width = Math.max(2, r.width),
    height = Math.max(2, r.height)
  const title = by(stage, '.wk-title'),
    card = by(stage, '.wk-card'),
    bar = by(stage, '.wk-steps'),
    controls = by(stage, '.wk-transport')
  const landscape = height <= 510 && width > height
  const portrait = !landscape && (width <= 720 || width / height <= 0.9)
  const bare = !bar?.height,
    visibleTitle = !!title?.height
  let x0 = 0,
    x1 = width,
    y0 = bare ? height * 0.03 : Math.min(height * 0.13, 74),
    y1 = height * 0.97
  if (!bare) y1 = Math.min(y1, ((controls?.height && !landscape ? controls : bar)?.top ?? height) - r.top - 9)
  if (portrait) {
    if (visibleTitle) y0 = Math.max(y0, title!.bottom - r.top + 7)
    if (card?.height) y0 = card.bottom - r.top + 5
    if (!bare && !controls?.height) y1 -= 33
    x0 = width * 0.024
    x1 = width * 0.976
  } else if (visibleTitle || card?.height) {
    x0 = width * (opening ? 0.393 : landscape ? 0.386 : 0.293)
    x1 = width * 0.979
    if (landscape) y0 = height * 0.109
  }
  const safeWidth = Math.max(100, x1 - x0),
    safeHeight = Math.max(height * 0.315, y1 - y0)
  return { width, height, px: (x0 + x1) * 0.5, py: (y0 + y1) * 0.5, safeWidth, safeHeight }
}

export type Frame = {
  x: number
  y: number
  z: number
  yaw: number
  pitch: number
  roll: number
  radius: number
  px: number
  py: number
}
export function frame(a: Aim, l: Layout, hand: Gesture): Frame {
  const h = Math.max(a.width / l.safeWidth, a.height / l.safeHeight) * l.height
  return {
    x: a.x,
    y: a.y,
    z: a.z,
    yaw: a.yaw + hand.yaw,
    pitch: clamp(a.pitch + hand.pitch, -1.47, 1.47),
    roll: a.roll,
    radius: h / (2 * Math.tan((Math.PI * 27) / 360) * hand.zoom),
    px: l.px,
    py: l.py,
  }
}
export function blend(start: Frame, end: Frame, t: number): Frame {
  if (t >= 1) return end
  const w = ease(t),
    s = 4 * w * (1 - w)
  const turn = Math.atan2(Math.sin(end.yaw - start.yaw), Math.cos(end.yaw - start.yaw))
  const distance = Math.hypot(start.x - end.x, start.y - end.y, start.z - end.z)
  const arc = clamp(distance * 0.076 + 0.24 * Math.abs(turn))
  return {
    x: mix(start.x, end.x, w),
    y: mix(start.y, end.y, w),
    z: mix(start.z, end.z, w),
    yaw: start.yaw + turn * w + s * 0.102 * arc,
    pitch: mix(start.pitch, end.pitch, w) + s * 0.085 * arc,
    roll: mix(start.roll, end.roll, w),
    radius: Math.exp(mix(Math.log(start.radius), Math.log(end.radius), w)) * (1 + s * 0.094 * arc),
    px: mix(start.px, end.px, w),
    py: mix(start.py, end.py, w),
  }
}
/** On a close orbit the target may lie inside the crown. Pull the eye
 * back far enough to clear the uncut shell. Keep this separate from the
 * requested zoom so rotating back into the section restores magnification. */
export function clearShell(f: Frame, field: Uint8Array, cut: number) {
  if (f.radius > 19) return f
  const x = Math.sin(f.yaw) * Math.cos(f.pitch),
    y = Math.sin(f.pitch),
    z = Math.cos(f.yaw) * Math.cos(f.pitch)
  for (let d = f.radius; d < 21; d += 0.13) {
    const a = f.x + x * d,
      b = f.y + y * d,
      c = f.z + z * d
    if (c > sectionZ(a, b, cut) + 0.37 || distanceAt(field, a, b, c) > 0.42) return d === f.radius ? f : { ...f, radius: d }
  }
  return { ...f, radius: 21 }
}

export function position(camera: T.PerspectiveCamera, f: Frame, l: Layout) {
  const center = new T.Vector3(f.x, f.y, f.z)
  camera.position.setFromSphericalCoords(f.radius, Math.PI * 0.5 - f.pitch, f.yaw).add(center)
  camera.up.set(0, 1, 0)
  camera.lookAt(center)
  camera.rotateZ(f.roll)
  camera.setViewOffset(l.width, l.height, l.width * 0.5 - f.px, l.height * 0.5 - f.py, l.width, l.height)
  camera.updateMatrixWorld()
}
