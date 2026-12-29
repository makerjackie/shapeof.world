import * as T from 'three'
import { random } from './campus/seed'
import { mat, softSpot } from './kit'
import { bound } from './model'
import { clockwork } from './windows'

type XZ = [number, number]
/** Where the older residents exercise at dawn and dance in the evening. */
export const plaza = { x: 5.5, z: 41.9, w: 24, d: 6.9 }
export const playground: XZ = [48, 18.2]

type Pose = { x: number; z: number; y: number; yaw: number; phase: number; stride: number; arms: number; sit: number }
type Person = {
  /** Hours of the day when this person is outside. */
  out: XZ[]
  size: number; top: number; bottom: number; hair: number
  umbrella: boolean
  at: (t: number, hour: number, p: Pose) => void
}

/** Oval rings from the ground up: height, half width, half depth, shift forward. */
type Ring = [y: number, w: number, d: number, z: number]
function figure() {
  const pos: number[] = [], limb: number[] = [], slot: number[] = [], index: number[] = []
  const part = (rings: Ring[], x: number, which: number, colour: number, count = 9) => {
    const from = pos.length / 3
    rings.forEach(([y, w, d, z], i) => {
      for (let j = 0; j < count; j++) {
        const a = j / count * Math.PI * 2
        pos.push(x + w * Math.sin(a), y, z + d * Math.cos(a)); limb.push(which); slot.push(colour)
        if (i) {
          const k = from + (i - 1) * count, n = (j + 1) % count
          index.push(k + j, k + n, k + count + j, k + count + j, k + n, k + count + n)
        }
      }
    })
  }
  // Head with a jaw, hair as a slightly larger shell that is open at the face, then neck and body.
  part([[1.43, .045, .05, 0], [1.5, .05, .055, 0], [1.515, .055, .07, .015], [1.57, .072, .09, .012], [1.63, .078, .094, .006], [1.69, .06, .074, 0], [1.71, .01, .01, 0]], 0, 0, 0, 10)
  part([[1.53, .072, .06, -.044], [1.6, .086, .076, -.03], [1.655, .088, .092, -.012], [1.705, .066, .076, -.004], [1.728, .01, .012, 0]], 0, 0, 1, 10)
  part([[.84, .15, .105, 0], [.93, .158, .112, 0], [1.05, .142, .1, .004], [1.2, .166, .112, .008], [1.32, .19, .108, 0], [1.4, .172, .088, -.006], [1.45, .062, .056, -.004]], 0, 0, 2, 12)
  part([[.76, .14, .1, 0], [.84, .156, .11, 0], [.93, .152, .108, 0]], 0, 0, 3, 12)
  for (const s of [1, -1]) {
    const leg = s > 0 ? 1 : 2, arm = s > 0 ? 3 : 4
    part([[.09, .042, .05, -.01], [.28, .056, .062, -.012], [.46, .062, .066, 0], [.66, .078, .084, 0], [.86, .086, .096, 0]], s * .078, leg, 3)
    part([[0, .046, .115, .035], [.05, .05, .118, .035], [.09, .044, .07, 0], [.11, .02, .03, 0]], s * .078, leg, 4, 8)
    part([[1.1, .038, .042, .01], [1.24, .046, .05, 0], [1.37, .056, .062, 0], [1.42, .03, .036, 0]], s * .212, arm, 2, 8)
    part([[.76, .022, .03, .02], [.84, .032, .036, .018], [.88, .026, .03, .015], [1.1, .036, .04, .01]], s * .212, arm, 0, 7)
  }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
  g.setAttribute('limb', new T.Float32BufferAttribute(limb, 1))
  g.setAttribute('slot', new T.Float32BufferAttribute(slot, 1))
  g.setIndex(index)
  g.computeVertexNormals()
  return g
}

