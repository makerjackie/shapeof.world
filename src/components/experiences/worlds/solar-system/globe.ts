/** One planet or moon: the ball, the air around it and the rings, all at radius 1. */
import * as T from 'three'
import { BODIES, type BodyId } from './bodies'
import { airMaterial, glareMaterial, ringMaterial, RING_KM, shellOf, sunMaterial, surfaceMaterial, uranusStrip, URANUS_KM } from './materials'
import { iceJets } from './plume'
import { earthFiles, mapOf, type Pictures } from './textures'

let fine: T.SphereGeometry | undefined, plain: T.SphereGeometry | undefined, square: T.PlaneGeometry | undefined
const TURN = 2 * Math.PI
const MAPS = [['uMap', 'uReady'], ['uClouds', 'uCloudsReady'], ['uNight', 'uNightReady'], ['uRelief', 'uReliefReady']] as const
const shadowRotation = new T.Matrix4()
const sunView = new T.Vector3(), sunLocal = new T.Vector3(), eye = new T.Vector3(), turned = new T.Quaternion(), about = new T.Quaternion(), UP = new T.Vector3(0, 1, 0)

export class Globe {
  readonly group = new T.Group()
  readonly surface: T.Mesh<T.BufferGeometry, T.ShaderMaterial>
  private air?: T.Mesh<T.BufferGeometry, T.ShaderMaterial>
  private ring?: T.Mesh<T.BufferGeometry, T.ShaderMaterial>
  private glare?: T.Mesh<T.BufferGeometry, T.ShaderMaterial>
  private strip?: T.DataTexture
  private jets?: ReturnType<typeof iceJets>
  private dt = 0
  shadow = new T.Vector4()
  light = 1
  glarePower = 1
  showRings = true
  pixelRatio = 1
  /** Whether the close-up pictures are wanted. */
  near = false
  /** Radius on screen in pixels. */
  pixels = 100
  /** Venus only: how far the clouds are drawn aside, 0 to 1. */
  open = 0
  constructor(readonly id: BodyId) {
    fine ??= new T.SphereGeometry(1, 192, 112); plain ??= new T.SphereGeometry(1, 64, 40); square ??= new T.PlaneGeometry(2, 2)
    const body = BODIES[id]
    this.surface = new T.Mesh<T.BufferGeometry, T.ShaderMaterial>(plain, id === 'sun' ? sunMaterial() : surfaceMaterial(id))
    this.surface.scale.y = 1 - body.flat
    this.group.add(this.surface)
    const air = airMaterial(id)
    if (air) {
      this.air = new T.Mesh<T.BufferGeometry, T.ShaderMaterial>(plain, air)
      this.air.scale.set(1, 1 - body.flat, 1).multiplyScalar(shellOf(body.air![1])); this.air.renderOrder = 2
      this.group.add(this.air)
    }
    if (id === 'saturn' || id === 'uranus') {
      const [from, to] = id === 'saturn' ? RING_KM : URANUS_KM, geometry = new T.RingGeometry(from / body.km, to / body.km, 192, 1)
      geometry.rotateX(-Math.PI / 2)
      this.ring = new T.Mesh<T.BufferGeometry, T.ShaderMaterial>(geometry, ringMaterial(id)); this.ring.renderOrder = 1
      if (id === 'uranus') { this.strip = uranusStrip(); this.ring.material.uniforms.uLit.value = this.ring.material.uniforms.uUnlit.value = this.strip; this.ring.material.uniforms.uReady.value = 1 }
      this.group.add(this.ring)
    }
    if (id === 'enceladus') { this.jets = iceJets(); this.surface.add(this.jets) }
    if (id === 'sun') { this.glare = new T.Mesh<T.BufferGeometry, T.ShaderMaterial>(square, glareMaterial()); this.glare.renderOrder = 3; this.group.add(this.glare) }
  }

