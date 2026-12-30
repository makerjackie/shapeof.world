import * as T from 'three'
import { workerLight } from './light'
import { Flyby } from './flyby'
import { wingMesh, veinTexture } from './wing'
import { workerSteps } from './worker'
import { random, type Pose } from './model'
import { Followers, type Passenger } from './court'
import { PATCH_MM, SCOUT_MM } from './layout'

/** With the focus on the dancing scout the uneven surface behind her falls
 * out of focus. Render it separately, then use its mip levels as a blur pyramid. */
const plane = (span: number) => new T.OrthographicCamera(-span / 2, span / 2, span / 2, -span / 2, 0.1, 120)
function listeners(light: Light, geometry: T.BufferGeometry) {
  const n = 45,
    rng = random(893)
  const body = new T.InstancedMesh(geometry, light.body, n)
  const wings = new T.InstancedMesh(wingMesh(false), light.wing, n)
  const at = new T.Object3D()
  for (let i = 0; i < n; i++) {
    const row = Math.floor(i / 7)
    const col = (i % 7) - 3
    const x = col * 7.85 + (rng() - 0.5) * 3.33 + 2.15 * Math.sin(row * 2.5 + col * 1.13) - 1.1
    const y = (row - 2.5) * 11.34 + (rng() - 0.5) * 5.72 + Math.sin(col * 1.79) * 2.12 + 1.3
    at.position.set(x, y, -3.3 - rng() * 2.3 - 0.003 * (x * x + y * y))
    const loose = (rng() - 0.5) * 1.52 + (rng() > 0.8 ? Math.PI : 0)
    const heading = Math.hypot(x, y) < 11.9 ? Math.atan2(x, -y) + 0.35 * Math.sin(i) : loose
    at.rotation.set((rng() - 0.5) * 0.73, (rng() - 0.5) * 1.36, heading, 'ZXY')
    at.scale.setScalar(0.858 + 0.18 * rng())
    if (i >= 42) {
      // A lower tier shows through openings in the dance floor.
      const [x, y, angle] = [
        [3.2, -9.4, -0.44],
        [11.6, -1.8, 0.56],
        [-3.7, 6.2, -0.41],
      ][i - 42]
      at.position.set(x, y, -13)
      at.rotation.set(0.23, -0.45, angle, 'ZXY')
      at.scale.setScalar(0.91)
    }
    at.updateMatrix()
    body.setMatrixAt(i, at.matrix)
    wings.setMatrixAt(i, at.matrix)
  }
  const field = new T.Scene()
  field.add(body, wings)
  return { field, body, wings }
}

type Light = ReturnType<typeof workerLight>
const resolution = (px: number, samples = 0) =>
  new T.WebGLRenderTarget(px, px, {
    samples,
    generateMipmaps: true,
    minFilter: T.LinearMipmapLinearFilter,
  })
export type Patch = { field: T.Texture; listeners: T.Texture; scout?: T.Texture }