const walk = `
  float sideways = mod(limb, 2.) > .5 ? 1. : -1.;
  float beat = sin(gait.x) * sideways, lift = max(0., -cos(gait.x) * sideways);
  if (limb > .5 && limb < 2.5) {
    if (transformed.y < .47) transformed.yz = spin(transformed.yz - vec2(.47, 0.), lift * gait.y * .95 + gait.w * 1.5) + vec2(.47, 0.);
    transformed.yz = spin(transformed.yz - vec2(.88, 0.), beat * gait.y * .5 - gait.w * 1.5) + vec2(.88, 0.);
  } else if (limb > 2.5) {
    if (transformed.y < 1.11) transformed.yz = spin(transformed.yz - vec2(1.11, 0.), -.22 - gait.y * .5 - gait.z * .35 - gait.w * .9) + vec2(1.11, 0.);
    transformed.yz = spin(transformed.yz - vec2(1.38, 0.), -beat * gait.y * .52 - gait.z * 1.7 - gait.w * .3) + vec2(1.38, 0.);
    transformed.x += sideways * abs(gait.z) * .16 * (1.38 - position.y);
  }
  transformed.y += (abs(sin(gait.x)) - .5) * .034 * gait.y - gait.w * .42;
`

/** Everybody who is out and about. One draw call for all of them: the walk is in the vertex shader. */
export function folk(parent: T.Object3D, small: boolean) {
  const rnd = random(4471), pick = <A>(list: readonly A[]) => list[Math.floor(rnd() * list.length)]
  const tops = [0xd8d3c6, 0x3f5f7d, 0xc7583f, 0xe8e4da, 0x59776b, 0xd9a441, 0x8d4c5c, 0x2f3d4d, 0x9db4c4, 0xe3b7a6, 0x7a8894]
  const bottoms = [0x2c3541, 0x474d55, 0x3b4e68, 0x6d6353, 0x252a30, 0x8a8576]
  const people: Person[] = []
  const add = (out: XZ[], at: Person['at'], more: Partial<Person> = {}) =>
    people.push({ out, at, size: .95 + rnd() * .11, top: pick(tops), bottom: pick(bottoms), hair: .02 + rnd() * .03, umbrella: false, ...more })

  const track = (points: XZ[], closed = false) => {
    const c = new T.CatmullRomCurve3(points.map(([x, z]) => new T.Vector3(x, 0, z)), closed, 'centripetal')
    const length = c.getLength(), n = Math.ceil(length / .8), all = c.getSpacedPoints(n)
    return { length, at(s: number, p: Pose, off = 0) {
      const u = (closed ? (s % length + length) % length : bound(s, 0, length)) / length * n
      const i = Math.min(n - 1, Math.floor(u)), a = all[i], b = all[i + 1], f = u - i
      p.yaw = Math.atan2(b.x - a.x, b.z - a.z)
      p.x = a.x + (b.x - a.x) * f + Math.cos(p.yaw) * off
      p.z = a.z + (b.z - a.z) * f - Math.sin(p.yaw) * off
    } }
  }
  const routes = [
    track([[0, -14], [0, -19.6], [-12.4, -18.6], [-12.3, 2], [-16.2, 17], [-12.2, 34], [-12.2, 50], [-12.6, 57]]),
    track([[-35, -11.8], [-35, -18.2], [-19, -18.6], [-18.8, 2], [-23, 17.4], [-18.8, 34], [-18.8, 50], [-18.4, 57]]),
    track([[47, -10], [45.6, -13.9], [39.6, -17.4], [36, -15], [36, 12], [36, 34], [35.6, 50], [35.6, 57]]),
    track([[-2.1, -15.1], [-8.9, -13.6], [-10, -4.2], [-9.3, 6.9], [-4.7, 16], [.5, 20], [2.6, 25.4], [10.5, 28], [14, 30.5], [14.2, 38]]),
    track([[28, -62.5], [27.6, -68], [14.9, -62.2], [8.3, -53.2], [6.2, -48.1], [1.4, -42], [-4.6, -40.6], [-6.9, -33.1], [-4.5, -25.2], [0, -21.5], [-12, -18.6]]),
  ]
  const n = small ? 26 : 44
  for (let i = 0; i < n; i++) {
    const way = routes[i % routes.length], from = rnd() * way.length, speed = 1.18 + rnd() * .45, off = (rnd() - .5) * 1.7, kid = i % 9 === 8
    add([[6.5 + rnd() * .7, 8.4 + rnd() * .9], [16.9 + rnd() * .8, 19.4 + rnd() * 1.6]], (t, hour, p) => {
      const home = hour > 12, s = (from + t * speed) % way.length
      way.at(home ? way.length - s : s, p, off)
      if (home) p.yaw += Math.PI
      p.phase = t * speed * 4.6 + i; p.stride = 1; p.y = .1
    }, { umbrella: true, size: kid ? .68 : .94 + rnd() * .12 })
  }
  // A few people are always on their way somewhere.
  for (let i = 0; i < 9; i++) {
    const way = routes[(i * 2 + 1) % routes.length], from = rnd() * way.length, speed = .95 + rnd() * .3, off = (rnd() - .5) * 1.5
    add([[8.8, 17.4], [20, 22.4]], (t, _h, p) => {
      const s = (from + t * speed) % (2 * way.length), back = s > way.length
      way.at(back ? 2 * way.length - s : s, p, off)
      if (back) p.yaw += Math.PI
      p.phase = t * speed * 4.7; p.stride = .9; p.y = .1
    }, { umbrella: true })
  }
  const ring = track(Array.from({ length: 28 }, (_, i): XZ => [9 + 8.5 * Math.cos(i * Math.PI / 14), 21 + 6.9 * Math.sin(i * Math.PI / 14)]), true)
  for (let i = 0; i < 5; i++) add([[5.7, 8.1], [18.8, 21.4]], (t, _h, p) => {
    ring.at(i * 9.7 + t * (2.5 + i * .16), p, (i % 3 - 1) * .5)
    p.phase = t * (8.8 + i * .4); p.stride = 1.5; p.arms = .3; p.y = .06
  })
  for (let i = 0; i < 6; i++) add([[8.6, 11.4], [14.6, 17.6]], (t, _h, p) => {
    ring.at(i * 7.9 - t * .72 + 200, p, (i % 2 ? .45 : -.4))
    p.yaw += Math.PI
    p.phase = t * 3.4 + i; p.stride = .72; p.y = .06
  }, { hair: i % 2 ? .5 : .32 })
  const seat = (i: number, columns: number, rows: number): XZ => [
    plaza.x + (i % columns - (columns - 1) / 2) * 1.75 + (Math.floor(i / columns) % 2 ? .4 : 0),
    plaza.z + (Math.floor(i / columns) - (rows - 1) / 2) * 1.75]
  for (let i = 0; i < 15; i++) {
    const [x, z] = seat(i, 5, 3)
    add([[5.6, 8.3]], (t, _h, p) => {
      const k = t * .55 + i * .04, shift = Math.sin(k)
      p.x = x + shift * .34; p.z = z; p.yaw = 1.57 + Math.sin(k * .5) * 1.1
      p.phase = k * 1.4; p.stride = .34; p.arms = .3 + .26 * Math.sin(k * 1.4 + .8); p.y = .1
    }, { hair: .34 + rnd() * .2, top: pick([0xf2efe6, 0xf2efe6, 0xd9dedb, 0xc74a3c]), bottom: pick([0xf0ece2, 0x2c3541]) })
  }
  for (let i = 0; i < 28; i++) {
    const [x, z] = seat(i, 7, 4)
    add([[18.9 + rnd() * .3, 21.2 + rnd() * .3]], (t, _h, p) => {
      const beat = t * 1.9, bar = Math.floor(beat / 8), step = beat % 8
      const way = step < 4 ? step / 4 : 2 - step / 4
      p.x = x + (way - .5) * 1.1; p.z = z + .12 * Math.sin(beat * Math.PI)
      p.yaw = (bar % 4 === 3 ? Math.min(1, step / 4) * Math.PI * 2 : 0) + .16 * Math.sin(beat * Math.PI / 2)
      p.phase = beat * Math.PI / 2; p.stride = .55; p.arms = .55 + .5 * Math.sin(beat * Math.PI / 4 + (bar % 2) * 1.5); p.y = .1
    }, { hair: .05 + rnd() * .3, top: pick([0xd2402f, 0xd2402f, 0xd2402f, 0xe26a8c, 0xf2efe6, 0x6a4c93]) })
  }
  for (let i = 0; i < 9; i++) {
    const r = 2.1 + rnd() * 3.3, turn = i % 2 ? 1 : -1, from = rnd() * 6.3
    add([[8.9, 11], [15.4, 18.7]], (t, _h, p) => {
      const pace = .42 + .3 * Math.sin(t * .31 + i), a = from + turn * (t * .5 + pace)
      const wide = r + .6 * Math.sin(t * .7 + i * 2)
      p.x = playground[0] + .9 + wide * Math.cos(a); p.z = playground[1] + 3.4 + wide * .62 * Math.sin(a)
      p.yaw = turn > 0 ? -a : Math.PI - a
      p.phase = t * 9 + i; p.stride = 1.15; p.arms = .4 * Math.max(0, Math.sin(t * .8 + i)); p.y = .13
    }, { size: .56 + rnd() * .16, top: pick([0xe34b3a, 0xf0b52e, 0x2f8f8a, 0x4a7fd0, 0xf2efe6, 0xe77fa0]) })
  }
  for (const [i, [x, z, yaw]] of [[6.1, 9.3, .2], [9.4, 9.9, -.35], [4.5, 29.0, 3.14], [5.5, 29.0, 3.14], [39.5, 21.4, 1.26], [18.2, 11.9, -.42]].entries())
    add([[8.8, 11.6], [14.4, 18.4]], (t, _h, p) => {
      p.x = x; p.z = z; p.yaw = yaw + .18 * Math.sin(t * .3 + i * 2); p.sit = 1; p.y = i < 2 ? .22 : .07; p.phase = 0; p.stride = 0
      p.arms = .1 + .1 * Math.sin(t * .8 + i)
    }, { hair: i % 2 ? .42 : .3 })
  add([[0, 24]], (t, _h, p) => { p.x = -9.1; p.z = 53.4; p.yaw = -1.1 + .5 * Math.sin(t * .21); p.y = .04; p.phase = 0; p.stride = 0 }, { top: 0x27364d, bottom: 0x1d232c })
  // Passers-by on the pavement outside.
  for (let i = 0; i < (small ? 10 : 22); i++) {
    const south = i % 3 !== 0, lane = 1.4 + rnd() * 2.2, from = rnd() * 150, dir = i % 2 ? 1 : -1, speed = 1.1 + rnd() * .5
    add([[6 + rnd() * .8, 21.5 + rnd() * 1.6]], (t, _h, p) => {
      const s = ((from + t * speed * dir) % 150 + 150) % 150
      if (south) { p.x = -69 + s; p.z = 54 + lane; p.yaw = dir * Math.PI / 2 } else { p.x = 76 + lane; p.z = -88 + s; p.yaw = dir > 0 ? 0 : Math.PI }
      p.phase = t * speed * 4.6 + i; p.stride = 1; p.y = .02
    }, { umbrella: true })
  }

  const total = people.length, g = figure()
  const gait = new T.InstancedBufferAttribute(new Float32Array(total * 4), 4)
  gait.setUsage(T.DynamicDrawUsage)
  const tint = new Float32Array(total * 3), trousers = new Float32Array(total * 3), hair = new Float32Array(total), c = new T.Color()
  people.forEach((p, i) => { c.setHex(p.top).toArray(tint, i * 3); c.setHex(p.bottom).toArray(trousers, i * 3); hair[i] = p.hair })
  g.setAttribute('gait', gait)
  g.setAttribute('coat', new T.InstancedBufferAttribute(tint, 3))
  g.setAttribute('trousers', new T.InstancedBufferAttribute(trousers, 3))
  g.setAttribute('grey', new T.InstancedBufferAttribute(hair, 1))
  const cloth = mat(0xffffff, .86, 0)
  cloth.userData.noBatch = true
  cloth.onBeforeCompile = s => {
    s.uniforms.uDark = clockwork.dark
    s.vertexShader = `attribute float limb, slot, grey;
attribute vec4 gait;
attribute vec3 coat, trousers;
varying vec3 vCoat;
vec2 spin(vec2 p, float a) { float c = cos(a), s = sin(a); return vec2(p.x * c - p.y * s, p.x * s + p.y * c); }
` + s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>${walk}
  vCoat = slot < .5 ? vec3(.60, .38, .26) : slot < 1.5 ? vec3(grey) : slot < 2.5 ? coat : slot < 3.5 ? trousers : vec3(.10, .09, .09);`)
    s.fragmentShader = 'varying vec3 vCoat;\nuniform float uDark;\n' + s.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\n  diffuseColor.rgb *= vCoat;')
      // Street lamps reach everybody who is out at night.
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n  totalEmissiveRadiance += vCoat * vec3(1., .72, .46) * uDark * .26;')
  }
  const crowd = new T.InstancedMesh(g, cloth, total)
  crowd.instanceMatrix.setUsage(T.DynamicDrawUsage)
  crowd.frustumCulled = false
  crowd.receiveShadow = true
  const under = new T.MeshBasicMaterial({ color: 0x1b1712, map: softSpot(), transparent: true, opacity: .5, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 })
  const shadows = new T.InstancedMesh(new T.PlaneGeometry().rotateX(-Math.PI / 2), under, total)
  shadows.frustumCulled = false
  const dome = new T.SphereGeometry(.56, 14, 5, 0, Math.PI * 2, 0, 1.2)
  dome.scale(1, .62, 1)
  const covers = new T.InstancedMesh(dome, mat(0xffffff, .7, 0, { side: T.DoubleSide }), total)
  covers.frustumCulled = false
  people.forEach((_, i) => covers.setColorAt(i, c.setHex(pick([0x2f3d4d, 0xc7583f, 0x3f5f7d, 0xe0a83f, 0x59776b, 0xb9c4c9]))))
  for (const m of [crowd, shadows, covers]) { m.raycast = () => {}; parent.add(m) }
  shadows.renderOrder = 1
  const at = new T.Object3D(), blob = new T.Object3D(), pose: Pose = { x: 0, z: 0, y: 0, yaw: 0, phase: 0, stride: 0, arms: 0, sit: 0 }
  const order: number[] = []
  return (t: number, hour: number, rain: number, sun: T.Vector3, strength: number, raised = 0) => {
    const h = (hour % 24 + 24) % 24, wet = rain > 1
    let k = 0, open = 0
    const flat = Math.hypot(sun.x, sun.z), long = Math.min(3.2, flat / Math.max(.12, sun.y))
    const heading = Math.atan2(-sun.x, -sun.z)
    for (let i = 0; i < total; i++) {
      const p = people[i]
      if (!p.out.some(([a, b]) => h >= a && h < b)) continue
      if (wet && (!p.umbrella || i % 3 === 0)) continue
      pose.y = .06; pose.stride = pose.arms = pose.sit = pose.phase = 0
      p.at(t, h, pose)
      // The street stays down when the garden goes up.
      if (raised && (pose.z > 54 || pose.x > 76)) pose.y -= raised
      at.position.set(pose.x, pose.y, pose.z); at.rotation.y = pose.yaw; at.scale.setScalar(p.size)
      at.updateMatrix()
      crowd.setMatrixAt(k, at.matrix)
      gait.setXYZW(k, pose.phase, pose.stride, wet ? Math.max(.5, pose.arms) : pose.arms, pose.sit)
      coatOf(k, i)
      const len = .5 + long * 1.3 * p.size
      blob.position.set(pose.x + Math.sin(heading) * len * .42, pose.y + .015, pose.z + Math.cos(heading) * len * .42)
      blob.rotation.y = heading; blob.scale.set(.62 * p.size, 1, len + .35)
      blob.updateMatrix()
      shadows.setMatrixAt(k, blob.matrix)
      if (wet) {
        at.position.y += 1.62 * p.size
        at.updateMatrix()
        covers.setMatrixAt(open++, at.matrix)
      }
      k++
    }
    crowd.count = shadows.count = k
    covers.count = open
    under.opacity = .22 + .36 * bound(strength / 3) * (wet ? 0 : 1)
    crowd.instanceMatrix.needsUpdate = shadows.instanceMatrix.needsUpdate = covers.instanceMatrix.needsUpdate = true
    gait.needsUpdate = true
  }
  /** Instances are packed, so the colours move along with the people. */
  function coatOf(to: number, from: number) {
    if (order[to] === from) return
    order[to] = from
    const p = people[from]
    const coats = g.attributes.coat as T.InstancedBufferAttribute, legs = g.attributes.trousers as T.InstancedBufferAttribute, greys = g.attributes.grey as T.InstancedBufferAttribute
    c.setHex(p.top).toArray(coats.array, to * 3); c.setHex(p.bottom).toArray(legs.array, to * 3); greys.array[to] = p.hair
    coats.needsUpdate = legs.needsUpdate = greys.needsUpdate = true
  }
}
