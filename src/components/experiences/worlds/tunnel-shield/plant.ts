import * as T from 'three'
import { finish, type Uniforms } from './finish'
import { lamps, clodGeometry, Spoil, TURN } from './cut'
import { randomSequence, repeat, xAxis, type MeshSource } from './load'
import { shield, screwFrom, screwTo } from './model'
import {
  clodAt,
  circle,
  part,
  bendScale,
  crossing,
  peeled,
  shoe,
  stroke,
  feedEnd,
  outlet,
  slope,
  beltStart,
  beltEnd,
  land,
} from './drive'

const vec = (a: number, b: number, c: number) => new T.Vector3(a, b, c)
const pose = new T.Object3D()
function instance(o: T.InstancedMesh, i: number) {
  pose.updateMatrix()
  o.setMatrixAt(i, pose.matrix)
  o.instanceMatrix.needsUpdate = true
}
function earthMat(geo: T.BufferGeometry, finish: number[], kind = 5) {
  const n = geo.attributes.position.count,
    coat = new Uint8Array(n * 4)
  for (let i = 0; i < n; i++) coat.set(finish, 4 * i)
  geo.setAttribute('finish', new T.BufferAttribute(coat, 4, true))
  geo.setAttribute('kind', new T.BufferAttribute(new Uint8Array(n).fill(kind), 1))
  return geo
}
function irregular(seed: number, colour: number[], kind = 5, level = 1) {
  const g = earthMat(new T.IcosahedronGeometry(1, level), colour, kind)
  const p = g.attributes.position
  // Displace coincident vertices identically to keep the clod watertight.
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i),
      y = p.getY(i),
      z = p.getZ(i)
    const k = 1 + 0.128 * Math.sin(11 * y + seed + x * 3) + 0.173 * Math.sin(z * 9 + x * 5 + 0.31 * seed)
    p.setXYZ(i, x * k, y * k, z * k)
  }
  g.computeVertexNormals()
  return g
}
function bedRock(material: T.Material) {
  const bank = new T.Group()
  const rng = randomSequence(1378)
  const g = earthMat(new T.PlaneGeometry(1, 1, 55, 96), [132, 84, 53, 233])
  const p = g.attributes.position
  for (let i = 0; i < p.count; i++) {
    const u = p.getX(i) + 0.5,
      y = p.getY(i) * 9
    const x = 0.322 + u * 6.11
    const z = -1.603 + 0.153 * Math.sin(4 * y) + 0.182 * Math.sin(y * 1.912 + x * 2.01) - 0.136 * u
    p.setXYZ(i, x + 0.1 * (rng() - 0.5), y + 0.073 * (rng() - 0.5), z + 0.17 * (rng() - 0.5))
  }
  g.computeVertexNormals()
  bank.add(new T.Mesh(g, material))
  const stones = new T.InstancedMesh(irregular(66, [151, 98, 61, 228], 5, 0), material, 792)
  for (let i = 0; i < stones.count; i++) {
    const x = 0.409 + rng() ** 2 * 1.924,
      y = (rng() - 0.5) * 6.51
    const z = -1.664 + 0.153 * Math.sin(4 * y) + 0.182 * Math.sin(y * 1.912 + x * 2.01)
    pose.position.set(x, y, z)
    pose.rotation.set(rng() * 6, rng() * 6, rng() * 6)
    const r = 0.021 + 0.184 * rng() ** 2
    pose.scale.set(r, r * 0.76, r * 0.91)
    instance(stones, i)
  }
  bank.add(stones)
  return bank
}

const chipsPerStone = 7
const hardChips = 8 * chipsPerStone
// The full street leaves the frame at these magnifications. Swap the
// high-detail chamber and face in only after the street is out of view.
export const cutterDetail = 0.692,
  screwDetail = 0.533
