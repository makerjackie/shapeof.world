import { Vector3, type Camera } from 'three'
import { comparison, distances, fieldFrame, portrait, type XY } from './framing'
import { clamp, ease, lerp, OPTICS, pitch, primary, vertex } from './model'
import { glow, type Ctx } from './starlight'

/** Sky photographs use the same rectangle at every split position. */
export function pillars(c: Ctx, w: number, h: number, t: number, visible: HTMLImageElement, ir: HTMLImageElement[]) {
  const { left, top, width, height, x, y, divider } = comparison(w, h, t)
  c.fillStyle = '#030305'
  c.fillRect(0, 0, w, h)
  c.drawImage(visible, left, top, width, height)
  c.save()
  c.beginPath()
  c.rect(divider, 0, w, h)
  c.clip()
  const join = top + height / 2
  c.drawImage(ir[0], left, top, width, join - top)
  c.drawImage(ir[1], left, join, width, top + height - join)
  c.restore()
  shadeEdges(c, w, h, left, top, top + height)
  if (!portrait(w, h)) {
    const wash = c.createLinearGradient(0, 0, w * 0.51, 0)
    wash.addColorStop(0, '#030305')
    wash.addColorStop(0.35, '#030305e8')
    wash.addColorStop(1, '#03030500')
    c.fillStyle = wash
    c.fillRect(0, 0, w, h)
  }
  const portraitMode = portrait(w, h)
  const start = h * (portraitMode ? 0.231 : 0.09),
    end = h * (portraitMode ? 0.751 : 0.798)
  const line = c.createLinearGradient(x, start, x, end)
  for (const [a, b] of [
    [0, 0],
    [0.09, 0.93],
    [0.91, 0.93],
    [1, 0],
  ])
    line.addColorStop(a, 'rgba(255,252,242,' + b + ')')
  c.fillStyle = line
  c.shadowBlur = 4
  c.shadowColor = '#0a0502'
  c.fillRect(x - 1, start, 2, end - start)
  c.beginPath()
  c.arc(x, y, 20, 0, Math.PI * 2)
  c.fillStyle = '#fffaf0'
  c.fill()
  c.shadowBlur = 0
  c.strokeStyle = '#281c12'
  c.lineWidth = 1.84
  c.lineCap = 'round'
  c.lineJoin = 'round'
  for (const d of [-1, 1]) {
    c.beginPath()
    c.moveTo(x + 4 * d, y - 5)
    c.lineTo(x + 9 * d, y)
    c.lineTo(x + 4 * d, y + 5)
    c.stroke()
  }
}

function shadeEdges(c: Ctx, w: number, h: number, left: number, top: number, end: number) {
  if (left > 0) {
    const side = c.createLinearGradient(left, 0, left + w * 0.164, 0)
    side.addColorStop(0, '#030305')
    side.addColorStop(1, '#03030500')
    c.fillStyle = side
    c.fillRect(left - 1, 0, w - left + 1, h)
  }
  const scrim = c.createLinearGradient(0, 0, 0, h)
  const line = clamp(top / h, 0, 0.264)
  const columns = !portrait(w, h)
  const to = clamp(end / h, 0.715, columns ? 0.86 + 0.114 * ease(410, 760, h) : 1)
  scrim.addColorStop(0, '#030305dc')
  if (line > 0) scrim.addColorStop(line, '#030305')
  scrim.addColorStop(line + 0.115, '#03030500')
  scrim.addColorStop(to - 0.198, '#03030500')
  scrim.addColorStop(to, line === 0 ? '#030305ee' : '#030305')
  scrim.addColorStop(1, '#030305')
  c.fillStyle = scrim
  c.fillRect(0, 0, w, h)
}
export function deepField(c: Ctx, w: number, h: number, t: number, smacs: HTMLImageElement) {
  const { left, top, width, height, x, y } = fieldFrame(w, h, t)
  c.fillStyle = '#030305'
  c.fillRect(0, 0, w, h)
  c.drawImage(smacs, left, top, width, height)
  shadeEdges(c, w, h, left, top, top + height)
  // A small optical loupe. Its centre stays on the NIRSpec target; the
  // zooming photograph takes over at exactly the same magnification.
  if (t < 0.32) {
    const half = 22
    const k = Math.max(h * 1.254, w * 0.82) / 2440
    const crop = (half / Math.max(width / 2440, 3.82 * k)) * 0.75
    const sx = 638.25,
      sy = 818.625
    c.save()
    c.beginPath()
    c.arc(x, y, half, 0, 2 * Math.PI)
    c.clip()
    c.drawImage(smacs, sx - crop, sy - crop, 2 * crop, 2 * crop, x - half, y - half, 2 * half, 2 * half)
    c.restore()
  }
  const v = c.createRadialGradient(x, y, 0, x, y, Math.max(w, h) * 0.62)
  v.addColorStop(0, '#03030500')
  v.addColorStop(0.258, '#03030500')
  v.addColorStop(1, '#030305')
  c.fillStyle = v
  c.fillRect(0, 0, w, h)
  if (t > 0) {
    const a = c.globalAlpha
    c.globalCompositeOperation = 'lighter'
    c.globalAlpha *= ease(0, 0.185, t)
    glow(c, x, y, h * 0.069, '247,74,36', 0.435)
    c.globalAlpha = a
    c.globalCompositeOperation = 'source-over'
  }
}

