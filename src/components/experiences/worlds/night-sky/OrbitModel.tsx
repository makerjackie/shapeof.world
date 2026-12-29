import { Body, HelioVector, SiderealTime } from 'astronomy-engine'
import { useEffect, useRef } from 'react'
import { useExperienceI18n } from '~/i18n/experience'
import { earthSurface, sphere } from './earth'
import { ecliptic } from './orbitBasis'

// Orthographic view from above the north ecliptic pole. Use Earth's actual
// heliocentric vector for the illuminated hemisphere and the outward sightline.
function model(canvas: HTMLCanvasElement, map: ImageData, ms: number) {
  const ctx = canvas.getContext('2d')!
  ctx.clearRect(0, 0, 600, 516)
  const p = HelioVector(Body.Earth, new Date(ms))
  const [x, y] = ecliptic(p.x, p.y, p.z)
  const d = Math.hypot(x, y),
    u = x / d,
    v = y / d,
    cx = 300,
    cy = 258
  const ex = cx + 165 * x,
    ey = cy - 165 * y
  ctx.save()
  ctx.translate(cx, cy)
  ctx.beginPath()
  ctx.arc(0, 0, 165, 0, Math.PI * 2)
  ctx.lineWidth = 1.4
  ctx.strokeStyle = '#f5e1b339'
  ctx.stroke()
  ctx.rotate(-Math.atan2(y, x))
  const view = ctx.createLinearGradient(184, 0, 268, 0)
  view.addColorStop(0, '#ffdb997e')
  view.addColorStop(1, '#ffc98000')
  ctx.fillStyle = view
  ctx.beginPath()
  ctx.moveTo(182, 0)
  ctx.lineTo(270, -32)
  ctx.lineTo(270, 32)
  ctx.fill()
  ctx.restore()
  // Down the ecliptic pole the terrestrial sub-view latitude is 66.56°.
  sphere(ctx, map, { lat: 66.56, lon: 270 - 15 * SiderealTime(p.t) }, ex, ey, 38, [-u, -v, 0], 0.106)
  const glow = ctx.createRadialGradient(cx, cy, 15, cx, cy, 133)
  glow.addColorStop(0, '#fff0ba')
  glow.addColorStop(0.17, '#ffbc5a72')
  glow.addColorStop(0.36, '#fe8d383f')
  glow.addColorStop(0.68, '#ff8b300d')
  glow.addColorStop(1, '#ff850100')
  ctx.fillStyle = glow
  ctx.fillRect(0, 0, 600, 516)
  const photosphere = ctx.createRadialGradient(cx - 4, cy - 6, 0, cx, cy, 31)
  photosphere.addColorStop(0, '#fffffb')
  photosphere.addColorStop(0.82, '#fff7d0')
  photosphere.addColorStop(1, '#ffbf53')
  ctx.beginPath()
  ctx.arc(cx, cy, 31, 0, Math.PI * 2)
  ctx.fillStyle = photosphere
  ctx.fill()
}
export default function OrbitModel({ ms }: { ms: number }) {
  const ref = useRef<HTMLCanvasElement>(null)
  const tx = useExperienceI18n()
  useEffect(() => {
    let cancelled = false
    earthSurface()
      .then(map => {
        if (!cancelled && ref.current) model(ref.current, map, ms)
      })
      .catch(() => {
        if (ref.current) ref.current.hidden = true
      })
    return () => {
      cancelled = true
    }
  }, [ms])
  return (
    <figure className="night-orbit">
      <canvas width={600} height={516} ref={ref} aria-label={tx('从上方看地球背光的一侧朝向哪里')} />
      <figcaption>{tx('大小和距离示意')}</figcaption>
    </figure>
  )
}
