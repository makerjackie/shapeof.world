import * as T from 'three'
import { workerLight } from './light'
import { wingMesh, veinTexture } from './wing'
import { workerMesh } from './worker'
import { random, type Pose } from './model'
import { PATCH_MM, SCOUT_MM } from './layout'

/** With the focus on the dancing scout the uneven surface behind her falls
 * out of focus. Render it separately, then use its mip levels as a blur pyramid. */
const plane = (span: number) => new T.OrthographicCamera(-span/2,span/2,span/2,-span/2,.1,120)
function listeners(light: ReturnType<typeof workerLight>) {
  const n = 45, rng = random(893)
  const body = new T.InstancedMesh(workerMesh('neighbour'), light.body, n)
  const wings = new T.InstancedMesh(wingMesh(false), light.wing, n)
  const at = new T.Object3D()
  for (let i = 0; i < n; i++) {
    const row = Math.floor(i / 7)
    const col = (i % 7 - 3)
    const x = col * 7.85 + (rng() - .5) * 3.33 + 2.15 * Math.sin(row * 2.5 + col * 1.13) - 1.1
    const y = (row - 2.5) * 11.34 + (rng() - .5) * 5.72 + Math.sin(col * 1.79) * 2.12 + 1.3
    at.position.set(x, y, -3.3 - rng() * 2.3 - .003 * (x * x + y * y))
    const loose = (rng() - .5) * 1.52 + (rng() > .8 ? Math.PI : 0)
    const heading = Math.hypot(x,y) < 11.9 ? Math.atan2(x,-y) + .35 * Math.sin(i) : loose
    at.rotation.set((rng() - .5) * .73, (rng() - .5) * 1.36, heading, 'ZXY')
    at.scale.setScalar(.858 + .18 * rng())
    if (i >= 42) {
      // A lower tier shows through openings in the dance floor.
      const [x,y,angle] = [[3.2,-9.4,-.44],[11.6,-1.8,.56],[-3.7,6.2,-.41]][i-42]
      at.position.set(x,y,-13)
      at.rotation.set(.23,-.45,angle,'ZXY')
      at.scale.setScalar(.91)
    }
    at.updateMatrix()
    body.setMatrixAt(i, at.matrix)
    wings.setMatrixAt(i, at.matrix)
  }
  const field = new T.Scene()
  field.add(body, wings)
  return { field, body, wings }
}

export class Macro {
  private veins = veinTexture()
  private near = workerLight(this.veins)
  private back = workerLight(this.veins)
  private body = new T.Mesh(workerMesh('scout'), this.near.body)
  private wings = new T.Mesh(wingMesh(true), this.near.wing)
  private others = listeners(this.back)
  private group = new T.Group()
  private plane = plane(PATCH_MM)
  private scene = new T.Scene()
  private camera = plane(SCOUT_MM)
  // Multisample only the dancer. The sub-pixel hairs stay resolved as she
  // turns, without multisampling the entire orchard or the instanced mantle.
  private focus = new T.WebGLRenderTarget(768,768,{ samples:4, generateMipmaps:true, minFilter:T.LinearMipmapLinearFilter })
  private nextField = 0
  private layer = new T.WebGLRenderTarget(1024,1024,{ generateMipmaps: true, minFilter: T.LinearMipmapLinearFilter })
  constructor() {
    this.group.add(this.body, this.wings)
    this.scene.add(this.group)
    this.camera.position.z = this.plane.position.z = 50
    this.back.uniforms.uOpen.value = -.095
    this.back.uniforms.uGain.value = .88
    this.near.uniforms.uGain.value = 1.09
  }
  render(gl: T.WebGLRenderer, p: Pose, time: number, moving: boolean) {
    const bg = this.back.uniforms
    gl.setClearColor(0x000000,0)
    // Slowly shifting, out-of-focus neighbours share a cached image. Never
    // cache the scout or her moving shadow, which carry the actual signal.
    const centre = bg.uDancer.value
    const shift = Math.hypot(p.x - centre.x,p.y - centre.y)
    if (time >= this.nextField || shift > 3 || (!moving && shift > 0)) {
      this.nextField = time + .05
      bg.uTime.value = time
      centre.set(p.x,p.y)
      gl.setRenderTarget(this.layer)
      gl.clear()
      gl.render(this.others.field,this.plane)
    }

    this.group.rotation.set(.065 + Math.abs(p.rocking) * .02,-.13 + .054 * Math.cos(time * 3.7), -p.angle, 'ZXY')
    const u = this.near.uniforms
    u.uTime.value = time; u.uWalk.value = moving ? 1 : 0
    u.uRock.value = p.rocking
    u.uOpen.value = .072 + .022 * p.waggle
    gl.setRenderTarget(this.focus)
    gl.clear()
    gl.render(this.scene,this.camera)
    gl.setRenderTarget(null)
    return { field:this.layer.texture, scout:this.focus.texture }
  }
  dispose() {
    for (const mesh of [this.body, this.wings, this.others.body, this.others.wings]) mesh.geometry.dispose()
    this.others.body.dispose(); this.others.wings.dispose()
    this.near.dispose(); this.back.dispose(); this.veins.dispose(); this.layer.dispose(); this.focus.dispose()
  }
}
