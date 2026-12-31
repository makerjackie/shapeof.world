import * as T from 'three'
import {
  Batch,
  brass,
  bulb,
  enamel,
  finish,
  iron,
  ivory,
  nickel,
  oxblood,
  pine,
  seed,
  steel,
  TAU,
  white,
  type Finish,
  type Point,
} from './geometry'
import { Lamps } from './light'
import { CIRCLE, DROP, HILL_END, mix, type Rail } from './model'
import { GAUGE, lane, RAIL_RADIUS } from './train'

const red = finish(0xc1271c, 0.33, 0.16, 6),
  dark = finish(0x56372e, 0.68, 0, 1),
  lip = finish(0xea3829, 0.34, 0.15, 6)
const plinth = finish(0xae9b87, 0.81, 0, 4),
  ironBand = finish(0x704942, 0.38, 0.41, 3)

/** x along the ride, y normal to the track, z across it. */
export function onRail(rail: Rail, s: number, h = 0, z = 0): Point {
  const p = rail.at(s)
  return [p.x - Math.sin(p.angle) * h, p.y + Math.cos(p.angle) * h, z + lane(rail, s)]
}

function girder(b: Batch, rail: Rail, start: number, end: number, near: boolean) {
  const n = Math.ceil((end - start) / (near ? 0.22 : 0.56))
  const path = Array.from({ length: n + 1 }, (_, i) => {
    const s = mix(start, end, i / n),
      p = rail.at(s)
    return { ...p, z: lane(rail, s), dx: -Math.sin(p.angle), dy: Math.cos(p.angle) }
  })
  function strip(h: number, z: number, r: number, f: Finish, sides: number, from = 0, to = TAU) {
    const closed = to - from === TAU
    b.grid(
      n + 1,
      sides,
      (i, j) => {
        const p = path[i],
          a = mix(from, to, j / (closed ? sides : sides - 1)),
          offset = h + r * Math.cos(a)
        b.point([p.x + p.dx * offset, p.y + p.dy * offset, p.z + z + r * Math.sin(a)], f)
      },
      closed,
    )
  }
  for (const side of [-1, 1]) {
    strip(0, side * GAUGE, RAIL_RADIUS, enamel, near ? 20 : 10, 0.49, TAU - 0.49)
    strip(0, side * GAUGE, RAIL_RADIUS, nickel, near ? 6 : 3, -0.49, 0.49)
    strip(-0.43, side * 0.625, 0.077, red, near ? 9 : 6)
  }
  strip(-0.57, 0, 0.206, red, near ? 14 : 8)
  // Lower twin flanges carry the timber lift walk.
  if (near) {
    for (const side of [-1, 1]) strip(-0.21, side * 0.099, 0.032, iron, 7)
    strip(-0.239, -1.24, 0.095, dark, 8)
    strip(-0.239, -1.97, 0.095, dark, 8)
    for (const h of [0.348, 0.65, 0.994]) strip(h, -2.015, h < 0.9 ? 0.017 : 0.038, white, 7)
  }
}

function yoke(detail: boolean) {
  const b = new Batch()
  b.beam([0, -0.38, -0.83], [0, -0.38, 0.83], 0.147, 0.13, lip, detail ? 0.017 : 0)
  for (const dir of [-1, 1]) {
    const z = dir * GAUGE
    b.beam([0, -0.412, dir * 0.367], [0, -0.019, z - dir * 0.085], 0.124, 0.139, enamel, detail ? 0.013 : 0)
    b.beam([0, -0.032, z - dir * 0.17], [0, -0.025, z - dir * 0.04], 0.142, 0.087, enamel, detail ? 0.012 : 0)
    if (detail) {
      b.rod([0, -0.38, dir * 0.828], [0, -0.38, dir * 0.856], 0.061, oxblood, 10, true)
      b.rod([0, -0.38, dir * 0.854], [0, -0.38, dir * 0.88], 0.033, nickel, 6, true)
    }
  }
  return b.build()
}

