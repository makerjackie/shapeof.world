/** Leaving the Earth: the launch, dropping the first stage, one turn around the planet and the burn toward the Moon. */
import * as T from 'three'
import { Near, pose, type Act, type Moment, type Tools } from './act'
import { LowClouds, windAt } from './cape'
import { Smoke, thinFlame, type Puff } from './fire'
import { clamp, dice, ease, glide, mix, RAD, vec } from './math'
import { h, tliBurn } from './mission'
import { PICTURES } from './planets'
import { joints, type PartId, type Rocket } from './rocket'
import { ascentAt, deploymentAt, firstSplit, ringDrop, secondBurn, secondCentreStop, secondSplit, secondStop, thirdBurn, thirdStop, thrustAt, towerDrop, ullageDrop } from './ascent'
import { SolidBurns, Vent } from './separation'
import { frameOf, overEarth, setBodies, shipAt, sunAt } from './where'

const ALL: PartId[] = ['s1', 'ring', 's2', 'cone', 's3', 'unit', 'shroud', 'lm', 'sm', 'cm', 'les']
/** The lunar module is out of sight until the shroud opens. */
export const CLOSED = ALL.filter(x => x !== 'lm')
/** Puts the ship back together, showing only these parts. */
export function assemble(r: Rocket, show: readonly PartId[]) {
  for (const id of ALL) { const p = r.parts[id]; p.visible = show.includes(id); p.position.set(0, id === 'lm' ? joints.shroud + 0.5 : joints[id === 's1' ? 's1' : id], 0); p.quaternion.identity() }
  r.cases(show.includes('s1') ? 0 : Infinity)
  r.antenna.visible = !show.includes('shroud')
  r.antenna.scale.setScalar(1)
  r.petals.forEach((p, i) => { const a = (i + 0.5) * 90 * RAD; p.visible = true; p.rotation.set(0, a, 0); p.position.set(Math.sin(a) * 3, 1.9, Math.cos(a) * 3) }); r.root.position.set(0, 0, 0); r.root.quaternion.identity(); r.root.visible = true; r.legs(false)
}

/** Scenes high above the Earth share the way they light the ship and draw the planet. */
export abstract class SpaceAct implements Act {
  readonly near: Near
  constructor(protected t: Tools, reach = 34) { this.near = new Near(reach, t.store.light ? 1024 : 2048); this.near.camera.far = 6000; this.near.sun.intensity = 4.1 }
  protected get maps() { const { store, planets } = this.t, u = planets.uniforms; const day = store.picture(PICTURES.day), night = store.picture(PICTURES.night), clouds = store.cloudMap(); if (day && u.uDay.value !== day) planets.picture('uDay', day); if (night && u.uNight.value !== night) planets.picture('uNight', night); if (clouds && u.uClouds.value !== clouds) planets.picture('uClouds', clouds); return !!day && !!clouds }
  protected patch(name: 'florida' | 'canary' | null) { const { store, planets } = this.t, u = planets.uniforms, map = name ? store.patchMap(name) : null; u.uPatchOn.value = map ? 1 : 0; if (!name || !map) return map !== undefined; if (u.uPatch.value !== map) planets.picture('uPatch', map); u.uBox.value.set(name === 'florida' ? -85.2 : -22, 24, 1 / 10.25, 1 / 9); return true }
  get ready() { return !!this.t.store.rocket && this.maps }
  protected get environment() {
    return this.t.store.surroundings('space', [0.004, 0.005, 0.008], [0.03, 0.04, 0.06], [0.28, 0.36, 0.5])
  }
  /** `eye` is where the scene's zero lies; the camera may stand some metres away from it. */
  protected space(m: Moment, eye: T.Vector3, up: T.Vector3, light = 1) {
    const { planets, bodies, stage } = this.t, n = this.near; setBodies(bodies, m.get, eye); n.light(bodies.sun, vec()); void up
    // Light thrown back by the sunlit Earth below.
    const down = bodies.earth.clone().normalize(), day = clamp(-down.dot(bodies.sun) * 0.9 + 0.25), size = clamp((6371 / bodies.earth.length()) ** 2); n.fill.position.copy(down).negate(); n.fill.color.setRGB(0.01, 0.012, 0.018); n.fill.groundColor.setRGB(0.55, 0.72, 1); n.fill.intensity = 1.9 * day * size * light + 0.05
    n.scene.environment = this.environment; n.scene.environmentIntensity = 0.12 + 0.8 * day * size; n.scene.environmentRotation.setFromQuaternion(new T.Quaternion().setFromUnitVectors(vec(0, 1, 0), down.clone().negate()))
    planets.uniforms.uGround.value = 0; planets.uniforms.uCorona.value = 0; stage.exposure = 0.95; stage.glowing = 1; planets.starlight = 0
  }
  /** Fixed off the side of a coasting ship, with the forward axis held in frame. */
  protected follow(m: Moment, axis: T.Vector3, up: T.Vector3, distance: number, aim = vec(), along = -0.46) {
    const side = axis.clone().cross(up).normalize()
    const top = side.clone().cross(axis)
    const arm = side.multiplyScalar(0.82).addScaledVector(axis, along).addScaledVector(top, 0.52)
    const eye = arm.setLength(distance * (m.narrow ? 1.14 : 1)).add(aim)
    this.near.shift.set(m.narrow ? 0 : 0.19, m.narrow ? -0.04 : 0)
    this.near.aim(eye, aim, up, 44, m)
  }
  protected sky() { const { planets, bodies, stage } = this.t; planets.draw(stage.gl, this.near.camera, this.near.shift, bodies) }
  abstract frame(m: Moment): void
  dispose() { this.near.sun.shadow.dispose(); this.near.scene.clear() }
}
const seat = (r: Rocket, scene: T.Scene) => { if (r.root.parent !== scene) scene.add(r.root) }

