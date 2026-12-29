/**
 * One drop carried across the sky by hand. It shows what a drop at that place sends to your eye, and wherever it has
 * been the sky keeps the colour. So the bow is painted by finding the angle, and only there.
 */
import { sampleProfile, type RainbowProfile } from '../rainbow-optics'
import { clamp, coneDirection, dot, smoothstep, sunlightDirection, type Camera, type Vec3 } from '../rainbow-scene'

export type Spot = {
  /** Degrees from the direction of your shadow. */
  deg: number
  /** Round it: 0 is straight up, in degrees. */
  round: number
}
export const FIRST: Spot = { deg: 24, round: 38 }
const DEG = Math.PI / 180

export function spotAt(camera: Camera, sun: number, x: number, y: number): Spot {
  const way = camera.ray(x, y), h = sun * DEG
  const up: Vec3 = [Math.sin(h), Math.cos(h), 0]
  return {
    deg: Math.acos(clamp(dot(way, sunlightDirection(sun)), -1, 1)) / DEG,
    round: Math.atan2(way[2], dot(way, up)) / DEG,
  }
}
export function pageAt(camera: Camera, sun: number, { deg, round }: Spot): [number, number] | null {
  const way = coneDirection(sun, deg, round), eye = camera.position
  const at = camera.project([eye[0] + way[0] * 50, eye[1] + way[1] * 50, eye[2] + way[2] * 50])
  return at && [at[0], at[1]]
}

/** What the drop sends to the eye: a colour at full strength, and how strong it is. */
export function sends(profile: RainbowProfile, deg: number): { rgb: [number, number, number]; level: number } {
  const all: [number, number, number] = [0, 0, 0]
  sampleProfile(profile, deg, all)
  const at = clamp(Math.round(deg / profile.stepDeg - .5), 0, profile.red.length - 1)
  const wide = [profile.baseRed[at], profile.baseGreen[at], profile.baseBlue[at]]
  const gain = 1 + 1.5 * smoothstep(47, 50, deg)
  const rgb = all.map((v, k) => Math.max(v - wide[k] * .55, 0) * gain)
  const top = Math.max(...rgb, 1e-4)
  return { rgb: rgb.map(v => Math.round(255 * (v / top) ** (1 / 2.2))) as [number, number, number], level: Math.min(1, (top * 1.5) ** .6) }
}

/** Where the drop has been, as a small picture of the page. */
export class Painted {
  readonly width = 192
  height = 108
  data = new Uint8Array(192 * 108)
  /** Goes up whenever the picture changes. */
  version = 0

  fit(width: number, height: number) {
    const next = Math.round(clamp(this.width * height / width, 48, 460))
    if (next === this.height) return
    this.height = next
    this.data = new Uint8Array(this.width * next)
    this.version++
  }
  clear() {
    this.data.fill(0)
    this.version++
  }
  /** A soft round stroke from one place to another, in shares of the page. */
  stroke(ax: number, ay: number, bx: number, by: number, radius: number) {
    const w = this.width, h = this.height, r = radius * w
    const steps = Math.max(1, Math.ceil(Math.hypot((bx - ax) * w, (by - ay) * h) / (r * .3)))
    for (let k = 0; k <= steps; k++) {
      const x = (ax + (bx - ax) * k / steps) * w, y = (ay + (by - ay) * k / steps) * h
      for (let j = Math.max(0, Math.floor(y - r)); j <= Math.min(h - 1, Math.ceil(y + r)); j++) {
        for (let i = Math.max(0, Math.floor(x - r)); i <= Math.min(w - 1, Math.ceil(x + r)); i++) {
          const level = 255 * (1 - smoothstep(r * .45, r, Math.hypot(i + .5 - x, j + .5 - y)))
          if (level > this.data[j * w + i]) this.data[j * w + i] = level
        }
      }
    }
    this.version++
  }
}

