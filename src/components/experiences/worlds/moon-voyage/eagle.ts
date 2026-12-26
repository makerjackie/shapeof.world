/** Details lost from the decimated Eagle mesh. Coordinates are measured on the packed
 * hull; the front porch points toward +Z. See Apollo 11 Press Kit, LM exterior. */
import * as T from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { Kit, looks, put, type Look } from './kit'
import { dice, vec } from './math'

const mylar: Look = [0.026, 0.023, 0.019, 0.17, 0.46, 0.12]
const alloy: Look = [0.36, 0.35, 0.32, 0.61, 0.38, 0.04]
const pane: Look = [0.009, 0.022, 0.029, 0.55, 0.115, 0]
const edge: Look = [0.66, 0.62, 0.56, 0.64, 0.42, 0]
const tape: Look = [0.67, 0.345, 0.078, 0.93, 0.42, 0.33]

function triangularWindow(k: Kit, sign: number) {
  const pt = (x: number, y: number, z: number) => vec(0.045 + x * sign, y, z)
  const corners = [pt(0.48, 5.21, 1.88), pt(1.41, 5.01, 1.814), pt(0.63, 5.78, 2.09)]
  const centre = corners[0].clone().add(corners[1]).add(corners[2]).multiplyScalar(1 / 3)
  function face(inset: number, offset: number, tint: Look) {
    const points = corners.map(p => p.clone().lerp(centre, inset).add(vec(0, 0, offset)))
    const tri = new T.BufferGeometry().setFromPoints(points)
    tri.computeVertexNormals()
    k.add(tint, tri)
    return points
  }
  face(-0.13, 0, mylar)
  const rim = face(0.025, 0.014, alloy)
  face(0.17, 0.029, pane)
  for (let i = 0; i < 3; i++) {
    const p = rim[i], q = rim[(i + 1) % 3]
    k.rod(edge, p, q, 0.011, 5)
    for (let j = 1; j < 5; j++) k.add(looks.steel, new T.SphereGeometry(0.013, 5, 4), put(...p.clone().lerp(q, j / 5).toArray()))
  }
  const lower = pt(1.36, 4.96, 1.806)
  k.rod(looks.steel, lower, pt(0.64, 4.96, 1.806), 0.016)
  k.rod(looks.dark, lower, pt(1.17, 4.37, 1.807), 0.012)
  k.rod(looks.steel, pt(0.785, 4.33, 1.80), pt(1.17, 4.37, 1.807), 0.014)
  // Thermal blankets on each side of the hatch and around the ladder.
  k.box(mylar, 0.58, 0.19, 0.035, 0.05 + sign * 0.965, 4.78, 1.794)
  k.box(alloy, 0.26, 0.102, 0.025, 0.05 + sign * 1.03, 4.78, 1.82)
  k.box(mylar, 0.91, 0.27, 0.06, 0.03 + sign * 0.63, 3.02, 2.225)
  for (const x of [0.34, 1.04]) k.rod(tape, pt(x, 1.3, 2.23), pt(x, 3.14, 2.23), 0.035, 5)
  for (const y of [1.45, 2.37, 2.86]) k.rod(tape, pt(0.34, y, 2.228), pt(1.14, y, 2.228), 0.019, 5)
  k.rod(looks.steel, pt(0.62, 4.06, 2.14), pt(0.68, 4.53, 2.29), 0.022)
  k.rod(looks.steel, pt(0.68, 4.53, 2.29), pt(0.62, 4.64, 1.79), 0.022)
}