/** Surface-relative flight axes. The same ascent table drives telemetry, cameras and the horizon. */
function trajectory(t: number) {
  const fix = ascentAt(t)
  const p = overEarth(t, fix.lat, fix.lon, fix.height)
  const forward = p.east.clone().multiplyScalar(Math.sin(fix.heading * RAD)).addScaledVector(p.north, Math.cos(fix.heading * RAD))
  const nose = forward.clone().multiplyScalar(Math.cos(fix.pitch * RAD)).addScaledVector(p.up, Math.sin(fix.pitch * RAD))
  const side = forward.clone().cross(p.up).normalize()
  const dorsal = side.clone().cross(nose).normalize()
  return { p, nose, side, dorsal, height: fix.height, lat: fix.lat, lon: fix.lon }
}

/** Tower clear to first-stage cutoff. In very humid air a passing transonic pressure drop
 * can briefly condense water around the vehicle. This veil is an illustration. */
export class ClimbAct extends SpaceAct {
  private jets = vec()
  private cloud: Smoke
  private layer: LowClouds
  private light = new T.PointLight(0xff8835, 0, 41, 1.6)
  constructor(t: Tools) {
    super(t, 70)
    this.layer = new LowClouds(t.store.noise, t.store.light)
    const random = dice(16)
    const mist = Array.from({ length: t.store.light ? 70 : 115 }, (_, i): Puff => {
      const a = i * 2.39996
      const y = 74 - random() * 22, r = 4.7 + (74 - y) * 0.35
      return {
        birth: random() * 1.7, life: 1.7, from: [Math.cos(a) * r, y, Math.sin(a) * r],
        push: [Math.cos(a) * 3, -20, Math.sin(a) * 3], drag: 0.15, rise: 0,
        size: 1.5 + random() * 3.3, grow: 3, thick: 0.22,
      }
    })
    this.cloud = new Smoke(mist, t.store.puffs.texture, [1, 1, 1])
    this.cloud.look.uLoop.value = 1
    this.near.scene.add(this.light)
  }
  get ready() {
    const patch = this.patch('florida')
    return super.ready && patch
  }
  // Prepare the first global view over several frames after countdown starts.
  // Keep the extra maps and reflections off the initial loading path.
  private uploaded = 0
  prime() {
    const { planets, stage: { gl, light } } = this.t
    const u = planets.uniforms, maps = [u.uDay, u.uClouds, u.uPatch, u.uNight]
    const pass = this.uploaded++
    if (pass === 0) planets.compile(gl)
    else if (pass === 1) this.layer.prepare(gl, light)
    else if (pass === 2) this.near.scene.environment = this.environment
    else {
      const image = maps[pass - 3]?.value
      if (image) gl.initTexture(image)
    }
    return this.uploaded >= maps.length + 3
  }
  frame(m: Moment) {
    const { store, stage, bodies } = this.t, r = store.rocket
    if (!r) return
    const t = m.get, { p, nose, side, dorsal, height, lat, lon } = trajectory(t), n = m.narrow
    this.space(m, p.at, p.up)
    this.patch('florida')
    this.near.fill.intensity += 0.41 * ease(18, 0, height)
    assemble(r, CLOSED); seat(r, this.near.scene)
    pose(r.root, nose, dorsal); r.root.rotateY(-0.26 * ease(13.2, 31, t))
    r.root.position.copy(nose).multiplyScalar(-51)
    const flame = store.flame
    if (flame.mesh.parent !== r.root) r.root.add(flame.mesh, this.cloud.mesh)
    this.light.position.copy(nose).multiplyScalar(-59)
    this.light.intensity = 170 * ease(42, 0, height)
    const u = ease(15, 159.5, t)
    const eye = side.clone(), aim = vec()
    let fov = 49
    if (m.tracking) {
      eye.multiplyScalar(n ? 116 : 104).addScaledVector(nose, 112).addScaledVector(dorsal, 32)
      fov = 51
    } else if (t < 93) {
      const v = ease(15, 93, t)
      eye.multiplyScalar(mix(216, 170, v)).addScaledVector(nose, mix(-47, 62, v)).addScaledVector(dorsal, mix(3, 68, v))
      aim.copy(nose).multiplyScalar(-1)
    } else {
      eye.multiplyScalar(mix(130, 74, u)).addScaledVector(nose, mix(-88, -128, u)).addScaledVector(dorsal, 54)
      aim.copy(nose).multiplyScalar(-22)
      fov = 47
    }
    // Keep the nose clear of the chapter rail and leave room above the
    // playhead for the exhaust as the rocket comes through the cloud deck.
    const room = n || m.tracking ? 0 : ease(88, 48, t)
    fov += 4.3 * room
    let right = 0.21 + 0.186 * clamp((m.aspect - 1.6) / 0.44) * room
    const bridge = ease(37, 15, t)
    stage.exposure = mix(.95,.77,bridge)
    stage.glowing = mix(1,.66,bridge)
    if (t < 49 && !m.tracking) {
      // At T+15 match the pad observer in east/up/south, including the
      // hardware's 51 m origin offset. Then arc around to a side-on view.
      const step = ease(49,15,t), vertical = eye.dot(p.up)
      const radius = mix(Math.sqrt(Math.max(0, eye.lengthSq()-vertical*vertical)),350,bridge)
      const azimuth = mix(Math.atan2(eye.dot(p.east),-eye.dot(p.north)),132*RAD,step)
      eye.copy(p.east).multiplyScalar(Math.sin(azimuth)*radius)
        .addScaledVector(p.north,-Math.cos(azimuth)*radius).addScaledVector(p.up,mix(vertical,-218,bridge))
      aim.lerp(p.up.clone().multiplyScalar(-25).addScaledVector(p.east,-1.2),bridge)
      right = mix(right,.32,bridge)
      fov = mix(fov,n ? 32 : 38,bridge)
    }
    this.near.shift.set(n ? 0 : right, n ? -.075 : t < 93 ? -.027+.069*room-.026*bridge : .02)
    this.near.aim(eye, aim, p.up, fov, m)
    this.jets.set(thrustAt(t, 0), thrustAt(t, 1), thrustAt(t, 2))
    flame.set(this.near.camera, m.at + 31, this.jets, mix(192, 134, u), 1, ease(4, 60, height))
    this.cloud.mesh.visible = t > 58 && t < 75
    this.cloud.look.uTime.value = m.at * 1.78
    this.cloud.look.uFade.value = 0.56 * ease(58, 65, t) * ease(75, 67, t)
    this.cloud.look.uSun.value.copy(bodies.sun)
    this.sky()
    const offset = windAt(t, height + .051 * bridge, (lon+80.604)*97.6, (28.61-lat)*111.2)
    this.layer.draw(stage.gl, this.near.camera, this.near.shift, frameOf(p), bodies.sun, offset, bridge, t+16)
    this.near.draw(stage)
  }
  leave() { this.t.store.flame.mesh.removeFromParent(); this.cloud.mesh.removeFromParent() }
  dispose() { super.dispose(); this.cloud.dispose(); this.layer.dispose() }
}