export class Macro {
  private near: Light
  private back: Light
  private detail: Light
  private body: T.Mesh
  private wings: T.InstancedMesh
  private others: ReturnType<typeof listeners>
  private close: ReturnType<Macro['pupils']>
  private followers = new Followers()
  private group = new T.Group()
  private plane = plane(PATCH_MM)
  private scene = new T.Scene()
  private camera = plane(SCOUT_MM)
  private focus: T.WebGLRenderTarget
  private nextField = 0
  private layer: T.WebGLRenderTarget
  private crowd: T.WebGLRenderTarget
  private at = new T.Object3D()
  private movement = new T.Color()
  readonly flyby: Flyby
  static *build(mobile: boolean) {
    const body = yield* workerSteps('scout')
    const neighbour = yield* workerSteps('neighbour')
    const veins = veinTexture()
    yield
    return new Macro(mobile, body, neighbour, veins)
  }
  private constructor(mobile: boolean, body: T.BufferGeometry, neighbour: T.BufferGeometry, private veins: T.Texture) {
    this.near = workerLight(veins)
    this.back = workerLight(veins)
    this.detail = workerLight(veins)
    this.body = new T.Mesh(body, this.near.body)
    this.near.wing.defines = { BURST: 1 }
    this.wings = new T.InstancedMesh(wingMesh(true), this.near.wing, 5)
    this.wings.frustumCulled = false
    this.others = listeners(this.back, neighbour)
    this.close = this.pupils(this.detail)
    this.flyby = new Flyby(this.body.geometry, this.others.wings.geometry, this.veins, mobile)
    // Multisample only the scout. Each depth plane has its own blur pyramid.
    this.focus = resolution(mobile ? 504 : 736, 4)
    this.layer = resolution(mobile ? 800 : 1024)
    this.crowd = resolution(mobile ? 864 : 1192)
    this.group.add(this.body, this.wings)
    this.scene.add(this.group)
    this.camera.position.z = this.plane.position.z = 50
    this.back.uniforms.uOpen.value = -0.095
    this.back.uniforms.uGain.value = 0.88
    this.detail.uniforms.uOpen.value = -0.064
    this.near.uniforms.uGain.value = 1.09
  }
  private pupils(light: Light) {
    const body = new T.InstancedMesh(this.others.body.geometry, light.body, 20)
    const wings = new T.InstancedMesh(this.others.wings.geometry, light.wing, 20)
    const field = new T.Scene()
    field.add(body, wings)
    body.setColorAt(0, this.movement)
    wings.setColorAt(0, this.movement)
    body.frustumCulled = wings.frustumCulled = false
    return { body, wings, field }
  }
  prepare(gl: T.WebGLRenderer, crowd: boolean) {
    // Render targets have a different colour space (and program key)
    // from the canvas. Compile against the matching attachment.
    if (crowd) {
      gl.setRenderTarget(this.layer)
      gl.compile(this.others.field, this.plane)
      gl.setRenderTarget(this.crowd)
      gl.compile(this.close.field, this.plane)
    } else {
      gl.initTexture(this.veins)
      gl.setRenderTarget(this.focus)
      gl.compile(this.scene, this.camera)
    }
    gl.setRenderTarget(null)
  }
  /** The same articulated individual, photographed in three attitudes. */
  scout(gl: T.WebGLRenderer, time: number, angle: number, walk: number, roll: number, waggle = 0, flying = 0, bank = 0) {
    const span = SCOUT_MM + 4 * flying
    if (this.camera.right !== span / 2) {
      this.camera.left = this.camera.bottom = -span / 2
      this.camera.top = this.camera.right = span / 2
      this.camera.updateProjectionMatrix()
    }
    const pitch = 0.065 + Math.abs(roll) * 0.02 - flying * (0.966 + 0.086 * Math.sin(time * 4.8))
    this.group.rotation.set(pitch, -0.13 + 0.054 * Math.cos(time * 3.7) + bank * 0.69, -angle, 'ZYX')
    const u = this.near.uniforms
    u.uTime.value = time
    u.uWalk.value = walk
    u.uRock.value = roll
    u.uFlight.value = flying
    u.uOpen.value = 0.072 + 0.022 * waggle + flying * 1.19
    this.wings.count = flying ? 5 : 1
    gl.setClearColor(0x000000, 0)
    gl.setRenderTarget(this.focus)
    gl.clear()
    gl.render(this.scene, this.camera)
    gl.setRenderTarget(null)
    return this.focus.texture
  }
  private patch(gl: T.WebGLRenderer, time: number, people: Passenger[], p?: Pose) {
    const bg = this.back.uniforms
    gl.setClearColor(0x000000, 0)
    const centre = bg.uDancer.value
    const x = p?.x ?? 1000,
      y = p?.y ?? 1000
    if (time >= this.nextField || Math.hypot(x - centre.x, y - centre.y) > 3) {
      this.nextField = time + 0.068
      bg.uTime.value = time
      centre.set(x, y)
      gl.setRenderTarget(this.layer)
      gl.clear()
      gl.render(this.others.field, this.plane)
    }
    const { body, wings, field } = this.close
    this.detail.uniforms.uTime.value = time
    this.detail.uniforms.uGain.value = p ? 0.95 : 1.1
    const at = this.at,
      travel = this.movement
    body.count = wings.count = people.length
    for (const [i, bee] of people.entries()) {
      at.position.set(bee.x, bee.y, bee.depth)
      at.rotation.set(0.11 * Math.sin(i * 2.13), 0.24 * Math.cos(i * 3.79), -bee.angle, 'ZXY')
      at.scale.setScalar((p ? 0.918 : 0.866) + 0.045 * Math.cos(i * 3.1))
      at.updateMatrix()
      travel.setRGB(bee.paint, bee.walk, bee.rock)
      body.setMatrixAt(i, at.matrix)
      wings.setMatrixAt(i, at.matrix)
      body.setColorAt(i, travel)
      wings.setColorAt(i, travel)
    }
    body.instanceMatrix.needsUpdate = wings.instanceMatrix.needsUpdate = true
    body.instanceColor!.needsUpdate = wings.instanceColor!.needsUpdate = true
    gl.setRenderTarget(this.crowd)
    gl.clear()
    gl.render(field, this.plane)
    gl.setRenderTarget(null)
    return { field: this.layer.texture, listeners: this.crowd.texture }
  }
  render(gl: T.WebGLRenderer, p: Pose, time: number, moving: boolean) {
    const surface = this.patch(gl, time, this.followers.track(p, time), p)
    return { ...surface, scout: this.scout(gl, time, p.angle, Number(moving), p.rocking, p.waggle) }
  }
  voting(gl: T.WebGLRenderer, time: number, people: Passenger[]) {
    return this.patch(gl, time, people)
  }
  dispose() {
    for (const mesh of [this.body, this.wings, this.others.body, this.others.wings]) mesh.geometry.dispose()
    for (const group of [this.others, this.close]) {
      group.body.dispose()
      group.wings.dispose()
    }
    this.wings.dispose()
    this.flyby.dispose()
    this.near.dispose()
    this.back.dispose()
    this.detail.dispose()
    this.veins.dispose()
    this.layer.dispose()
    this.focus.dispose()
    this.crowd.dispose()
  }
}
