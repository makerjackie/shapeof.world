/** The two beds outside the scan. One continuous path is the centre line of
 * the cell we follow; the neighbouring vessels branch out and reunite. */
import * as T from 'three'
import { beat } from './beat'
import type { Pose, Route } from './model'

export type Bed = 'lungs' | 'body'
type Vertex = { p: T.Vector3; at: number; radius: number }
type Offset = { x: number; y: number; z: number }

/** The scanned vessels move up to a centimetre where they join the two
 * circuits. Carry this motion out into each root, fading to zero at its forks.
 * Both the marker and the tube vertices use these same weights. */
type Joint = { squeeze: T.Vector3; kick: T.Vector3; route: Route }
export type Roots = { first: Joint; last: Joint }

export function rootsBetween(from: Route, to: Route): Roots {
  const joint = (route: Route, offset: number): Joint => ({
    squeeze: new T.Vector3().fromArray(route.s, offset),
    kick: new T.Vector3().fromArray(route.k, offset),
    route,
  })
  return { first: joint(from, from.p.length - 3), last: joint(to, 0) }
}
const weight = (x: number) => 1 - T.MathUtils.smoothstep(x, 0, .16)

export function moveRoot(point: T.Vector3, roots: Roots, t: number, pose: Pose) {
  const joint = t < .5 ? roots.first : roots.last
  const amount = weight(Math.min(t, 1 - t))
  return point.addScaledVector(joint.squeeze, amount * pose.squeeze).addScaledVector(joint.kick, amount * pose.kick)
}

const TAU = 2 * Math.PI
const smooth = (x: number) => x * x * (3 - 2 * x)
const vec = (x: number, y: number, z: number) => new T.Vector3(x, y, z)

/** The thicker parent and its two daughters meet at the same node. All
 * tubes are one indexed geometry, with one draw call per bed. */