  /** `sun` is the direction of the light in the scene; `days` turns the ball. */
  update(camera: T.PerspectiveCamera, pictures: Pictures, sun: T.Vector3, turns: number, dt: number, seconds: number) {
    const { surface, ring, air, glare } = this, u = surface.material.uniforms, body = BODIES[this.id]
    this.dt = dt
    surface.geometry = this.near || this.pixels > 100 ? fine! : plain!
    if (air) air.geometry = surface.geometry
    if (this.jets) {
      this.jets.visible = this.pixels > 50
      this.jets.material.uniforms.uTime.value = seconds
      const alignment = eye.subVectors(camera.position, this.group.position).normalize().dot(sun)
      this.jets.material.uniforms.uPower.value = .09 + .91 * (1 - T.MathUtils.smoothstep(alignment, -.84, .28))
      this.jets.material.uniforms.uPixels.value = this.pixels * this.pixelRatio
    }
    surface.rotation.y = (turns % 1) * TURN
    if (this.id === 'sun') {
      u.uTime.value = seconds; u.uFine.value = Math.log2(Math.min(32, Math.max(1, this.pixels / 260)))
      this.group.updateWorldMatrix(true, false)
      const size = this.group.matrixWorld.getMaxScaleOnAxis(), distance = eye.setFromMatrixPosition(this.group.matrixWorld).distanceTo(camera.position), near = distance / size, disc = near / Math.sqrt(Math.max(near * near - 1, .01)), half = disc + near * .24
      glare!.scale.setScalar(half); glare!.material.uniforms.uDisc.value = disc / half
      glare!.material.uniforms.uTime.value = seconds
      glare!.material.uniforms.uPower.value = this.glarePower
      glare!.lookAt(camera.position)
      return
    }
    this.group.updateWorldMatrix(true, false)
    this.group.getWorldQuaternion(turned).invert()
    sunView.copy(sun).transformDirection(camera.matrixWorldInverse)
    sunLocal.copy(sun).applyQuaternion(turned)
    if (ring) {
      // Hair-thin rings turn to dust when small, so they fade instead.
      ring.visible = this.showRings
      if (this.id === 'uranus') ring.material.uniforms.uShow.value = Math.min(1, Math.max(0, (this.pixels - 16) / 35))
      ring.material.uniforms.uSunLocal.value.copy(sunLocal)
      ring.material.uniforms.uEyeLocal.value.copy(this.group.worldToLocal(eye.copy(camera.position)))
    }
    u.uSunLocal.value.copy(sunLocal).applyQuaternion(about.setFromAxisAngle(UP, -surface.rotation.y))
    u.uSun.value.copy(sunView); u.uTime.value = seconds; u.uLight.value = this.light
    if (this.id === 'jupiter') {
      u.uShadow.value.copy(this.shadow).setW(0)
      u.uShadow.value.applyMatrix4(shadowRotation.makeRotationFromQuaternion(about))
      u.uShadow.value.w = this.shadow.w
    }
    for (const [map, ready] of MAPS) {
      if (u[map].value?.userData.expired) { u[map].value = null; u[ready].value = 0 }
    }
    if (air) {
      air.material.uniforms.uSunLocal.value.copy(sunLocal); air.updateWorldMatrix(false, false)
      air.material.uniforms.uEyeLocal.value.copy(air.worldToLocal(eye.copy(camera.position)))
    }

    const ease = (key: string, to: number, rate = 2.2) => { u[key].value = Math.min(to, u[key].value + dt * rate) }
    if (body.skin === 'earth') {
      const [day, clouds, night] = earthFiles(this.near)
      this.wear(pictures, 'uMap', 'uReady', day!, earthFiles(false)[0]!); this.wear(pictures, 'uClouds', 'uCloudsReady', clouds!, earthFiles(false)[1]!)
      const lamps = night && pictures.get(night)
      if (lamps) { u.uNight.value = lamps; ease('uNightReady', 1) }
    } else if (body.skin === 'venus') {
      if (this.open > 0) { const radar = pictures.get('venus-radar-2k.webp'); if (radar) { u.uMap.value = radar; ease('uReady', 1) } }
      u.uMix.value = this.open
    } else if (body.skin === 'map') {
      const far = mapOf(this.id, false)!
      this.wear(pictures, 'uMap', 'uReady', this.near ? mapOf(this.id, true)! : far, far)
      if (body.relief && this.near) { const relief = pictures.get(`${this.id}-normal.webp`, true); if (relief) { u.uRelief.value = relief; ease('uReliefReady', 1) } }
    }
    if (this.id === 'saturn') {
      const lit = pictures.get('ring-lit.webp'), unlit = pictures.get('ring-unlit.webp'), r = ring!.material.uniforms
      if (r.uLit.value?.userData.expired || r.uUnlit.value?.userData.expired) {
        r.uLit.value = r.uUnlit.value = u.uRing.value = null; r.uReady.value = 0
      }
      if (lit && unlit) { r.uLit.value = lit; r.uUnlit.value = unlit; u.uRing.value = lit; r.uReady.value = Math.min(1, r.uReady.value + dt * 2) }
      u.uRingKm.value.z = r.uReady.value
    }
  }

  /** The best picture there is so far; the small one stays on until the large one is whole. */
  private wear(pictures: Pictures, map: string, ready: string, want: string, small: string) {
    const u = this.surface.material.uniforms, best = pictures.get(want) ?? (u[map].value ? null : pictures.get(small))
    if (best) u[map].value = best
    if (u[map].value) u[ready].value = Math.min(1, u[ready].value + this.dt * 3.4)
  }

  dispose() {
    this.jets?.geometry.dispose(); this.jets?.material.dispose()
    this.surface.material.dispose(); this.air?.material.dispose(); this.ring?.material.dispose(); this.ring?.geometry.dispose(); this.glare?.material.dispose(); this.strip?.dispose()
  }
}
