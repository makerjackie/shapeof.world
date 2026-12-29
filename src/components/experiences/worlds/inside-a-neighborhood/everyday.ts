import * as T from 'three'
import { neighbours, HEIGHT, floorY, LEVELS, plan } from './plan'
import { floors } from './campus/blocks'
import { random } from './campus/seed'
import { carShapes, paints } from './campus/vehicle'
import { mat, softSpot } from './kit'
import { clockwork } from './windows'

/** Washing on the balconies: out after breakfast, in again before supper. */
export function laundry(parent: T.Object3D, small: boolean) {
  const rnd = random(90210)
  const shirt = new T.Shape([[-.17, -.6], [.17, -.6], [.17, -.17], [.27, -.27], [.36, -.17], [.17, 0], [.06, 0], [0, -.05], [-.06, 0], [-.17, 0], [-.36, -.17], [-.27, -.27], [-.17, -.17]].map(([x, y]) => new T.Vector2(x, y)))
  const trousers = new T.Shape([[-.17, -.92], [-.03, -.92], [0, -.36], [.03, -.92], [.17, -.92], [.16, 0], [-.16, 0]].map(([x, y]) => new T.Vector2(x, y)))
  const sheet = new T.Shape([[-.62, -1.05], [.62, -1.05], [.62, 0], [-.62, 0]].map(([x, y]) => new T.Vector2(x, y)))
  const lists: { x: number; y: number; z: number; tint: number }[][] = [[], [], []]
  const tints = [0xf3f0e8, 0xd9e2ea, 0xe9b7a5, 0x6d8fb0, 0xc95f4b, 0xe6c46a, 0x7fa191, 0xf3f0e8, 0x3f506a, 0xb9a5c4]
  const line = (x: number, y: number, z: number) => {
    if (rnd() > (small ? .3 : .42)) return
    let at = x - 1.7 + rnd() * .5
    while (at < x + 1.4) {
      const kind = rnd() < .16 ? 2 : rnd() < .4 ? 1 : 0
      const wide = [.62, .42, 1.3][kind]
      lists[kind].push({ x: at + wide / 2, y, z: z + (rnd() - .5) * .1, tint: tints[Math.floor(rnd() * tints.length)] })
      at += wide + .1 + rnd() * .14
      if (rnd() < .12) break
    }
  }
  for (let f = 2; f <= LEVELS; f++) for (const x of [.3, 11.7]) line(x, floorY(f) + 2.42, 5.36)
  neighbours.forEach(([x, , z], j) => { for (let i = 1; i < floors[j]; i++) for (const s of [-1, 1]) line(x + s * 5.15, .45 + i * HEIGHT + 2.4, z + 6.2 + 1.06) })
  const cloth = mat(0xffffff, .9, 0, { side: T.DoubleSide })
  cloth.userData.noBatch = true
  cloth.onBeforeCompile = s => {
    s.uniforms.uSeconds = clockwork.seconds
    s.vertexShader = 'uniform float uSeconds;\n' + s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
  float sway = sin(uSeconds * 1.7 + instanceMatrix[3].x * 1.9 + instanceMatrix[3].y * .7 + position.x * 2.);
  transformed.z -= position.y * (.09 + .13 * sway);
  transformed.y += abs(position.y) * .025 * sway;`)
  }
  const group = new T.Group(), at = new T.Matrix4(), c = new T.Color()
  ;[shirt, trousers, sheet].forEach((shape, k) => {
    const list = lists[k], m = new T.InstancedMesh(new T.ShapeGeometry(shape), cloth, list.length)
    list.forEach(({ x, y, z, tint }, i) => { m.setMatrixAt(i, at.makeTranslation(x, y, z)); m.setColorAt(i, c.setHex(tint)) })
    m.castShadow = !small
    m.computeBoundingSphere()
    m.raycast = () => {}
    group.add(m)
  })
  parent.add(group)
  return (hour: number, rain: number) => { const h = (hour % 24 + 24) % 24; group.visible = h > 7 && h < 17.8 && rain < 1 }
}

/** Cars on the street around the compound, keeping to the right. */
export function traffic(parent: T.Object3D, small: boolean) {
  const [x0, x1, z0, z1] = plan.site as [number, number, number, number]
  const route = (off: number) => {
    const r = 9, a: T.Vector3[] = [], w = (x1 - x0) / 2 + off, d = (z1 - z0) / 2 + off, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2
    for (let corner = 0; corner < 4; corner++) for (let i = 0; i <= 8; i++) {
      const q = Math.PI / 2 * (corner + i / 8)
      a.push(new T.Vector3(cx + (corner === 0 || corner === 3 ? 1 : -1) * (w - r) + Math.cos(q) * r, 0, cz + (corner <= 1 ? 1 : -1) * (d - r) + Math.sin(q) * r))
    }
    const c = new T.CurvePath<T.Vector3>()
    a.forEach((p, i) => c.add(new T.LineCurve3(p, a[(i + 1) % a.length])))
    const n = 700
    return { length: c.getLength(), points: c.getSpacedPoints(n), n }
  }
  // Seen from above, the inner lane runs clockwise in this mirror-free plan and the outer one against it.
  const lanes = [route(9), route(18)]
  const count = small ? 8 : 14, rnd = random(33), shapes = carShapes(false)
  const cars = Array.from({ length: count }, (_, i) => ({ lane: i % 2, from: rnd() * 560, speed: 7.5 + rnd() * 2.2, tint: paints[Math.floor(rnd() * paints.length)] }))
  const paint = mat(0xffffff, .3, .19, { vertexColors: true }), trim = mat(0xffffff, .22, .26, { vertexColors: true })
  const body = new T.InstancedMesh(shapes.body, paint, count), glass = new T.InstancedMesh(shapes.trim, trim, count)
  const beam = new T.MeshBasicMaterial({ color: 0xfff0c4, map: softSpot(), transparent: true, opacity: 0, depthWrite: false, blending: T.AdditiveBlending, toneMapped: false })
  const tail = new T.MeshBasicMaterial({ color: 0xff3a20, map: softSpot(), transparent: true, opacity: 0, depthWrite: false, blending: T.AdditiveBlending, toneMapped: false })
  const dark = new T.MeshBasicMaterial({ color: 0x15130f, map: softSpot(), transparent: true, opacity: .5, depthWrite: false })
  const flat = new T.PlaneGeometry().rotateX(-Math.PI / 2)
  const pools = new T.InstancedMesh(flat, beam, count), tails = new T.InstancedMesh(flat, tail, count), under = new T.InstancedMesh(flat, dark, count)
  const c = new T.Color(), at = new T.Object3D()
  cars.forEach((car, i) => body.setColorAt(i, c.setHex(car.tint)))
  for (const m of [body, glass, under, pools, tails]) { m.frustumCulled = false; m.raycast = () => {}; parent.add(m) }
  return (t: number, night: number) => {
    cars.forEach((car, i) => {
      const { length, points, n } = lanes[car.lane], way = car.lane ? -1 : 1
      const s = (((car.from + way * t * car.speed) % length) + length) % length / length * n
      const k = Math.floor(s), a = points[k], b = points[(k + 1) % n], f = s - k
      const x = a.x + (b.x - a.x) * f, z = a.z + (b.z - a.z) * f, yaw = Math.atan2((b.x - a.x) * way, (b.z - a.z) * way)
      const put = (m: T.InstancedMesh, ahead: number, y: number, w: number, l: number) => {
        at.position.set(x + Math.sin(yaw) * ahead, y, z + Math.cos(yaw) * ahead)
        at.rotation.y = yaw; at.scale.set(w, 1, l); at.updateMatrix(); m.setMatrixAt(i, at.matrix)
      }
      put(body, 0, -.07, 1, 1); put(glass, 0, -.07, 1, 1); put(under, 0, -.05, 2.9, 5.8)
      put(pools, 6.6, -.04, 4.4, 10); put(tails, -2.7, .1, 2, 1.5)
    })
    beam.opacity = night * .6; tail.opacity = night * .8
    pools.visible = tails.visible = night > .05
    for (const m of [body, glass, pools, tails, under]) m.instanceMatrix.needsUpdate = true
  }
}