export function capillaries(curve: T.CatmullRomCurve3, bed: Bed, roots: Roots) {
  const lung = bed === 'lungs'
  const points: number[] = [], normals: number[] = [], tags: number[] = [], faces: number[] = []
  const point = (t: number) => curve.getPointAt(t)
  const seed = (n: number) => {
    const x = Math.sin(n * 127.91 + (lung ? 72.6 : 119.3)) * 43758.5453
    return x - Math.floor(x)
  }

  function tube(line: Vertex[], identity: number) {
    const sides = line[0].radius > 1.8 ? 10 : line[0].radius < .5 ? 5 : 6
    const first = points.length / 3
    const u = new T.Vector3(), v = new T.Vector3(), tangent = new T.Vector3(), normal = new T.Vector3()
    for (let k = 0; k < line.length; ++k) {
      const { p, at, radius } = line[k]
      tangent.subVectors(line[Math.min(k + 1, line.length - 1)].p, line[Math.max(0, k - 1)].p).normalize()
      if (!k) u.set(0, Math.abs(tangent.y) < .94 ? 1 : 0, Math.abs(tangent.y) < .94 ? 0 : 1)
      v.crossVectors(tangent, u).normalize()
      u.crossVectors(v, tangent).normalize()
      // A little overlap at forks keeps the tube ends inside the next branch.
      const overlap = k === 0 ? -.45 * radius : k === line.length - 1 ? .5 * radius : 0
      for (let j = 0; j < sides; ++j) {
        const a = TAU * j / sides
        normal.copy(u).multiplyScalar(Math.cos(a)).addScaledVector(v, Math.sin(a))
        normals.push(normal.x, normal.y, normal.z)
        normal.multiplyScalar(radius).addScaledVector(tangent, overlap).add(p)
        points.push(normal.x, normal.y, normal.z)
        tags.push(at, identity, weight(at), weight(1 - at))
        if (k > 0) {
          const a = first + (k - 1) * sides + j
          const b = first + (k - 1) * sides + (j + 1) % sides
          faces.push(a, b, a + sides, b, b + sides, a + sides)
        }
      }
    }
  }

  const n = 64
  const leaves = Array.from({ length: n }, (_, i) => {
    if (i === 0) return { x: 0, y: 0, z: 0 }
    const angle = i * 2.399963, radial = Math.sqrt(i / n)
    const x = radial * Math.cos(angle), y = radial * Math.sin(angle)
    return { x: x * (lung ? 28 : 43), y: y * (lung ? 32 : 27), z: 16 * (seed(i) - .5) + y * 9 }
  })
  const centre = (group: Offset[]) => group.reduce<T.Vector3>((sum, o) => sum.add(vec(o.x, o.y, o.z)), new T.Vector3()).divideScalar(group.length)
  const start: [number[], number[]] = lung
    ? [[0, .102, .175, .235, .30, .345, .387, .422], [1, .912, .84, .78, .712, .66, .615, .578]]
    : [[0, .312, .385, .438, .485, .527, .554, .579], [1, .951, .9, .844, .802, .765, .73, .703]]
  const bare = [new T.Vector3(), new T.Vector3()]
  const fork = (side: 0 | 1, list: Offset[], level: number, from: T.Vector3, branch: number) => {
    const stops = start[side], a = stops[level], b = stops[level + 1]
    // One set of actual daughter vessels carries the highlighted cell.
    // Its centreline does not get a second, stray tube through the middle.
    const central = list.includes(leaves[0])
    const end = central ? new T.Vector3() : centre(list).multiplyScalar(Math.pow(level / 6, .55))
    const radius = (lung ? 4.9 : 6) * (side ? (lung ? 1.08 : 1.36) : 1) * Math.pow(.72, level)
    const offset = vec(seed(branch + 1) - .5, seed(branch + 2) - .5, seed(branch + 3) - .5).multiplyScalar(central ? 0 : radius * 1.2)
    const steps = level ? 7 : 25
    const line: Vertex[] = []
    for (let i = 0; i <= steps; i++) {
      const u = i / steps, at = a + (b - a) * u
      const p = point(at).add(from.clone().lerp(end, .6 * u + .4 * smooth(u))).addScaledVector(offset, Math.sin(Math.PI * u))
      line.push({ p, at, radius: radius * (1 - .12 * u) })
    }
    // Follow the same centreline as the cell into the heart. Both the
    // curved joins and the tissue they meet move as the valves descend.
    if (!level && (lung || side === 1)) {
      const { route } = side ? roots.last : roots.first
      const limit = side ? 36 : 23
      for (let k = 1; k < route.at.length; k++) {
        const i = side ? k : route.at.length - k - 1
        const distance = Math.abs(route.at[i] - (side ? 0 : route.length))
        if (distance > limit) break
        const p = new T.Vector3().fromArray(route.p, 3 * i)
        const at = side ? 1 + distance / (lung ? 190 : 380) : -distance / 190
        line.unshift({ p, at, radius: radius * (1 - .50 * smooth(distance / limit)) })
      }
    }
    tube(line, seed(branch))
    if (list.length === 1) return
    const angle = Math.PI * seed(branch + 314)
    const ax = Math.cos(angle), ay = Math.sin(angle)
    list.sort((a, b) => (a.x - b.x) * ax + (a.y - b.y) * ay)
    const half = list.length / 2
    fork(side, list.slice(0, half), level + 1, end, branch * 2)
    fork(side, list.slice(half), level + 1, end, branch * 2 + 1)
  }
  fork(0, leaves.slice(), 0, bare[0], 1)
  fork(1, leaves.slice(), 0, bare[1], 129)

  // The two trees meet in finer loops. Colour changes along these vessels.
  for (const [i, delta] of leaves.entries()) {
    for (let j = 0; j < 3; ++j) {
      const a = seed(1000 + i) * TAU + TAU * j / 3
      const along = vec(Math.sin(a), Math.cos(a), Math.sin(a * 2.6))
      const line: Vertex[] = []
      // The tiny loops fill only a few pixels. Keep their bends, not
      // the radial and longitudinal density of the parent vessels.
      const segments = 9
      for (let k = 0; k <= segments; ++k) {
        const u = k / segments, at = T.MathUtils.lerp(start[0][7], start[1][7], u)
        const p = point(at).add(vec(delta.x, delta.y, delta.z))
        const bend = i === 0 && j === 0 ? 0 : Math.sin(u * Math.PI)
        p.addScaledVector(along, bend * (3.5 + 1.25 * Math.sin(u * TAU * 1.3 + i)))
        p.z += 1.6 * bend * Math.sin(u * TAU * 2 + j)
        line.push({ p, at, radius: .36 - .13 * bend })
      }
      tube(line, seed(i * 3 + j))
    }
  }

  const mesh = new T.BufferGeometry()
  mesh.setAttribute('position', new T.Float32BufferAttribute(points, 3))
  mesh.setAttribute('normal', new T.Float32BufferAttribute(normals, 3))
  mesh.setAttribute('at', new T.Float32BufferAttribute(tags, 4))
  mesh.setIndex(faces)
  return mesh
}

