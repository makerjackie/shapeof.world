import * as T from 'three'
import { film } from '~/components/experiences/world-kit/film'
import far from './art/cloud-field-0.webp?url&no-inline'
import mid from './art/cloud-field-1.webp?url&no-inline'
import low from './art/cloud-field-2.webp?url&no-inline'
import { Refuge } from './refuge'
import { Aerial } from './aerial'
import { aperture } from './charge'
import { Inside } from './ice'
import { shownFlash } from './sequence'
import { Channel, type Moment } from './channel'
import { vertex, earthVertex, earthFragment, shadowFragment, villageFragment } from './materials'
import { atFront, onRoof, random, returnPath, ROOF, SLOW, TREE, smooth, tips, type Layout } from './model'
import { backdropFragment, screenVertex, skyFragment } from './sky'
import { borders, field, leaves, oldTree } from './trees'
import { personScale, walkerX, walkerZ, type Lens } from './view'
import { buildings, farmer, mast } from './village'
import type { V } from './mesh'

const noise = () => {
  const r = random(278)
  const texture = new T.DataTexture(
    Uint8Array.from({ length: 256 * 256 }, () => r() * 256),
    256,
    256,
    T.RedFormat,
  )
  texture.wrapS = texture.wrapT = T.RepeatWrapping
  texture.magFilter = texture.minFilter = T.LinearFilter
  texture.needsUpdate = true
  return texture
}

function glints(points: V[]) {
  const geometry = new T.BufferGeometry()
  geometry.setAttribute('position', new T.Float32BufferAttribute(points.flat(), 3))
  const material = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
    uniforms: { focus: { value: 1 } },
    vertexShader: `
      uniform float focus;
      varying float fall;
      void main(){
        vec4 v=modelViewMatrix*vec4(position,1.);
        gl_Position=projectionMatrix*v;
        gl_Position.z-=.013;
        fall=clamp(155./(-v.z),.17,1.);
        gl_PointSize=clamp(focus*7.9/(-v.z),5.,93.);
      }
    `,
    fragmentShader: `
      varying float fall;
      void main(){
        float d=distance(gl_PointCoord,vec2(.5));
        float k=exp(-d*d*16.);
        gl_FragColor=vec4(vec3(1.,.47,.156),fall*(k*.27+.21*exp(-d*d*133.)));
      }
    `,
  })
  return new T.Points(geometry, material)
}

function drizzle() {
  const r = random(1403)
  const g = new T.BufferGeometry(),
    p: number[] = []
  for (let i = 0; i < 1260; i++) {
    const x = r(),
      y = r(),
      z = r()
    p.push(x, y, z, x, y, z)
  }
  g.setAttribute('position', new T.Float32BufferAttribute(p, 3))
  const material = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    depthTest: false,
    blending: T.AdditiveBlending,
    uniforms: { time: { value: 0 }, power: { value: 0 }, ratio: { value: 1 } },
    vertexShader: `
      uniform float time,power,ratio;
      varying float bright;
      void main(){
        float speed=.33+position.z*position.z*1.25;
        float tip=mod(float(gl_VertexID),2.);
        vec2 d=vec2(.115*ratio,-1.);
        vec2 p=fract(position.xy+d*time*speed)+tip*d*(.004+speed*.012);
        gl_Position=vec4(p*2.-1.,0.,1.);
        bright=(.02+power*.135)*(.36+speed*.49)*(.27+tip*.73);
      }
    `,
    fragmentShader: `
      varying float bright;
      void main(){gl_FragColor=vec4(.88,.94,1.,bright);}
    `,
  })
  const mesh = new T.LineSegments(g, material)
  mesh.frustumCulled = false
  return mesh
}

const SHADOW = 1536
const plane = (fragmentShader: string, uniforms: Record<string, T.IUniform>) => {
  const mesh = new T.Mesh(
    new T.PlaneGeometry(2, 2),
    new T.ShaderMaterial({
      uniforms,
      vertexShader: screenVertex,
      fragmentShader,
      depthTest: false,
      depthWrite: false,
    }),
  )
  mesh.frustumCulled = false
  return mesh
}

/** Opaque foreground, shadow seen from the lower channel, and a low resolution
 * reflection pass from the actual virtual eye below the wet road. */
