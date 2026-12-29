import { readBoolean, readNumber, readOption } from '~/lib/share-state'
import { rainbowAngleDeg, waterRefractiveIndex } from './rainbow-optics'
import {
  CURTAIN_HALF_WIDTH_M, CURTAIN_TOP_M, EYE_HEIGHT_M, bowPointOnCurtain, clamp, smoothstep, sunlightDirection,
  type Camera, type Vec3,
} from './rainbow-scene'

export const STEPS = ['bows', 'once', 'angle', 'twice', 'paint', 'gap', 'sun', 'aim', 'mist', 'walk'] as const
export type StepId = (typeof STEPS)[number]

export function readStep(state: Record<string, string>) {
  const named = readOption(state, 'step', STEPS, 'bows')
  // The old opening was the fixed sightline. Links from the elements world still use it.
  return named === 'bows' && Number.isFinite(readNumber(state, 'sun', NaN)) ? 'aim' : named
}

export const readWalk = (state: Record<string, string>) => ({
  forward: readNumber(state, 'forward', 0, { min: -70, max: 80 }),
  right: readNumber(state, 'right', 0, { min: -150, max: 150 }),
  full: readBoolean(state, 'full', false),
  eye: readBoolean(state, 'eye', false),
})

const start: Vec3 = [0, EYE_HEIGHT_M, 0]
const angle = rainbowAngleDeg(waterRefractiveIndex(550), 1)

/** Both rays are to the top of the primary, in the same stationary curtain.
 * The first survives as a comparison, never as a second source for the current eye. */
export function walkRays(eye: Vec3, sun: number) {
  const drop = bowPointOnCurtain(eye, sun, angle, 0)
  if (!drop || Math.abs(drop[2]) > CURTAIN_HALF_WIDTH_M || drop[1] > CURTAIN_TOP_M || drop[1] < 0) return []
  const rays = [{ eye, drop }]
  if (eye[0] || eye[2]) {
    const before = bowPointOnCurtain(start, sun, angle, 0)
    if (before) rays.push({ eye: start, drop: before })
  }
  return rays
}

export function drawWalk(ctx: CanvasRenderingContext2D, camera: Camera, eye: Vec3, sun: number, alpha: number, shadow: string) {
  if (alpha < .01) return
  const origin = camera.project(eye)
  if (!origin) return
  const [current, before] = walkRays(eye, sun)
  const [x, y] = origin
  const span = Math.min(camera.width, camera.height)
  const [ax, ay] = sunlightDirection(sun)
  const axis = camera.project([eye[0] + ax * 20, eye[1] + ay * 20, eye[2]])
  if (!axis) return
  const down = Math.atan2(axis[1] - y, axis[0] - x)
  const length = Math.min(camera.width - x - 14, span * .36)
  const gold = '#ffda87'
  ctx.save()
  ctx.lineCap = 'round'
  ctx.shadowColor = '#0b0c17'
  ctx.shadowBlur = 5
  ctx.globalAlpha = alpha
  const line = (a: number, b: number, c: number, d: number) => {
    ctx.beginPath()
    ctx.moveTo(a, b)
    ctx.lineTo(c, d)
    ctx.stroke()
  }
  if (before) {
    const a = camera.project(before.eye), b = camera.project(before.drop)
    if (a && b) {
      ctx.globalAlpha = alpha * .72 * smoothstep(0, 2, Math.hypot(eye[0], eye[2]))
      ctx.strokeStyle = '#f3f7ff'
      ctx.lineWidth = 1.5
      line(a[0], a[1], b[0], b[1])
      ctx.beginPath()
      ctx.arc(a[0], a[1], 2, 0, 2 * Math.PI)
      ctx.moveTo(b[0] + 4, b[1])
      ctx.arc(b[0], b[1], 4, 0, 2 * Math.PI)
      ctx.stroke()
    }
  }
  ctx.globalAlpha = alpha
  ctx.lineWidth = 1.6
  ctx.strokeStyle = '#fff5da'
  ctx.setLineDash([5, 5])
  line(x, y, x + length * Math.cos(down), y + length * Math.sin(down))
  ctx.setLineDash([])
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.font = '600 13px Manrope, system-ui, sans-serif'
  ctx.fillStyle = '#fff5da'
  const lx = Math.min(camera.width - 62, x + length * .62), ly = y + (lx - x) * Math.tan(down) + 17
  ctx.lineWidth = 3
  ctx.strokeStyle = '#151821aa'
  ctx.strokeText(shadow, lx, ly)
  ctx.fillText(shadow, lx, ly)
  const drop = current && camera.project(current.drop)
  if (drop) {
    const [dx, dy] = drop
    const up = Math.atan2(dy - y, dx - x)
    ctx.strokeStyle = gold
    ctx.lineWidth = 2.5
    line(x, y, dx, dy)
    ctx.beginPath()
    ctx.arc(dx, dy, 5, 0, Math.PI * 2)
    ctx.fillStyle = gold
    ctx.fill()
    ctx.beginPath()
    ctx.arc(dx, dy, 8, 0, Math.PI * 2)
    ctx.lineWidth = 1
    ctx.stroke()
    const radius = clamp(span * .105, 32, 85)
    if (Math.hypot(dx - x, dy - y) > radius + 32) {
      ctx.beginPath()
      ctx.lineWidth = 1.5
      ctx.arc(x, y, radius, up, down)
      ctx.stroke()
      const mid = (down + up) / 2
      ctx.font = '700 16px Manrope, system-ui, sans-serif'
      ctx.fillStyle = '#fff3c9'
      ctx.strokeStyle = '#151821aa'
      ctx.lineWidth = 3
      const label = Math.round(angle) + '°', tx = x + Math.cos(mid) * (radius + 24), ty = y + Math.sin(mid) * (radius + 24)
      ctx.strokeText(label, tx, ty)
      ctx.fillText(label, tx, ty)
    }
  }
  ctx.restore()
}
