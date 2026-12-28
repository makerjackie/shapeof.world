/** Apollo 11 at LC-39A, from the count through tower clearance. */
import * as T from 'three'
import { Near, type Act, type Moment, type Tools } from './act'
import { assemble, CLOSED } from './acts-earth'
import { padDrift, padHeight, thrustAt } from './ascent'
import { Cape } from './cape'
import { Exhaust } from './exhaust'
import { fallingIce, Smoke, type Puff } from './fire'
import { dice, ease, mix, RAD, vec } from './math'
import { buildPad } from './pad'

function vents(light: boolean) {
  const roll = dice(55)
  // Separate service ports drift in the same light crosswind. Cold gas sinks
  // along the first stage while the higher vent sweeps out across the tower.
  const outlets = [
    [-3.4, 38.4, 3.64, 6.6, -3.7, 1.1], [-4.68, 63.4, 1.7, 8.9, -.61, .76],
    [2.9, 81.85, 1.34, 4.1, -2.66, .55], [4.53, 25.2, 2.27, 2.3, -5.34, .6],
  ]
  return Array.from({ length: light ? 163 : 304 }, (): Puff => {
    const n = roll()
    const [x, y, z, lateral, down, scale] = outlets[n < .38 ? 0 : n < .69 ? 1 : n < .78 ? 2 : 3]
    const wind = lateral * (.72 + roll() * .64)
    return {
      birth: roll() * 5.2, life: 4.8 + roll() * .75, from: [x, y, z],
      push: [-wind, down + (roll() - .5) * 2.4, .52 + roll() * 2.86],
      drag: .31 + .2 * roll(), rise: -.8 + roll() * 1.1, size: .19 + roll() * .38,
      grow: (1.21 + roll() * 1.16) * scale, thick: .065 + .135 * roll(),
    }
  })
}

