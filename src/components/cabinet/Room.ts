import * as T from 'three'
import wide from './art/wide.bin?url'
import tall from './art/tall.bin?url'
import rooms from './setting.json'
import { finish, loadStock } from './stock'
import { vertex, surfaceNoise } from './material'
import { bamboo, wood } from './wood'
import { traceSize, traces } from './traces'
import { framing, lightAt, openings, smooth, type Room } from './model'
import { inspectShelf, receiveAtShelf } from '~/lib/cabinet-storage'
import { pieces, type Piece, type Collection, type Slide } from '~/lib/cabinet'
import { assemble, type Exhibit } from './objects'
import { itemVertex, mount } from './jewels'
import { poses } from './placement'
import { Hand, project } from './Hand'
import { handle } from './Handling'
import { Furniture } from './Furniture'
import { CabinetSound } from './sound'
import { worldPrefersReducedMotion } from '~/lib/world-motion'
import { film } from '~/components/experiences/world-kit/film'

const screenVertex = /* glsl */ `
varying vec2 vUv;
void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}`
const lens = /* glsl */ `
varying vec2 vUv;
uniform sampler2D uImage;
uniform float uScroll,uFraction,uLift;
uniform sampler2D uShelfDepth,uShutter;
uniform mat4 uFromEye;
uniform vec4 uBounds;
uniform float uTravel;

float movingShade(vec2 p){
  // Reproject the actual shelf, walls and desktop into the window. The
  // only occluders in this depth map are moving drawer boxes and doors.
  float z=texture2D(uShelfDepth,p).r;
  vec4 q=uFromEye*vec4(vec3(p,z)*2.-1.,1.);
  vec3 at=q.xyz/q.w*.5+.5;
  if (at.x<uBounds.x||at.y<uBounds.y||at.x>uBounds.z||at.y>uBounds.w||at.z>1.)return 0.;
  float front=texture2D(uShutter,at.xy).r;
  float gap=at.z-front;
  float blur=gap<0.?.0019:clamp(gap*uTravel,.00072,.0098);
  float shade=0.;
  vec2 v=vec2(.72,.69);
  const mat2 golden=mat2(-.73737,.67549,-.67549,-.73737);
  for(int i=0;i<14;i++){
    vec2 offset=v*sqrt((float(i)+.5)/14.)*blur;
    float blocker=texture2D(uShutter,at.xy+offset).r;
    shade+=step(blocker,at.z-.00002);
    v=golden*v;
  }
  return shade/14.;
}
void main(){
  vec2 p=(vUv-.5)*(1.+uLift*.078)+.5;
  p.y=1.-uScroll-(1.-p.y)*uFraction;
  vec4 raw=textureLod(uImage,p,0.);
  vec2 pixels=vec2(textureSize(uImage,0));
  float farBlur=(1.-raw.a)*max(2.4,log2(pixels.x*.007));
  float lod=max(farBlur,4.38*sqrt(uLift));
  vec3 c=lod>.01?textureLod(uImage,p,lod).rgb:raw.rgb;
  if(farBlur>.28&&uLift<.26){
    vec2 delta=vec2(exp2(lod)*.52)/pixels;
    c=(c*2.+textureLod(uImage,p+delta,lod).rgb+textureLod(uImage,p-delta,lod).rgb
       +textureLod(uImage,p+vec2(-delta.x,delta.y),lod).rgb+textureLod(uImage,p+vec2(delta.x,-delta.y),lod).rgb)/6.;
  }
  if(uLift>.02){
    vec2 blur=uLift*9.5/vec2(textureSize(uImage,0));
    c=(c*2.+textureLod(uImage,p+blur,lod).rgb+textureLod(uImage,p-blur,lod).rgb
      +textureLod(uImage,p+vec2(blur.x,-blur.y),lod).rgb
      +textureLod(uImage,p+vec2(-blur.x,blur.y),lod).rgb)/6.;
    c*=1.-uLift*(.36+.34*(1.-smoothstep(.12,.38,vUv.y)));
  }
  if(uTravel>0.)c*=1.-movingShade(p)*(.155+.36*smoothstep(.12,.44,c.r));
  float edge=length((vUv-.5)*vec2(1.25,1.05));
  c*=1.-.36*smoothstep(.38,.87,edge);
  gl_FragColor=vec4(c,1.);
}
`