// Light is drawn along a ray to the mirror, without assigning a length
// scale to the journey through an expanding Universe.
export function ray(c: Ctx, w: number, h: number, t: number, camera: Camera) {
  if (t <= 0.247) return
  // Use the centre of the actual A2 segment in the current camera. The
  // head and tail share a single ray all the way from the tracked galaxy.
  const [dx, dy, dz] = primary((pitch * Math.sqrt(3)) / 2, pitch / 2)
  const hit = new Vector3(dx, vertex.y + OPTICS.lift + dy, vertex.z + dz).project(camera)
  const toX = ((hit.x + 1) * w) / 2,
    toY = ((1 - hit.y) * h) / 2
  // Keep the point on the very same piece of glass as the viewpoint recedes.
  if (t > 0.62) {
    c.save()
    c.globalCompositeOperation = 'lighter'
    c.globalAlpha *= ease(0.62, 0.713, t)
    const r = lerp(Math.min(w, h) * 0.022, 6.4, ease(0.65, 1, t))
    glow(c, toX, toY, r * 3.8, '255,161,49', 0.5)
    glow(c, toX, toY, r * 1.65, '255,203,121', 0.81)
    glow(c, toX, toY, r, '255,252,233', 1)
    c.fillStyle = '#fffefa'
    c.beginPath()
    c.arc(toX, toY, 2.05, 0, 2 * Math.PI)
    c.fill()
    c.restore()
  }
  if (t >= 0.717) return
  const q = fieldFrame(w, h, t)
  const u = ease(0.342, 0.601, t)
  const x = lerp(q.x, toX, u),
    y = lerp(q.y, toY, u)
  const start = ease(0.406, 0.658, t)
  const x0 = lerp(q.x, toX, start),
    y0 = lerp(q.y, toY, start)
  const radius = Math.min(w, h)
  const impact = ease(0.535, 0.613, t) * (1 - ease(0.622, 0.717, t))
  c.globalAlpha *= ease(0.247, 0.359, t) * (1 - ease(0.611, 0.717, t))
  c.globalCompositeOperation = 'lighter'
  if (u > start) {
    const trail = c.createLinearGradient(x0, y0, x, y)
    trail.addColorStop(0, '#ff6d1600')
    trail.addColorStop(0.68, '#ff92426e')
    trail.addColorStop(1, '#fffbe1ef')
    c.strokeStyle = trail
    c.lineWidth = 1.22
    c.beginPath()
    c.moveTo(x0, y0)
    c.lineTo(x, y)
    c.stroke()
  }
  glow(c, x, y, radius * (0.112 + 0.102 * impact), '250,132,49', 0.412 + 0.272 * impact)
  glow(c, x, y, radius * (0.036 + 0.03 * impact), '255,171,97', 0.99)
  glow(c, x, y, radius * 0.014, '255,253,234', 1)
}