export class PadAct implements Act {
  readonly near: Near
  private pad: ReturnType<typeof buildPad>
  private exhaust: Exhaust
  private vapour: Smoke
  private ice: ReturnType<typeof fallingIce>
  private fire = new T.PointLight(0xff792b, 0, 64, 1.55)
  private cape: Cape
  private sun = vec(-.803,.589,.092).normalize()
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
    this.exhaust = new Exhaust(store.noise, this.sun, store.light)
    this.vapour = new Smoke(vents(store.light), map, [0.89, 0.95, 1])
    this.vapour.look.uLoop.value = 1
    this.vapour.look.uSun.value.copy(this.sun)
    this.vapour.look.uSunlight.value.setRGB(1.46, 1.32, 1.17)
    this.vapour.look.uSky.value.setRGB(0.22, 0.32, 0.5)
    this.ice = fallingIce(store.light ? 1430 : 3220)
    this.ice.material.uniforms.uSun.value.copy(this.sun)
    scene.add(this.vapour.mesh, this.ice, this.fire)
    this.near.sun.intensity = 4.16
    this.near.sun.color.setRGB(1, 0.926, 0.81)
    this.near.fill.color.set(0xa9c8ef)
    this.near.fill.groundColor.set(0x9d856c)
    this.near.fill.intensity = 0.46
    scene.environment = store.surroundings('pad', [0.065, 0.161, 0.34], [0.45, 0.56, 0.72], [0.145, 0.133, 0.118], this.sun)
    scene.environmentIntensity = 0.27
    this.cape = new Cape(this.sun, store.noise, store.light)
  }

  get ready() { return !!this.t.store.rocket }

  private camera(m: Moment, up: number) {
    const { near } = this, { camera } = near
    const t = m.get, open = t < -9, n = m.narrow
    const space = m.aspect > 2.1
    const drift = m.calm ? 0 : Math.sin(m.alive * 0.12)
    let from: T.Vector3, to: T.Vector3, fov: number
    const full = open ? !m.tracking : m.tracking || t >= 4.4
    if (full && open) {
      // Low enough to feel the scale, far enough to see the escape tower.
      const a = (-23 + 6 * drift) * RAD, range = n ? 111 : 92
      from = vec(Math.sin(a) * range, 4.5 + 2.2 * drift, Math.cos(a) * range)
      to = vec(1, n ? 43 : 44, 0)
      near.shift.set(n ? -0.06 : 0.35, n ? -0.245 : 0.015)
      fov = n ? 58 : 68
    } else if (m.tower) {
      // A remote camera near the crane. The hatch comes up past the lens,
      // followed by both oxygen tanks, the ice shed from them and the bells.
      const rise = up + 89
      const gaze = rise - Math.log1p(Math.exp((rise - 114) * .25)) * 4
        + Math.log1p(Math.exp((up - 117) * .1)) * 10
      from = vec(9.2, 116.84, -7.75)
      to = vec(padDrift(t), gaze, 0)
      near.shift.set(n ? -.055 : .26, n ? -.086 : .043)
      fov = 79
    } else if (m.detail && !m.tracking) {
      // One continuous view through release. Dolly alongside the first
      // stage instead of cutting to the oxygen tank after 1.61 seconds.
      const lift = ease(0, 32, up)
      const angle = -49 * RAD
      const range = mix(17.4, 32, lift)
      from = vec(Math.sin(angle) * range + padDrift(t), up + mix(.52, -3.7, lift), Math.cos(angle) * range)
      to = vec(padDrift(t), up + mix(.98, .25, lift), 0)
      near.shift.set(n ? 0 : .23, n ? -.04 : .035)
      fov = n ? 60 : 45
    } else if (full) {
      // Follow liftoff from the ground with a long lens. Widen as the
      // vehicle clears the tower. Tracking keeps the whole stack in frame.
      const k = ease(4.15, 15, t)
      const framed = m.tracking ? 1 : ease(5.06, 8.96, t)
      const a = mix(-34, -48, k) * RAD
      const range = mix(158, mix(240, 350, k), framed)
      from = vec(Math.sin(a) * range, mix(17, 35, k), Math.cos(a) * range)
      to = vec(1.2, up + mix(7.4, mix(43, 26, k), framed), 0)
      near.shift.set(n ? -.026 : mix(.273, .32, framed), n ? -.085 : mix(.035, .016, framed))
      fov = n ? mix(30, mix(36, 32, k), framed) : mix(34, mix(42, 38, k), framed)
    } else if (t < 1.61) {
      // Look between two hold-down arms. Tracking the nearest bell leaves
      // both adjacent jets and the moving hydraulics in the picture.
      const k = open ? 0.21 + drift * 0.11 : ease(-9, 1.61, t)
      const angle = mix(-39, -54, k) * RAD, range = mix(16.4, 13.9, k)
      from = vec(Math.sin(angle) * range, mix(1.46, 0.28, k), Math.cos(angle) * range)
      to = vec(0, mix(1.13, 0.66, k) + up * 0.58, 0)
      near.shift.set(n ? 0 : open ? 0.37 : 0.26, n ? -0.041 : 0.155)
      fov = n ? 59 : 48
    } else {
      // Looking down the length of the oxygen tank gives the falling ice
      // and the receding launch deck a common frame of reference.
      const k = ease(1.37, 4.58, t)
      from = vec(mix(-16, -19, k), mix(54, 76, k), mix(23, 17, k))
      to = vec(1.24, mix(23, 38, k), 0)
      near.shift.set(n ? -0.042 : 0.21, n ? -0.071 : 0.12)
      fov = n ? 47 : 48
    }
    if (!n && space && !open) near.shift.x += 0.03
    camera.near = full ? 0.64 : 0.17
    near.aim(from, to, vec(0, 1, 0), fov, m)
    // Keep a dragged eye above the pad floor, and outside the tower and the nozzle cluster.
    const eye = camera.position
    const centre = padDrift(t)
    const outside = eye.y < up + 11 ? 10.3 : 8.4
    const clear = Math.hypot(eye.x - centre, eye.z)
    if (eye.y < deckFloor || clear < outside || inTower(eye)) {
      eye.y = Math.max(eye.y, deckFloor)
      if (clear < outside) {
        const offset = vec(eye.x - centre, 0, eye.z)
        if (clear < .01) offset.set(0, 0, 1)
        offset.setLength(outside)
        eye.x = centre + offset.x
        eye.z = offset.z
      }
      if (inTower(eye)) eye.x = 10.4
      camera.lookAt(to)
      near.lens()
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
    // Retain the outline of the metal lip against a nearly white flame.
    const close = m.detail && !m.tracking && !m.tower
    stage.exposure = .77 - (close ? .065 * power : 0)
    stage.glowing = close ? .48 : .66
    this.near.fill.intensity = close ? .57 : .46
    assemble(r, CLOSED)
    if (r.root.parent !== scene) scene.add(r.root)
    const flame = store.flame
    if (flame.mesh.parent !== r.root) r.root.add(flame.mesh)
    r.root.position.y = up
    r.root.position.x = padDrift(t)
    r.root.rotation.z = ease(13.2, 15, t) * RAD
    this.pad.at(t)
    this.camera(m, up)
    flame.set(camera, time, this.jets, Math.min(170, up * 1.53 + 15.2), mix(0.43, 1, ease(0, 24, up)))
    this.fire.position.copy(r.root.position).y -= 3.45
    this.fire.intensity = power * 189 * flick
    store.ship.userData.frost.set(ease(10, 4, t), ease(-0.63, 6.1, t) * 0.83)
    store.ship.userData.heat.set(this.fire.position.x, up - 2.28, 0, power * flick * 1.41)
    // The clamps and the underside share a smaller shadow frustum in
    // close-up, still deep enough to include the tower and launch deck.
    const radius = close ? 34 : 79
    const shadow = this.near.sun.shadow.camera
    if (shadow.right !== radius) {
      shadow.left = shadow.bottom = -radius
      shadow.right = shadow.top = radius
      shadow.updateProjectionMatrix()
    }
    this.near.light(this.sun, vec(0, (close ? 8 : 48) + up, 0))
    this.vapour.look.uTime.value = time
    this.vapour.look.uFade.value = ease(2.7, -0.72, t)
    this.vapour.mesh.visible = t < 2.7
    const ice = this.ice.material.uniforms
    // Submit the instanced ice once at zero size on the opening frame. On
    // some GPUs the first draw also prepares the vertex buffers and pipeline.
    this.ice.visible = t < 11 && (t >= -0.9 || !this.primed)
    ice.uTime.value = Math.max(-1, t); ice.uFire.value = power * 1.44
    this.cape.draw(stage.gl, camera, this.near.shift, time, power * ease(120, 0, up))
    if (power > 0 && !m.detail && !m.calm && !store.light) stage.heat(camera, r.root.position, store.noise, time, power)
    this.near.draw(stage)
    stage.lit = this.exhaust.draw(stage.gl, stage.light, camera, t, up, power, r.root.position.x)
    // Compile the hidden effects while the visitor reads the opening text.
    if (!this.primed) {
      this.primed = true
      stage.gl.compile(flame.mesh, camera, scene)
    }
  }
  leave() {
    const { store } = this.t
    store.flame.mesh.removeFromParent()
    store.ship.userData.heat.w = 0
    store.ship.userData.frost.set(0, 0)
  }
  dispose() {
    this.pad.dispose(); this.cape.dispose()
    this.exhaust.dispose(); this.vapour.dispose()
    this.ice.geometry.dispose(); this.ice.material.dispose(); this.near.sun.shadow.dispose()
  }
}
const meanPower = vec(0.2, 0.4, 0.4)
const deckFloor = -.18
const inTower = (eye: T.Vector3) => eye.x > 10.5 && eye.x < 26 && Math.abs(eye.z) < 8 && eye.y < 113
