/** Project the actual fixed-date positions onto the ecliptic. Distances use a single scale. */
import { useLayoutEffect, useMemo, useRef } from 'react'
import { useExperienceI18n } from '~/i18n/experience'
import { BODIES, PLANET_IDS } from './bodies'
import { HEIGHT as H, projection, WIDTH as W } from './chart'
import { elementsAt } from './elements'
import type { Flight } from './flight'
import type { Live } from './layout'
import { EARTH_MOON_KM, LIGHT } from './model'
import { orbitPathPoints } from './orbital-model'

const mapDots = ['sun', ...PLANET_IDS] as const
const pathOf = (points: Float32Array) => {
  const path = new Path2D()
  for (let i = 0; i < points.length; i += 3) path.lineTo(points[i], points[i + 2])
  path.closePath()
  return path
}

/** The chart is also available to the share card when almost nothing is visible at the real scale. */
export function FlightChart({ live, flight }: { live: Live; flight: Flight }) {
  const canvas = useRef<HTMLCanvasElement>(null), tx = useExperienceI18n()
  const day = live.today, { at, target } = flight, { eye } = live
  const orbits = useMemo(() => PLANET_IDS.map(id => ({ id, path: pathOf(orbitPathPoints(elementsAt(id, day), 96)) })), [day])
  const deep = !mapDots.some(id => eye.distanceToSquared(at[id]) < (BODIES[id].km / BODIES.earth.km * 35) ** 2)
  const following = target === 'jupiter' && flight.demo !== null && flight.demo > 1.6 && deep
    && eye.distanceTo(at.jupiter) > BODIES.jupiter.km / BODIES.earth.km * 300
  useLayoutEffect(() => {
    const travelTime = tx('光已飞行 {min} 分 {sec} 秒')
    let frame = 0
    const draw = () => {
      const g = canvas.current?.getContext('2d')
      if (!g) return
      g.setTransform(3, 0, 0, 3, 0, 0)
      g.clearRect(0, 0, W, H)
      const { focus, local, scale, reach, rotation, px, py, origin } = projection(flight, eye, following)
      const x = px(eye), y = py(eye)
      const dot = (x: number, y: number, r: number, tint: string) => {
        g.fillStyle = tint
        g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill()
      }
      g.save()
      g.translate(px(origin), py(origin)); g.rotate(-rotation)
      g.scale(scale, scale); g.lineWidth = .82 / scale
      if (local) {
        g.strokeStyle = '#d4edff60'
        g.beginPath(); g.arc(0, 0, EARTH_MOON_KM, 0, Math.PI * 2); g.stroke()
      } else for (const { id, path } of orbits) {
        if (at[id].length() > reach * 2.5) break
        g.strokeStyle = id === target ? '#ffcf846e' : id === 'earth' ? '#89cbff94' : '#cde5ff30'
        g.stroke(path)
      }
      g.restore()
      // Fade orbits at the chart boundary, retaining crisp points and type.
      g.save()
      g.globalCompositeOperation = 'destination-in'
      for (const fade of [g.createLinearGradient(0, 0, W, 0), g.createLinearGradient(0, 0, 0, H)]) {
        fade.addColorStop(0, '#0000'); fade.addColorStop(.11, '#000')
        fade.addColorStop(.89, '#000'); fade.addColorStop(1, '#0000')
        g.fillStyle = fade; g.fillRect(0, 0, W, H)
      }
      g.restore()
      const angle = -Math.PI / 2 - flight.yaw - rotation, fan = Math.min(.7, .34 * live.pose.zoom)
      g.save()
      g.translate(x, y); g.rotate(angle)
      const sweep = g.createRadialGradient(0, 0, 0, 0, 0, 79)
      sweep.addColorStop(0, '#6ceaff63'); sweep.addColorStop(1, '#6ceaff00')
      g.fillStyle = sweep; g.beginPath(); g.moveTo(0, 0); g.arc(0, 0, 79, -fan, fan); g.fill()
      g.restore()
      const labels: Array<{ left: number; y: number; right: number }> = []
      g.textBaseline = 'middle'
      if (following) {
        const from = px(at.earth)
        const ray = g.createLinearGradient(from, y, Math.max(from + .1, x), y)
        ray.addColorStop(0, '#75d4ff28'); ray.addColorStop(.86, '#75d4ff9d'); ray.addColorStop(1, '#e7ffff')
        g.strokeStyle = ray; g.lineWidth = 1.8
        g.beginPath(); g.moveTo(from, py(at.earth)); g.lineTo(x, y); g.stroke()
        g.textAlign = 'center'; g.font = '500 11px system-ui,sans-serif'; g.fillStyle = '#b8e9ff'
        const t = Math.round(flight.travelled / LIGHT)
        const elapsed = travelTime.replace('{min}', String(Math.floor(t / 60))).replace('{sec}', String(t % 60).padStart(2, '0'))
        const half = g.measureText(elapsed).width / 2, middle = H / 2 - 21
        labels.push({ left: W / 2 - half, right: W / 2 + half, y: middle })
        g.fillText(elapsed, W / 2, middle)
      }
      if (target) {
        g.strokeStyle = '#ffc466c2'; g.lineWidth = 1.25; g.setLineDash([3, 3])
        g.beginPath(); g.moveTo(x, y); g.lineTo(px(focus), py(focus)); g.stroke(); g.setLineDash([])
      }
      g.font = following ? '500 11px system-ui,sans-serif' : '500 13px system-ui,sans-serif'
      g.shadowColor = '#000'; g.shadowBlur = 10
      const bodies = local ? ['earth', 'moon'] as const : mapDots
      for (const id of bodies) {
        const a = px(at[id]), b = py(at[id])
        if (b < 3 || b > H - 3 || a < 6 || a > W - 6) continue
        const bright = id === target || id === 'sun' || id === 'earth' || id === 'moon'
        const colour = id === 'sun' || id === target ? '#ffcf7a' : id === 'earth' ? '#8acaff' : BODIES[id].tone
        if (bright) {
          g.shadowColor = colour; g.shadowBlur = 22
          dot(a, b, 3.7, colour)
          g.shadowColor = '#000'; g.shadowBlur = 8
        } else dot(a, b, 2, colour)
        if (!bright || (id !== target && id !== 'sun' && !local && Math.hypot(a - W / 2, b - H / 2) < 9)) continue
        const label = tx(BODIES[id].name), width = g.measureText(label).width
        const side = following && id !== 'sun' ? a - width / 2 : a >= W / 2 ? a + 10 : a - 10 - width, other = a >= W / 2 ? a - 10 - width : a + 10
        for (const [left, middle] of [[side, following && id !== 'sun' ? b + 17 : b], [other, b], [side, b + 16], [side, b - 16]]) {
          if (middle < 8 || middle > H - 6 || left < 2 || left + width > W - 2 || left < 54 && middle > H - 31) continue
          if (labels.some(r => Math.abs(r.y - middle) < 15 && left < r.right + 5 && left + width > r.left - 5)) continue
          if (Math.abs(middle - y) < 13 && x > left - 8 && x < left + width + 8) continue
          labels.push({ left, right: left + width, y: middle })
          g.textAlign = 'left'; g.fillText(label, left, middle)
          break
        }
      }
      g.save()
      g.translate(x, y); g.rotate(angle)
      g.fillStyle = '#bcf6ff'; g.strokeStyle = '#061629'; g.lineWidth = 1.15
      g.beginPath(); g.moveTo(8, 0); g.lineTo(-5, 5); g.lineTo(-2, 0); g.lineTo(-5, -5); g.closePath()
      g.fill(); g.stroke(); g.restore()
      g.textAlign = 'left'; g.fillStyle = '#b5c8dc'
      const unit = 10 ** Math.ceil(Math.log10(10 / scale))
      g.fillText(unit.toLocaleString('en-US') + (local ? ' km' : ' AU'), 10, H - 21)
      g.strokeStyle = '#b5c8dc'; g.lineWidth = 1
      g.beginPath(); g.moveTo(10, H - 13); g.lineTo(10, H - 9); g.lineTo(10 + unit * scale, H - 9); g.lineTo(10 + unit * scale, H - 13); g.stroke()
      if (following) frame = requestAnimationFrame(draw)
    }
    draw()
    return () => cancelAnimationFrame(frame)
  })
  return <canvas className="ss-flight-chart" data-following={following || undefined} data-deep={deep || undefined} aria-label={tx('从北面俯看轨道，蓝色箭头是你的航向')}
    ref={canvas} width={W * 3} height={H * 3} role="img" />
}
