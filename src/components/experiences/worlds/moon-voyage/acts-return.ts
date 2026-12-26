/** Climbing to the rendezvous, joining Columbia and leaving the Moon.
 * The scene is centred on the ship in metres. Earth and Moon directions
 * are computed separately in the inertial frame, in kilometres. */
import * as T from 'three'
import { pose, type Moment, type Tools } from './act'
import { assemble, SpaceAct, sunlit } from './acts-earth'
import { CORRECTION, DOCK, JETTISON, LUNAR_START, LUNAR_STOP, returnFlight, riseAt, SM_DROP, TEI } from './arrival'
import { thinFlame } from './fire'
import { Kit, looks } from './kit'
import { clamp, ease, mix, RAD, vec } from './math'
import { PICTURES } from './planets'
import { joints, type Rocket } from './rocket'
import { moonAt, overMoon, returnAt, sunAt } from './where'

const tip = joints.cm + 3.12, nozzle = joints.sm - 2.85
const jet = (ascent: boolean) => ascent
  ? thinFlame([.91, .8, 1], .35, 6.8, 2.06, .87)
  : thinFlame([.67, .74, 1], 1.22, 23, 7.2, .94)

abstract class ReturnOrbit extends SpaceAct {
  protected plume: ReturnType<typeof jet>
  constructor(t: Tools, ascent: boolean) {
    super(t, 16)
    this.plume = jet(ascent)
    this.near.scene.add(this.plume)
  }
  get ready() {
    const { store, planets } = this.t, u = planets.uniforms
    const moon = store.picture(PICTURES.moon), shape = store.picture(PICTURES.shape)
    if (moon && u.uMoonMap.value !== moon) planets.picture('uMoonMap', moon)
    if (shape && u.uMoonShape.value !== shape) planets.picture('uMoonShape', shape)
    return !!moon && super.ready && !!store.craters(5)
  }
  protected light(m: Moment, at: T.Vector3, up: T.Vector3, nearMoon: number) {
    const { planets, stage, bodies, store } = this.t
    this.patch(null)
    this.space(m, at, up)
    const n = this.near
    n.sun.intensity = 4.1 * sunlit(at, bodies.sun)
    n.scene.environmentIntensity += .18
    planets.uniforms.uMoonGain.value = .91
    planets.starlight = .08
    if (nearMoon > 0) {
      n.fill.position.copy(up)
      n.fill.color.setRGB(.018, .018, .025)
      n.fill.groundColor.setRGB(.72, .68, .65)
      n.fill.intensity = .06 + nearMoon * (.22 + .46 * Math.max(0, up.dot(bodies.sun)))
      n.scene.environment = store.surroundings('moon', [.004, .004, .006], [.05, .048, .044], [.3, .285, .26])
      n.scene.environmentIntensity = .23 + .44 * nearMoon
      n.scene.environmentRotation.setFromQuaternion(new T.Quaternion().setFromUnitVectors(vec(0, 1, 0), up))
    }
    stage.exposure = 1.04
    n.shift.set(m.narrow ? 0 : .18, m.narrow ? -.042 : 0)
  }
  protected columbia(r: Rocket, axis: T.Vector3, face: T.Vector3, centre: number) {
    if (r.root.parent !== this.near.scene) this.near.scene.add(r.root)
    assemble(r, ['sm', 'cm'])
    pose(r.root, axis, face)
    r.root.position.copy(axis).multiplyScalar(-centre)
  }
  protected fire(m: Moment, ship: T.Object3D, power: number, offset: number) {
    const jet = this.plume
    jet.visible = power > 0
    if (!jet.visible) return
    jet.position.copy(ship.position).add(vec(0, offset, 0).applyQuaternion(ship.quaternion))
    jet.quaternion.copy(ship.quaternion)
    const u = (jet.material as T.ShaderMaterial).uniforms
    u.uTime.value = m.at
    u.uPower.value = power
  }
  dispose() {
    super.dispose()
    this.plume.geometry.dispose()
    this.plume.material.dispose()
  }
}

/** Nose-to-nose separation of the docking rims. During soft capture
 * Columbia retracts the probe. After final jettison it stays with Eagle. */
export function aperture(get: number) {
  const t = Math.max(0, DOCK - get), left = Math.max(0, get - JETTISON)
  return .037 * t + .00049 * t * t + .37 * left
}

