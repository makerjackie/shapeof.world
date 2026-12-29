import { Body, HelioVector, SiderealTime } from 'astronomy-engine'
import { useEffect, useRef, useState } from 'react'
import { useExperienceI18n } from '~/i18n/experience'
import { earthSurface, sphere } from './earth'
import { seasonalLens, shanghai } from './tour'
import { direction, skyAt } from './model'
import { ecliptic } from './orbitBasis'

// A radial fade along the field of view, with a second, angular fade
// across it. Cache the penumbra, not a screenshot of the positions.
let field: HTMLCanvasElement | undefined
function beam() {
  if (field) return field
  field = document.createElement('canvas')
  field.width = 280
  field.height = 374
  const ctx = field.getContext('2d')!
  const light = ctx.createImageData(field.width, field.height)
  for (let y = 0; y < field.height; y++) {
    for (let x = 0; x < field.width; x++) {
      const dy = y - field.height / 2
      const r = Math.hypot(x, dy) / field.width
      const t = dy / (17 + x * 0.638)
      if (r >= 1 || Math.abs(t) >= 1) continue
      const alpha = (1 - r * r) ** 2 * (1 - t ** 4) ** 2 * (1 - Math.abs(t) * 0.48)
      light.data.set([255, 209, 132, Math.round(alpha * 148)], 4 * (y * field.width + x))
    }
  }
  ctx.putImageData(light, 0, 0)
  return field
}

// Orthographic view from above the north ecliptic pole.
function model(canvas: HTMLCanvasElement, map: ImageData, ms: number, day: number, aspect: number) {
  const ctx = canvas.getContext('2d')!
  ctx.clearRect(0, 0, canvas.width, canvas.height)
  const p = HelioVector(Body.Earth, new Date(ms))
  const [x, y] = ecliptic(p.x, p.y, p.z)
  const d = Math.hypot(x, y),
    u = x / d,
    v = y / d,
    cx = canvas.width / 2,
    cy = canvas.height / 2
  const ex = cx + 165 * x,
    ey = cy - 165 * y
  // putImageData writes the transparent pixels of the whole stamp. Draw
  // the orbit and the penumbra behind this disk, never into its corners.
  sphere(ctx, map, { lat: 66.56, lon: 270 - 15 * SiderealTime(p.t) }, ex, ey, 38, [-u, -v, 0], 0.106)
  ctx.save()
  ctx.globalCompositeOperation = 'destination-over'
  ctx.translate(cx, cy)
  ctx.beginPath()
  ctx.arc(0, 0, 165, 0, Math.PI * 2)
  ctx.lineWidth = 1.4
  ctx.strokeStyle = '#f5e1b339'
  ctx.stroke()
  // Project this evening's actual optical axis back through the inverse
  // horizon matrix into the same J2000 ecliptic plane as Earth.
  const view = seasonalLens(day, aspect)
  const ray = direction(view.az, view.alt)
  const rot = skyAt(new Date(ms), shanghai.lat, shanghai.lon).rotation
  const axis = (i: number) => ray[0] * rot[i] + ray[1] * rot[i + 1] + ray[2] * rot[i + 2]
  const [sx, sy] = ecliptic(axis(0), axis(3), axis(6))
  ctx.translate(ex - cx, ey - cy)
  ctx.rotate(-Math.atan2(sy, sx))
  ctx.drawImage(beam(), 0, -169, 297, 338)
  ctx.restore()
  const glow = ctx.createRadialGradient(cx, cy, 15, cx, cy, 133)
  glow.addColorStop(0, '#fff0ba')
  glow.addColorStop(0.17, '#ffbc5a72')
  glow.addColorStop(0.36, '#fe8d383f')
  glow.addColorStop(0.68, '#ff8b300d')
  glow.addColorStop(1, '#ff850100')
  ctx.fillStyle = glow
  ctx.fillRect(cx - 135, cy - 135, 270, 270)
  const photosphere = ctx.createRadialGradient(cx - 4, cy - 6, 0, cx, cy, 31)
  photosphere.addColorStop(0, '#fffffb')
  photosphere.addColorStop(0.82, '#fff7d0')
  photosphere.addColorStop(1, '#ffbf53')
  ctx.beginPath()
  ctx.arc(cx, cy, 31, 0, Math.PI * 2)
  ctx.fillStyle = photosphere
  ctx.fill()
}
export default function OrbitModel({ ms, day }: { ms: number; day: number }) {
  const ref = useRef<HTMLCanvasElement>(null)
  const [aspect, setAspect] = useState(0)
  const tx = useExperienceI18n()
  useEffect(() => {
    const stage = ref.current!.closest('.wk')!
    const observer = new ResizeObserver(() => {
      if (stage.clientHeight) setAspect(stage.clientWidth / stage.clientHeight)
    })
    observer.observe(stage)
    return () => observer.disconnect()
  }, [])
  useEffect(() => {
    if (!aspect || !ref.current?.clientWidth) return
    let cancelled = false
    const refCanvas = ref.current!
    earthSurface()
      .then(map => {
        if (!cancelled) model(refCanvas, map, ms, day, aspect)
      })
      .catch(() => {
        if (ref.current) ref.current.hidden = true
      })
    return () => {
      cancelled = true
    }
  }, [ms, day, aspect])
  return (
    <figure className="night-orbit">
      <canvas width={910} height={910} ref={ref} aria-label={tx('从上方看地球背光的一侧朝向哪里') + ' · ' + tx('大小和距离示意')} />
      <figcaption>{tx('夜里朝着这边')}</figcaption>
    </figure>
  )
}