export function cabin(hull: T.BufferGeometry) {
  const k = new Kit()
  for (const sign of [-1, 1]) triangularWindow(k, sign)
  const hatch = put(0.05, 4.28, 1.93, 0.144)
  const panel = (tint: Look, x: number, y: number, z: number, w: number, h: number, d: number) =>
    k.add(tint, new T.BoxGeometry(w, h, d), hatch.clone().multiply(put(x, y, z)))
  panel(mylar, 0, 0, 0, 0.82, 0.84, 0.042)
  panel(edge, 0, 0, 0.022, 0.782, 0.79, 0.04)
  panel(alloy, 0, 0, 0.048, 0.701, 0.72, 0.028)
  panel(looks.white, 0, 0.185, 0.073, 0.32, 0.088, 0.013)
  panel(looks.red, 0, 0.185, 0.081, 0.27, 0.032, 0.008)
  panel(looks.steel, 0.25, -0.08, 0.096, 0.062, 0.22, 0.06)
  panel(looks.dark, 0.18, 0, 0.121, 0.19, 0.048, 0.04)
  for (const y of [-0.31, 0, 0.31]) panel(looks.steel, -0.39, y, 0.065, 0.094, 0.095, 0.063)
  // Docking tunnel and the capture rim make contact at y = 7.05.
  k.turned(alloy, [[0.51, 6.43], [0.46, 6.67], [0.418, 6.79], [0.417, 6.97], [0.46, 7.01], [0.46, 7.05], [0.32, 7.05]], 36)
  k.turned(mylar, [[0, 6.86], [0.325, 6.9], [0.32, 7.05]], 32)
  for (let i = 0; i < 12; i++) {
    const a = i * Math.PI / 6
    k.box(looks.steel, 0.069, 0.145, 0.079, Math.sin(a) * 0.423, 6.89, Math.cos(a) * 0.423, 0, a)
  }
  // Keep a single indexed draw, also used for the cutaway, shadow mask and folded legs.
  const extra = k.geometry()
  extra.setIndex(new T.BufferAttribute(Uint16Array.from({ length: extra.attributes.position.count }, (_, i) => i), 1))
  const mesh = mergeGeometries([hull, extra])!
  hull.dispose(); extra.dispose()
  return mesh
}

/** Split the indexed LM in metres, once. The porch, ladder, RCS plume
 * deflectors and their outriggers belong to the descent stage and reach
 * above the cabin floor. A single height cut slices through these parts.
 * Each connected set of triangles in the packed model stays on one side. */
export function splitEagle(hull: T.BufferGeometry) {
  const faces = hull.index!, { position: p, aSkin: skin } = hull.attributes
  const upper: number[] = [], lower: number[] = []
  for (let i = 0; i < faces.count; i += 3) {
    const a = faces.getX(i), b = faces.getX(i + 1), c = faces.getX(i + 2)
    const x = (p.getX(a) + p.getX(b) + p.getX(c)) / 3
    const z = (p.getZ(a) + p.getZ(b) + p.getZ(c)) / 3
    const u = p.getY(a), v = p.getY(b), w = p.getY(c)
    const panel = skin.getZ(a) > .10 && skin.getZ(a) < .20
    const cabin = Math.max(u, v, w) > 4.155 ||
      (Math.min(u, v, w) > 3.31 && (panel || ((u + v + w) / 3 > 3.81 && Math.hypot(x, z) < 2.275)))
    const to = cabin ? upper : lower
    to.push(a, b, c)
  }
  // Close the two formerly hidden faces. The nozzle fits into a central
  // recess in the octagonal deck until the staging bolts fire.
  const top = new Kit(), bottom = new Kit()
  const shield: Look = [.105, .092, .081, .51, .52, .38]
  top.turned(shield, [[.36, 3.34], [1.55, 3.35], [1.72, 3.48]], 12)
  top.turned(looks.bell, [[.35, 2.86], [.275, 2.99], [.116, 3.38], [.18, 3.51]], 32)
  top.turned(mylar, [[0, 3.31], [.104, 3.32], [.26, 2.99], [.333, 2.86]], 32)
  top.turned(alloy, [[.33, 2.86], [.355, 2.86], [.355, 2.89], [.334, 2.89]], 32)
  bottom.turned(looks.amber, [[2.28, 3.23], [2.285, 3.29], [1.14, 3.29]], 8, put(0, 0, 0, 0, Math.PI / 8))
  bottom.turned(shield, [[1.2, 3.24], [1.2, 3.32], [.51, 3.31], [.51, 2.49], [0, 2.43]], 32)
  for (let i = 0; i < 8; i++) {
    const a = (i + .5) * Math.PI / 4, d = vec(Math.sin(a), 0, Math.cos(a))
    bottom.rod(alloy, vec(0, 3.314, 0).addScaledVector(d, .55), vec(0, 3.318, 0).addScaledVector(d, 2.21), .024)
    if (i % 2 === 0) top.box(looks.dark, .16, .16, .16, d.x * 1.51, 3.4, d.z * 1.51, 0, a)
  }
  // Compact the two index sets so the moving stage gets valid bounds and
  // carries no copy of the landing gear in its vertex buffers.
  const finish = (indices: number[], k: Kit) => {
    const used: number[] = [], map = new Int32Array(p.count).fill(-1)
    const half = new T.BufferGeometry()
    half.setIndex(indices.map(i => {
      if (map[i] === -1) map[i] = used.push(i) - 1
      return map[i]
    }))
    for (const [name, attr] of Object.entries(hull.attributes)) {
      const buf = new T.BufferAttribute(new Float32Array(used.length * 3), 3)
      used.forEach((j, i) => buf.setXYZ(i, attr.getX(j), attr.getY(j), attr.getZ(j)))
      half.setAttribute(name, buf)
    }
    const cap = k.geometry()
    cap.setIndex(Array.from({ length: cap.attributes.position.count }, (_, i) => i))
    const merged = mergeGeometries([half, cap])!
    half.dispose(); cap.dispose()
    return merged
  }
  const ascent = finish(upper, top), descent = finish(lower, bottom)
  return { ascent, descent, dispose() { ascent.dispose(); descent.dispose() } }
}