function dockingProbe() {
  const k = new Kit(), origin = vec()
  k.rod(looks.dark, origin, vec(0, .58, 0), .041, 10)
  k.rod(looks.steel, vec(0, .18, 0), vec(0, .71, 0), .03, 10)
  k.rod(looks.steel, vec(0, .65, 0), vec(0, .75, 0), .091, 10, .054)
  for (let i = 0; i < 3; i++) {
    const a = i * Math.PI * 2 / 3, foot = vec(Math.sin(a) * .28, 0, Math.cos(a) * .28)
    k.rod(looks.dark, foot, vec(0, .37, 0), .022)
    k.rod(looks.steel, foot, vec(0, .59, 0), .014)
  }
  return k.geometry()
}

export class MeetAct extends ReturnOrbit {
  private eagle = new T.Group()
  private probe: T.Mesh
  constructor(t: Tools) {
    super(t, true)
    this.probe = new T.Mesh(dockingProbe(), t.store.ship)
    this.probe.castShadow = this.probe.receiveShadow = true
    this.near.scene.add(this.eagle, this.probe)
  }
  frame(m: Moment) {
    const { store, stage } = this.t, r = store.rocket, stages = store.eagleStages
    if (!r || !stages) return
    if (!this.eagle.children.length) {
      const hull = new T.Mesh(stages.ascent, store.ship)
      hull.position.y = -5.05
      hull.castShadow = hull.receiveShadow = true
      this.eagle.add(hull)
    }
    const { get, at, narrow } = m, n = this.near, eagle = this.eagle
    if (get <= LUNAR_STOP) {
      if (r.root.parent === n.scene) n.scene.remove(r.root)
      this.probe.visible = false
      const t = (get - LUNAR_START) / (LUNAR_STOP - LUNAR_START)
      const { km } = riseAt(get)
      const { up, east, north, at: p } = overMoon(get, .67 + .06 * t, 23.47 - 10.45 * t ** 2.35, km)
      this.light(m, p, up, 1)
      const pitch = mix(15, 89.4, ease(.04, .61, t) ** .62) * RAD
      const ahead = up.clone().multiplyScalar(Math.cos(pitch)).addScaledVector(east, -Math.sin(pitch))
      const face = east.clone().multiplyScalar(Math.cos(pitch)).addScaledVector(up, Math.sin(pitch))
      pose(eagle, ahead, face)
      eagle.position.set(0, 0, 0)
      this.fire(m, eagle, ease(LUNAR_STOP, LUNAR_STOP - 5, get), 2.88 - 5.05)
      const arm = north.clone().multiplyScalar(.74).addScaledVector(east, mix(.79, -.26, t)).addScaledVector(up, mix(.066, .21, t))
      const focus = ahead.clone().multiplyScalar(-.52)
      const range = m.tracking ? 17 : mix(15.5, 21, t)
      n.aim(arm.setLength(range * (narrow ? 1.24 : 1)), focus, up, 39, m)
    } else {
      const dt = Math.max(0, get - JETTISON), gap = aperture(get)
      const out = get >= JETTISON - 3
      const lon = out ? 41.85 - .051 * (get - JETTISON) : 67.31 - .051 * (get - DOCK)
      const { up, east, north, at: p } = overMoon(get, out ? 1.1 : 1.18, lon, returnFlight(get).moon)
      this.light(m, p, up, 1)
      const axis = east.clone().negate().addScaledVector(up, .036).addScaledVector(north, .24).normalize()
      this.columbia(r, axis, north, tip)
      this.plume.visible = false
      pose(eagle, axis.clone().negate().applyAxisAngle(north, dt * .006), north)
      eagle.rotateY(.15 + dt * .022)
      eagle.position.copy(axis).multiplyScalar(2 + gap).addScaledVector(up, -.031 * dt)
      const retraction = get < DOCK ? ease(0, .78, gap) : 0
      this.probe.visible = retraction > .008
      this.probe.quaternion.copy(r.root.quaternion)
      this.probe.scale.set(1, retraction, 1)
      const close = m.tracking ? 0 : ease(7.65, 9.41, at) * ease(12.6, 10.72, at)
      const focus = axis.clone().multiplyScalar(gap / 2 - mix(2.95, 0, close))
      const arm = north.clone().multiplyScalar(.92).addScaledVector(east, mix(.31, -.15, ease(5, 12, at))).addScaledVector(up, .48 + .11 * close)
      const distance = mix(22 + gap * 1.64, 8.5, close) * (narrow ? 1.36 : 1)
      if (!m.tracking && at < 7.27) {
        // Off Columbia's bow, with the half-lit Earth over the approaching LM.
        r.root.visible = this.probe.visible = false
        const eye = eagle.position.clone().addScaledVector(east, gap * .61 + 6.34).addScaledVector(north, gap * .27 + 2.13).addScaledVector(up, .79)
        const aim = eagle.position.clone().addScaledVector(north, .28).addScaledVector(up, .15)
        n.aim(eye, aim, up, 59, m)
      } else n.aim(arm.setLength(distance).add(focus), focus, up, 40, m)
    }
    this.sky()
    n.draw(stage)
  }
  dispose() { super.dispose(); this.probe.geometry.dispose() }
}