/** Both staging events, including the short coast between shutdown and ignition.
 * Everything is a function of mission time, including the free-flying parts. */
export class StageAct extends SpaceAct {
  private second = Array.from({ length: 5 }, () => thinFlame([0.48, 0.67, 1], 0.985, 32, 5.4, 1.16))
  private third = thinFlame([0.58, 0.76, 1], 0.985, 48, 7, 1.55)
  private escape = thinFlame([1, 0.62, 0.3], 0.28, 14, 3, 3.6)
  private spray: Vent
  private solids = new SolidBurns()
  private flakes: T.InstancedMesh<T.BufferGeometry, T.MeshStandardMaterial>
  private group = new T.Group()
  private flash = new T.PointLight(0xffbe79, 0, 30, 1.76)
  private jets = vec()
  private spin = new T.Matrix4()
  private rot = new T.Quaternion()
  private angle = new T.Euler()
  private pt = vec()
  private scale = vec()
  private debris = (() => {
    const random = dice(12)
    return Array.from({ length: 122 }, () => {
      const angle = random() * 2 * Math.PI
      return { x: Math.cos(angle), z: Math.sin(angle), kick: random() * 4.2 + 0.55, delay: random() * 0.62, scale: 0.013 + random() ** 3 * 0.064 }
    })
  })()

