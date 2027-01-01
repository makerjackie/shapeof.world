import * as T from 'three'
import wide from './art/wide.bin?url'
import tall from './art/tall.bin?url'
import maple from './art/maple.bin?url'
import upright from './art/upright.bin?url'
import rooms from './setting'
import { loupe, refraction } from './loupe'
import { pane } from './optics'
import { finish, loadStock } from './stock'
import { vertex, surfaceNoise } from './material'
import { bamboo, perch, wood } from './wood'
import { imprint, stands, traces } from './traces'
import { framing, lightAt, openings, smooth, type Room } from './model'
import { inspectShelf, receiveAtShelf } from '~/lib/cabinet-storage'
import {
  bays,
  chestOf,
  contents,
  pieces,
  isPiece,
  type Bay,
  type Chest,
  type Piece,
  type Collection,
  type Slide,
} from '~/lib/cabinet'
import { assemble, type Exhibit } from './objects'
import { itemVertex, mount } from './jewels'
import { poses, tiny, tray } from './placement'
import { Hand, project } from './Hand'
import { handle } from './Handling'
import { Furniture } from './Furniture'
import { CabinetSound } from './sound'
import { worldPrefersReducedMotion } from '~/lib/world-motion'
import { film } from '~/components/experiences/world-kit/film'