function repeat(rail: Rail, start: number, end: number, spacing: number, geo: T.BufferGeometry, material: T.Material) {
  const count = Math.max(1, Math.floor((end - start) / spacing)),
    inst = new T.InstancedMesh(geo, material, count)
  const frame = new T.Matrix4()
  function place(travel = 0) {
    const pitch = (end - start) / count
    const delta = travel / pitch - Math.floor(travel / pitch)
    for (let i = 0; i < count; i++) {
      const s = mix(start, end, (i + delta) / count),
        p = rail.at(s)
      frame.makeRotationZ(p.angle).setPosition(p.x, p.y, lane(rail, s))
      inst.setMatrixAt(i, frame)
    }
    inst.instanceMatrix.needsUpdate = true
  }
  place(((end - start) / count) * 0.5)
  return Object.assign(inst, { place })
}

/** Each separate run can be rebuilt without touching its neighbours. */
export function rails(rail: Rail, start: number, end: number, material: T.Material, glow: T.ShaderMaterial, lift = false) {
  const b = new Batch(),
    lights = new Lamps(),
    group = new T.Group()
  let runChain: ((s: number) => void) | undefined
  girder(b, rail, start, end, lift)
  group.add(repeat(rail, start, end, lift ? 0.64 : 0.87, yoke(lift), material))
  for (let s = start + 0.29; s < end; s += lift ? 1.29 : 1.82) {
    const p = onRail(rail, s, -0.438, 0.726),
      q = onRail(rail, s, -0.438, 0.842)
    b.rod(p, q, 0.081, ironBand, lift ? 12 : 6)
    if (lift) {
      b.lathe(
        q,
        [0, 0, 1],
        [
          [-0.032, 0.079],
          [0.004, 0.083],
          [0.023, 0.081],
          [0.026, 0.058],
        ],
        brass,
        14,
      )
      b.lathe(
        q,
        [0, 0, 1],
        [
          [0.022, 0.058],
          [0.042, 0.066],
          [0.071, 0.061],
          [0.095, 0.041],
          [0.107, 0.015],
          [0.11, 0],
        ],
        bulb,
        14,
      )
    } else b.ball(q, [0.067, 0.067, 0.062], bulb, 6, 4)
    lights.add(onRail(rail, s, -0.438, lift ? 0.967 : 0.914), 1.36)
  }
  if (lift) {
    const steps = new Batch()
    steps.box([0, -0.074, -1.606], [0.232, 0.071, 0.899], pine, 0.006)
    for (const z of [-1.285, -1.946]) steps.rod([0, -0.048, z], [0, -0.03, z], 0.019, steel, 6)
    group.add(repeat(rail, start, end, 0.247, steps.build(), material))
    for (let s = start + 0.45; s < end; s += 1.8) {
      b.rod(onRail(rail, s, -0.22, -2.015), onRail(rail, s, 1.01, -2.015), 0.044, white, 8)
      b.beam(onRail(rail, s, -0.505, -0.5), onRail(rail, s, -0.305, -2.066), 0.098, 0.128, white)
      for (const z of [-GAUGE, GAUGE]) {
        const p = onRail(rail, s, 0, z),
          t = rail.at(s).angle
        b.lathe(
          p,
          [Math.cos(t), Math.sin(t), 0],
          [
            [-0.015, 0.087],
            [-0.01, 0.089],
            [0.01, 0.089],
            [0.015, 0.087],
          ],
          steel,
          14,
        )
      }
    }
    const chain = new Batch()
    for (const z of [-0.069, 0.069]) chain.box([0, -0.082, z], [0.211, 0.097, 0.031], steel, 0.014)
    chain.rod([0.085, -0.081, -0.111], [0.085, -0.081, 0.111], 0.041, iron, 8)
    chain.rod([0.085, -0.081, 0.109], [0.085, -0.081, 0.119], 0.026, nickel, 6)
    const links = repeat(rail, start, end, 0.218, chain.build(), material)
    group.add(links)
    const cog = new Batch()
    cog.rod([0, 0, -0.093], [0, 0, 0.093], 0.228, steel, 24, true)
    for (let i = 0; i < 11; i++) {
      const a = (TAU * i) / 11
      cog.beam([0.21 * Math.cos(a), 0.21 * Math.sin(a), 0], [0.293 * Math.cos(a), 0.293 * Math.sin(a), 0], 0.072, 0.071, iron, 0.009)
    }
    const drive = new T.Mesh(cog.build(), material)
    drive.position.set(...onRail(rail, 0, -0.342))
    group.add(drive)
    const shoe = new Batch()
    shoe.beam([-0.29, 0.302, 0], [0.019, -0.063, 0], 0.087, 0.078, steel, 0.012)
    shoe.beam([-0.297, 0.311, 0.216], [0.16, -0.104, 0.227], 0.082, 0.062, iron, 0.011)
    shoe.rod([-0.295, 0.308, -0.069], [-0.295, 0.308, 0.298], 0.076, brass, 10, true)
    const hook = new T.Mesh(shoe.build(), material)
    group.add(hook)
    runChain = (s: number) => {
      const p = rail.at(s)
      links.place(s)
      drive.rotation.z = -s / 0.263
      hook.position.set(p.x, p.y, 0)
      hook.rotation.z = p.angle
    }
    const ratchet = new Batch()
    ratchet.beam([-0.068, -0.177, 0.237], [0.078, -0.104, 0.237], 0.074, 0.088, brass)
    group.add(repeat(rail, start, end, 0.219, ratchet.build(), material))
  }
  group.add(new T.Mesh(b.build(), material), lights.build(glow))
  return Object.assign(group, { runChain })
}