  constructor(t: Tools) {
    super(t, 71)
    this.second.forEach((jet, i) => {
      const a = (i * 90 + 45) * RAD, r = i ? 2.67 : 0
      jet.position.set(Math.cos(a) * r, joints.s2 - 3.3, Math.sin(a) * r)
    })
    this.third.position.y = joints.s3 - 3.5
    this.spray = new Vent(t.store.noise, t.store.light)
    this.flakes = new T.InstancedMesh(new T.TetrahedronGeometry(1), new T.MeshStandardMaterial({ color: 0xe8eff7, roughness: 0.46 }), this.debris.length)
    this.flakes.instanceMatrix.setUsage(T.DynamicDrawUsage)
    this.flakes.frustumCulled = false
    this.group.add(...this.second, this.third, this.escape, this.flakes, this.spray.mesh, this.solids.root, this.flash)
    this.near.scene.add(this.group)
  }

  get ready() { return super.ready && this.patch('florida') }

  private separate(r: Rocket, t: number) {
    const { first, ring, tower, second, tumble, tilt } = deploymentAt(t)
    const b = r.parts
    b.s1.visible = first < 320
    b.s1.position.y = -first
    b.s1.rotation.set(0.21 * tumble, 0.1 * tumble, -0.235 * tumble)
    b.ring.visible = ring < 330
    b.ring.position.y -= ring
    b.ring.rotation.set(0.039 * Math.max(0, t - ringDrop), 0, 0.058 * Math.max(0, t - ringDrop))
    b.les.visible = tower < 440
    b.les.position.y += tower
    b.les.position.z = tower * 0.14
    b.les.rotation.x = 0.14 * ease(towerDrop, towerDrop + 0.48, t)
    // The tapered adapter stays bolted to S-II. Rotate them about the SAME centre.
    b.s2.position.y -= second
    b.s2.rotation.set(-0.13 * tilt, 0.23 * tilt, 0.19 * tilt)
    b.cone.quaternion.copy(b.s2.quaternion)
    b.cone.position.set(0, joints.cone - joints.s2, 0).applyQuaternion(b.s2.quaternion).add(b.s2.position)
    this.escape.position.copy(b.les.position).addScaledVector(axisY, 2.45)
    this.escape.quaternion.copy(b.les.quaternion)
  }

  private particles(age: number, y: number, size: number) {
    this.flash.position.set(0, y, 0)
    this.flash.intensity = 235 * ease(-0.07, 0.03, age) * ease(0.54, 0.1, age)
    this.flakes.visible = age > 0 && age < 6.6
    if (!this.flakes.visible) return
    this.debris.forEach((p, i) => {
      const dt = Math.max(0, age - p.delay)
      const radius = size - .08 + p.kick * dt
      this.pt.set(p.x * radius, y - dt * (1.68 + 2 * p.kick) - dt ** 2 * 1.7, p.z * radius)
      this.rot.setFromEuler(this.angle.set(p.x + dt * p.kick * 6, dt * 4 * p.kick, p.z))
      this.scale.set(1, 0.39, 0.82).multiplyScalar(p.scale * ease(0, 0.12, dt) * ease(6, 4.8, dt))
      this.flakes.setMatrixAt(i, this.spin.compose(this.pt, this.rot, this.scale))
    })
    this.flakes.instanceMatrix.needsUpdate = true
  }