export function drawProbe(ctx: CanvasRenderingContext2D, options: {
  camera: Camera; sun: number; spot: Spot; profile: RainbowProfile; alpha: number; still: boolean; time: number; shadow: string
}) {
  const { camera, sun, spot, profile, alpha, time, still } = options
  const at = pageAt(camera, sun, spot), centre = pageAt(camera, sun, { deg: 0, round: 0 })
  if (!at || !centre || alpha < .01) return
  const { width, height } = camera, small = Math.min(width, height) < 520, r = small ? 25 : 34
  const { rgb, level } = sends(profile, spot.deg), tone = (a: number) => `rgba(${rgb.join(', ')}, ${a})`
  const [x, y] = at, [cx, cy] = centre, long = Math.hypot(x - cx, y - cy) || 1, ux = (x - cx) / long, uy = (y - cy) / long
  ctx.save()
  ctx.globalAlpha = alpha
  // From your shadow out to the drop: this is the angle that counts.
  ctx.setLineDash([5, 7])
  ctx.lineWidth = 1.5
  ctx.strokeStyle = 'rgba(255, 236, 196, .78)'
  ctx.beginPath()
  ctx.moveTo(cx + ux * 10, cy + uy * 10)
  ctx.lineTo(x - ux * (r + 4), y - uy * (r + 4))
  ctx.stroke()
  ctx.setLineDash([])
  ctx.beginPath()
  ctx.arc(cx, cy, 5, 0, Math.PI * 2)
  ctx.fillStyle = 'rgba(255, 236, 196, .95)'
  ctx.fill()

  // The light it sends.
  if (level > .03) {
    ctx.globalCompositeOperation = 'lighter'
    const beat = still ? 1 : 1 + .05 * Math.sin(time * 3)
    const glow = ctx.createRadialGradient(x, y, r * .5, x, y, r * 3.4 * beat)
    glow.addColorStop(0, tone(.62 * level))
    glow.addColorStop(.35, tone(.2 * level))
    glow.addColorStop(1, tone(0))
    ctx.fillStyle = glow
    ctx.fillRect(x - r * 4, y - r * 4, r * 8, r * 8)
    ctx.globalCompositeOperation = 'source-over'
  }
  const water = ctx.createRadialGradient(x - r * .12, y + r * .34, r * .06, x, y, r)
  water.addColorStop(0, 'rgba(236, 241, 240, .7)')
  water.addColorStop(.55, 'rgba(126, 140, 143, .5)')
  water.addColorStop(.9, 'rgba(32, 39, 42, .74)')
  water.addColorStop(1, 'rgba(226, 235, 236, .9)')
  ctx.beginPath()
  ctx.arc(x, y, r, 0, Math.PI * 2)
  ctx.fillStyle = water
  ctx.fill()
  if (level > .03) {
    const lit = ctx.createRadialGradient(x, y, 0, x, y, r * .96)
    lit.addColorStop(0, `rgba(${rgb.map(v => Math.round(v * .6 + 102)).join(', ')}, ${Math.min(1, level * 1.15)})`)
    lit.addColorStop(.55, tone(.92 * level))
    lit.addColorStop(1, tone(.3 * level))
    ctx.fillStyle = lit
    ctx.fill()
  }
  ctx.lineWidth = 1.5
  ctx.strokeStyle = 'rgba(244, 249, 248, .85)'
  ctx.stroke()
  ctx.beginPath()
  ctx.ellipse(x - r * .38, y - r * .46, r * .2, r * .11, -.7, 0, Math.PI * 2)
  ctx.fillStyle = 'rgba(255, 255, 255, .9)'
  ctx.fill()

  const text = (value: string, tx: number, ty: number, size: number, colour: string, align: CanvasTextAlign) => {
    ctx.font = `680 ${size}px Manrope, system-ui, sans-serif`
    ctx.textAlign = align
    ctx.textBaseline = 'middle'
    ctx.lineJoin = 'round'
    ctx.lineWidth = 4
    ctx.strokeStyle = 'rgba(10, 13, 14, .6)'
    ctx.strokeText(value, tx, ty)
    ctx.fillStyle = colour
    ctx.fillText(value, tx, ty)
  }
  const right = x + r + 74 < width
  text(`${Math.round(spot.deg)}°`, right ? x + r + 12 : x - r - 12, y, small ? 21 : 28, '#ffeec6', right ? 'left' : 'right')
  if (cy < height * .9) text(options.shadow, cx + 14, cy + 2, small ? 12 : 14, '#ffeec6', 'left')
  ctx.restore()
}