/** The LM ascent blast tears scraps of insulation off the lower stage.
 * In vacuum the pieces carry on tumbling on ballistic arcs. Drive them by
 * elapsed mission time so seeking, pausing and playing backwards agree. */
export function insulation() {
  const rand = dice(1107), count = 198, marker = new T.Object3D()
  const scraps = Array.from({ length: count }, (_, i) => {
    const angle = Math.PI * 2 * rand(), speed = 6 + rand() * 20
    return {
      when: .01 + .38 * rand() ** 2, dx: Math.sin(angle), dz: Math.cos(angle),
      radius: 1.65 + .55 * rand(), speed, vy: -1.1 + 9 * rand(),
      size: (i < 8 ? .14 : .021) + .09 * rand() ** 3,
      width: .25 + rand() * .62, spin: (rand() - .5) * 33,
    }
  })
  const flecks = new T.InstancedMesh(
    new T.PlaneGeometry(), new T.MeshStandardMaterial({ side: T.DoubleSide, roughness: .24, metalness: .69 }), count)
  flecks.frustumCulled = false
  scraps.forEach((_, i) => flecks.setColorAt(i, new T.Color(i % 3 ? 0xffd685 : 0xe6ecec)))
  return {
    flecks,
    update(t: number, y: number) {
      flecks.visible = t > 0 && t < 12
      if (!flecks.visible) return
      flecks.position.y = y
      for (let i = 0; i < count; i++) {
        const q = scraps[i], age = t - q.when
        const height = 3.32 + q.vy * age - .811 * age * age
        const r = q.radius + age * q.speed
        marker.position.set(q.dx * r, height, q.dz * r)
        marker.rotation.set(i + q.spin * age, q.spin * age * .44, age * 11 + i)
        const size = age > 0 && height > 0 ? q.size : 0
        marker.scale.set(size, size * q.width, 1)
        marker.updateMatrix()
        flecks.setMatrixAt(i, marker.matrix)
      }
      flecks.instanceMatrix.needsUpdate = true
    },
    dispose() { flecks.removeFromParent(); flecks.dispose(); flecks.geometry.dispose(); flecks.material.dispose() },
  }
}