  frame(m: Moment) {
    const { store, stage } = this.t, r = store.rocket
    if (!r) return
    const t = m.get, { p, nose, side, dorsal } = trajectory(t)
    const last = t > 400, ring = !last && t > 180
    const split = last ? secondSplit : ring ? ringDrop : firstSplit
    const seam = last ? joints.s3 : ring ? joints.s2 : joints.ring
    const dt = t - split
    this.space(m, p.at, p.up)
    this.patch(last ? null : 'florida')
    assemble(r, CLOSED); seat(r, this.near.scene); pose(r.root, nose, dorsal)
    r.root.rotateY(-0.26)
    r.root.position.copy(nose).multiplyScalar(-seam)
    this.group.position.copy(r.root.position); this.group.quaternion.copy(r.root.quaternion)
    this.separate(r, t)
    this.solids.at(r, t)
    this.particles(dt, seam, last ? 3.3 : 5.03)

    const run = (j: typeof this.third, power: number) => {
      j.visible = power > 0.001
      j.material.uniforms.uPower.value = power
      j.material.uniforms.uTime.value = m.at
    }
    this.second.forEach((j, i) => run(j, ease(secondBurn, secondBurn + 1.56, t) * ease(secondStop + 0.25, secondStop, t) * (i === 0 ? ease(secondCentreStop + 0.2, secondCentreStop, t) : 1)))
    run(this.third, ease(thirdBurn, thirdBurn + 1.01, t))
    run(this.escape, ease(towerDrop, towerDrop + 0.13, t) * ease(towerDrop + 1.4, towerDrop + 1.1, t))

    // A camera following a single stage, or first a broadside, then a view down the ring.
    const n = m.narrow, closing = ease(-2, 3.9, dt)
    const relative = (forward: number, across: number, above: number) => nose.clone().multiplyScalar(forward).addScaledVector(side, across).addScaledVector(dorsal, above)
    let eye: T.Vector3, focus: T.Vector3, fov: number
    if (m.detail && !m.tracking) {
      // Anchor on the lower rim of the interstage. Its retro motors, the
      // separating tank dome and the emerging J-2 bells share one frame.
      const widening = ease(0, 4.8, dt)
      eye = relative(-8 - 18 * widening, (23 + 35 * widening) * (n ? 1.25 : 1), 5)
      focus = relative(-7 * widening, 0, 0)
      fov = 43
    } else if (m.detail) {
      eye = relative(-32, n ? 224 : 140, 39)
      focus = relative(8 - 19 * ease(.1, 6, dt), 0, 0)
      fov = 47
    } else if (m.tracking) {
      eye = relative(-72, 41, 22); focus = relative(ring ? 19 : 5, 0, 0); fov = 45
    } else if (ring && t > 196.2) {
      eye = relative(46, 22, 11); focus = relative(55 + 8 * ease(197.5, 199, t), 0, 0); fov = 56
    } else if (ring) {
      eye = relative(-42, -19 - closing * 12, 9); focus = relative(6, 0, 0); fov = 48
    } else {
      const follow = last ? ease(0.2, 6, dt) : ease(0.2, 4.7, dt)
      const fit = n ? clamp(0.94 / m.aspect, 1.38, 2.32) : clamp(1.61 / m.aspect, 1, 1.34)
      eye = relative(mix(21, -26, closing), mix(44, last ? 94 : 111, closing) * fit, mix(11, 17, closing))
      const middle = !last && n ? 7 * ease(-1, 1, dt) : 0
      focus = relative(mix(1, -6, follow) + middle + (n ? 34 - middle : 24) * ease(3, 6, dt), 0, 0)
      fov = 50
    }
    this.near.shift.set(n ? 0 : 0.155, n ? -0.08 : 0)
    this.near.aim(eye, focus, p.up, fov, m)
    // A strong pitch combined with zoom can otherwise put the eye
    // inside a stage. Constrain the cylindrical radius in flight axes.
    const camera = this.near.camera
    const transverse = camera.position.clone().addScaledVector(nose, -nose.dot(camera.position))
    const radius = transverse.length()
    if (radius < 8.5) {
      const outward = radius > .001 ? transverse.normalize() : side
      camera.position.addScaledVector(outward, 8.5 - radius)
      camera.lookAt(focus)
      this.near.lens()
    }
    this.spray.at(this.near.camera, dt, seam, last ? 3.3 : 5.03)
    const flame = store.flame
    if (flame.mesh.parent !== r.parts.s1) r.parts.s1.add(flame.mesh)
    this.jets.set(0, thrustAt(t, 1), thrustAt(t, 2))
    flame.set(this.near.camera, m.at, this.jets, 134, 1, 1)
    this.sky(); this.near.draw(stage)
  }
  leave() { this.t.store.flame.mesh.removeFromParent() }
  dispose() {
    super.dispose()
    for (const j of [...this.second, this.third, this.escape]) { j.geometry.dispose(); j.material.dispose() }
    this.solids.dispose(); this.spray.dispose(); this.flakes.dispose(); this.flakes.geometry.dispose(); this.flakes.material.dispose()
  }
}
const axisY = vec(0, 1, 0)

