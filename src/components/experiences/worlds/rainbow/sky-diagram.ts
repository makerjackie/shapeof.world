import { clamp, CURTAIN_HALF_WIDTH_M, CURTAIN_TOP_M, CURTAIN_X_M, sunlightDirection } from './rainbow-scene'
import type { WeatherFrame } from './weather'

/** Software path for an unavailable, or temporarily lost, WebGL context.
 * Keep the same camera, eye, finite curtain and angular spectrum. Render only
 * when a parameter moves. Clouds, puddles and individual drops are omitted. */
export function skyDiagram() {
  const canvas = document.createElement('canvas')
  const ctx = canvas.getContext('2d')!
  let previous = '', lastProfile: WeatherFrame['profile'] | undefined
  let image: ImageData

  return ({ camera, eye, sunElevation, profile, bow, second, reveal = 1, painted }: WeatherFrame) => {
    const { width, height, position: p, right, forward, up, focal } = camera
    const key = [width, height, ...p, ...forward, ...eye, sunElevation, bow, second, reveal, reveal < 1 && painted?.version].join(',')
    if (previous === key && lastProfile === profile) return canvas
    const scale = Math.min(1, Math.sqrt(170000 / (width * height)))
    const w = Math.max(1, Math.round(width * scale)), h = Math.max(1, Math.round(height * scale))
    if (!image || image.width !== w || image.height !== h) {
      canvas.width = w
      canvas.height = h
      image = ctx.createImageData(w, h)
    }
    const pixels = image.data
    const [sx, sy] = sunlightDirection(sunElevation)
    const depth = CURTAIN_X_M - eye[0]
    const { red, green, blue, baseRed, baseGreen, baseBlue, stepDeg } = profile
    for (let row = 0, i = 0; row < h; row++) {
      const v = (0.5 - (row + 0.5) / h) * height / focal
      const y = forward[1] + up[1] * v
      const haze = Math.exp(-Math.abs(y) * 2.2)
      const r = y < 0 ? 29 + 50 * haze : 24 + 82 * haze
      const g = y < 0 ? 45 + 44 * haze : 35 + 90 * haze
      const b = y < 0 ? 36 + 36 * haze : 60 + 83 * haze
      for (let col = 0; col < w; col++, i += 4) {
        pixels[i] = r
        pixels[i + 1] = g
        pixels[i + 2] = b
        pixels[i + 3] = 255
        const u = (((col + 0.5) / w - 0.5) * width - camera.shiftX) / focal
        const x = forward[0] + right[0] * u + up[0] * v
        if (x <= 0 || p[0] >= CURTAIN_X_M) continue
        const z = forward[2] + right[2] * u + up[2] * v
        const t = (CURTAIN_X_M - p[0]) / x
        const py = p[1] + t * y, pz = p[2] + t * z
        if (py < 0 || py > CURTAIN_TOP_M || Math.abs(pz) > CURTAIN_HALF_WIDTH_M) continue
        const dy = py - eye[1], dz = pz - eye[2]
        const cos = (depth * sx + dy * sy) / Math.sqrt(depth * depth + dy * dy + dz * dz)
        const deg = Math.acos(clamp(cos, -1, 1)) * 180 / Math.PI
        const idx = Math.floor(deg / stepDeg)
        if (idx >= red.length) continue
        const shown = reveal < 1 && painted
          ? reveal + (1 - reveal) * painted.data[Math.min(painted.height - 1, Math.floor((row + .5) / h * painted.height)) * painted.width + Math.min(painted.width - 1, Math.floor((col + .5) / w * painted.width))] / 255
          : reveal
        const gain = (second && deg > 48 ? 2.5 : 1) * bow * 194 * shown
        pixels[i] += 7 + Math.max(red[idx] - baseRed[idx] * 0.55, 0) * gain
        pixels[i + 1] += 10 + Math.max(green[idx] - baseGreen[idx] * 0.55, 0) * gain
        pixels[i + 2] += 14 + Math.max(blue[idx] - baseBlue[idx] * 0.55, 0) * gain
      }
    }
    ctx.putImageData(image, 0, 0)
    lastProfile = profile
    previous = key
    return canvas
  }
}