/** Whitewashed timber bents, pairs of sway braces, dark cast shoes, fishplates and purlins. */
export function trestles(rail: Rail, start: number, end: number, mat: T.Material, lift = false) {
  const b = new Batch(),
    rand = seed(lift ? 42 : 152)
  const span = end - start,
    count = Math.max(1, Math.round(span / 4.7))
  type Post = { x: number; y: number; width: number }
  const posts: Post[] = []
  for (let i = 0; i < count; i++) {
    const s = start + (span * (i + 0.5)) / count
    const pos = onRail(rail, s, -0.804),
      x = pos[0],
      y = pos[1],
      width = 1.2 + y * 0.046
    posts.push({ x, y, width })
    const f = rand() > 0.68 ? ivory : white
    for (const dir of [-1, 1]) {
      const z = dir * width
      b.box([x, 0.13, z], [0.68, 0.55, 0.67], plinth, 0.05)
      b.box([x, 0.47, z], [0.381, 0.238, 0.36], iron, 0.032)
      b.beam([x, 0.48, z], [x, y, dir * 0.99], 0.247, 0.221, f, lift ? 0.014 : 0)
      b.beam([x, y - 0.94, dir * 1.04], [x, y, dir * 0.12], 0.158, 0.169, white)
      b.box([x, y - 0.16, dir * 1.114], [0.205, 0.39, 0.033], ironBand)
      if (lift && s >= -29) {
        b.beam([x - 0.567, y - 0.249, dir * 1.022], [x + 0.567, y - 0.249, dir * 1.022], 0.129, 0.182, white, 0.018)
        b.box([x, y - 0.176, dir * 1.146], [0.336, 0.456, 0.062], ironBand, 0.017)
        for (const dx of [-0.11, 0.11])
          for (const h of [-0.016, -0.326]) {
            b.rod([x + dx, y + h, dir * 1.177], [x + dx, y + h, dir * 1.222], 0.039, steel, 6, true)
          }
      }
      if (lift && s < -29)
        for (const v of [0.08, 0.266]) {
          b.rod([x, y - v, dir * 1.12], [x, y - v, dir * 1.165], 0.041, steel, 6, true)
        }
    }
    b.beam([x, y - 0.108, -1.27], [x, y - 0.108, 1.27], 0.228, 0.22, white, 0.02)
    b.rod([x, y - 0.05, 0], [x, y + 0.28, 0], 0.256, oxblood, 9)
  }
  const zAt = (p: Post, h: number) => mix(p.width, 0.99, h / p.y)
  for (let i = 0; i < posts.length - 1; i++) {
    const a = posts[i],
      c = posts[i + 1]
    const low = Math.min(a.y, c.y),
      high = Math.max(a.y, c.y)
    for (const dir of [-1, 1]) {
      const point = (p: Post, h: number, side = 1): Point => [p.x, h, dir * (zAt(p, h) + 0.16 * side)]
      for (let h = 0.75, k = 0; h < low - 0.45; h += 4.15, k++) {
        const top = Math.min(h + 4.15, low - 0.285)
        b.beam(point(a, h), point(c, h), 0.157, 0.114, white)
        if (top - h < 1.32) break
        b.beam(point(a, h, -1), point(c, top, -1), 0.127, 0.108, white)
        if ((i + k) % 2 === 0 || lift) b.beam(point(a, top, 1.63), point(c, h, 1.63), 0.115, 0.091, white)
        if (k % 2 === 0 && dir === 1) b.beam([a.x, h, -zAt(a, h)], [a.x, h, zAt(a, h)], 0.14, 0.13, white)
        if (lift && dir === 1 && h > 15) {
          b.box([a.x, h, zAt(a, h) + 0.25], [0.29, 0.26, 0.037], ironBand, 0.018)
          for (const dx of [-0.083, 0.083]) b.rod([a.x + dx, h, zAt(a, h) + 0.264], [a.x + dx, h, zAt(a, h) + 0.313], 0.039, steel, 6, true)
        }
      }
      if (high >= low + 0.5) b.beam(point(a, a.y - 0.25), point(c, c.y - 0.25), 0.184, 0.132, white)
    }
  }
  return new T.Mesh(b.build(), mat)
}