/** The parking orbit: tilted 32.5 degrees, 88 minutes a turn, at its most northern point when the engine stopped. */
export function parking(get: number) { const u = (90 + (get - thirdStop) * (360 / (88.2 * 60))) * RAD, tilt = 32.52 * RAD, lat = Math.asin(Math.sin(tilt) * Math.sin(u)) / RAD, lon = -53.459 - 90 + Math.atan2(Math.cos(tilt) * Math.sin(u), Math.cos(u)) / RAD - ((get - thirdStop) * 15.041) / 3600; return { lat, lon } }
const STACK: PartId[] = ['s3', 'unit', 'shroud', 'lm', 'sm', 'cm']

const SHUT = STACK.filter(x => x !== 'lm')

export class OrbitAct extends SpaceAct {
  private jet = thinFlame([0.58, 0.76, 1], 0.985, 48, 7, 1.55)
  constructor(t: Tools) { super(t); this.near.scene.add(this.jet) }
  get ready() { return super.ready && this.patch('canary') }
  frame(m: Moment) {
    const { store } = this.t, r = store.rocket; if (!r) return
    this.patch('canary')
    const t = m.get
    const position = (time: number) => {
      if (time <= thirdStop) return trajectory(time).p
      const { lat, lon } = parking(time)
      return overEarth(time, lat, lon, 191.13)
    }
    const p = position(t), sideAt = position(t + 0.8)
    const ahead = t < thirdStop ? trajectory(t).nose : sideAt.at.sub(p.at).normalize()
    const side = ahead.clone().cross(p.up).normalize()
    this.space(m, p.at, p.up); assemble(r, SHUT); seat(r, this.near.scene)
    r.cases(t - ullageDrop)
    pose(r.root, ahead, side); r.root.position.copy(ahead).multiplyScalar(-(joints.s3 + 15))
    this.jet.visible = t < thirdStop
    this.jet.quaternion.copy(r.root.quaternion)
    this.jet.position.copy(ahead).multiplyScalar(-18.5)
    this.jet.material.uniforms.uTime.value = m.at
    this.jet.material.uniforms.uPower.value = ease(thirdStop, thirdStop - 4, t)
    const u = m.at / 15, n = m.narrow; this.near.shift.set(n ? -0.075 : 0.16, n ? -0.047 : -0.02)
    if (m.tracking) this.follow(m, ahead, p.up, 44, vec(), 0.76)
    else this.near.aim(ahead.clone().multiplyScalar(mix(-38, -27, u)).addScaledVector(side, mix(-17, -30, u)).addScaledVector(p.up, mix(19, 14, u)).multiplyScalar(n ? 1.31 : 1.14), ahead.clone().multiplyScalar(n ? 0.6 : 2.8).addScaledVector(p.up, -3), p.up, 46, m)
    this.sky(); this.near.draw(this.t.stage)
  }
  dispose() { super.dispose(); this.jet.geometry.dispose(); this.jet.material.dispose() }
}

