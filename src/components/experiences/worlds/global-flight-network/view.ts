import { clamp, DEG, dot, geographic, unit, wrap, type Site, type Vector } from './sphere'

export type Camera = Site & { flat: boolean; zoom: number }
export type Box = { width: number; height: number; cx: number; cy: number; radius: number }
export type Frame = Box & Camera & { east: Vector; up: Vector; front: Vector }
export type Pixel = { x: number; y: number; visible: boolean }

export const EYE = 4.5
export const FOCUS = Math.sqrt(EYE * EYE - 1)
export const bound = (camera: Camera): Camera => ({
  flat: camera.flat, lat: clamp(camera.lat, -88, 88), lon: wrap(camera.lon), zoom: clamp(camera.zoom, .65, 8),
})

/** Coordinates stay in CSS pixels. A flat map uses pixels per radian, the
 * globe uses its apparent radius. Insets only change where the camera centres. */
export function frame(width: number, height: number, camera: Camera, clean = false): Frame {
  const tall = width < height * 1.03, small = height < 500
  const cx = width * (clean || tall ? .5 : small ? .694 : .636)
  const cy = height * (clean ? .5 : tall ? .526 : small ? .46 : .472)
  const extent = clean ? 1 : tall ? .967 : small ? .57 : .695
  const w = width * extent, h = height * (clean ? .94 : tall ? .585 : small ? .67 : .785)
  const radius = camera.zoom * (camera.flat ? Math.min(w / 3.65, h / 1.72) : Math.min(w, h) * .5)
  const front = unit(camera), east = unit({ lat: 0, lon: camera.lon + 90 })
  const up = unit({ lat: camera.lat + 90, lon: camera.lon })
  return { ...camera, width, height, cx, cy, radius, east, up, front }
}

export function project(view: Frame, point: Vector, lift = 0): Pixel {
  if (view.flat) {
    const loc = geographic(point)
    return {
      x: view.cx + view.radius * DEG * wrap(loc.lon - view.lon),
      y: view.cy + view.radius * DEG * (view.lat - loc.lat), visible: true,
    }
  }
  const length = 1 + lift
  const z = dot(view.front, point) * length
  const scale = length * FOCUS / (EYE - z)
  const x = dot(view.east, point) * scale, y = dot(view.up, point) * scale
  // Elevated paths may still show above the limb after a surface point sets.
  const visible = z >= 1 / EYE || (lift > 0 && x*x + y*y >= 1)
  return { x: view.cx + view.radius*x, y: view.cy - view.radius*y, visible }
}

/** Front ray / sphere intersection; also used by the software renderer. */
export function unproject(view: Frame, x: number, y: number): Site | null {
  const u = (x - view.cx) / view.radius, v = (view.cy - y) / view.radius
  if (view.flat) {
    const lat = view.lat + v / DEG
    if (Math.abs(u) > Math.PI || Math.abs(lat) > 90) return null
    return { lat, lon: wrap(view.lon + u / DEG) }
  }
  const r2 = u*u + v*v
  if (r2 > 1) return null
  const t = FOCUS / (EYE + Math.sqrt(1 - r2)), z = EYE - t * FOCUS
  const channel = (i: number) => (u * view.east[i] + v * view.up[i]) * t + z * view.front[i]
  return geographic([channel(0), channel(1), channel(2)])
}

export function turn(camera: Camera, view: Frame, dx: number, dy: number): Camera {
  const factor = (camera.flat ? 1 : .78) / (DEG * view.radius)
  return bound({ ...camera, lon: camera.lon - dx*factor, lat: camera.lat + dy*factor })
}

export function transition(a: Camera, b: Camera, fraction: number): Camera {
  const t = clamp(fraction, 0, 1), u = t*t*(3-2*t)
  if (a.flat !== b.flat) return b
  return {
    lat: a.lat + (b.lat - a.lat)*u, lon: wrap(a.lon + wrap(b.lon - a.lon)*u),
    zoom: a.zoom * Math.pow(b.zoom/a.zoom, u), flat: a.flat,
  }
}