// Orthographic projection of the NASA maps onto the visible hemisphere.
// Both bodies share a sun direction. Hold the textures still while the
// camera pulls out: these seconds do not represent orbital motion.
function sphere(image: HTMLImageElement, earth: boolean) {
  const source = document.createElement('canvas')
  const w = (source.width = image.naturalWidth),
    h = (source.height = image.naturalHeight)
  const raw = source.getContext('2d')!
  raw.drawImage(image, 0, 0)
  const pixels = raw.getImageData(0, 0, w, h).data
  const d = earth ? 448 : 160
  const globe = document.createElement('canvas')
  globe.width = globe.height = d
  const ctx = globe.getContext('2d')!,
    bitmap = ctx.createImageData(d, d)
  for (let j = 0; j < d; j++)
    for (let i = 0; i < d; i++) {
      const x = ((i + 0.5) * 2) / d - 1,
        y = 1 - ((j + 0.5) * 2) / d
      const r2 = x * x + y * y
      if (r2 >= 1) continue
      const z = Math.sqrt(1 - r2)
      const v = Math.floor(h * (0.5 - Math.asin(y) / Math.PI))
      const u = Math.floor(w * ((1.5 + (earth ? 0.203 : 0) + Math.atan2(x, z) / (2 * Math.PI)) % 1))
      const l = -x * 0.88 + y * 0.415 + z * 0.23
      const exposure = 0.035 + Math.sqrt(Math.max(l, 0)) * (earth ? 1.026 : 0.967)
      const rim = earth ? (1 - z) ** 2 * clamp(l * 2 + 0.31) : 0
      const p = (j * d + i) * 4,
        src = (v * w + u) * 4
      bitmap.data[p] = pixels[src] * exposure + rim * 95
      bitmap.data[p + 1] = pixels[src + 1] * exposure + rim * 169
      bitmap.data[p + 2] = pixels[src + 2] * exposure + rim * 255
      bitmap.data[p + 3] = 255 * clamp((1 - r2) * d * 0.32)
    }
  ctx.putImageData(bitmap, 0, 0)
  return globe
}

export function solarSystem() {
  let planet: HTMLCanvasElement | undefined, satellite: HTMLCanvasElement | undefined
  return (c: Ctx, w: number, h: number, pull: number, earth?: HTMLImageElement, moon?: HTMLImageElement) => {
    if (!earth || !moon) return
    planet ??= sphere(earth, true)
    satellite ??= sphere(moon, false)
    if (!pull) return
    const view = distances(w, h, pull)
    const { radius: r, webb } = view
    const draw = (point: XY, img: HTMLCanvasElement, radius: number) => {
      const { x, y } = point
      if (x + radius < 0 || y - radius > h) return
      if (img === planet) {
        glow(c, x, y, radius * 1.82, '104,139,205', 0.245)
        glow(c, x - radius * 0.32, y - radius * 0.118, radius * 1.12, '105,154,225', 0.56)
      }
      c.drawImage(img, x - radius, y - radius, radius * 2, radius * 2)
    }
    c.globalAlpha *= ease(0.04, 0.65, pull)
    c.save()
    c.globalAlpha *= ease(0.66, 1, pull)
    c.strokeStyle = '#dcc4a25c'
    c.lineWidth = 1
    c.beginPath()
    c.moveTo(view.earth.x, view.earth.y)
    const u = 0.985 - (view.span * 0.41) / Math.hypot(view.earth.x - webb.x, view.earth.y - webb.y)
    c.lineTo(view.earth.x + (webb.x - view.earth.x) * u, view.earth.y + (webb.y - view.earth.y) * u)
    c.stroke()
    c.restore()
    draw(view.earth, planet, r)
    draw(view.moon, satellite, r * 0.273)
  }
}