/** The RCS nozzles are at the outer edge of each white quad on the SM.
 * In the midcourse correction the axial set fires for ten seconds. At
 * separation the opposite set pushes the SM away, plus a short roll pulse. */
class Quads {
  private jets = Array.from({ length: 8 }, () => thinFlame([.71, .79, 1], .15, 3.47, 1.17, 1.41))
  constructor(scene: T.Scene) { scene.add(...this.jets) }
  set(r: Rocket, get: number, t: number) {
    const sm = r.parts.sm, dt = get - SM_DROP
    const correcting = get >= CORRECTION.from && get < CORRECTION.to
    const rotation = r.root.quaternion.clone().multiply(sm.quaternion)
    const origin = sm.position.clone().applyQuaternion(r.root.quaternion).add(r.root.position)
    this.jets.forEach((jet, i) => {
      const roll = i >= 4
      jet.visible = roll ? dt > 0 && dt < 7.5 : correcting || (dt > 0 && dt < 62)
      if (!jet.visible) return
      const a = (i % 4 * 90 + 7) * RAD, sign = correcting ? -1 : 1
      const turn = new T.Quaternion().setFromAxisAngle(vec(0, 1, 0), a)
      jet.position.set(roll ? .495 : 0, 2.75 + (roll ? 0 : .495 * sign), 2.195)
        .applyQuaternion(turn).applyQuaternion(rotation).add(origin)
      jet.quaternion.copy(rotation).multiply(turn)
      if (roll) jet.rotateZ(Math.PI / 2)
      else if (!correcting) jet.rotateX(Math.PI)
      jet.material.uniforms.uTime.value = t + i
      jet.material.uniforms.uPower.value = correcting ? 2.1 : 1
    })
  }
  dispose() { this.jets.forEach(j => { j.geometry.dispose(); j.material.dispose() }) }
}

export function moduleGap(get: number) {
  const t = Math.max(0, get - SM_DROP)
  return t * (.28 + .077 * t)
}

