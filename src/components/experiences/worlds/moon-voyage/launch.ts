/** Apollo 11 at LC-39A, from the count through tower clearance. */
import * as T from 'three'
import { Near, type Act, type Moment, type Tools } from './act'
import { assemble, CLOSED } from './acts-earth'
import { engineStarts, padHeight, release, thrustAt } from './ascent'
import { Cape } from './cape'
import { fallingIce, Smoke, type Puff } from './fire'
import { dice, ease, mix, RAD, vec } from './math'
import { buildPad } from './pad'

/** A continuous blanket along the flame trench, billows rising at its edges, then
 * steam from the deck. Birth times and trajectories stay identical on rewind. */
function exhaust(light: boolean) {
  const random = dice(39), list: Puff[] = [], n = light ? 245 : 390
  for (let i = 0; i < n; i++) {
    const birth = -6.15 + i / n * 22, side = i % 2 ? 1 : -1
    const billow = i % 5 < 2, deck = i % 7 === 4
    const push = (billow ? 64 : 101) + random() * 32
    const size = billow ? 6 : 4
    const scale = 0.55 + 0.45 * ease(-6, -2, birth)
    list.push({
      birth: deck ? birth + 1.65 : birth, life: 23 + random() * 9,
      from: [(random() - 0.5) * 13, deck ? -1 : -13, side * (deck ? 6 : 28 + random() * 5)],
      push: [(random() - 0.54) * (deck ? 18 : 37), (billow ? 4 : 0) + random() * (deck ? 4 : 6.3), side * (deck ? 22 : push) * scale],
      drag: deck ? 0.9 : 0.46 + random() * 0.24,
      rise: deck ? .36 : billow ? 1.2 + random() * 1.18 : 0.47 + random() * 0.51,
      size: size + random() * 4, grow: (deck ? 4.2 : billow ? 11.5 : 9.3) * scale + random() * 3.9,
      thick: deck ? 0.34 : 0.89,
    })
  }
  return list
}

/** Brief ignition transients. Each bank starts at its own bell, never at the tower. */
function starter() {
  const roll = dice(11)
  return Array.from({ length: 114 }, (_, i): Puff => {
    const group = i % 5, a = (45 + 90 * group) * RAD
    const x = group ? Math.sin(a) * 4.62 : 0, z = group ? Math.cos(a) * 4.62 : 0
    const late = i / 114, reach = 1 - 0.75 * late
    return {
      birth: engineStarts[group ? (group % 2 ? 2 : 1) : 0] + late * 3.8,
      life: 0.44 + roll() * 0.92, from: [x, -1.41, z],
      push: [x * 0.7 + roll() * 2.8 - 1.4, (1.86 + roll() * 6) * reach, z * 0.7 + roll() * 2.8 - 1.4],
      drag: 1.6, rise: 0.18, size: 0.43 + 0.64 * roll(), grow: 1.17 + roll() * 1.23, thick: 0.61,
    }
  })
}

function vents(light: boolean) {
  const roll = dice(55)
  const sockets = [[-3.4, 38.4, 3.64], [-4.68, 63.4, 1.7], [2.9, 81.85, 1.34], [4.53, 25.2, 2.27]]
  return Array.from({ length: light ? 82 : 136 }, (_, i): Puff => {
    const [x, y, z] = sockets[i % 4]
    return {
      birth: roll() * 7, life: 4.5 + roll() * 2.1, from: [x, y, z],
      push: [-4.6 - roll() * 5.6, -3.2 - roll() * 5.6, 0.7 + roll() * 2.3],
      drag: 0.66, rise: -0.38 + roll() * 0.7, size: 0.23 + roll() * 0.4,
      grow: 1.2 + roll() * 1.43, thick: 0.16 + 0.24 * roll(),
    }
  })
}

export class PadAct implements Act {
  readonly near: Near
  private pad: ReturnType<typeof buildPad>
  private smoke: Smoke
  private vapour: Smoke
  private burst: Smoke
  private ice: ReturnType<typeof fallingIce>
  private fire = new T.PointLight(0xff792b, 0, 64, 1.55)
  private cape: Cape
  private sun = vec(-0.63, 0.60, 0.49).normalize()
  private jets = vec()
  private primed = false