export class BurnAct extends SpaceAct {
  private jet = thinFlame([0.46, 0.62, 1], 0.95, 34, 7, 1.6)
  private plumeLight = new T.PointLight(0x8cbaff, 0, 26, 1.65)
  constructor(t: Tools) { super(t, 34); this.near.scene.add(this.jet, this.plumeLight) }
  frame(m: Moment) {
    const { store, planets } = this.t, r = store.rocket; if (!r) return
    this.patch(null); const n = m.narrow, u = m.at < 12 ? m.at / 12 : (m.at - 12) / 12; seat(r, this.near.scene)
    if (m.at < 12) {
      // From night into sunrise over the Pacific.
      const at = (t: number) => { const f = [[h(2, 44, 16), 5.04, 172.55, 196], [h(2, 47, 10), 7.2, 183.3, 226], [h(2, 50, 3), 9.52, 194.39, 321], [h(2, 50, 13), 9.98, 195.16, 334], [h(2, 51), 12.1, 199, 420]]; return overEarth(t, glide(f, t, 1), glide(f, t, 2), glide(f, t, 3)) }
      const p = at(m.get), ahead = at(m.get + 4).at.sub(p.at).normalize(), side = ahead.clone().cross(p.up).normalize(); this.space(m, p.at, p.up); const lit = sunlit(p.at, this.t.bodies.sun); this.near.sun.intensity = 4.1 * lit; this.near.sun.color.setRGB(1, mix(0.45, 0.96, lit), mix(0.2, 0.9, lit)); this.near.fill.intensity += 0.49 * (1 - lit) + 0.14
      this.near.fill.color.setRGB(0.09, 0.13, 0.18)
      assemble(r, SHUT); pose(r.root, ahead, side); r.root.position.copy(ahead).multiplyScalar(-(joints.s3 + 12)); this.jet.visible = true; this.jet.quaternion.copy(r.root.quaternion); this.jet.position.copy(ahead).multiplyScalar(-15.6); const j = (this.jet.material as T.ShaderMaterial).uniforms; j.uPower.value = ease(tliBurn.from, tliBurn.from + 1.8, m.get) * ease(tliBurn.to + 0.62, tliBurn.to, m.get); j.uTime.value = m.at
      this.jet.visible = j.uPower.value > 0.001
      this.plumeLight.position.copy(ahead).multiplyScalar(-17.4)
      this.plumeLight.intensity = j.uPower.value * 61
      this.near.shift.set(n ? 0 : 0.15, n ? -0.02 : -0.05)
      if (m.tracking) this.follow(m, ahead, p.up, 46, ahead.clone().multiplyScalar(-3))
      else this.near.aim(ahead.clone().multiplyScalar(mix(-46, -40, u)).addScaledVector(side, mix(13, 19, u)).addScaledVector(p.up, mix(7, 10, u)), ahead.clone().multiplyScalar(2), p.up, 48, m)
      planets.starlight = 0.5 * (1 - lit); planets.uniforms.uNightGain.value = 1.3
    } else {
      // Turning round to fetch the lunar module.
      const p = shipAt(m.get), out = p.clone().normalize(), ahead = shipAt(m.get + 30).sub(p).normalize(), sun = sunAt(m.get), side = ahead.clone().cross(out).normalize(); this.space(m, p, out); this.near.sun.intensity = 4.1; this.near.sun.color.set(0xfff6ea); this.jet.visible = false; this.plumeLight.intensity = 0; assemble(r, STACK)
      const nose = side.clone().multiplyScalar(0.72).addScaledVector(out, 0.55).addScaledVector(sun, 0.2).normalize(), face = sun.clone(); pose(r.root, nose, face); r.root.position.copy(nose).multiplyScalar(-(joints.shroud + 8))
      const s = m.at - 12
      const open = ease(0.5, 2.25, s), turn = ease(2.65, 6.45, s) * Math.PI
      const off = glide([[0.5, 0], [2.9, 9], [4.5, 12.7], [6.1, 12.7], [9.7, 0]], s)
      const lift = Math.max(0, s - 10.01) * 5.5
      r.petals.forEach((q, i) => {
        const a = (i + 0.5) * 90 * RAD, away = Math.max(0, s - 1.55)
        const d = 3 + away * 6.4
        q.rotation.set(open * 1.29 + away * 0.34, a, 0, 'YXZ')
        q.position.set(Math.sin(a) * d, 1.9 + away * 1.35, Math.cos(a) * d)
        q.visible = s < 9
      })
      // Rotate about the centre of the CSM. After contact, both ships leave the adapter together.
      const centre = joints.sm + 3.4
      const tip = joints.cm + 3.12 - centre
      r.parts.lm.position.y += lift
      const dock = r.parts.lm.position.y + 7.05 + tip
      const y = mix(centre, dock, turn / Math.PI) + off
      for (const id of ['sm', 'cm'] as const) {
        const local = joints[id] - centre
        r.parts[id].position.set(0, y + local * Math.cos(turn), local * Math.sin(turn))
        r.parts[id].rotation.set(turn, 0, 0)
      }
      r.antenna.visible = s > 1.2
      r.antenna.scale.setScalar(ease(1.2, 2.25, s))
      const focus = nose.clone().multiplyScalar(2.45 + off * 0.44 + lift * 0.82)
      this.near.shift.set(n ? 0 : 0.17, n ? -0.025 : 0)
      if (m.tracking) this.follow(m, nose, out, 42, focus, 0.25)
      else {
        const eye = nose.clone().multiplyScalar(mix(13, 17, u)).addScaledVector(face, 32).addScaledVector(out, 22).addScaledVector(side, mix(-12, -5, u))
        this.near.aim(eye.add(focus), focus, nose, 48, m)
      }
      planets.starlight = 0
    }
    this.sky(); this.near.draw(this.t.stage)
  }
  dispose() { super.dispose(); this.jet.geometry.dispose(); (this.jet.material as T.Material).dispose() }
}
/** 0 in the shadow of the Earth, 1 in full sunlight, reddened between by the air. */
export function sunlit(at: T.Vector3, sun: T.Vector3) { const b = at.dot(sun); if (b > 0) return 1; const miss = Math.sqrt(Math.max(0, at.lengthSq() - b * b)); return clamp((miss - 6374) / 45) }

