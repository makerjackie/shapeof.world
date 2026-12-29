import { clamp, RAD, wrap, type Vec } from './model'
import image from './art/earth-data.webp?url'

export type Coordinates = { lat: number; lon: number }
let surface: Promise<ImageData> | undefined
export function earthSurface() {
  if (!surface) {
    const map = new Image()
    map.src = image
    surface = map.decode().then(() => {
      const tmp = document.createElement('canvas')
      const ctx = tmp.getContext('2d')!
      tmp.width = map.naturalWidth
      tmp.height = map.naturalHeight
      ctx.drawImage(map, 0, 0)
      return ctx.getImageData(0, 0, tmp.width, tmp.height)
    })
  }
  return surface
}

/** Orthographic inverse. x is east, y is up and one unit is one radius. */
export function locate(center: Coordinates, x: number, y: number): Coordinates | undefined {
  if (x * x + y * y > 1) return
  const z = Math.sqrt(1 - x * x - y * y),
    c = Math.cos(center.lat * RAD),
    s = Math.sin(center.lat * RAD)
  const lat = Math.asin(clamp(y * c + z * s, -1, 1)) / RAD
  const lon = wrap(center.lon + Math.atan2(x, z * c - y * s) / RAD + 180) - 180
  return { lat, lon }
}
export function onGlobe(center: Coordinates, point: Coordinates): Vec {
  const c = Math.cos(center.lat * RAD),
    s = Math.sin(center.lat * RAD),
    lon = (point.lon - center.lon) * RAD
  const r = Math.cos(point.lat * RAD),
    dy = Math.sin(point.lat * RAD),
    dz = r * Math.cos(lon)
  return [r * Math.sin(lon), dy * c - dz * s, dy * s + dz * c]
}

export function sphere(
  ctx: CanvasRenderingContext2D,
  map: ImageData,
  center: Coordinates,
  x: number,
  y: number,
  r: number,
  light: Vec,
  fill = 0.28,
) {
  const diameter = Math.ceil(2 * r + 4),
    result = ctx.createImageData(diameter, diameter)
  const { width, height, data } = map
  const c = Math.cos(center.lat * RAD),
    s = Math.sin(center.lat * RAD)
  const tilt = center.lon / 360 + 0.5
  for (let j = 0; j < diameter; j++) {
    const b = (diameter * 0.5 - j - 0.5) / r
    for (let i = 0; i < diameter; i++) {
      const a = (i + 0.5 - diameter * 0.5) / r,
        d = a * a + b * b
      if (d > 1) continue
      const z = Math.sqrt(1 - d),
        dot = light[0] * a + light[1] * b + light[2] * z
      const u = tilt + Math.atan2(a, z * c - b * s) / (2 * Math.PI)
      const v = 0.5 - Math.asin(clamp(b * c + z * s, -1, 1)) / Math.PI
      const idx = 4 * (Math.min(height - 1, Math.floor(v * height)) * width + Math.floor((u - Math.floor(u)) * width))
      const k = 4 * (j * diameter + i)
      const direct = Math.sqrt(Math.max(0, dot))
      const air = (0.12 + 0.88 * (1 - z) ** 2) * (0.27 + 0.85 * direct)
      const gain = fill + (1.18 - fill) * direct
      result.data[k] = data[idx] * gain + air * 64
      result.data[k + 1] = data[idx + 1] * gain + air * 120
      result.data[k + 2] = data[idx + 2] * gain + air * 179
      result.data[k + 3] = Math.min(255, (1 - d) * r * 164)
    }
  }
  ctx.putImageData(result, Math.round(x - diameter / 2), Math.round(y - diameter / 2))
}