export class Renderer {
  readonly gl: T.WebGLRenderer
  private air = new Channel()
  private inside = new Inside()
  private aerial: Aerial
  private refuge: Refuge
  private camera = new T.PerspectiveCamera(50, 1, 0.37, 710)
  private screen = new T.Camera()
  private light = new T.PerspectiveCamera(139, 1, 4, 160)
  private sky = new T.WebGLRenderTarget(1, 1, { depthBuffer: false })
  private mirror = new T.WebGLRenderTarget(1, 1)
  private depth = new T.WebGLRenderTarget(SHADOW, SHADOW, { depthTexture: new T.DepthTexture(SHADOW, SHADOW) })
  private u = {
    time: { value: 0 },
    power: { value: 0 },
    adaptation: { value: 0 },
    interior: { value: 0 },
    charge: { value: 0 },
    aperture: { value: new T.Vector4() },
    retreat: { value: 0 },
    cloud: { value: 0 },
    opening: { value: 1 },
    flare: { value: 0 },
    energy: { value: 1 },
    size: { value: new T.Vector2() },
    centre: { value: new T.Vector2() },
    strike: { value: new T.Vector2() },
    scale: { value: 1 },
    baseline: { value: 1 },
    zoom: { value: 0 },
    frameRatio: { value: 1 },
    grain: { value: noise() },
    foliage: { value: leaves() },
    farCloud: { value: new T.Texture() },
    towerCloud: { value: new T.Texture() },
    nearCloud: { value: new T.Texture() },
    spark: { value: this.air.spark },
    clearance: { value: 0 },
    bolt: { value: this.air.target.texture },
    vault: { value: this.sky.texture },
    mirror: { value: this.mirror.texture },
    depthMap: { value: this.depth.depthTexture },
    depthStep: { value: 1 / SHADOW },
    foot: { value: new T.Vector3() },
    lamp: { value: new T.Vector3() },
    lightMatrix: { value: new T.Matrix4() },
  }
  private clouds = plane(skyFragment, this.u)
  private skyScreen = plane(backdropFragment, this.u)
  private scene = new T.Scene()
  private matte = new T.ShaderMaterial({
    vertexShader: vertex,
    fragmentShader: shadowFragment,
    uniforms: this.u,
    side: T.DoubleSide,
  })
  private finish = new T.ShaderMaterial({
    vertexShader: vertex,
    fragmentShader: villageFragment,
    uniforms: this.u,
    side: T.DoubleSide,
  })
  private earth = new T.Mesh(
    new T.PlaneGeometry(1800, 840),
    new T.ShaderMaterial({
      vertexShader: earthVertex,
      fragmentShader: earthFragment,
      uniforms: this.u,
    }),
  )
  private rod = new T.Mesh(mast(), this.finish)
  private tree = new T.Mesh(oldTree(), this.finish)
  private walker = new T.Mesh(farmer(), this.finish)
  private lamps: ReturnType<typeof glints>
  private rain = drizzle()
  private grass = new T.Mesh(field(), this.finish)
  private previousShadow = ''
  private lastReflection = -1
  private scenePlate?: T.FramebufferTexture
  private skyView = ''
  private skyTime = -1
  private skyLight = -1
  private w = 0
  private h = 0
  private ratio = 1
  private dead = false
  private prepareTimer = 0
  constructor(canvas: HTMLCanvasElement, notify: () => void) {
    const gl = (this.gl = new T.WebGLRenderer({ canvas, alpha: false, antialias: true, powerPreference: 'high-performance' }))
    gl.autoClear = false
    this.skyScreen.material.depthTest = true
    gl.outputColorSpace = T.LinearSRGBColorSpace
    gl.info.autoReset = false
    const texture = new T.TextureLoader()
    const load = (path: string) =>
      texture.load(path, () => {
        this.skyView = ''
        this.lastReflection = -1
        if (!this.dead) notify()
      })
    this.u.farCloud.value = load(far)
    this.u.towerCloud.value = load(mid)
    this.u.nearCloud.value = load(low)
    this.aerial = new Aerial(this.u.grain.value, notify)
    this.refuge = new Refuge(this.u.grain.value, this.u.foliage.value, this.tree.geometry, this.walker.geometry)
    const village = buildings()
    this.lamps = glints(village.lights)
    this.scene.add(
      new T.Mesh(village.buildings, this.finish),
      new T.Mesh(borders(), this.finish),
      this.tree,
      this.rod,
      this.walker,
    )
    this.earth.rotation.x = -Math.PI / 2
    this.earth.position.z = -270
    const prepare = this.prepare(canvas)
    const warm = () => {
      if (!this.dead && !prepare.next().done) this.prepareTimer = window.setTimeout(warm, 24)
    }
    this.prepareTimer = window.setTimeout(warm, 240)
  }
  private *prepare(canvas: HTMLCanvasElement) {
    yield* this.inside.prepare(this.gl, this.screen)
    yield* this.aerial.prepare(this.gl, this.screen)
    yield* this.refuge.prepare(this.gl, this.screen, canvas)
  }
  private shadow(m: Moment, p: Layout) {
    const flash = shownFlash(m.phase, m.progress, m.flash, m.fork)
    const key = [
      m.time,
      this.walker.scale.x,
      flash?.seed,
      flash?.reach.junction.x,
      flash?.reach.junction.y,
      p.treeHeight,
      p.personX,
      p.rodHeight,
      p.rodX,
    ].join('/')
    if (this.previousShadow === key) return
    const { light, u, scene, gl } = this
    const j = flash ? atFront(returnPath(flash), 12) : undefined
    // A compact patch on the lower channel is the shadow key. Extend the
    // luminous path down towards its foot, keeping a hard, raking light.
    u.lamp.value.set(j?.x ?? 0, Math.max(21, Math.min(37, (j?.y ?? 52) * 0.66)), -4.5)
    light.position.copy(u.lamp.value)
    light.up.set(0, 0, -1)
    light.lookAt(light.position.x, 0, 0)
    light.updateMatrixWorld()
    u.lightMatrix.value.multiplyMatrices(light.projectionMatrix, light.matrixWorldInverse)
    gl.setRenderTarget(this.depth)
    gl.clear()
    scene.overrideMaterial = this.matte
    gl.render(scene, light)
    scene.overrideMaterial = null
    this.previousShadow = key
  }
  draw(l: Lens, m: Moment, p: Layout, moving: boolean) {
    const { width: w, height: h } = l,
      { u, gl, camera } = this
    gl.info.reset()
    if (w !== this.w || h !== this.h) {
      this.w = w
      this.h = h
      this.ratio = Math.min(window.devicePixelRatio || 1, 2, Math.max(1, Math.sqrt(2.3e6 / (w * h))))
      gl.setPixelRatio(this.ratio)
      gl.setSize(w, h, false)
      this.mirror.setSize(Math.round(w * 0.48), Math.round(h * 0.48))
      this.lastReflection = -1
    }
    const dpr = this.ratio
    const descending =
      m.phase === 'air' &&
      l.wide === 1 &&
      l.zoom === 0 &&
      !m.inside &&
      !m.clear &&
      !m.shelter &&
      !m.map &&
      !m.power &&
      !m.flare &&
      moving
    // Once the cloud is open the near field moves much faster than
    // the village. Keep rain, ice, lifted hair and near leaves at full rate.
    const inCloud =
      moving &&
      m.phase === 'charge' &&
      m.inside === 1 &&
      m.opening >= 0.39 &&
      !m.power &&
      !m.flare &&
      !m.map &&
      !m.shelter &&
      !m.clear &&
      l.wide === 0 &&
      l.zoom === 0
    const layered = descending || inCloud
    if (
      this.scenePlate &&
      (!layered || this.scenePlate.image.width !== gl.domElement.width || this.scenePlate.image.height !== gl.domElement.height)
    ) {
      this.scenePlate.dispose()
      this.scenePlate = undefined
    }
    if (m.map + m.shelter >= 0.99999) {
      gl.setRenderTarget(null)
      gl.clear()
      if (m.map > 0) this.aerial.draw(gl, this.screen, l, m, 1)
      if (m.shelter > 0) this.refuge.draw(gl, this.screen, l, m, dpr)
      film({ camera, gl, lens: l, moment: m, layout: p })
      return
    }
    const flash = shownFlash(m.phase, m.progress, m.flash, m.fork)
    const eye = (l.ground - l.horizon) / l.v
    camera.position.set(0, eye, l.range)
    camera.fov = T.MathUtils.radToDeg(Math.atan(h / (2 * l.focal)) * 2)
    camera.setViewOffset(w, h, w / 2 - l.cx, h / 2 - l.horizon, w, h)
    this.rod.position.set(p.rodX, onRoof(p.rodX) ? ROOF : 0, 0)
    const radius = Math.min(2.15, Math.max(1.22, 9.1 / l.v))
    this.rod.scale.set(radius, p.rodHeight, radius)
    this.tree.position.x = TREE
    const scale = p.treeHeight / 15
    this.tree.scale.set(Math.sqrt(scale), scale, Math.sqrt(scale))
    this.walker.position.set(walkerX(l, p.personX), 0, walkerZ)
    this.walker.scale.setScalar(personScale(l) * (1 + 0.085 * m.grip))
    this.walker.rotation.z = m.grip * 0.08
    this.walker.visible = m.clear === 0 && m.phase !== 'repeat'
    u.time.value = m.time
    const hole = aperture(l, m.opening)
    u.interior.value = m.inside * smooth(m.opening / 0.35)
    u.charge.value = m.charged
    u.retreat.value = m.clear
    u.aperture.value.set(hole.x, hole.y, hole.w, hole.h)
    u.frameRatio.value = dpr
    u.centre.value.set(l.cx, l.horizon)
    u.strike.value.set(((flash?.reach.junction.x ?? 0) * l.v) / h, ((flash?.reach.junction.y ?? 0) * l.v) / h)
    u.size.value.set(w, h)
    // Keep the faint upper channel clear of the title and shell buttons.
    const upright = w / h < 0.9 || (w <= 720 && h > 510)
    u.clearance.value = upright ? Math.min(h < 720 ? 212 : 274, 0.43 * h) : h <= 510 && m.phase === 'reach' ? 68 : 0
    u.baseline.value = l.skyBase
    u.scale.value = l.skyScale
    u.power.value = m.power
    u.adaptation.value = m.adaptation
    u.zoom.value = l.zoom
    u.opening.value = 1 - l.wide
    u.cloud.value = m.cloudLight
    u.flare.value = m.flare
    u.energy.value =
      m.phase === 'return'
        ? m.calm
          ? 0.057 + 0.95 * m.power
          : 0.073 + 0.56 * (1 - smooth((m.progress - 0.003) / 0.47)) + 0.99 * m.power
        : 0.87
    if (m.phase === 'cloud' || m.phase === 'clear')
      u.energy.value *= smooth((m.cloudLight - 0.49) / 0.47) * (1 - m.clear * 0.31)
    if (m.phase === 'charge') u.energy.value *= 1 - smooth(m.opening / 0.39)
    if (m.phase === 'repeat') u.energy.value = 0.032 + 1.1 * m.power
    if (flash?.reach.joined === 'person' && (m.phase === 'return' || m.phase === 'repeat')) u.energy.value = 0
    this.rain.visible = m.clear < 0.89
    this.rain.material.uniforms.time.value = m.time
    this.rain.material.uniforms.ratio.value = h / w
    this.rain.material.uniforms.power.value = m.power
    if (m.power > 0.001) {
      this.shadow(m, p)
      const site = tips(p).find((item) => item.site === flash?.reach.joined)
      u.foot.value.set(
        site?.x ?? flash?.reach.junction.x ?? 0,
        (site?.y ?? 0) * (site?.site === 'person' ? personScale(l) : 1),
        0,
      )
    } else {
      this.previousShadow = ''
      u.lamp.value.set(0, 66, -2)
    }
    const pathChanged = this.air.draw(gl, l, m, dpr, p)
    const slowSky = m.inside === 1 && moving
    const k = moving ? Math.min(dpr * (slowSky ? 0.65 : 0.73), w < 680 ? 1 : 1.16) : dpr
    // Limit the update interval of slow cloud drift, never that of the
    // stroke, the brightening of the cloud base or direct manipulation.
    const view = [
      w,
      h,
      k,
      l.cx,
      l.horizon,
      l.skyBase,
      l.skyScale,
      m.power,
      m.flare,
      m.adaptation,
      m.inside,
      m.opening,
      slowSky && !m.calm ? 0 : m.charged,
      m.clear,
      u.strike.value.x,
      u.strike.value.y,
    ].join('/')
    const refreshSky =
      view !== this.skyView ||
      m.time - this.skyTime > (inCloud ? 0.042 : 0.032) ||
      Math.abs(m.cloudLight - this.skyLight) > (slowSky ? 0.025 : 0.009)
    if (refreshSky) {
      this.sky.setSize(Math.round(w * k), Math.round(h * k))
      gl.setRenderTarget(this.sky)
      gl.render(this.clouds, this.screen)
      this.skyView = view
      this.skyTime = m.time
      this.skyLight = m.cloudLight
    }
    // Only a narrow band above the reflected horizon can appear in the
    // wheel ruts. Give it a generous border for the waves. The camera and
    // light are almost fixed in the opening.
    const still =
      (m.phase === 'cloud' || m.phase === 'charge' || m.phase === 'clear') &&
      l.wide === 0 &&
      (m.inside === 1 || m.inside === 0) &&
      (m.clear === 1 || m.clear === 0) &&
      m.power === 0 &&
      moving
    // The scene clock is frozen during the descent. Use the leader's
    // own elapsed time for the reflection in the moving wheel-rut water.
    // After the channel goes dark, only the eye adaptation changes.
    // The reflected horizon can then vary by at most 2% between samples.
    // The direct image, an actual flash or a final still always gets a fresh pass.
    const adapting =
      moving &&
      m.phase === 'return' &&
      m.progress === 1 &&
      m.power === 0 &&
      !pathChanged &&
      l.wide === 1 &&
      l.zoom === 0 &&
      !m.map &&
      !m.shelter
    let clock = -1
    if (still) clock = m.time
    else if (descending && m.flash) clock = m.progress * m.flash.air.duration * SLOW.air * 1e-6
    else if (adapting) clock = m.adaptation * 1.2
    const age = Math.abs(clock - this.lastReflection)
    const reflect =
      clock < 0 ||
      this.lastReflection < 0 ||
      (layered && (refreshSky || !this.scenePlate)) ||
      age > (descending ? 0.078 : 0.048)
    // Between strokes the time bar moves over a frozen scene. The
    // mirrored camera sees the same light until the next front appears.
    const sameReflection =
      moving && (m.phase === 'repeat' || m.phase === 'return') && !pathChanged && !refreshSky && l.wide === 1 && l.zoom === 0
    if (reflect && !sameReflection) {
      this.lastReflection = clock
      const band = 1 - l.horizon / h
      const y = Math.max(0, Math.floor((band - 0.16) * this.mirror.height))
      const bottom = Math.min(this.mirror.height, Math.ceil((band * 2 + 0.16) * this.mirror.height))
      this.mirror.scissor.set(0, y, this.mirror.width, bottom - y)
      this.mirror.scissorTest = true
      gl.setRenderTarget(this.mirror)
      gl.clear()
      camera.position.y = -eye
      gl.render(this.scene, camera)
      gl.render(this.skyScreen, this.screen)
      this.lamps.material.uniforms.focus.value = l.focal * 0.48
      gl.render(this.lamps, camera)
    }
    gl.setRenderTarget(null)
    gl.clear()
    camera.position.y = eye
    if (!layered || reflect) {
      gl.render(this.earth, camera)
      gl.render(this.scene, camera)
      gl.render(this.grass, camera)
      const energy = u.energy.value
      if (descending) u.energy.value = 0
      gl.render(this.skyScreen, this.screen)
      u.energy.value = energy
      this.lamps.material.uniforms.focus.value = l.focal * dpr
      gl.render(this.lamps, camera)
      if (layered) {
        this.scenePlate ??= new T.FramebufferTexture(gl.domElement.width, gl.domElement.height)
        gl.copyFramebufferToTexture(this.scenePlate)
        if (descending) gl.clear()
      }
    }
    // The wide leader never descends below the tallest object here.
    // In the open cloud there is no visible bolt. In either case the
    // foreground can be drawn without reading back a depth buffer.
    if (layered && this.scenePlate && (descending || !reflect)) {
      u.vault.value = this.scenePlate
      gl.render(this.skyScreen, this.screen)
      u.vault.value = this.sky.texture
    }
    gl.render(this.rain, this.screen)
    this.inside.draw(gl, this.screen, l, m, dpr)
    if (m.map > 0) this.aerial.draw(gl, this.screen, l, m, m.map / (1 - m.shelter))
    if (m.shelter > 0) this.refuge.draw(gl, this.screen, l, m, dpr)
    film({ camera, gl, lens: l, moment: m, layout: p })
  }
  dispose() {
    this.dead = true
    window.clearTimeout(this.prepareTimer)
    for (const s of [this.clouds, this.skyScreen, this.earth, this.lamps, this.rain]) {
      s.geometry.dispose()
      s.material.dispose()
    }
    for (const s of this.scene.children) if (s instanceof T.Mesh) s.geometry.dispose()
    this.grass.geometry.dispose()
    this.finish.dispose()
    this.matte.dispose()
    this.scenePlate?.dispose()
    this.air.dispose()
    this.inside.dispose()
    this.aerial.dispose()
    this.refuge.dispose()
    for (const s of [this.u.farCloud, this.u.towerCloud, this.u.nearCloud, this.u.grain, this.u.foliage]) s.value.dispose()
    this.sky.dispose()
    this.mirror.dispose()
    this.depth.dispose()
    this.gl.dispose()
  }
}