export class Cabinet {
  private gl: T.WebGLRenderer
  private scene = new T.Scene()
  private camera = new T.PerspectiveCamera()
  private display = new T.Scene()
  private screen = new T.Camera()
  private caseMesh: T.Mesh
  private ground: T.Mesh
  private wall: T.Mesh
  private shade = new T.MeshBasicMaterial()
  private sourceCamera = new T.PerspectiveCamera()
  private shadows = new T.WebGLRenderTarget(2048, 2048, {
    depthTexture: new T.DepthTexture(2048, 2048, T.UnsignedIntType),
  })
  private close = new T.WebGLRenderTarget(1280, 1280, { depthTexture: new T.DepthTexture(1280, 1280, T.UnsignedIntType) })
  private beam = new T.OrthographicCamera()
  private cast = new T.ShaderMaterial({
    vertexShader: itemVertex,
    fragmentShader: 'void main(){gl_FragColor=vec4(1.);}',
    side: T.DoubleSide,
    uniforms: { uAngle: { value: 0 } },
  })
  private image = new T.WebGLRenderTarget(1, 1, {
    samples: 4,
    depthTexture: new T.DepthTexture(1, 1, T.UnsignedIntType),
    generateMipmaps: true,
    minFilter: T.LinearMipmapLinearFilter,
  })
  private noise = surfaceNoise()
  private leaves = bamboo()
  private marks = traces()
  private glass = new T.ShaderMaterial({
    vertexShader: screenVertex,
    fragmentShader: lens,
    uniforms: {
      uShelfDepth: { value: this.image.depthTexture },
      uShutter: { value: this.close.depthTexture },
      uFromEye: { value: new T.Matrix4() },
      uBounds: { value: new T.Vector4() },
      uTravel: { value: 0 },
      uImage: { value: this.image.texture },
      uScroll: { value: 0 },
      uFraction: { value: 1 },
      uLift: { value: 0 },
    },
    depthWrite: false,
    depthTest: false,
  })
  private panel = new T.Mesh(new T.PlaneGeometry(2, 2), this.glass)
  private look = {
    uNoise: { value: this.noise },
    uBamboo: { value: this.leaves },
    uTraces: { value: this.marks },
    uMoon: { value: new T.Vector2() },
    uPen: { value: new T.Vector3() },
    uCup: { value: new T.Vector2() },
    uShadow: { value: this.shadows.depthTexture },
    uLightMatrix: { value: new T.Matrix4() },
    uLamp: { value: new T.Vector3() },
    uNight: { value: 0 },
    uWarm: { value: 0 },
    uDetail: { value: this.close.depthTexture },
    uBeam: { value: new T.Matrix4() },
    uFront: { value: new T.Vector3(-0.974, 0.86, 0.911).normalize() },
    uClose: { value: 0 },
    uSource: { value: new T.Vector4() },
    uStands: { value: [] as T.Vector4[] },
    uTraceSize: { value: [] as T.Vector2[] },
    uPresent: { value: new Float32Array(5) },
    uAngle: { value: 0 },
    uHand: { value: 0 },
    uBox: { value: [] as T.Vector4[] },
    uHalf: { value: 0 },
    uTop: { value: 0 },
  }
  private finish = new T.ShaderMaterial({ vertexShader: vertex, fragmentShader: wood, uniforms: this.look })
  private stand = new T.ShaderMaterial({ vertexShader: itemVertex, fragmentShader: mount, uniforms: this.look })
  private stop = new AbortController()
  private sound: CabinetSound
  private unsubscribe: () => void
  private collection: Collection = {}
  private exhibits = new Map<Piece, Exhibit>()
  private mounts = new Map<Piece, T.Mesh>()
  private furniture?: Furniture
  private hand?: Hand
  private alternate?: Exhibit
  private handoffRead = false
  private delivery?: { exhibit: Exhibit; layer: T.Scene; start: number }
  private restoreFocus = false
  private itemsReady = false
  private pending = new AbortController()
  private watch: ResizeObserver
  private timer = 0
  private format?: Room
  private body?: T.BufferGeometry
  private frame = 0
  private dirty = false
  private total = 1
  private w = 1
  private h = 1
  constructor(
    private canvas: HTMLCanvasElement,
    private scroll: HTMLDivElement,
    private spacer: HTMLDivElement,
    private report: (id: Piece | null) => void,
    private failed: () => void,
    private offer: (slide: Slide | undefined) => void,
  ) {
    this.gl = new T.WebGLRenderer({ canvas, alpha: false, antialias: true, powerPreference: 'high-performance' })
    this.sound = new CabinetSound(this.stop.signal)
    this.gl.autoClear = false
    this.gl.info.autoReset = false
    this.gl.outputColorSpace = T.LinearSRGBColorSpace
    this.display.add(this.panel)
    this.camera.layers.enable(1) // occlusion by the case in the moving layer
    this.caseMesh = new T.Mesh(new T.BufferGeometry(), this.finish)
    this.ground = new T.Mesh(finish(new T.PlaneGeometry(19000, 6000).rotateX(-Math.PI / 2), 11), this.finish)
    this.wall = new T.Mesh(finish(new T.PlaneGeometry(19000, 9000), 12), this.finish)
    this.wall.position.z = -332
    this.scene.add(this.wall, this.ground, this.caseMesh)
    this.watch = new ResizeObserver(this.resize)
    this.watch.observe(canvas)
    const opts = { signal: this.stop.signal }
    canvas.addEventListener(
      'webglcontextlost',
      () => {
        delete canvas.dataset.ready
        cancelAnimationFrame(this.frame)
        this.frame = 0
      },
      opts,
    )
    canvas.addEventListener(
      'webglcontextrestored',
      () => {
        this.dirty = true
        this.request()
      },
      opts,
    )
    scroll.addEventListener('scroll', this.request, opts)
    document.addEventListener('visibilitychange', this.clock, opts)
    this.timer = window.setInterval(this.clock, 60000)
    this.resize()
    this.unsubscribe = inspectShelf(items => void this.populate(items))
    handle(
      scroll,
      { hand: () => this.hand, wake: this.sound.wake, take: this.take, put: this.put, paint: this.request },
      this.stop.signal,
    )
  }
  /** One exact crystal feeds both the comparison and the new slide. It
   * stays off the shelf, unmounted, until its owner accepts the exchange. */
  prepare = async (slide: Slide, signal: AbortSignal) => {
    if (!this.alternate) {
      const exhibit = await assemble(slide, this.look, signal)
      if (signal.aborted || this.stop.signal.aborted || this.collection.nextSnowflake?.sky !== slide.sky) {
        exhibit.dispose()
        return
      }
      this.alternate = exhibit
    }
    return this.alternate.impression?.image
  }
  private async populate(items: Collection) {
    if (JSON.stringify(items) === JSON.stringify(this.collection) && this.itemsReady) return
    this.pending.abort()
    this.pending = new AbortController()
    const { signal } = this.pending
    this.collection = items
    if (
      this.alternate &&
      JSON.stringify(this.alternate.item) !== JSON.stringify(items.nextSnowflake) &&
      JSON.stringify(this.alternate.item) !== JSON.stringify(items.snowflake)
    ) {
      this.alternate.dispose()
      this.alternate = undefined
    }
    this.offer(items.nextSnowflake)
    this.itemsReady = false
    for (const [id, exhibit] of this.exhibits) {
      if (JSON.stringify(exhibit.item) === JSON.stringify(items[id])) continue
      if (this.hand?.id === id && items[id]) continue
      if (this.hand?.id === id) this.finishReturn(false)
      if (this.delivery?.exhibit === exhibit) this.settle()
      exhibit.dispose()
      this.exhibits.delete(id)
    }
    const putOnShelf = async (id: Piece) => {
      const item = items[id]
      const previous = this.exhibits.get(id)
      if (!item || JSON.stringify(previous?.item) === JSON.stringify(item)) return
      try {
        const exhibit =
          this.alternate && JSON.stringify(this.alternate.item) === JSON.stringify(item)
            ? this.alternate
            : await assemble(item, this.look, signal)
        if (exhibit === this.alternate) this.alternate = undefined
        if (signal.aborted) {
          exhibit.dispose()
          return
        }
        previous?.dispose()
        this.exhibits.set(id, exhibit)
        if (this.hand?.id === id) {
          this.hand.exhibit = exhibit
          this.hand.scene.add(exhibit.object)
          this.sound.play(id)
        } else this.scene.add(exhibit.object)
      } catch {
        if (!signal.aborted) this.failed()
      }
    }
    // Growing a real crystal can take longer than unpacking the entire
    // cabinet. Nothing else on the shelf has to wait for the weather.
    const ice = putOnShelf('snowflake')
    await Promise.all(pieces.filter(id => id !== 'snowflake').map(putOnShelf))
    if (signal.aborted) return
    this.arrange()
    await ice
    if (signal.aborted) return
    this.itemsReady = true
    this.arrange()
  }
  private get view() {
    return { w: this.w, h: this.h, total: this.total, eye: this.camera, scroll: this.scroll.scrollTop }
  }
  private spot(id: Piece) {
    return project(id, rooms[this.format!].places[id], this.view)
  }
  private button(id: Piece) {
    return this.spacer.querySelector<HTMLButtonElement>('[data-piece="' + id + '"]')!
  }
  private arrange() {
    if (!this.format || !this.body) return
    this.furniture?.arrange()
    for (const [i, id] of pieces.entries()) {
      const exhibit = this.exhibits.get(id),
        button = this.button(id)
      this.look.uPresent.value[i] = exhibit ? 1 : 0
      this.mounts.get(id)!.visible = !!exhibit
      button.hidden = !exhibit
      if (!exhibit) continue
      const placed = rooms[this.format].places[id]
      if (this.hand?.id !== id) exhibit.place(placed)
      const { x, y, size } = this.spot(id)
      if (id === 'snowflake') {
        this.spacer.style.setProperty('--glass-x', x + 'px')
        this.spacer.style.setProperty('--glass-y', y + size * 0.312 + 'px')
      }
      Object.assign(button.style, {
        left: x + 'px',
        top: y + 'px',
        width: Math.max(44, size * (id === 'typhoon-eye' ? 0.412 : 1.03)) + 'px',
        height: Math.max(44, size * (id === 'snowflake' ? 0.468 : id === 'lock' ? 0.788 : 1.04)) + 'px',
      })
    }
    if (this.itemsReady && !this.handoffRead) {
      this.handoffRead = true
      const id = receiveAtShelf()
      const exhibit = id && this.exhibits.get(id)
      if (id && exhibit && !this.hand) this.receive(exhibit)
    }
    this.dirty = true
    this.request()
  }
  private receive(exhibit: Exhibit) {
    const id = exhibit.item.id
    const spot = this.spot(id)
    this.scroll.scrollTop = spot.y - this.h * 0.48
    if (worldPrefersReducedMotion()) return
    const layer = new T.Scene()
    layer.add(exhibit.object)
    this.delivery = { exhibit, layer, start: 0 }
  }
  private settle() {
    if (!this.delivery) return
    const { exhibit } = this.delivery
    this.scene.add(exhibit.object)
    exhibit.place(rooms[this.format!].places[exhibit.item.id])
    this.delivery = undefined
    this.dirty = true
  }
  private rock(now: number) {
    const delivery = this.delivery!
    if (!delivery.start) delivery.start = now
    const t = (now - delivery.start) / 1000
    if (t >= 1.13) {
      this.settle()
      return
    }
    const { exhibit } = delivery,
      id = exhibit.item.id
    const dim = rooms[this.format!].places[id]
    exhibit.place(dim)
    // Pivot about the support. Only the sonde is suspended from above.
    const angle = 0.105 * Math.cos(16 * t) * Math.exp(-3.96 * t)
    const point = dim[3] * (id === 'typhoon-eye' ? 0.5 : id === 'snowflake' ? -0.12 : -0.39)
    const body = exhibit.object
    body.position.x += point * Math.sin(angle)
    body.position.y += point * (1 - Math.cos(angle)) + dim[3] * 0.04 * Math.exp(-t * 12)
    body.rotation.z += angle
    this.request()
  }
  wake = () => this.sound.wake()
  take = (id: Piece, restoreFocus = false) => {
    const exhibit = this.exhibits.get(id)
    if (this.hand || this.furniture?.moving || !exhibit || !this.body) return
    this.settle()
    this.sound.wake()
    this.hand = new Hand(exhibit)
    this.restoreFocus = restoreFocus
    this.scroll.setAttribute('data-holding', '')
    this.spacer.inert = true
    this.dirty = true
    this.report(id)
    if (id === 'watch-movement') this.sound.run(true)
    this.request()
  }
  put = () => {
    if (!this.hand || this.hand.returning) return
    this.sound.run(false)
    this.scroll.setAttribute('data-put', '')
    this.hand.release()
    this.request()
  }
  private finishReturn(play: boolean) {
    const { id, exhibit } = this.hand!
    this.sound.run(false)
    this.hand = undefined
    this.scroll.removeAttribute('data-holding')
    this.scroll.removeAttribute('data-put')
    this.scroll.removeAttribute('data-near')
    this.spacer.inert = false
    this.report(null)
    exhibit.turn(0)
    exhibit.place(rooms[this.format!].places[id])
    this.scene.add(exhibit.object)
    this.dirty = true
    if (play) {
      if (this.restoreFocus) this.button(id).focus({ preventScroll: true })
      this.sound.play(id)
    }
  }
  private clock = () => {
    const d = new Date(),
      { night, warm } = lightAt(d.getHours() + d.getMinutes() / 60)
    if (this.look.uNight.value !== night || this.look.uWarm.value !== warm) {
      this.look.uNight.value = night
      this.look.uWarm.value = warm
      this.dirty = true
    }
    if (this.dirty || this.hand?.moving) this.request()
  }
  private resize = () => {
    const w = this.canvas.clientWidth,
      h = this.canvas.clientHeight
    if (!w || !h) return
    const { format, total, scale } = framing(w, h)
    const setup = rooms[format]
    const pixelRatio = Math.min(2.5, Math.max(1.3, window.devicePixelRatio), Math.sqrt(3.8e6 / (w * total)), 4096 / total)
    this.w = w
    this.h = h
    this.total = total
    this.spacer.style.height = total + 'px'
    this.gl.setPixelRatio(pixelRatio)
    this.gl.setSize(w, h, false)
    this.image.setSize(Math.round(w * pixelRatio), Math.round(total * pixelRatio))
    const eye = new T.Vector3().fromArray(setup.eye),
      target = new T.Vector3().fromArray(setup.target),
      dist = eye.distanceTo(target)
    this.camera.position.copy(eye)
    this.camera.lookAt(target)
    this.camera.aspect = w / total
    this.camera.fov = (2 * Math.atan(total / (2 * scale * dist)) * 180) / Math.PI
    this.camera.near = dist * 0.19
    this.camera.far = 12000
    this.camera.updateProjectionMatrix()
    this.camera.updateMatrixWorld()
    this.look.uBox.value = openings(format).map(q => new T.Vector4().fromArray(q))
    this.look.uTop.value = setup.top
    const [l, r, b, t] = setup.moon
    this.look.uMoon.value.set((l + r) / 2, (b + t) / 2)
    this.look.uPen.value.fromArray(setup.pencil)
    this.look.uCup.value.set(setup.cup[0] ?? -30000, setup.cup[1] ?? 0)
    this.look.uHalf.value = setup.half
    this.look.uTraceSize.value = pieces.map(id => traceSize(id, setup.places[id][3]))
    this.look.uStands.value = pieces.map(id => {
      const [x, low, , size] = setup.places[id]
      const [, depth] = poses[id]
      const width = size * (id === 'lock' ? 0.78 : id === 'snowflake' ? 0.57 : 0.71)
      return new T.Vector4(x, low, -depth, width / 2)
    })
    this.glass.uniforms.uFraction.value = h / total
    this.dirty = true
    if (this.format !== format) {
      this.format = format
      this.furniture?.dispose()
      this.furniture = undefined
      this.body?.dispose()
      for (const m of this.mounts.values()) {
        m.removeFromParent()
        m.geometry.dispose()
      }
      this.mounts.clear()
      this.body = undefined
      void loadStock(format === 'wide' ? wide : tall, this.stop.signal)
        .then(stock => {
          if (this.stop.signal.aborted || this.format !== format || this.body) {
            Object.values(stock).forEach(g => g.dispose())
            return
          }
          this.body = this.caseMesh.geometry = stock.case
          this.furniture = new Furniture(this.scene, format, stock, this.finish, this.spacer, this.sound, {
            request: this.request,
            backdrop: () => {
              this.dirty = true
            },
            view: () => this.view,
            holding: () => !!this.hand,
          })
          for (const id of pieces) {
            const mesh = new T.Mesh(stock[id], this.stand)
            this.mounts.set(id, mesh)
            this.scene.add(mesh)
          }
          this.arrange()
        })
        .catch(() => {
          if (!this.stop.signal.aborted && this.format === format) this.failed()
        })
    }
    this.arrange()
    this.clock()
  }
  private photograph() {
    const { gl, scene, look } = this
    const target = new T.Vector3(0, look.uTop.value / 2, -57)
    const night = look.uNight.value
    const tall = this.format === 'tall'
    const lamp = new T.Vector3(-look.uHalf.value * 0.862, look.uTop.value * 0.81, tall ? 672 : 524)
    const source = look.uLamp.value
    const sunset = smooth((look.uWarm.value - 0.08) / 0.73) * (1 - night)
    source
      .set(-0.828 - 0.37 * sunset, 0.678 - 0.31 * sunset, 1.22)
      .normalize()
      .multiplyScalar(11500)
      .add(target)
    // Interpolate in inverse distance. The same light casts long window
    // shadows at dawn and fans out from a nearby lamp at night.
    const k = (night * 11500) / (lamp.distanceTo(target) * (1 - night) + 11500 * night)
    source.lerp(lamp, k)
    const distance = source.distanceTo(target)
    const aperture = (tall ? 1130 : 948) * (1 + night * 0.204 + sunset * 0.09)
    const near = Math.max(145, distance - 2100),
      far = distance + 2400
    const sun = this.sourceCamera
    sun.fov = (360 / Math.PI) * Math.atan(aperture / distance)
    sun.near = near
    sun.far = far
    sun.updateProjectionMatrix()
    sun.position.copy(source)
    const emitter = distance * (0.079 + 0.059 * night)
    look.uSource.value.set(near, far, (emitter * 1024 * distance) / aperture, distance)
    sun.lookAt(target)
    sun.updateMatrixWorld()
    look.uLightMatrix.value.multiplyMatrices(sun.projectionMatrix, sun.matrixWorldInverse)
    this.glass.uniforms.uFromEye.value
      .copy(look.uLightMatrix.value)
      .multiply(this.camera.matrixWorld)
      .multiply(this.camera.projectionMatrixInverse)
    look.uHand.value = look.uClose.value = 0
    const glass = this.exhibits.get('snowflake')?.object
    glass?.children.forEach(child => {
      if (child.renderOrder) child.visible = false
    })
    scene.overrideMaterial = this.shade
    this.wall.visible = this.ground.visible = false
    gl.setRenderTarget(this.shadows)
    gl.clear()
    gl.render(scene, sun)
    scene.overrideMaterial = null
    glass?.children.forEach(child => (child.visible = true))
    this.wall.visible = this.ground.visible = true
    gl.setRenderTarget(this.image)
    gl.clear()
    gl.render(scene, this.camera)
    gl.setRenderTarget(null)
  }
  private relief(hand: Hand) {
    const { beam, look, gl } = this
    const { object, angle } = hand.exhibit
    const span = poses[hand.id][0] * object.scale.x
    beam.left = beam.bottom = -0.591 * span
    beam.right = beam.top = 0.591 * span
    beam.near = span * 0.25
    beam.far = span * 2.25
    beam.updateProjectionMatrix()
    const direction = look.uLamp.value
      .clone()
      .sub(object.position)
      .normalize()
      .lerp(look.uFront.value, hand.lift)
      .normalize()
    beam.position.copy(object.position).addScaledVector(direction, span * 1.25)
    beam.lookAt(object.position)
    beam.updateMatrixWorld()
    look.uBeam.value.multiplyMatrices(beam.projectionMatrix, beam.matrixWorldInverse)
    look.uClose.value = span
    this.cast.uniforms.uAngle.value = angle.value
    hand.scene.overrideMaterial = this.cast
    gl.setRenderTarget(this.close)
    gl.clear()
    gl.render(hand.scene, beam)
    hand.scene.overrideMaterial = null
    gl.setRenderTarget(null)
  }
  private request = () => {
    if (this.frame || document.hidden || !this.body || this.gl.getContext().isContextLost()) return
    this.frame = requestAnimationFrame(this.draw)
  }
  private draw = (now: number) => {
    this.frame = 0
    if (!this.body) return
    const { gl } = this
    gl.info.reset()
    if (this.delivery) this.rock(now)
    if (this.hand?.advance(now)) this.finishReturn(true)
    if (this.furniture?.advance(now)) this.request()
    const refresh = this.dirty
    if (this.dirty) {
      this.photograph()
      this.dirty = false
    }
    // The close-up and a moving drawer are mutually exclusive. Reuse
    // the same shadow target, without re-shading the entire still life.
    if (this.furniture?.moving) {
      const layer = this.furniture.foreground
      this.furniture.shadowBounds(this.look.uLightMatrix.value, this.glass.uniforms.uBounds.value)
      layer.overrideMaterial = this.shade
      gl.setRenderTarget(this.close)
      gl.clear()
      gl.render(layer, this.sourceCamera)
      gl.setRenderTarget(null)
      layer.overrideMaterial = null
      const { x: near, y: far, z: penumbra } = this.look.uSource.value
      this.glass.uniforms.uTravel.value = ((1 / near - 1 / far) * penumbra) / 2048
    } else this.glass.uniforms.uTravel.value = 0
    this.glass.uniforms.uLift.value = this.hand?.lift ?? 0
    this.glass.uniforms.uScroll.value = this.scroll.scrollTop / this.total
    gl.clear()
    gl.render(this.display, this.screen)
    // While a drawer travels, only that tray and the cabinet's depth
    // mask need to be drawn. Re-bake its soft shadows at the end stops.
    if (this.furniture?.moving || this.delivery) {
      gl.clearDepth()
      gl.setViewport(0, this.scroll.scrollTop + this.h - this.total, this.w, this.total)
      if (this.furniture?.moving) gl.render(this.furniture.foreground, this.camera)
      if (this.delivery) gl.render(this.delivery.layer, this.camera)
      gl.setViewport(0, 0, this.w, this.h)
    }
    const hand = this.hand
    if (hand) {
      this.scroll.toggleAttribute('data-near', hand.zoom > 1.052)
      hand.update(this.spot(hand.id), this.view)
      this.look.uHand.value = hand.lift
      if (hand.id !== 'snowflake') this.relief(hand)
      gl.clearDepth()
      gl.render(hand.scene, hand.camera)
      if (hand.moving) this.request()
    }
    if (refresh) this.canvas.dataset.ready = this.itemsReady ? 'true' : 'opening'
    film({
      ...gl.info.render,
      refresh,
      arriving: this.delivery?.exhibit.item.id,
      fronts: this.furniture?.opened,
      moving: this.furniture?.moving,
      selected: hand?.id,
      lift: hand?.lift,
      zoom: hand?.zoom,
    })
  }
  dispose() {
    this.stop.abort()
    this.unsubscribe()
    this.pending.abort()
    this.sound.dispose()
    this.alternate?.dispose()
    for (const exhibit of this.exhibits.values()) exhibit.dispose()
    for (const m of this.mounts.values()) m.geometry.dispose()
    this.stand.dispose()
    window.clearInterval(this.timer)
    cancelAnimationFrame(this.frame)
    this.watch.disconnect()
    this.furniture?.dispose()
    this.body?.dispose()
    this.ground.geometry.dispose()
    this.wall.geometry.dispose()
    this.panel.geometry.dispose()
    this.glass.dispose()
    this.finish.dispose()
    this.shade.dispose()
    this.close.dispose()
    this.cast.dispose()
    this.shadows.dispose()
    this.image.dispose()
    this.noise.dispose()
    this.leaves.dispose()
    this.marks.dispose()
    this.gl.dispose()
  }
}