  constructor(private t: Tools) {
    const { store } = t
    this.near = new Near(79, store.light ? 1024 : 2048)
    this.near.camera.far = 5000
    const { scene } = this.near
    this.pad = buildPad(store.ship, store.light)
    scene.add(this.pad.root)
    const map = store.puffs.texture
    this.smoke = new Smoke(exhaust(store.light), map, [0.79, 0.77, 0.73])
    this.smoke.look.uFloor.value = -14.59
    this.smoke.look.uFog.value = 0.00022
    this.vapour = new Smoke(vents(store.light), map, [0.89, 0.95, 1])
    this.vapour.look.uLoop.value = 1
    for (const cloud of [this.smoke, this.vapour]) {
      cloud.look.uSun.value.copy(this.sun)
      cloud.look.uSunlight.value.setRGB(1.46, 1.32, 1.17)
      cloud.look.uSky.value.setRGB(0.22, 0.32, 0.5)
    }
    this.burst = new Smoke(starter(), map, [1, 1, 1])
    this.burst.look.uGlow.value = 1.24
    this.burst.mesh.renderOrder = 6
    this.ice = fallingIce(store.light ? 640 : 1320)
    this.ice.material.uniforms.uSun.value.copy(this.sun)
    scene.add(this.smoke.mesh, this.vapour.mesh, this.burst.mesh, this.ice, this.fire)
    this.near.sun.intensity = 3.63
    this.near.sun.color.setRGB(1, 0.926, 0.81)
    this.near.fill.color.set(0x9abdec)
    this.near.fill.groundColor.set(0xbba895)
    this.near.fill.intensity = 0.67
    scene.environment = store.surroundings('pad', [0.065, 0.161, 0.34], [0.45, 0.56, 0.72], [0.145, 0.133, 0.118], this.sun)
    scene.environmentIntensity = 0.47
    this.cape = new Cape(this.sun, store.noise, store.light)
  }

  get ready() { return !!this.t.store.rocket }

  private camera(m: Moment, up: number, power: number) {
    const { near } = this, { camera } = near
    const t = m.get, open = t < -9, n = m.narrow
    const space = m.aspect > 2.1
    const drift = m.calm ? 0 : Math.sin(m.alive * 0.12)
    const jolt = vec(Math.sin(t * 71) + Math.sin(t * 43), Math.sin(t * 83 + 1) + Math.sin(t * 37), 0)
      .multiplyScalar(m.calm ? 0 : power * 0.023)
    let from: T.Vector3, to: T.Vector3, fov: number
    const full = open ? !m.tracking : m.tracking || t >= 4.4
    if (full && open) {
      // Low enough to feel the scale, far enough to see the escape tower.
      const a = (-23 + 6 * drift) * RAD, range = n ? 111 : 92
      from = vec(Math.sin(a) * range, 4.5 + 2.2 * drift, Math.cos(a) * range)
      to = vec(1, n ? 43 : 44, 0)
      near.shift.set(n ? -0.06 : 0.35, n ? -0.245 : 0.015)
      fov = n ? 58 : 68
    } else if (full) {
      const k = ease(3.9, 15, t)
      const a = mix(-54, -34, k) * RAD
      const range = mix(235, 334, k)
      from = vec(Math.sin(a) * range, mix(6.9, 49, k), Math.cos(a) * range)
      to = vec(1.8, up + 44 - mix(2, 28, k), 0)
      near.shift.set(n ? -0.04 : 0.23, n ? -0.131 : -0.041)
      fov = n ? mix(39, 35, k) : mix(43, 39, k)
    } else if (t < 1.72) {
      // Across the deck: the tips of the fins and the five separate jets.
      const k = open ? 0.21 + drift * 0.11 : ease(-9, 1.72, t)
      const angle = mix(-66, -71, k) * RAD, range = mix(18, 23, k)
      from = vec(Math.sin(angle) * range, mix(0.05, 3.9, k), Math.cos(angle) * range).add(jolt)
      to = vec(0, mix(2.5, 1.18, k) + up * 0.65, 0)
      near.shift.set(n ? 0 : open ? 0.37 : 0.23, n ? -0.025 : 0.065)
      fov = n ? 60 : 46
    } else {
      // Look down past the frost at the first motion of the vehicle and the separating arms.
      const k = ease(release, 4.42, t)
      from = vec(mix(-16, -18, k), mix(42, 44, k), mix(25, 31, k)).add(jolt)
      to = vec(1.24, mix(23, 30, k), 0)
      near.shift.set(n ? -0.04 : 0.18, n ? -0.045 : 0.02)
      fov = n ? 48 : 61
    }
    if (!n && space && !open) near.shift.x += 0.03
    camera.near = full ? 0.64 : 0.17
    near.aim(from, to, vec(0, 1, 0), fov, m)
    // Keep a dragged eye above the pad floor, and outside the tower and the nozzle cluster.
    const eye = camera.position
    const clear = Math.hypot(eye.x, eye.z)
    if (eye.y < deckFloor || (clear < 9.3 && eye.y < 15) || (eye.x > 10 && eye.x < 26 && Math.abs(eye.z) < 8 && eye.y < 112)) {
      eye.y = Math.max(eye.y, deckFloor)
      if (clear < 9.3 && eye.y < 15) { eye.x *= 9.3 / Math.max(clear, 0.01); eye.z *= 9.3 / Math.max(clear, 0.01) }
      if (eye.x > 10 && eye.x < 26 && Math.abs(eye.z) < 8 && eye.y < 112) eye.x = 9.9
      camera.lookAt(to); near.lens()
    }
  }