// The first loop begins at the end of the second hill. The other lead-in shrinks
// as the spiral opens out, keeping its first tie at the exit of the circle.
export function leadIn(rail: Rail) {
  return (rail.side === 1 ? HILL_END - CIRCLE : CIRCLE - DROP) - rail.at(0).x
}

/** Keep the struts on the outside of each passing car. A circular loop bulges out
 * much earlier than the spiral, so its highest attachment must move down too. */
export function loopLegs(rail: Rail) {
  const shape = 1 - (rail.at(0).k * rail.end) / TAU
  const legs: { foot: Point; top: Point; radius: number }[] = []
  for (const down of [false, true]) {
    const dir = down ? -1 : 1,
      side = rail.side * dir
    for (const t of [0.084, 0.159, 0.232, 0.286 + 0.045 * shape]) {
      const s = (down ? 1 - t : t) * rail.end
      const [x, y, z] = onRail(rail, s, -0.66)
      const cap = t > 0.27 ? 14.13 : t > 0.2 ? 12.45 : 10.83
      const far = Math.min(cap, dir * x + 0.44 + y * 0.232)
      for (const branch of [-1, 1]) {
        const dz = branch === 1 ? 1.24 + y * 0.154 : -0.69
        legs.push({
          foot: [dir * (far + branch * 0.4), 0, z + side * dz],
          top: [x, y, z + side * branch * 0.22],
          radius: t > 0.21 ? 0.217 : 0.149,
        })
      }
    }
  }
  return legs
}

export function loopSupports(rail: Rail, start: number, end: number, mat: T.Material) {
  const b = new Batch()
  loopLegs(rail).forEach(({ foot, top, radius }, i, legs) => {
    b.rod(foot, top, radius, white, 10)
    b.rod(foot, [foot[0], 0.46, foot[2]], 0.299, iron, 10, true)
    b.box([foot[0], 0.04, foot[2]], [1.02, 0.44, 1.02], plinth, 0.073)
    if (i % 2) {
      const [x, y, side] = top,
        z = (side + legs[i - 1].top[2]) * 0.5
      b.rod([x, y, z - 0.42], [x, y, z + 0.42], 0.26, red, 10, true)
    }
  })
  for (const down of [false, true]) {
    const reach = down ? end - rail.end : -start
    for (let d = 0.3; d < reach; d += 5.2) {
      const [x, y, z] = onRail(rail, down ? rail.end + d : -d, -0.675)
      b.beam([x, y, z - 0.89], [x, y, z + 0.89], 0.24, 0.217, white)
      for (const sign of [-1, 1]) {
        b.box([x, 0.185, z + sign * 0.89], [0.73, 0.42, 0.73], plinth, 0.04)
        b.rod([x, 0.291, z + sign * 0.89], [x, y, z + sign * 0.54], 0.166, white)
      }
    }
  }
  return new T.Mesh(b.build(), mat)
}