const screenVertex = /* glsl */ `
varying vec2 vUv;
void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}`
const lens =
  pane +
  /* glsl */ `
uniform float uNight;
varying vec2 vUv;
uniform sampler2D uImage;
uniform float uScroll,uFraction,uLift;
uniform sampler2D uShelfDepth,uShutter;
uniform mat4 uFromEye;
uniform vec4 uBounds;
uniform float uTravel;
uniform sampler2D uLast;
uniform vec3 uPan;
uniform vec2 uBow;
${refraction}
vec3 spectrum(vec2 uv){
  // A narrow slit in the sash, imaged on the plaster. Red deviates
  // least. Light from each wavelength is spread by the finite slit.
  vec2 q=uv-vec2(.817,.793);
  q.y-=q.x*mix(.318,.51,smoothstep(.81,1.58,uWall.y))+uBow.y;
  float t=-q.y*mix(29.,21.5,smoothstep(.81,1.58,uWall.y));
  float spread=exp(-pow(abs(q.x)*8.03,4.));
  vec3 red=vec3(1.,.164,.04)*exp(-pow((t-.646)/.476,2.));
  vec3 green=vec3(.281,.993,.372)*exp(-pow(t/.489,2.));
  vec3 blue=vec3(.175,.258,.998)*exp(-pow((t+.71)/.51,2.));
  vec3 haze=vec3(.98,.61,.381)*exp(-t*t*.337);
  return (red+green+blue+.262*haze)*spread*uBow.x*mix(.583,.456,uNight);
}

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
  p.x+=uWall.x;
  p.y=1.-uScroll-(1.-p.y)*uFraction;
  float t=uPan.x;
  vec2 prev=vec2(vUv.x+uPan.y*t,1.-uPan.z-(1.-vUv.y)*uFraction);
  if(t>=0.)p.x-=uPan.y*(1.-t);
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
  c=magnified(p,c);
  if(uBacklight>0.)c=litWindow(c,vUv,uNight);
  if(uWall.x>0.) c=plaster(c,p.x,vUv,uNight);
  if(uBow.x>.001)c+=spectrum(vUv)*(1.-.68*c);
  if(t>=0.){
    float side=(vUv.x-.5)*sign(uPan.y)-abs(uPan.y)*(.5-t);
    float blend=smoothstep(-.048,.048,side)*smoothstep(.0,.18,t);
    blend=max(blend,smoothstep(.82,1.,t));
    vec4 before=textureLod(uLast,prev,0.);
    float defocus=(1.-before.a)*max(2.4,log2(pixels.x*.007));
    vec3 old=defocus>.15?textureLod(uLast,prev,defocus).rgb:before.rgb;
    c=mix(old,c,blend);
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
  private close = new T.WebGLRenderTarget(1280, 1280, {
    depthTexture: new T.DepthTexture(1280, 1280, T.UnsignedIntType),
  })
  private beam = new T.OrthographicCamera()
  private cast = new T.ShaderMaterial({
    vertexShader: itemVertex,
    fragmentShader: 'void main(){gl_FragColor=vec4(1.);}',
    side: T.DoubleSide,
    uniforms: { uAngle: { value: 0 }, uState: { value: 0 }, uSwing: { value: 0 } },
  })
  private photographTarget() {
    return new T.WebGLRenderTarget(1, 1, {
      samples: 4,
      depthTexture: new T.DepthTexture(1, 1, T.UnsignedIntType),
      generateMipmaps: true,
      minFilter: T.LinearMipmapLinearFilter,
    })
  }
  private image = this.photographTarget()
  private pan?: { photo: T.WebGLRenderTarget; started: number; shift: number; scroll: number }
  private heights: Record<Chest, number> = { craft: 0, nature: 0 }
  private chest: Chest = 'craft'
  private arriving?: Piece
  private noise = surfaceNoise()
  private leaves = bamboo()
  private bird = perch()
  private marks?: T.Texture
  private etched?: Chest
  private daylight = { value: 0 }
  private night = { value: 0 }
  private wallView = { value: new T.Vector2() }
  private glass = new T.ShaderMaterial({
    vertexShader: screenVertex,
    fragmentShader: lens,
    uniforms: {
      uLast: { value: null },
      uPan: { value: new T.Vector3(-1, 0, 0) },
      uBow: { value: new T.Vector2() },
      uLens: { value: [new T.Vector4(0, 0, 0, 0), new T.Vector4(0, 0, 0, 0)] },
      uAxis: { value: [new T.Vector4(), new T.Vector4()] },
      uProject: { value: new T.Matrix4() },
      uInverse: { value: new T.Matrix4() },
      uEye: { value: new T.Vector3() },
      uBacklight: this.daylight,
      uWall: this.wallView,
      uNight: this.night,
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
    uPerch: { value: this.bird },
    uTraces: { value: null as T.Texture | null },
    uMaple: { value: 0 },
    uFull: { value: 0 },
    uMoon: { value: new T.Vector2() },
    uPen: { value: new T.Vector3() },
    uCup: { value: new T.Vector2() },
    uShadow: { value: this.shadows.depthTexture },
    uLightMatrix: { value: new T.Matrix4() },
    uLamp: { value: new T.Vector3() },
    uNight: this.night,
    uBacklight: this.daylight,
    uWall: this.wallView,
    uScreen: { value: new T.Vector4(0, 0, 0, 0) },
    uThrough: { value: null as T.Texture | null },
    uWarm: { value: 0 },
    uDetail: { value: this.close.depthTexture },
    uBeam: { value: new T.Matrix4() },
    uFront: { value: new T.Vector3(-0.974, 0.86, 0.911).normalize() },
    uClose: { value: 0 },
    uSource: { value: new T.Vector4() },
    uStands: { value: [] as T.Vector4[] },
    uTrace: { value: [] as T.Vector4[] },
    uPresent: { value: new Float32Array(12) },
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
    private opened: (chest: Chest, empty: boolean) => void,
    private hint: (id: Bay | null) => void,
    private activity: (on: boolean) => void,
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
    scroll.addEventListener(
      'scroll',
      () => {
        this.invite()
        this.request()
      },
      opts,
    )
    document.addEventListener('visibilitychange', this.clock, opts)
    this.timer = window.setInterval(this.clock, 60000)
    this.arriving = receiveAtShelf()
    this.unsubscribe = inspectShelf((items) => {
      if (!this.format) {
        const focus = this.arriving ?? (items.nextSnowflake ? 'snowflake' : undefined)
        if (focus) this.chest = chestOf(focus)
        else if (!contents.craft.some((id) => items[id]) && contents.nature.some((id) => items[id]))
          this.chest = 'nature'
        this.resize()
      }
      void this.populate(items)
    })
    handle(
      scroll,
      {
        hand: () => this.hand,
        wake: this.sound.wake,
        take: this.take,
        put: this.put,
        paint: this.request,
        action: this.action,
        change: this.change,
      },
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
  private async populate(items: Collection, switching = false) {
    if (!switching && JSON.stringify(items) === JSON.stringify(this.collection) && this.itemsReady) return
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
    this.offer(this.chest === 'nature' ? items.nextSnowflake : undefined)
    const here = contents[this.chest]
    this.look.uFull.value = Number(here.every((id) => items[id]))
    this.itemsReady = false
    for (const [id, exhibit] of this.exhibits) {
      if (chestOf(id) === this.chest && JSON.stringify(exhibit.item) === JSON.stringify(items[id])) continue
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
            : await assemble(item, this.look, signal, undefined, true)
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
        } else this.parent(id).add(exhibit.object)
      } catch {
        if (!signal.aborted) this.failed()
      }
    }
    // Growing a real crystal can take longer than unpacking the entire
    // cabinet. Nothing else on the shelf has to wait for the weather.
    const ice = this.chest === 'nature' ? putOnShelf('snowflake') : undefined
    await Promise.all(here.filter((id) => id !== 'snowflake').map(putOnShelf))
    if (signal.aborted) return
    if (ice && !this.pan) this.arrange()
    await ice
    if (signal.aborted) return
    this.itemsReady = true
    this.arrange()
    this.opened(this.chest, !pieces.some((id) => items[id]))
  }
  private get view() {
    return { w: this.w, h: this.h, total: this.total, eye: this.camera, scroll: this.scroll.scrollTop }
  }
  private parent(id: Piece) {
    return this.furniture?.trayFor(id) ?? this.scene
  }
  private spot(id: Piece) {
    return project(id, rooms[this.format!].places[id], this.view, this.furniture?.trayFor(id))
  }
  private button(id: Bay, occupied = true) {
    return this.spacer.querySelector<HTMLButtonElement>('[data-' + (occupied ? 'piece' : 'mark') + '="' + id + '"]')!
  }
  // Every hit target follows the projected part, including the rotation
  // of an open tray. Vacant places lead to their world without naming
  // the missing piece.
  private pin = () => {
    if (!this.format || !this.furniture) return
    const setup = rooms[this.format]
    for (const id of bays[this.chest]) {
      const occupied = isPiece(id) && this.exhibits.has(id)
      const drawer = tray(id)
      const visible = !drawer || (isPiece(id) && this.furniture.shown(id) && !this.furniture.moving)
      const button = this.button(id, occupied)
      button.hidden = !visible
      if (isPiece(id)) this.button(id, !occupied).hidden = true
      if (!visible) continue
      const [l, r, b, t] = setup.cells[id]
      const point = occupied || drawer ? this.spot(id as Piece) : undefined
      const axis = new T.Vector3((l + r) / 2, (b + t) / 2, -64).project(this.camera)
      const scale =
        (this.total * 0.5 * this.camera.projectionMatrix.elements[5]) /
        this.camera.position.distanceTo(new T.Vector3((l + r) / 2, (b + t) / 2, -64))
      const x = point?.x ?? this.w * (1 + axis.x) * 0.5
      const y = point?.y ?? this.total * (1 - axis.y) * 0.5
      const size = point?.size ?? setup.places[id][3] * scale
      const width = (r - l) * scale,
        height = (t - b) * scale
      if (id === 'snowflake') {
        this.spacer.style.setProperty('--glass-x', x + 'px')
        this.spacer.style.setProperty('--glass-y', y + size * 0.312 + 'px')
      }
      const factor =
        id === 'typhoon-eye'
          ? 0.57
          : id === 'ear'
            ? 0.26
            : id === 'car-teardown'
              ? 0.48
              : id === 'sewing-machine'
                ? 0.62
                : 1.12
      const hit = occupied ? Math.min(width, size * factor) : width * 0.93
      const tall = occupied ? Math.min(height, size * (id === 'snowflake' ? 0.61 : 1.09)) : height * 0.92
      Object.assign(button.style, {
        left: x + 'px',
        top: y + 'px',
        width: Math.max(44, drawer ? size * 1.08 : hit) + 'px',
        height: Math.max(44, drawer ? size * (id === 'vegetation-atlas' ? 0.357 : 0.56) : tall) + 'px',
      })
    }
    const next = this.spacer.querySelector<HTMLElement>('[data-neighbour]')!
    const p = new T.Vector3(this.chest === 'craft' ? 813 : -813, 398, 0).project(this.camera)
    const end = (p.x + 1) * 0.5 * this.w
    next.hidden = setup.tall || end < 0 || end > this.w
    Object.assign(next.style, {
      [this.chest === 'craft' ? 'right' : 'left']: '0px',
      [this.chest === 'craft' ? 'left' : 'right']: 'auto',
      width: Math.max(0, this.chest === 'craft' ? this.w - end : end) + 'px',
      top: this.h * 0.17 + 'px',
      height: this.h * 0.67 + 'px',
    })
  }
  private arrange() {
    if (!this.format || !this.body || !this.furniture) return
    const setup = rooms[this.format]
    const { uAxis, uLens } = this.glass.uniforms
    let count = 0
    for (const l of uLens.value) l.w = 0
    for (const [i, id] of bays[this.chest].entries()) {
      this.look.uPresent.value[i] = 0
      if (!isPiece(id)) continue
      const exhibit = this.exhibits.get(id)
      const mount = this.mounts.get(id)
      if (mount) mount.visible = !!exhibit
      if (!exhibit) continue
      this.look.uPresent.value[i] = 1
      const dim = setup.places[id]
      if (this.hand?.id !== id && this.delivery?.exhibit !== exhibit) {
        exhibit.place(dim)
        const parent = this.parent(id)
        if (exhibit.object.parent !== parent) parent.add(exhibit.object)
      }
      if (tiny(id)) {
        const { centre, axis, r, gap } = loupe(id, dim, setup.eye)
        uLens.value[count].set(centre.x, centre.y, centre.z, r)
        uAxis.value[count].set(axis.x, axis.y, axis.z, gap)
        count++
      }
    }
    if (this.itemsReady && this.arriving) {
      const id = this.arriving
      this.arriving = undefined
      const exhibit = this.exhibits.get(id)
      if (exhibit && !this.hand) {
        this.furniture.reveal(id)
        this.receive(exhibit)
      }
    }
    this.furniture.arrange()
    this.pin()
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
    this.parent(exhibit.item.id).add(exhibit.object)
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
    const parent = this.furniture?.trayFor(id)
    if (parent) {
      parent.updateWorldMatrix(true, false)
      body.applyMatrix4(parent.matrixWorld)
    }
    this.request()
  }
  wake = () => this.sound.wake()
  take = (id: Piece, restoreFocus = false) => {
    const exhibit = this.exhibits.get(id)
    if (this.hand || this.pan || this.furniture?.moving || !this.furniture?.shown(id) || !exhibit || !this.body) return
    this.hint(null)
    this.settle()
    this.sound.wake()
    const hand = (this.hand = new Hand(exhibit))
    void exhibit
      .refine()
      .then(() => {
        if (this.hand === hand) this.request()
      })
      .catch(() => {
        /* The shelf model remains usable offline. */
      })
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
    exhibit.shelve()
    exhibit.place(rooms[this.format!].places[id])
    this.parent(id).add(exhibit.object)
    this.dirty = true
    if (play) {
      if (this.restoreFocus) this.button(id).focus({ preventScroll: true })
      this.sound.play(id)
    }
  }
  action = (open?: boolean) => {
    if (!this.hand || this.hand.returning) return
    this.sound.wake()
    const state = this.hand.trigger(open)
    this.activity(state)
    this.sound.action(this.hand.id, state)
    this.request()
  }
  change = (dir = 0) => {
    if (this.pan || this.hand || this.furniture?.moving || !this.body || !this.itemsReady || !this.format) return
    const sign = this.chest === 'craft' ? 1 : -1
    if (dir && dir !== sign) return
    this.settle()
    this.hint(null)
    this.heights[this.chest] = this.scroll.scrollTop
    const scale = framing(this.w, this.h, this.chest).scale
    const shift = sign * (rooms[this.format].tall ? 1 : Math.min(1, (1426 * scale) / this.w))
    this.pan = { photo: this.image, started: 0, shift, scroll: this.scroll.scrollTop / this.total }
    this.spacer.inert = true
    this.image = this.photographTarget()
    this.glass.uniforms.uImage.value = this.image.texture
    this.glass.uniforms.uShelfDepth.value = this.image.depthTexture
    this.glass.uniforms.uLast.value = this.pan.photo.texture
    this.chest = this.chest === 'craft' ? 'nature' : 'craft'
    this.itemsReady = false
    this.resize()
    this.scroll.scrollTop = this.heights[this.chest]
    void this.populate(this.collection, true)
  }
  private slide(now: number) {
    const pan = this.pan!
    if (!pan.started) pan.started = now
    const progress = worldPrefersReducedMotion() ? 1 : smooth((now - pan.started) / 1010)
    const { uLast, uPan } = this.glass.uniforms
    if (progress >= 1) {
      pan.photo.dispose()
      this.pan = undefined
      uPan.value.x = -1
      uLast.value = null
      this.spacer.inert = false
    } else {
      uPan.value.set(progress, pan.shift, pan.scroll)
      this.request()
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
    if (this.dirty || this.hand?.moving || this.hand?.id === 'earth-spin-orbit') this.request()
  }
  private invite() {
    // On a long portrait cabinet let the invitation leave the viewport
    // as soon as the visitor starts looking. Restore it at the foot.
    const t = this.scroll.scrollTop
    const ahead = this.total - this.h - t
    const mode = ahead < 46 ? 'foot' : t < 26 ? 'start' : 'away'
    if (this.scroll.dataset.invite !== mode) this.scroll.dataset.invite = mode
  }
  private resize = () => {
    const w = this.canvas.clientWidth,
      h = this.canvas.clientHeight
    if (!w || !h) return
    const { format, total, scale } = framing(w, h, this.chest)
    const setup = rooms[format]
    const pixelRatio = Math.min(
      2.5,
      Math.max(1.3, window.devicePixelRatio),
      Math.sqrt(3.8e6 / (w * total)),
      4096 / total,
    )
    const resize = this.w !== w || this.h !== h || this.gl.getPixelRatio() !== pixelRatio
    this.w = w
    this.h = h
    this.total = total
    this.spacer.style.height = total + 'px'
    this.invite()
    if (resize) {
      this.gl.setPixelRatio(pixelRatio)
      this.gl.setSize(w, h, false)
    }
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
    this.look.uBox.value = openings(format).map((q) => new T.Vector4().fromArray(q))
    this.look.uTop.value = setup.top
    const [l, r, b, t] = setup.moon
    this.look.uMoon.value.set((l + r) / 2, (b + t) / 2)
    this.look.uPen.value.fromArray(setup.pencil)
    this.look.uCup.value.set(setup.cup[0] ?? -30000, setup.cup[1] ?? 0)
    this.look.uHalf.value = setup.half
    this.look.uMaple.value = Number(this.chest === 'nature')
    this.look.uTrace.value = bays[this.chest].map((id) => imprint(id, setup.places[id]))
    this.look.uStands.value = stands(format)
    const { uProject, uInverse, uEye, uFraction } = this.glass.uniforms
    uProject.value.multiplyMatrices(this.camera.projectionMatrix, this.camera.matrixWorldInverse)
    uInverse.value.copy(uProject.value).invert()
    uEye.value.copy(eye)
    uFraction.value = h / total
    this.dirty = true
    if (this.format !== format) {
      for (const button of this.spacer.querySelectorAll<HTMLButtonElement>('[data-mark],[data-piece],[data-front]'))
        button.hidden = true
      this.settle()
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
      const load = loadStock({ wide, tall, maple, upright }[format], this.stop.signal)
      const makeMarks = this.etched !== setup.chest ? traces(setup.chest) : undefined
      void Promise.all([load, makeMarks])
        .then(([stock, atlas]) => {
          if (this.stop.signal.aborted || this.format !== format || this.body) {
            atlas?.dispose()
            Object.values(stock).forEach((g) => g.dispose())
            return
          }
          if (atlas) {
            this.marks?.dispose()
            this.marks = this.look.uTraces.value = atlas
            this.etched = setup.chest
          }
          this.body = this.caseMesh.geometry = stock.case
          this.furniture = new Furniture(this.scene, format, stock, this.finish, this.spacer, this.sound, {
            pinned: this.pin,
            request: this.request,
            backdrop: () => {
              this.dirty = true
            },
            view: () => this.view,
            holding: () => !!this.hand || !!this.pan,
          })
          for (const id of contents[setup.chest]) {
            if (!stock[id]) continue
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
    const tall = rooms[this.format!].tall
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
    look.uThrough.value = null
    look.uScreen.value.x = 0
    const glass = this.exhibits.get('snowflake')?.object
    glass?.children.forEach((child) => {
      if (child.renderOrder) child.visible = false
    })
    scene.overrideMaterial = this.shade
    this.wall.visible = this.ground.visible = false
    gl.setRenderTarget(this.shadows)
    gl.clear()
    gl.render(scene, sun)
    scene.overrideMaterial = null
    glass?.children.forEach((child) => (child.visible = true))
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
    this.cast.uniforms.uState.value = hand.exhibit.state.value
    this.cast.uniforms.uSwing.value = hand.exhibit.swing.value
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
    if (!this.body || (this.pan && !this.itemsReady)) return
    // GPU compilation on a cold visit must not consume the pan.
    if (this.pan && !this.dirty) this.slide(now)
    else if (this.pan) {
      this.glass.uniforms.uPan.value.set(0, this.pan.shift, this.pan.scroll)
      this.request()
    }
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
    const hand = this.hand
    if (hand) hand.update(this.spot(hand.id), this.view)
    this.daylight.value = hand?.backlight ?? 0
    const sweep = hand?.panToWindow ?? 0
    this.wallView.value.set((this.w / this.h < 0.92 ? 0.357 : 0.249) * sweep, this.w / this.h)
    this.hand?.bow(this.glass.uniforms.uBow.value) ?? this.glass.uniforms.uBow.value.set(0, 0)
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
    if (hand) {
      this.scroll.toggleAttribute('data-near', hand.zoom > 1.052)
      this.look.uHand.value = hand.lift
      this.look.uThrough.value = this.image.texture
      this.look.uScreen.value.set(
        this.canvas.width,
        this.canvas.height,
        this.scroll.scrollTop / this.total,
        this.h / this.total,
      )
      if (hand.id !== 'snowflake' && (!refresh || hand.lift > 0.12)) this.relief(hand)
      gl.clearDepth()
      gl.render(hand.scene, hand.camera)
      if (hand.moving) this.request()
    }
    if (refresh) this.canvas.dataset.ready = this.itemsReady ? 'true' : 'opening'
    this.canvas.dataset.chest = this.chest
    this.canvas.toggleAttribute('data-changing', !!this.pan)
    film({
      ...gl.info.render,
      refresh,
      chest: this.chest,
      turn: !!this.pan,
      amount: hand?.exhibit.state.value,
      pulse: hand?.exhibit.swing.value,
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
    this.bird.dispose()
    this.marks?.dispose()
    this.pan?.photo.dispose()
    this.gl.dispose()
  }
}
