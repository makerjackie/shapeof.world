import * as T from 'three'
import { hardtop } from './car'
import type { Moment } from './channel'
import { cottage, verge } from './courtyard'
import { currents } from './currents'
import { Lines } from './lines'
import { smooth } from './model'
import { clearing, CURRENT_SECONDS, SPOTS, SIN, COS } from './places'
import { screenVertex } from './sky'
import type { Lens } from './view'
import { yardFragment, yardGround, yardVertex } from './yard-light'
import { shadowFragment } from './materials'

const SHADOW = 1536

export class Refuge {
  private u = {
    grain: { value: new T.Texture() },
    foliage: { value: new T.Texture() },
    bank: { value: 0 },
    home: { value: new T.Vector2() },
    autoAt: { value: new T.Vector2() },
    trunk: { value: new T.Vector2() },
    umbrella: { value: new T.Vector2() },
    highlight: { value: new T.Vector2() },
    walking: { value: 0 },
    chosen: { value: 0 },
    pulse: { value: 0 },
    lamp: { value: new T.Vector3(19, 32, -18) },
    sunSpace: { value: new T.Matrix4() },
    depthMap: { value: new T.DepthTexture(SHADOW, SHADOW) },
  }
  private objects = new T.Scene()
  private camera = new T.OrthographicCamera(-1, 1, 1, -1, 0.2, 170)
  private sun = new T.OrthographicCamera(-27, 27, 27, -27, 0.6, 94)
  private depth = new T.WebGLRenderTarget(SHADOW, SHADOW, { depthTexture: this.u.depthMap.value })
  private lines = new Lines()
  private key = ''
  private view = ''
  private canopies?: boolean
  private terrain?: ReturnType<typeof verge>
  private aspect?: boolean
  private materials = new T.ShaderMaterial({
    vertexShader: yardVertex,
    fragmentShader: yardFragment,
    side: T.DoubleSide,
    uniforms: this.u,
  })
  private matte = new T.ShaderMaterial({
    vertexShader: yardVertex,
    fragmentShader: shadowFragment,
    side: T.DoubleSide,
    uniforms: this.u,
  })
  private cottage = new T.Mesh(cottage(), this.materials)
  private car = new T.Mesh(hardtop(), this.materials)
  private tree = new T.Mesh(new T.BufferGeometry(), this.materials)
  private path = new T.Mesh(new T.BufferGeometry(), this.materials)
  private visitor = new T.Mesh(new T.BufferGeometry(), this.materials)
  private bottom = new T.Mesh(
    new T.PlaneGeometry(230, 228),
    new T.ShaderMaterial({
      vertexShader: yardVertex,
      fragmentShader: yardGround,
      uniforms: this.u,
    }),
  )
  private buffer = new T.WebGLRenderTarget(1, 1)
  private yard?: T.FramebufferTexture
  private composite = new T.Mesh(
    new T.PlaneGeometry(2, 2),
    new T.ShaderMaterial({
      depthTest: false,
      depthWrite: false,
      transparent: true,
      vertexShader: screenVertex,
      uniforms: { scene: { value: this.buffer.texture }, opacity: { value: 1 }, settle: { value: 0 } },
      fragmentShader: `
     uniform sampler2D scene;
     uniform float opacity,settle;
     varying vec2 st;
     void main(){
       vec2 uv=.5+(st-.5)*(1.-.092*settle);
       vec3 c=texture2D(scene,uv).rgb;
       gl_FragColor=vec4(c,opacity);
     }
   `,
    }),
  )
  constructor(grain: T.Texture, leaves: T.Texture, tree: T.BufferGeometry, person: T.BufferGeometry) {
    this.u.grain.value = grain
    this.u.foliage.value = leaves
    this.objects.add(this.cottage, this.car, this.tree, this.path, this.visitor)
    this.tree.geometry = tree
    this.visitor.geometry = person
    this.tree.scale.set(0.476, 0.542, 0.352)
    this.visitor.scale.setScalar(1.43)
    this.bottom.rotation.x = -Math.PI / 2
    this.sun.position.copy(this.u.lamp.value)
    this.sun.lookAt(0, 0, 0)
    this.sun.updateMatrixWorld()
    this.u.sunSpace.value.multiplyMatrices(this.sun.projectionMatrix, this.sun.matrixWorldInverse)
    this.composite.frustumCulled = false
  }
  /** Produce small batches between frames, well before the first approach.
   * A deep link can also finish the remaining batches synchronously. */
  private ready(v: ReturnType<typeof clearing>) {
    if (this.aspect !== v.tall) {
      this.aspect = v.tall
      this.terrain = verge(v)
    }
    const part = this.terrain?.next()
    if (!part) return true
    if (!part.done) return false
    this.path.geometry.dispose()
    this.path.geometry = part.value
    this.terrain = undefined
    return true
  }
  *prepare(gl: T.WebGLRenderer, screen: T.Camera, canvas: HTMLCanvasElement) {
    void gl.compileAsync(this.objects, this.camera)
    yield
    void gl.compileAsync(this.bottom, this.camera)
    yield
    void gl.compileAsync(this.composite, screen)
    yield
    while (!this.ready(clearing(canvas.clientWidth, canvas.clientHeight))) yield
  }
  private shadow(gl: T.WebGLRenderer) {
    gl.setRenderTarget(this.depth)
    gl.clear()
    this.objects.overrideMaterial = this.matte
    gl.render(this.objects, this.sun)
    this.objects.overrideMaterial = null
  }
  draw(gl: T.WebGLRenderer, screen: T.Camera, l: Lens, m: Moment, dpr: number) {
    const v = clearing(l.width, l.height),
      u = this.u
    const { spot, actor, shelter } = m
    const safe = spot === 'house' || spot === 'car',
      place = v.targets[spot]
    const p = actor ?? place
    if (this.canopies !== v.tall) {
      this.canopies = v.tall
      while (!this.ready(v)) {
        /* A shared scene may be the first frame. */
      }
      this.tree.position.set(v.tree.x, 0, v.tree.y)
      this.cottage.position.set(v.house.x, 0, v.house.y)
      this.car.position.set(v.car.x, 0, v.car.y)
      u.bank.value = v.tall ? 8.05 : 6.8
      u.home.value.set(v.house.x, v.house.y)
      u.autoAt.value.set(v.car.x, v.car.y)
      u.trunk.value.set(v.tree.x, v.tree.y)
    }
    const camera = this.camera
    camera.left = -v.x / v.unit
    camera.right = (v.w - v.x) / v.unit
    camera.top = v.y / v.unit
    camera.bottom = (v.y - v.h) / v.unit
    camera.position.set(0, 67 * SIN, 67 * COS)
    camera.lookAt(0, 0, 0)
    camera.updateProjectionMatrix()
    this.visitor.visible = !!actor || !safe
    this.visitor.position.set(p.x, actor ? 0.088 : 0, p.y)
    this.visitor.rotation.y = actor ? -0.45 : 0.24
    u.umbrella.value.set(p.x, p.y)
    u.highlight.value.set(place.x, place.y)
    u.walking.value = +this.visitor.visible
    u.chosen.value = SPOTS.indexOf(spot) + 1
    u.pulse.value = actor ? 0 : smooth(m.pulse / 0.56)
    const key = [v.tall, spot, p.x, p.y, !!actor].join('/')
    if (this.key !== key) {
      this.shadow(gl)
      this.key = key
    }
    const view = [v.w, v.h, spot].join('/')
    const changed = view !== this.view
    if (changed) {
      currents(v, spot, this.lines)
      this.view = view
    }
    const compose = shelter < 0.99999
    // Once the person stops and the local light settles, only the
    // current changes. Capture the yard before adding any lines.
    const tracing = !compose && !actor && u.pulse.value === 1 && m.pulse < CURRENT_SECONDS
    const { width, height } = gl.domElement
    if (this.yard && (!tracing || changed || this.yard.image.width !== width || this.yard.image.height !== height)) {
      this.yard.dispose()
      this.yard = undefined
    }
    if (compose) {
      const k = Math.min(dpr, 1.1)
      this.buffer.setSize(Math.round(v.w * k), Math.round(v.h * k))
      gl.setRenderTarget(this.buffer)
    } else gl.setRenderTarget(null)
    gl.clear()
    if (this.yard) {
      const layer = this.composite.material.uniforms
      layer.scene.value = this.yard
      layer.opacity.value = 1
      layer.settle.value = 0
      gl.render(this.composite, screen)
      layer.scene.value = this.buffer.texture
    } else {
      gl.render(this.bottom, camera)
      gl.render(this.objects, camera)
      if (tracing) {
        this.yard = new T.FramebufferTexture(width, height)
        gl.copyFramebufferToTexture(this.yard)
      }
    }
    if (!actor) {
      const progress = smooth(m.pulse / CURRENT_SECONDS)
      this.lines.draw(
        gl,
        screen,
        m.calm ? 0.87 : smooth(m.pulse / 0.27) * 1.05,
        safe ? 0.67 : 1,
        safe ? 0.78 : 0.571,
        safe ? 1 : 0.215,
        progress,
      )
    }
    if (compose) {
      gl.setRenderTarget(null)
      this.composite.material.uniforms.opacity.value = shelter
      this.composite.material.uniforms.settle.value = 1 - shelter
      gl.render(this.composite, screen)
    }
  }
  dispose() {
    for (const o of [this.cottage, this.car, this.path, this.bottom, this.composite]) o.geometry.dispose()
    this.bottom.material.dispose()
    this.composite.material.dispose()
    this.materials.dispose()
    this.matte.dispose()
    this.lines.dispose()
    this.depth.dispose()
    this.yard?.dispose()
    this.buffer.dispose()
  }
}