export class CoastAct extends SpaceAct {
  frame(m: Moment) {
    const { store, planets } = this.t, r = store.rocket; if (!r) return
    this.patch(null); const p = shipAt(m.get), out = p.clone().normalize(), sun = sunAt(m.get); this.space(m, p, out); this.near.scene.environmentIntensity += 0.19; assemble(r, ['lm', 'sm', 'cm']); seat(r, this.near.scene); joined(r)
    // Broadside to the Sun, turning slowly so no side gets too hot.
    const north = vec(0, 0, 1), axis = sun.clone().cross(out).normalize(); if (axis.z < 0) axis.negate(); const roll = m.at * 0.22 + 0.6, face = sun.clone().applyAxisAngle(axis, roll); pose(r.root, axis, face); r.root.position.copy(axis).multiplyScalar(-MID)
    const side = out.clone().cross(axis).normalize(), n = m.narrow, u = m.at / 17; this.near.shift.set(n ? 0.13 : 0.22, n ? -0.083 : 0.024)
    // Looking home past the ship.
    if (m.tracking) this.follow(m, axis, out, 38, axis.clone().multiplyScalar(1.05), -0.4)
    else {
      const eye = out.clone().multiplyScalar(n ? 54 : 51.5).addScaledVector(side, mix(n ? 5 : 13, n ? 3 : 10, u)).addScaledVector(axis, mix(-2, 3, u))
      const focus = side.clone().multiplyScalar(n ? 0.8 : 4.6).addScaledVector(axis, n ? 1.46 : 0.68)
      this.near.aim(eye, focus, north, 34, m)
    }
    planets.starlight = 0.16; this.sky(); this.near.draw(this.t.stage)
  }
}
/** The two ships nose to nose, as they flew to the Moon. Zero is at the first stage's foot; the middle of the pair is at MID. */
export const MID = 104
export function joined(r: Rocket) { const y = MID - 0.2; r.parts.lm.position.set(0, y - 7.05, 0); r.parts.cm.position.set(0, y + 3.12, 0); r.parts.cm.rotation.set(Math.PI, 0, 0); r.parts.sm.position.set(0, y + 3.12 + (joints.cm - joints.sm), 0); r.parts.sm.rotation.set(Math.PI, 0, 0) }
