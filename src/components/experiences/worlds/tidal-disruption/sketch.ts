import { edgeOfShadow } from './lens'
import type { Shot, V3 } from './scene'
import { ease, POINTS } from './tide'

function unit(x: number, y: number, z: number): V3 {
  const d = Math.hypot(x, y, z)
  return [x / d, y / d, z / d]
}

/** Inner root of the same effective potential used in the 3D shader. */
export function sectionRadius(x: number, z: number, tide: number) {
  const f = (x * x / 2 - z * z / 6) * (8 / 27) * tide
  let low = .9, high = 1.5
  for (let i = 0; i < 14; i++) {
    const s = (low + high) / 2
    if (1 + f * s ** 3 > s) low = s
    else high = s
  }
  return (low + high) / 2
}

/**
 * A labelled orbital diagram for browsers without floating-point WebGL2
 * targets. It follows the same camera, clock, mass and computed trajectories.
 * Only the shadow uses relativistic optics. The disc is shown in projection.
 */
export class Sketch {
  private readonly pen: CanvasRenderingContext2D
  fade = 0

  constructor(canvas: HTMLCanvasElement) {
    const pen = canvas.getContext('2d', { alpha: false })
    if (!pen) throw new Error('No 2D canvas available')
    this.pen = pen
  }

  draw({ cam, tan, eye, from, lines, values, hole, time, guides }: Shot) {
    const ctx = this.pen, { width: w, height: h } = ctx.canvas
    const px = h / (2 * tan[1])
    const scalar = (id: string) => values[id] as number
    const project = (x: number, y: number, z: number, angle = 0) => {
      const axis = (k: number) => cam[k] * x + cam[k + 1] * y + cam[k + 2] * z
      const d = axis(6) + Math.hypot(x, y, z) * Math.cos(angle)
      if (d <= .001) return null
      const k = px / d
      return { x: w / 2 + k * axis(0), y: h / 2 - k * axis(3), k }
    }
    ctx.fillStyle = '#060912'
    ctx.fillRect(0, 0, w, h)
    ctx.save()
    ctx.globalAlpha = this.fade
    // Fixed star field. Keep the background motionless on slow devices.
    for (let i = 1; i < 360; i++) {
      const x = ((i * 3929) % 6869) / 6869, y = ((i * i * 397) % 9677) / 9677
      ctx.fillStyle = i % 6 ? '#a8c5dc66' : '#ffe9c5cc'
      ctx.fillRect(w * x, h * y, i % 9 ? 1 : 2, 1.6)
    }
    const gradient = (x: number, y: number, r: number, a: string, b: string) => {
      const g = ctx.createRadialGradient(x, y, 0, x, y, r)
      g.addColorStop(0, a); g.addColorStop(1, b)
      ctx.fillStyle = g; ctx.fillRect(x - r, y - r, 2 * r, 2 * r)
    }
    const distance = Math.hypot(...eye)
    const angular = edgeOfShadow(distance / hole)
    const centre = project(-eye[0], -eye[1], -eye[2], angular)
    const orbit = scalar('uRing'), fuel = scalar('uRingLight'), disc = scalar('uDisc')
    // Split the annuli at the sky plane of the hole. The shadow covers the
    // far side, but nearby gas is in front of it. Keep both families alive
    // while the thin stream thickens into an accretion disc.
    const angle = Math.atan2(eye[1], eye[0])
    const drawRing = (front: boolean, thick: boolean) => {
      const power = thick ? Math.sqrt(disc) : fuel * .45
      if (power < .003) return
      const width = scalar('uRingWide'), gap = scalar('uGap')
      const inner = thick ? hole * scalar('uDiscIn') : orbit - .5 * width
      const outer = thick ? hole * scalar('uDiscOut') : orbit + .5 * width
      const samples = thick ? 60 : 21
      for (let i = 0; i < samples; i++) {
        const u = (i + .5) / samples
        const r = inner + (outer - inner) * (thick ? u * u : u)
        const phase = time * .9 / (1 + u * 3) + i * 2.399
        const strength = thick ? (1 - ease(.38, 1, u)) * .83 : Math.sin(Math.PI * u) * .42
        const start = angle + (front ? -.5 : .5) * Math.PI
        ctx.beginPath()
        let draw = false
        for (let j = 0; j <= 88; j++) {
          const a = start + j * Math.PI / 88
          const d = r * (1 + .01 * Math.sin(a * 4 - phase) + .006 * Math.cos(a * 9 - phase * 2))
          const x = d * Math.cos(a), y = d * Math.sin(a)
          if (!thick && Math.hypot(x - orbit, y) < Math.max(16, gap * r * .65)) { draw = false; continue }
          const point = project(x - eye[0], y - eye[1], -eye[2])
          if (!point || Math.abs(point.x) > w * 4 || Math.abs(point.y) > h * 4) { draw = false; continue }
          if (draw) ctx.lineTo(point.x, point.y)
          else ctx.moveTo(point.x, point.y)
          draw = true
        }
        ctx.strokeStyle = i % 3 ? '#fca351' : '#fff1bf'
        ctx.globalAlpha = this.fade * power * strength
        ctx.lineWidth = Math.max(1, h * (thick ? .005 : .0014))
        ctx.stroke()
      }
    }
    drawRing(false, false)
    drawRing(false, true)
    if (centre) {
      const r = centre.k * distance * Math.sin(angular)
      ctx.globalAlpha = this.fade
      gradient(centre.x, centre.y, r * 1.35, '#e6ad62aa', '#ebbd8c00')
      ctx.fillStyle = '#010207'
      ctx.strokeStyle = '#ffe1ba9c'
      ctx.lineWidth = 1.5
      ctx.beginPath(); ctx.arc(centre.x, centre.y, r, 0, 2 * Math.PI)
      ctx.fill(); ctx.stroke()
    }
    for (const { points, lights, rgb, width } of guides ?? []) {
      ctx.strokeStyle = 'rgb(' + rgb.map(v => Math.round(255 * Math.sqrt(v))).join(' ') + ')'
      ctx.lineWidth = 1.2 * width * Math.max(1, h / 900)
      for (let i = 1; i < lights.length; i++) {
        ctx.globalAlpha = this.fade * Math.min(1, 1.3 * lights[i])
        ctx.beginPath()
        ctx.moveTo(w * (.5 + points[2 * i - 2] / 2), h * (.5 - points[2 * i - 1] / 2))
        ctx.lineTo(w * (.5 + points[2 * i] / 2), h * (.5 - points[2 * i + 1] / 2))
        ctx.stroke()
      }
    }
    drawRing(true, false)
    drawRing(true, true)
    const at = project(-from[0], -from[1], -from[2])
    if (!at) { ctx.restore(); return }
    const river = scalar('uRiver')
    if (river > .001) {
      // Draw each band once. Round caps on individual translucent segments
      // double-counted the light at every joint and made a string of beads.
      type Point = { x: number; y: number; width: number; phase: number }
      const trail: Point[] = []
      const paint = () => {
        if (trail.length < 2) return
        const strip = trail.map(({ width, phase, x, y }, j) => {
          const a = trail[Math.max(j - 1, 0)], b = trail[Math.min(j + 1, trail.length - 1)]
          const len = Math.max(.001, Math.hypot(b.x - a.x, b.y - a.y))
          return { x, y, dx: width * (a.y - b.y) / len, dy: width * (b.x - a.x) / len, phase }
        })
        const ribbon = (half: number, color: string, alpha: number, weave = 0) => {
          ctx.fillStyle = color
          ctx.globalAlpha = this.fade * river * alpha
          ctx.beginPath()
          for (const dir of [1, -1]) {
            for (let j = 0; j < strip.length; j++) {
              const p = strip[dir > 0 ? j : strip.length - 1 - j]
              const shift = weave ? .24 * Math.sin(p.phase + weave) : 0
              const f = shift + half * dir
              ctx.lineTo(p.x + f * p.dx, p.y + f * p.dy)
            }
          }
          ctx.closePath(); ctx.fill()
        }
        ribbon(1.25, '#ff6927', .08)
        ribbon(.88, '#ff7228', .18)
        ribbon(.57, '#ff9739', .62)
        ribbon(.32, '#ffcd84', .72)
        ribbon(.16, '#fff5d0', .65)
        ribbon(.07, '#fffadf', .56, 1)
        ribbon(.046, '#ffd4a5', .62, 4)
      }
      for (let side = 0; side < 2; side++) {
        const base = 4 * side * POINTS
        for (let j = 0; j < POINTS; j++) {
          const q = base + 4 * j
          const p = project(lines[q] - from[0], lines[q + 1] - from[1], -from[2])
          if (!p || p.k > at.k * 8) break
          const prev = trail[trail.length - 1]
          const dist = prev ? Math.hypot(p.x - prev.x, p.y - prev.y) : 0
          if (dist > w * 1.5) break
          const behind = (lines[q] + orbit) * eye[0] + lines[q + 1] * eye[1] < 0
          if (behind && centre && Math.hypot(p.x - centre.x, p.y - centre.y) < centre.k * distance * Math.sin(angular)) {
            paint()
            trail.length = 0
            continue
          }
          if (prev && dist < .12) continue
          const start = 1 - (1 - scalar('uStar')) * (1 - ease(0, 5, j))
          const end = 1 - ease(.72, 1, j / (POINTS - 1))
          const width = Math.max(1.6, lines[q + 2] * p.k * 1.45) * start * end
          trail.push({ x: p.x, y: p.y, width, phase: j * .45 - time * 4 })
        }
        paint()
        trail.length = 0
      }
    }
    if (scalar('uStar') > 0) {
      ctx.globalAlpha = this.fade * scalar('uStar')
      const axes = values.uAxes as V3
      // Central section of the Roche surface facing the viewer. In units
      // of the three axes choose two perpendicular directions in this plane.
      const [nx, ny, nz] = unit(from[0] / axes[0], from[1] / axes[1], from[2] / axes[2])
      const [vx, vy, vz] = Math.hypot(ny, nz) < 1e-6 ? [0, 0, 1] : unit(0, -nz, ny)
      const ux = vy * nz - vz * ny, uy = vz * nx - vx * nz, uz = vx * ny - vy * nx
      const tide = scalar('uTide'), shear = scalar('uShear')
      const r = Math.max(.1, at.k * axes[1])
      const limb = new Path2D()
      let far = r, a = 0
      for (let i = 0; i < 128; i++) {
        const angle = i * Math.PI / 64, c = Math.cos(angle), s = Math.sin(angle)
        const x = ux * c + vx * s, y = uy * c + vy * s, z = uz * c + vz * s
        const k = sectionRadius(x, z, tide)
        const p = project(axes[0] * x * k - from[0], axes[1] * y * k - shear * (x * k / 1.35) ** 3 - from[1], axes[2] * z * k - from[2])
        if (!p) continue
        limb.lineTo(p.x, p.y)
        const reach = Math.hypot(p.x - at.x, p.y - at.y)
        if (reach > far) { far = reach; a = Math.atan2(p.y - at.y, p.x - at.x) }
      }
      limb.closePath()
      ctx.save()
      ctx.translate(at.x, at.y); ctx.rotate(a); ctx.scale(far / r, 1)
      gradient(0, 0, 2 * r, '#ffa23588', '#e9762300')
      ctx.restore()
      ctx.clip(limb)
      ctx.translate(at.x, at.y); ctx.rotate(a); ctx.scale(far / r, 1)
      const sun = ctx.createRadialGradient(0, 0, 0, 0, 0, r)
      sun.addColorStop(0, '#fff7c2')
      sun.addColorStop(.61, '#ffc162')
      sun.addColorStop(.9, '#fb792c')
      sun.addColorStop(1, '#e35324')
      ctx.fillStyle = sun
      ctx.fillRect(-r, -far, 2 * r, 2 * far)
    }
    ctx.restore()
  }
}