export class HomeAct extends ReturnOrbit {
  private rcs: Quads
  constructor(t: Tools) {
    super(t, false)
    this.rcs = new Quads(this.near.scene)
  }
  frame(m: Moment) {
    const { store, stage } = this.t, r = store.rocket
    if (!r) return
    const { at, get } = m
    if (get <= TEI.to) this.depart(m, r)
    else if (at < 16.01) this.coast(m, r)
    else this.separate(m, r)
    this.rcs.set(r, get, at)
    this.sky()
    this.near.draw(stage)
  }
  private depart(m: Moment, r: Rocket) {
    const { get, narrow } = m
    const t = clamp((get - TEI.from) / (TEI.to - TEI.from))
    const { at, north, east, up } = overMoon(get, mix(-.16, .5, t), mix(164.02, 154.02, t), returnFlight(get).moon)
    this.light(m, at, up, 1)
    const axis = east.negate().addScaledVector(north, .066).addScaledVector(up, .09 * t).normalize()
    this.columbia(r, axis, north, (tip + nozzle) / 2)
    this.fire(m, r.root, ease(TEI.from, TEI.from + 2, get) * ease(TEI.to, TEI.to - 2, get), nozzle)
    if (m.tracking) this.follow(m, axis, up, 24)
    else {
      const aim = axis.clone().multiplyScalar(-1.85)
      const eye = north.clone().multiplyScalar(.92).addScaledVector(axis, mix(-.69, .24, t)).addScaledVector(up, .36)
      this.near.aim(eye.setLength((narrow ? 34 : 26) - 3 * t).add(aim), aim, up, 39, m)
    }
  }
  private coast(m: Moment, r: Rocket) {
    const { get, at, narrow } = m, p = returnAt(get), sun = sunAt(get)
    const north = vec(0, 0, 1)
    const fromMoon = p.clone().sub(moonAt(get)), height = fromMoon.length() - 1737.4
    const leave = at < 8.31, out = leave ? fromMoon.normalize() : p.clone().normalize()
    this.light(m, p, out, ease(14000, 0, height))
    this.plume.visible = false
    const axis = sun.clone().cross(p).normalize()
    if (axis.z < 0) axis.negate()
    const turn = at * .62 + 1.06
    const face = sun.clone().applyAxisAngle(axis, turn)
    this.columbia(r, axis, face, (tip + nozzle) / 2)
    const n = this.near
    n.scene.environmentIntensity += .19
    if (m.tracking) this.follow(m, axis, sun, 25, vec(), -.32)
    else {
      const side = north.clone().cross(out).normalize()
      const time = leave ? ease(5.3, 8.3, at) : ease(8.3, 16, at)
      const range = (leave ? 38 : 58) * (narrow ? 1.11 : 1)
      const aim = side.clone().multiplyScalar((narrow ? 1.4 : 3.87) * (leave ? 1 : -1))
      const eye = out.multiplyScalar(range)
        .addScaledVector(side, (leave ? 1 : -1) * (narrow ? 4 : 12) * (1 - time * .34))
        .addScaledVector(north, mix(-3, 4, time))
      n.aim(eye, aim, north, leave ? 32 : mix(24, 29, time), m)
    }
  }
  private separate(m: Moment, r: Rocket) {
    const { get, narrow, tracking } = m, p = returnAt(get)
    const up = p.clone().normalize()
    const velocity = returnAt(get + 1).sub(returnAt(get - 1)).normalize()
    const axis = velocity.clone().projectOnPlane(up).normalize()
    const side = axis.clone().cross(up).normalize(), n = this.near
    this.light(m, p, up, 0)
    this.plume.visible = false
    const dt = Math.max(0, get - SM_DROP), drift = moduleGap(get)
    this.columbia(r, axis, side, joints.cm + 1.1)
    const cm = r.parts.cm, sm = r.parts.sm
    sm.visible = dt < 64
    sm.position.y -= drift
    sm.rotateY(.205 * dt * Math.min(1, dt / 7.5))
    sm.rotateX(.0065 * dt * ease(9, 23, dt))
    // Rotate about the crew compartment rather than a point on the shield.
    const tilt = Math.acos(clamp(velocity.clone().negate().addScaledVector(up, .32).normalize().dot(axis), -1, 1))
    cm.rotation.z = ease(4, 52, dt) * tilt
    cm.position.set(0, joints.cm + 1.1, 0).sub(vec(0, 1.1, 0).applyQuaternion(cm.quaternion))
    this.t.planets.starlight = .34
    n.scene.environmentIntensity += .29
    if (n.sun.intensity < .01) {
      // In Earth's shadow retain just enough reflected light to inspect the
      // hardware. There is no Sun or engine flare behind the vehicle.
      n.fill.color.setRGB(.21, .27, .4)
      n.fill.groundColor.setRGB(.47, .54, .66)
      n.fill.intensity = .72
    }
    const pull = ease(6, 29, dt)
    const aim = axis.clone().multiplyScalar((1 - pull) * (-3.45 - Math.min(1.95, .2 * drift)))
    const range = (narrow ? 1.23 : 1) * (tracking ? 24 : mix(21.2, 14.2, pull) + 7.3 * Math.sin(Math.PI * pull))
    const horizon = Math.acos(6371 / p.length()) - .074
    const eye = side.clone().multiplyScalar(.86).addScaledVector(axis, mix(.18, -.37, pull)).normalize()
    eye.multiplyScalar(Math.cos(horizon)).addScaledVector(up, Math.sin(horizon)).setLength(range)
    n.aim(eye.add(aim), aim, up, 39, m)
  }
  dispose() { super.dispose(); this.rcs.dispose() }
}