  frame(m: Moment) {
    const { store, stage } = this.t, r = store.rocket
    if (!r) return
    const { scene, camera } = this.near
    const t = m.get, up = padHeight(t), time = t < -9 ? m.alive : t + 16
    this.jets.set(thrustAt(t, 0), thrustAt(t, 1), thrustAt(t, 2))
    const power = this.jets.dot(meanPower)
    const flick = 0.94 + 0.065 * Math.sin(time * 47) * Math.sin(time * 31)
    stage.exposure = 0.88; stage.glowing = 0.77
    assemble(r, CLOSED)
    if (r.root.parent !== scene) scene.add(r.root)
    const flame = store.flame
    if (flame.mesh.parent !== r.root) r.root.add(flame.mesh)
    r.root.position.y = up
    r.root.position.x = -Math.min(1.6, Math.max(0, t - 1.7) * 0.2)
    r.root.rotation.z = ease(13.2, 15, t) * RAD
    this.pad.at(t)
    this.camera(m, up, power)
    flame.set(camera, time, this.jets, Math.min(170, up * 1.53 + 15.2), mix(0.37, 1, ease(0, 24, up)))
    this.fire.position.copy(r.root.position).y -= 3.45
    this.fire.intensity = power * 356 * flick
    store.ship.userData.heat.set(this.fire.position.x, up - 2.28, 0, power * flick * 1.76)
    this.near.light(this.sun, vec(0, 48 + up, 0))
    this.smoke.mesh.visible = t > -6.15
    const s = this.smoke.look
    s.uTime.value = t
    const hand = m.hand
    s.uInspect.value = ease(0, 12, Math.abs(hand.yaw) + Math.abs(hand.pitch) + 9 * Math.abs(hand.zoom - 1))
    s.uFade.value = mix(0.12, 1, ease(24, 160, camera.position.length()))
    s.uFire.value.set(0, Math.min(23, up * 0.49 - 4.2), 0, power * 4.64 * flick * ease(190, 61, up))
    this.burst.mesh.visible = t > -6.4 && t < -1.96
    this.burst.look.uTime.value = t
    this.burst.look.uFade.value = ease(-1.96, -4.08, t)
    this.vapour.look.uTime.value = time
    this.vapour.look.uFade.value = ease(2.7, -0.72, t)
    this.vapour.mesh.visible = t < 2.7
    const ice = this.ice.material.uniforms
    // Submit the instanced ice once at zero size on the opening frame. On
    // some GPUs the first draw also prepares the vertex buffers and pipeline.
    this.ice.visible = t < 11 && (t >= -0.9 || !this.primed)
    ice.uTime.value = Math.max(-1, t); ice.uFire.value = power * 1.26; ice.uGrowth.value = 1.01
    this.cape.draw(stage.gl, camera, this.near.shift, time, power * ease(120, 0, up))
    if (power > 0 && !m.calm && !store.light) stage.heat(camera, r.root.position, store.noise, time, power)
    this.near.draw(stage)
    // The flame and exhaust are hidden during the opening shot. Compile
    // them against this pass's lights and target before the countdown needs them.
    if (!this.primed) {
      this.primed = true
      for (const object of [flame.mesh, this.smoke.mesh, this.burst.mesh]) {
        stage.gl.compile(object, camera, scene)
      }
    }
  }
  leave() { this.t.store.flame.mesh.removeFromParent(); this.t.store.ship.userData.heat.w = 0 }
  dispose() {
    this.pad.dispose(); this.cape.dispose()
    for (const smoke of [this.smoke, this.burst, this.vapour]) smoke.dispose()
    this.ice.geometry.dispose(); this.ice.material.dispose(); this.near.sun.shadow.dispose()
  }
}
const meanPower = vec(0.2, 0.4, 0.4)
const deckFloor = -0.18
