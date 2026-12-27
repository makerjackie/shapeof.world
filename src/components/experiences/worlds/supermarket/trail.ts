import * as THREE from 'three'
import { BACK, BAYS, GATE, STOCK_Z, clamp, smooth } from './model'
import type { MarketSession } from './tour'

const point = (x: number, z: number, y = 0.13) => new THREE.Vector3(x, y, z)
const top = 2 * Math.PI
function path(x: number, full: boolean) {
  const f = full
    ? [
        point(-12.721, -9.55),
        point(-11.5, -9.55),
        point(-9.216, -9.55),
        point(-5.1, -9.55),
        point(-3.91, -9.77),
        point(-2.16, -10.036),
        point(-0.91, -10.106),
        point(-0.545, -9.904),
        point(-0.87, -9.61),
        point(-2.854, -9.314),
        point(GATE, -8.71),
      ]
    : [point(GATE, -9.55)]
  const curve = new THREE.CatmullRomCurve3([
    ...f,
    point(GATE, -7),
    point(GATE, -5.43),
    point(GATE + 0.187, -4.947),
    point(GATE + 0.69, STOCK_Z),
    point(x - 0.496, STOCK_Z),
    point(x - 0.122, STOCK_Z - 0.086),
    point(x, BACK + 0.67),
    point(x, BACK + 0.567, 1.12),
  ])
  return curve
}
export const returnTrip = path(BAYS[2], true)

// The first beat returns the carton by hand. Only then does it trace its
// route on the trolley, into cold storage and back to the receiving clerk.
export const traceProgress = (u: number) => clamp((u - 0.148) / 0.836)
export function tracedPoint(u: number) {
  const f = traceProgress(u)
  const v = returnTrip.getPointAt(1 - f)
  v.y = 0.904 + 0.14 * Math.sin(f * Math.PI) + 0.056 * Math.sin(6.283 * f)
  return v
}

export function createTrail() {
  const group = new THREE.Group()
  group.name = 'Milk route'
  const paint = (color: string, opacity = 1) =>
    new THREE.MeshBasicMaterial({ color, transparent: opacity < 1, opacity, depthWrite: opacity === 1 })
  const amber = paint('#ffb61d'),
    navy = paint('#563805', 0.78),
    lit = paint('#fff9be')
  const soft = paint('#ffdd4f', 0.35)
  const tracks = [returnTrip, ...BAYS.map((x) => path(x, false))].map((curve) => {
    const line = new THREE.Group()
    const border = new THREE.Mesh(new THREE.TubeGeometry(curve, 88, 0.094, 7, false), navy)
    const core = new THREE.Mesh(new THREE.TubeGeometry(curve, 88, 0.067, 7, false), amber)
    core.position.y = 0.05
    line.add(border, core)
    const dots = new THREE.InstancedMesh(new THREE.SphereGeometry(0.104, 10, 7), lit, 12)
    dots.frustumCulled = false
    line.add(dots)
    group.add(line)
    return { line, dots, curve }
  })
  const circle = new THREE.Mesh(new THREE.RingGeometry(0.42, 0.46, 44, 1, 0, top), lit)
  circle.rotation.x = -Math.PI / 2
  const halo = new THREE.Mesh(new THREE.RingGeometry(0.395, 0.697, 44, 1, 0, top), soft)
  halo.rotation.x = -Math.PI / 2
  const marker = new THREE.Group()
  marker.add(circle, halo)
  group.add(marker)
  const dashed = new THREE.MeshBasicMaterial({
    color: '#ffce48',
    transparent: true,
    opacity: 0.618,
    side: THREE.DoubleSide,
    depthWrite: false,
  })
  const goals = BAYS.map((x) => {
    const g = new THREE.Group()
    const segments = new THREE.InstancedMesh(new THREE.BoxGeometry(0.32, 0.024, 0.068), dashed, 25)
    let n = 0
    const m = new THREE.Matrix4()
    for (let i = 0; i < 12; i++)
      for (const sign of [-1, 1]) segments.setMatrixAt(n++, m.makeTranslation(-2.234 + i * 0.402, 0.045, sign * 0.624))
    segments.count = n
    g.add(segments)
    g.position.set(x, 0, BACK)
    group.add(g)
    return g
  })
  const m = new THREE.Matrix4(),
    p = new THREE.Vector3()
  return {
    group,
    update(v: MarketSession, seconds: number, guest?: { x: number; z: number }) {
      if (guest && v.detail === 'guest') {
        group.visible = marker.visible = true
        goals.forEach((g) => (g.visible = false))
        tracks.forEach((t) => (t.line.visible = false))
        marker.position.set(guest.x, 0.039, guest.z)
        halo.scale.setScalar(0.884 + 0.07 * Math.sin(seconds * 4))
        soft.opacity = 0.38
        return
      }
      const rewind = v.shot === 'rewind',
        layout = v.shot === 'layout'
      const show = (rewind && v.u > 0.167) || layout || v.shot === 'supply' || v.draggingTime
      group.visible = show && !v.detail
      if (!group.visible) return
      const index = rewind ? 0 : v.day.plan.bay + 1
      for (let j = 0; j < tracks.length; j++) tracks[j].line.visible = j === index
      const { curve, dots } = tracks[index]
      const n = rewind ? 11 : 6
      dots.count = n
      for (let i = 0; i < n; i++) {
        const f = ((i + ((seconds * 1.76) % 1)) / n) % 1
        curve.getPointAt(rewind ? 1 - f : f, p)
        p.y += 0.103
        const scale = 0.47 + 0.38 * Math.sin(f * Math.PI)
        m.makeScale(scale, scale, scale).setPosition(p)
        dots.setMatrixAt(i, m)
      }
      dots.instanceMatrix.needsUpdate = true
      marker.visible = rewind
      if (rewind) {
        const spot = tracedPoint(v.u)
        marker.position.set(spot.x, 0.172, spot.z)
        halo.scale.setScalar(0.73 + smooth((seconds * 0.66) % 1) * 0.77)
        soft.opacity = 0.45 * (1 - ((seconds * 0.66) % 1))
      }
      goals.forEach((goal, i) => {
        goal.visible = layout && v.day.plan.bay !== i
      })
    },
  }
}