export function vesselWall(bed: Bed, flow: { value: number }, roots: Roots) {
  const lung = bed === 'lungs'
  return new T.ShaderMaterial({
    uniforms: {
      uCut: beat.cut,
      uSqueeze: beat.squeeze, uKick: beat.kick,
      uFirst: { value: roots.first.squeeze }, uFirstKick: { value: roots.first.kick },
      uLast: { value: roots.last.squeeze }, uLastKick: { value: roots.last.kick },
      uFlow: flow, uRate: { value: lung ? .075 / 190 : .12 / 380 },
      uExchange: { value: lung ? new T.Vector2(60 / 190, 125 / 190) : new T.Vector2(200 / 380, 280 / 380) },
      uLung: { value: lung ? 1 : 0 }, uBackground: { value: 0 },
    },
    vertexShader: `
attribute vec4 at;
uniform float uSqueeze, uKick;
uniform vec3 uFirst, uFirstKick, uLast, uLastKick;
varying vec2 vAt;
varying vec3 vNormal, vEye;
void main() {
  vAt = at.xy;
  vec3 shift = (uFirst * at.z + uLast * at.w) * uSqueeze;
  shift += (uFirstKick * at.z + uLastKick * at.w) * uKick;
  vNormal = normalMatrix * normal;
  vec4 p = modelViewMatrix * vec4(position + shift, 1.);
  vEye = -p.xyz;
  gl_Position = projectionMatrix * p;
}`,
    fragmentShader: `
varying vec2 vAt;
varying vec3 vNormal, vEye;
uniform float uFlow, uRate, uLung, uBackground;
uniform vec4 uCut;
uniform vec2 uExchange;
void main() {
  // A red lumen on both sides. Cool and warm glints label its oxygen state.
  float exchange = smoothstep(uExchange.x, uExchange.y, vAt.x);
  float oxygen = mix(1. - exchange, exchange, uLung);
  vec3 n = normalize(vNormal), v = normalize(vEye);
  vec3 wall = mix(vec3(.075, .006, .016), vec3(.25, .018, .012), oxygen);
  vec3 guide = mix(vec3(.046, .19, .56), vec3(.75, .10, .04), oxygen);
  vec3 key = normalize(vec3(-.46, .58, .72));
  float rim = 1. - abs(dot(n, v));
  float coat = pow(max(0., dot(normalize(key + v), n)), 23.);
  float wave = (vAt.x - uFlow * uRate) * 8. - vAt.y * .19;
  float running = pow(.5 + .5 * cos(wave * 6.283185), 6.);
  vec3 colour = wall * (.39 + .86 * max(0., dot(n, key)));
  colour += guide * (.07 + .14 * running + .32 * rim * rim);
  colour += vec3(.21, .17, .15) * coat * (.60 + .40 * running);
  // The aorta descends behind the heart. In the oblique section the
  // pulmonary trunk also ends behind the plane being removed.
  float fade = smoothstep(.16, .23, vAt.x);
  if (uLung > .5) {
    float offset = .19 * (1. - smoothstep(.82, .915, uCut.z));
    fade = smoothstep(-.115, -.015, vAt.x - offset) * (1. - smoothstep(1.11, 1.18, vAt.x));
  }
  gl_FragColor = vec4(colour * fade * (1. - uBackground), 1.);
}`,
  })
}