export const plantMeshes = [
  'spoke',
  'hub',
  'roller',
  'jack',
  'shell',
  'works',
  'lining',
  'offsetLining',
  'gantry',
  'flight',
  'screwCase',
  'lamps',
]
export class Plant {
  group = new T.Group()
  body = new T.Group()
  wheel = new T.Group()
  screw = new T.Group()
  tube = new T.Group()
  gantries = new T.Group()
  private rear = new T.Group()
  private distant = new T.Group()
  private inner = new T.Group()
  private detail = new T.Group()
  private stones: T.InstancedMesh
  private chips: T.InstancedMesh
  private seed: number[][]
  private swept = new Float32Array(244 + hardChips).fill(-1)
  private motion = new Float32Array(244 + hardChips)
  private previous = 0
  shedding = false
  private spoil: Spoil
  private u: Uniforms
  private wheels: T.InstancedMesh
  private dirt: T.Group
  private train = new T.Group()
  hero = new T.Group()
  private packed: T.InstancedMesh
  private stream: T.InstancedMesh
  private plug = new T.Group()
  private material: T.Material
  private jacks: T.InstancedMesh
  constructor(mesh: MeshSource, u: Uniforms) {
    this.u = u
    const m = (this.material = finish(u, 'MACHINE'))
    const get = (name: string) => mesh(name, m)
    const spokes = Array.from({ length: 6 }, (_, i) => new T.Matrix4().makeRotationX((circle * i) / 6))
    this.wheels = new T.InstancedMesh(get('roller').geometry, m, 18)
    this.wheels.frustumCulled = false
    this.wheel.add(repeat(get('spoke').geometry, m, spokes), get('hub'), this.wheels)
    const bare = Array.from({ length: shield.jacks / 2 }, (_, i) => (circle * i * 2) / shield.jacks)
      .filter((a) => a < 0.79 || a > Math.PI - 0.79)
      .map((a) => new T.Matrix4().makeRotationX(a))
    const jack = finish(u, 'JACK')
    this.jacks = repeat(get('jack').geometry, jack, bare)
    for (let offset = 0; offset < 2; offset++) {
      const rings = Array.from({ length: 9 }, (_, i) =>
        new T.Matrix4().makeTranslation(shoe - shield.width * (2 * i + offset), 0, 0),
      )
      const g = get(offset ? 'offsetLining' : 'lining').geometry
      this.rear.add(repeat(g, m, rings.slice(0, 5)))
      this.distant.add(repeat(g, m, rings.slice(5)))
    }
    this.rear.add(this.distant)
    this.gantries.add(get('gantry'))
    this.spoil = new Spoil(m)
    this.inner.add(get('works'), get('lamps'), lamps())
    this.screw.add(get('flight'))
    const a = vec(...screwFrom),
      b = vec(...screwTo)
    this.tube.position.lerpVectors(a, b, 0.5)
    this.tube.quaternion.setFromUnitVectors(xAxis, b.sub(a).normalize())
    this.tube.add(this.screw, get('screwCase'))
    this.body.add(get('shell'), this.wheel, this.tube, this.inner, this.spoil.mesh)
    this.group.rotation.y = TURN
    this.group.add(this.body, this.jacks, this.rear, this.gantries, this.train)
    this.dirt = bedRock(m)
    const rnd = randomSequence(1578)
    this.seed = Array.from({ length: this.swept.length }, () => Array.from({ length: 6 }, rnd))
    this.stones = new T.InstancedMesh(irregular(21, [179, 111, 64, 238]), m, this.seed.length - hardChips)
    this.chips = new T.InstancedMesh(irregular(78, [156, 152, 143, 235], 5, 0), m, hardChips)
    this.stones.frustumCulled = this.chips.frustumCulled = false
    this.detail.add(this.dirt, this.stones, this.chips)
    this.body.add(this.detail)
    const load = new T.Mesh(irregular(17, [197, 118, 51, 235], 17, 3), m)
    load.scale.set(0.16, 0.15, 0.126)
    const chips = new T.InstancedMesh(irregular(65, [177, 122, 64, 231], 17, 0), m, 44)
    for (let i = 0; i < 44; i++) {
      const a = rnd() * circle,
        b = rnd() * 2 - 1,
        c = Math.sqrt(1 - b * b)
      pose.position.set(c * Math.cos(a) * 0.136, b * 0.135, c * Math.sin(a) * 0.117)
      pose.scale.setScalar(0.013 + 0.032 * rnd())
      pose.rotation.set(rnd() * 5, rnd() * 6, rnd() * 5)
      instance(chips, i)
    }
    this.hero.add(load, chips)
    this.packed = new T.InstancedMesh(clodGeometry([124, 74, 48, 223]), m, 1092)
    this.stream = new T.InstancedMesh(irregular(716, [118, 78, 53, 236], 5, 0), m, 1201)
    for (const mesh of [this.packed, this.stream]) {
      mesh.frustumCulled = false
      mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
    }
    this.train.add(this.hero, this.packed, this.stream)
    // The near half of the soil has been cut back with the casing. Between
    // the rotating flights the plug occupies the whole visible cross-section.
    const core = earthMat(
      new T.CylinderGeometry(0.365, 0.365, slope - 0.207, 31, 54).rotateZ(Math.PI / 2),
      [99, 61, 40, 229],
    )
    const dense = new T.Mesh(core, m)
    dense.scale.z = 0.492
    dense.position.z = 0.043
    this.plug.add(dense)
    this.tube.add(this.plug)
    const face = earthMat(new T.PlaneGeometry(1.196, 6.043, 19, 87), [108, 62, 39, 233])
    const p = face.getAttribute('position')
    for (let i = 0; i < p.count; i++) {
      const y = p.getY(i)
      p.setXYZ(
        i,
        p.getX(i) + 0.043 * (rnd() - 0.5),
        y + 0.053 * (rnd() - 0.5),
        0.096 * (rnd() - 0.5) + 0.016 * Math.sin(p.getX(i) * 16 + y * 6),
      )
    }
    face.computeVertexNormals()
    const chamber = new T.Mesh(face, m)
    chamber.position.set(-1.054, 0, -0.013)
    this.train.add(chamber)
  }
  addWagon(mesh: MeshSource) {
    const wagon = mesh('wagon', this.material)
    wagon.position.x = -22.16
    this.train.add(wagon)
  }
  private roll(angle: number) {
    this.u.cutterAngle.value = this.wheel.rotation.x = angle
    for (let i = 0; i < 18; i++) {
      const r = 1.196 + (i % 3) * 0.621,
        a = (((i / 3) | 0) * circle) / 6
      pose.position.set(0.156, r * Math.cos(a) - 0.024 * Math.sin(a), r * Math.sin(a) + 0.024 * Math.cos(a))
      pose.rotation.set(a, (angle * r) / 0.21, 0)
      pose.scale.setScalar(1)
      instance(this.wheels, i)
    }
  }
  private bite(angle: number, direction: number, close: number, dt: number) {
    this.dirt.position.z = -4 * (1 - close)
    const arc = Math.abs(angle - this.previous)
    for (let i = 0; i < this.seed.length; i++) {
      const [a, b, c, d, e, f] = this.seed[i]
      // Seven tightly nested facets make up each grey inclusion. They
      // split under the disc before the trailing lip lifts the softer clay.
      const hard = i >= this.stones.count
      const chip = i - this.stones.count,
        group = Math.floor(chip / chipsPerStone)
      const radius = hard ? 1.817 + 0.621 * (group % 2) : 1.553 + a * 1.287
      const depth = hard ? 1.328 + 0.231 * Math.floor(group / 4) : 1.416 + 0.176 * d
      const phi = Math.asin(Math.min(0.976, depth / radius))
      const cut = (hard ? group % 4 > 1 : i % 3 === 0) ? Math.PI - phi : phi
      const edge = crossing(angle, radius, cut, direction, hard)
      let age = this.swept[i]
      if (!dt) age = edge < 0.247 ? edge * 2.71 : -1
      else if (age >= 0) age += dt
      if (age < 0 || age > 0.696) {
        // A new surface advances from within the bank, hidden by the rock.
        // It only tears away after the scraper actually passes this point.
        if (arc < 0.49 && edge < arc && arc > 1e-6) {
          age = 0
          this.motion[i] = direction
        } else if (age > 0.928) age = -1
      }
      this.swept[i] = age
      this.shedding ||= age >= 0
      const refresh = part(age, 0.674, 0.929)
      const lump = peeled(age > 0.66 ? -1 : age, radius, cut, this.motion[i] || direction)
      if (hard) {
        const t = part(age, 0, 0.28) * (1 - part(age, 0.451, 0.629))
        const size = (0.042 + 0.044 * e) * lump.size * close
        pose.position.set(
          lump.x + 0.066 + (b - 0.52) * (0.11 + 0.224 * t),
          lump.y + (c - 0.5) * (0.149 + t * 0.546),
          lump.z + (d - 0.54) * (0.152 + 0.336 * t) - (age > 0.66 ? 0.424 * (1 - refresh) : 0),
        )
        pose.rotation.set(lump.spin * (0.14 + 2 * f) + b * circle, d * circle, c * circle)
        pose.scale.set(size, size * (1.1 + 0.421 * f), size * 0.882)
        instance(this.chips, chip)
        continue
      }
      const scale = (0.037 + 0.112 * e ** 3) * lump.size * close
      pose.position.set(
        lump.x + (b - 0.413) * 0.129,
        lump.y + (c - 0.5) * 0.097,
        lump.z - 0.052 * f - (age > 0.66 ? 0.396 * (1 - refresh) : 0),
      )
      pose.rotation.set(lump.spin + 7 * b, 6.28 * d, 3.22 * c)
      pose.scale.set(scale, scale * (1 + 0.47 * d), scale * (0.8 + 0.31 * a))
      instance(this.stones, i)
    }
  }
  private carry(t: number, phase: number) {
    const { x, y, z } = clodAt(t)
    this.hero.position.set(x, y, z)
    this.hero.rotation.set(
      phase * 0.081,
      t * 0.364,
      phase * 0.049 + 4 * part(t, 6.34, 6.79) + 4.43 * part(t, 10.06, 10.9),
    )
    this.u.follow.value.copy(this.hero.position)
    // Read the clod through the opened half of the case. Leave the crown of
    // each blade visible so one can see the continuous load between flights.
    this.packed.visible = t < beltStart + 1.917
    this.stream.visible = t > outlet - 2.336
    const first = this.packed.visible ? 0 : this.packed.count
    const last = this.packed.count + (this.stream.visible ? this.stream.count : 0)
    for (let i = first; i < last; i++) {
      const [a, b, c, d, e, f] = this.seed[i % this.seed.length]
      let r = 0.051 + 0.071 * d,
        spin = 0
      if (i < 477) {
        const depth = (a + (t * 1.742 + f * 0.368) / 5.172) % 1
        pose.position.set(-1.537 + 0.985 * b, 2.546 - depth * 5.18, 0.038 + 0.059 * c)
      } else if (i < this.packed.count) {
        const w = (i - 477) / 615
        const u = (1 + w + phase / (circle * shield.flights)) % 1
        const side = (e - 0.5) * 0.541
        pose.position.set(
          screwTo[0] - u * 8.049 + side * 0.384,
          screwTo[1] + 3.347 * u + side * 0.923,
          0.262 + 0.049 * b,
        )
        // The visible edge of each turn is left uncovered.
        const flight = (w * shield.flights) % 1
        r *= 0.44 + 0.56 * part(Math.abs(0.5 - flight), 0.026, 0.142)
      } else {
        // A steady stream; each piece traverses the two drops, not a
        // scrolling pattern which starts over just before the end pulley.
        const span = land - outlet
        const u = outlet + ((((i - this.packed.count) / this.stream.count) * span + t) % span)
        const other = clodAt(u)
        const drop = part(u, beltEnd, land)
        const settle = part(u, outlet, beltStart)
        const spread = 0.068 + 0.192 * (1 - settle) + drop * 0.728
        // Mud lies on the upper belt at 0.4675 m. Small fines fill gaps
        // beneath the clumps and fling farther once they clear the drum.
        const crumbs = i % 5 === 1
        r = crumbs ? 0.006 + 0.023 * e : 0.013 + 0.099 * d ** 2.11
        const loose = crumbs ? 1.31 : 1
        const z = other.z - 0.174 + (f - 0.5) * 0.476
        const resting = 0.474 + r * (0.446 + 0.467 * c) + 0.044 * e
        const bed = settle * (1 - drop)
        pose.position.set(
          other.x + (b - 0.5) * spread * loose,
          other.y + (resting - 0.632) * bed + drop * (d - 0.53) * 0.296 + (1 - settle) * (e - 0.67) * 0.177,
          z + drop * (a - 0.5) * 0.327 * loose,
        )
        // Accumulated rotation is continuous at both transfers.
        spin = (Math.min(u, beltStart) - beltStart + Math.max(0, u - beltEnd)) * (3.74 + 11.13 * a)
      }
      const dist = pose.position.distanceToSquared(this.hero.position)
      r *= 0.37 + 0.63 * part(dist, 0.003, 0.074)
      if (i < this.packed.count) {
        pose.rotation.set(6 * b, 6 * c, 3 * d)
        pose.scale.set(r * 1.26, r * 0.94, r)
        instance(this.packed, i)
      } else {
        pose.rotation.set(0.675 * (b - 0.5) + spin, 6 * c + spin * 0.692, 1.475 * (a - 0.5) + spin * 0.47)
        pose.scale.set(r * (1.011 + 0.891 * e), r * (0.376 + 0.655 * c), r * (0.627 + 0.565 * a))
        instance(this.stream, i - this.packed.count)
      }
    }
  }
  update(
    angle: number,
    direction: number,
    flight: number,
    fill: number,
    setting: number,
    close: number,
    inspect: number,
    time: number,
    push: number,
    fraction: number,
    steer: number,
    arriving: number,
    dt: number,
  ) {
    this.roll(angle)
    this.u.closeUp.value = close
    this.u.inspection.value = inspect
    this.u.advancing.value = push
    this.u.stride.value = fraction * shield.width
    this.detail.visible = close > cutterDetail
    this.train.visible = inspect > screwDetail && push < 0.529
    this.gantries.visible = push < 0.529 && arriving < 0.54
    this.inner.visible = push < 0.472 && arriving < 0.58
    this.tube.visible = push < 0.529 && arriving < 0.58
    this.spoil.mesh.visible = push < 0.38 && arriving < 0.58 && inspect < 0.664
    this.plug.visible = inspect > 0.58
    this.rear.visible = arriving < 0.52
    this.distant.visible = this.train.visible
    this.jacks.visible = arriving < 0.56
    this.shedding = false
    if (close > 0.118) this.bite(angle, direction, close, dt)
    else this.swept.fill(-1)
    this.previous = angle
    const phase = clodAt(time).phase
    if (this.train.visible) this.carry(time, phase)
    this.screw.rotation.x = inspect > 0.5 ? phase - Math.PI * 0.5 : flight
    if (this.spoil.mesh.visible)
      this.spoil.at(
        inspect > 0.5 ? (time * shield.flights * 60) / shield.screwRpm / (outlet - feedEnd) : fill,
        setting,
        inspect,
      )
    const yaw = stroke(fraction, steer).yaw * bendScale * push
    this.body.rotation.z = yaw
    this.body.position
      .set(shoe, 0, 0)
      .add(vec(-shoe - shield.width * (1 - fraction) * push, 0, 0).applyAxisAngle(new T.Vector3(0, 0, 1), yaw))
    this.body.updateMatrix()
    this.group.updateMatrixWorld()
    this.u.piston.value.copy(this.body.matrix)
    this.u.machineFrame.value.copy(this.group.matrixWorld).invert()
  }
}
