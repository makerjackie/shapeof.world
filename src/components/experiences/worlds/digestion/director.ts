import * as T from 'three'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'
import { Fine } from '~/lib/fine-screen'
import { isWorldPaused } from '~/lib/world-playback'
import { film } from '~/components/experiences/world-kit/film'
import { freeRoom } from '~/components/experiences/world-kit/FitView'
import { crossing } from './crossing'
import type { Beat, Frame, Lens, Shot } from './lens'
import { beats, clamp, ease, neutral, pinPoints, ramp, sample, transport, type View, type Visit } from './model'
import { backdrop, optics } from './optics'
import { isReturning, shotAt, type Trace } from './trace'
import { glow, mix, v3 } from './tissue'

const load = {
  meal: () => import('./meal').then(m => m.makeMeal),
  mouth: () => import('./mouth').then(m => m.makeMouth),
  tract: () => import('./tract').then(m => m.makeTract),
  villus: () => import('./villus').then(m => m.makeVillus),
  blood: () => import('./blood').then(m => m.makeBlood),
  fates: () => import('./fates').then(m => m.makeFates),
  uptake: () => import('./uptake').then(m => m.makeUptake),
  cell: () => import('./cell').then(m => m.makeCell),
  breath: () => import('./breath').then(m => m.makeBreath),
}
type SetName = keyof typeof load
type Reel = { lens: Lens; beat: Beat; shot: Shot; frame: Frame; view: View }
type Passage = { from: Reel; time: number; duration: number; reverse: boolean; same: boolean }
export type Live = Visit & { focus: string | null; reduced: boolean; reset: number; trace?: Trace }
function setFor(b: Beat): SetName {
  return b === 'swallow' || b === 'stomach' || b === 'intestine' || b === 'colon' ? 'tract' : b
}

function free(root: T.Object3D) {
  const assets = new Set<{ dispose(): void }>()
  root.traverse(node => {
    const object = node as T.Mesh
    if (object.geometry) assets.add(object.geometry)
    if (object instanceof T.InstancedMesh) assets.add(object)
    for (const mat of [object.material].flat()) {
      if (!mat || assets.has(mat)) continue
      assets.add(mat)
      for (const v of Object.values(mat)) if (v instanceof T.Texture) assets.add(v)
      if (mat instanceof T.ShaderMaterial) {
        for (const u of Object.values(mat.uniforms)) if (u.value instanceof T.Texture) assets.add(u.value)
      }
    }
  })
  for (const a of assets) a.dispose()
  root.removeFromParent()
}

function lightStage(scene: T.Scene, renderer: T.WebGLRenderer) {
  const main = new T.DirectionalLight('#fff1dc', 2.1), edge = new T.DirectionalLight('#c7edff', 2.1)
  main.position.set(-4, 7, 5)
  edge.position.set(4, 3, -4)
  scene.add(main, edge, new T.HemisphereLight('#fff2e4', '#754251', .92))
  const room = new RoomEnvironment(), maker = new T.PMREMGenerator(renderer)
  const env = maker.fromScene(room, .028, .1, 80, { size: 128 })
  scene.environment = env.texture
  scene.environmentIntensity = .285
  room.dispose()
  maker.dispose()
  return env
}

/** Frame in the space not occupied by WorldTitle and StepBar. Preserve the
 * focal length when turning the device by expanding the film gate. */
function framing(w: number, h: number, beat: Beat, clean: boolean, stage: HTMLElement | null) {
  const room = freeRoom(w, h, true), ratio = w/h
  const sideways = h <= 510 && ratio > 1
  const upright = !sideways && (w <= 720 || ratio < .9)
  const close = beat === 'mouth'
  const time = beat === 'fates'
  const meal = beat === 'meal'
  const x = clean || upright ? .5 : sideways ? .684 : meal ? room.x + .016 : .633
  let y = clean ? .49 : upright ? (meal ? .56 : .526) : sideways ? .485 : time ? .423 : .472
  const span = beat === 'blood' ? (upright ? .76 : 1.06) : close ? 1.02 : beat === 'swallow' || beat === 'villus' || beat === 'uptake' || beat === 'breath' ? 1.06 : 1.32
  const height = clean ? .97 : sideways ? (time ? .58 : .74) : upright ? (time ? .425 : .515) : time ? .67 : .81
  const width = clean ? .986 : upright ? .974 : meal ? .615 : close ? .73 : .677
  const scale = meal ? (upright ? 1.115 : 1.035) : upright && beat === 'mouth' ? .862 : 1
  let fit = Math.min(height, width * ratio / span) * scale
  // A compact phone can lose over half its height to browser chrome,
  // controls and wrapped text. Frame within the actual remaining band.
  // The day view has pins above and below the organs. On a tall phone
  // the status bar and home indicator also consume part of that band.
  const panel = !clean && stage?.querySelector<HTMLElement>('.digestion-record')
  if (panel && stage) {
    const lower = stage.querySelector<HTMLElement>('.digestion-rail')
    const bottom = lower?.offsetTop || h*.75
    const edge = panel.offsetTop + panel.offsetHeight
    // Preserve room for a fingertip and the bottom tools. These bounds
    // belong only to the carbon challenge, never to the free tour.
    const bounds = {
      left: upright ? 23 : panel.offsetLeft + panel.offsetWidth + 22,
      top: upright ? edge+22 : Math.max(82, panel.offsetTop+17),
      right: w - (upright ? 61 : 26),
      bottom: bottom - 22,
    }
    if (upright) {
      const gap = Math.max(62, bottom-edge)
      const scale = beat === 'cell' ? h<690 ? 2.4 : 1.26 : meal ? 1.08 : 1.02
      const size = Math.min(fit, (gap-5)/h * scale)
      return { x: h < 690 ? .46 : x, y: (edge+.49*gap)/h, fit: size, bounds }
    }
    const compact = sideways || h < 656
    if (compact) {
      const top = sideways ? 38 : 54
      return { x: .704, y: (top + bottom)*.5/h, fit: Math.min(fit, (bottom-top)*1.1/h), bounds }
    }
    return { x: .656, y: .438, fit: Math.min(fit, bottom*.9/h), bounds }
  }
  if (stage && upright && !clean && (h < 820 || time)) {
    const title = stage.querySelector<HTMLElement>('.digestion-title')
    const lower = stage.querySelector<HTMLElement>(time ? '.wk-transport' : '.wk-tools')
    if (title?.offsetHeight) {
      const top = title.offsetTop + title.offsetHeight
      const bottom = lower?.offsetTop || (h - (time ? 184 : 122))
      const gap = Math.max(115, bottom-top)
      const room = Math.max(.19,(gap-(time ? 74 : 8))/h)
      fit = Math.min(fit, room * (time ? 1.96 : meal ? 1.18 : 1.06))
      y = Math.min(.68, (top+.51*gap)/h)
    }
  }
  return { x, y, fit, bounds: undefined }
}

/** A fine locator follows the selected ingredient in three dimensions.
 * A dark outer edge keeps the amber mark visible over pale noodles. */
function locator() {
  const size = 128, pixels = new Uint8Array(size*size*4)
  for(let i=0; i<size*size; i++) {
    const x=i%size+.5-size/2, y=Math.floor(i/size)+.5-size/2
    const d=Math.hypot(x,y)
    const rim=Math.abs(d-42)
    const alpha=Math.max(1-ramp(6,10,rim),1-ramp(12,16,d))
    const lit=Math.max(1-ramp(2,4,rim),1-ramp(7.5,10,d))
    const glow = .005 + .995*lit
    pixels.set([255*glow,190*glow,64*glow,255*alpha],i*4)
  }
  const map=new T.DataTexture(pixels,size,size)
  map.minFilter = map.magFilter = T.LinearFilter
  map.needsUpdate=true
  const tag=new T.Sprite(new T.SpriteMaterial({map,depthTest:false,depthWrite:false,transparent:true}))
  tag.renderOrder=901
  return tag
}

const deltaAngle = (a: number, b: number) => Math.atan2(Math.sin(b-a),Math.cos(b-a))
const autofocus: Record<Beat, number> = {
  meal: 1.75, mouth: 2.2, swallow: .7, stomach: 1.1, intestine: 1.25, colon: 1.25, villus: 6.1,
  blood: 4.2, fates: 1.5, uptake: 2.6, cell: 3.5, breath: 3,
}
export class Director {
  private renderer: T.WebGLRenderer
  private scene = new T.Scene()
  private camera = new T.PerspectiveCamera(36, 1, .015, 120)
  private env: T.WebGLRenderTarget
  private finish: ReturnType<typeof optics>
  private sky = backdrop()
  private ray = new T.Raycaster()
  private tracer = new T.Group()
  private halo = glow(this.tracer, '#ffaf33', 1, .93)
  private center = glow(this.tracer, '#fffac7', .33, 1)
  private tag = locator()
  private clean = false
  private fine = new Fine(.56)
  private cache = new Map<SetName,Lens>()
  private r?: Reel
  private travel?: Passage
  private request?: Beat
  private disposed = false
  private playingTime = 0
  private resetId = 0
  private lastView = neutral()
  private size = { w: 0, h: 0, ratio: 0 }
  private screen = { x: .5, y: .5, fit: .8 }
  private bounds: ReturnType<typeof framing>['bounds']
  private detail = 1
  private pressure = 0
  private visibleSet?: T.Group
  private deck: HTMLElement | null
  private framingReady = false
  private target = v3()
  private fog = new T.Fog('#000000',1,30)
  private needs = true
  private stationary = 0
  private loading = 0
  private anticipated = -1
  private idle?: number
  private point = v3()
  private projected = v3()
  private tangent = v3()
  private traceMode = false
  private firstReady = false
  onPin: (index: number, x: number, y: number, shown: boolean) => void = () => {}
  onMarker: (x: number, y: number, shown: boolean, angle?: number) => void = () => {}
  onLoad: (busy: boolean) => void = () => {}
  onFailure: (err: unknown) => void = () => {}
  onView: (v: View) => void = () => {}
  onDraw: (frame: Frame) => void = () => {}

  constructor(private canvas: HTMLCanvasElement, private readLive?: () => Live) {
    this.deck = canvas.closest('.experience-page')
    const renderer = this.renderer = new T.WebGLRenderer({ canvas, alpha: false, antialias: false, powerPreference: 'high-performance' })
    renderer.toneMapping = T.ACESFilmicToneMapping
    renderer.toneMappingExposure = 1.015
    renderer.localClippingEnabled = true
    this.env = lightStage(this.scene, renderer)
    this.finish = optics(renderer)
    this.scene.add(this.sky.plane, this.tracer)
    this.tracer.visible = false
    this.tracer.add(this.tag)
    this.halo.renderOrder = this.center.renderOrder = 900
    this.halo.material.depthTest = this.center.material.depthTest = false
  }

  private discard(lens: Lens) { lens.dispose?.(); free(lens.root) }

  private remember(id: SetName, lens: Lens) {
    this.cache.delete(id)
    this.cache.set(id,lens)
    // The incoming lens must share the normal three-set budget.
    if (this.cache.size > 3) {
      const [name, old] = this.cache.entries().next().value!
      this.discard(old)
      this.cache.delete(name)
    }
  }

  // Only uninterrupted playback can predict the very next cut. Do not
  // allocate a lens for an abandoned time, a paused tab or a data saver.
  private prepare(live: Live) {
    const { trace, beat, reset } = live
    if (!trace || trace.preview || live.reduced || !window.requestIdleCallback ||
        this.loading === this.anticipated || this.detail < 1 || this.pressure > 4) return
    const id = setFor(shotAt(trace.time + .54*trace.pace).beat)
    if (this.cache.has(id)) return
    const ticket = this.anticipated = this.loading
    const hints = navigator as Navigator & { deviceMemory?: number; connection?: {saveData?: boolean} }
    if (hints.connection?.saveData || (hints.deviceMemory ?? 8) <= 4 || hints.hardwareConcurrency <= 4) return
    const wanted = () => {
      // A seek, pause or pace change advances reset. The public clock
      // rounds to tenths, so it can lag the actual frame at a cut.
      const now = this.readLive?.()
      return !this.disposed && ticket === this.loading && now?.beat === beat && now.reset === reset &&
        now.playing && !now.reduced && !!now.trace && !now.trace.preview &&
        !document.hidden && !isWorldPaused()
    }
    void load[id]().then(build => {
      if (!wanted() || this.cache.has(id)) return
      this.idle = window.requestIdleCallback(() => {
        this.idle = undefined
        if (!wanted() || this.cache.has(id)) return
        let lens: Lens | undefined
        try {
          lens = build()
          const advance = this.finish.prepare(this.scene,lens,this.fog)
          lens.root.visible = false
          this.scene.add(lens.root)
          this.remember(id,lens)
          const warm = (deadline: IdleDeadline) => {
            this.idle = undefined
            if (!wanted() || this.pressure > 4 || this.cache.get(id) !== lens) return
            try {
              if (advance(deadline)) this.idle = window.requestIdleCallback(warm)
            } catch { /* The visible pass still initializes any remaining materials. */ }
          }
          this.idle = window.requestIdleCallback(warm)
        } catch {
          // A real visit still uses switchTo and its normal fallback.
          if (lens && this.cache.get(id) !== lens) this.discard(lens)
        }
      })
    }).catch(() => { /* A failed speculative import must not interrupt the current chapter. */ })
  }

  private async switchTo(live: Live) {
    if (this.idle !== undefined) { window.cancelIdleCallback(this.idle); this.idle = undefined }
    const beat = live.beat, id = setFor(beat), ticket = ++this.loading
    this.request = beat
    this.lastView = { ...live.view }
    let lens = this.cache.get(id)
    if (!lens) {
      const timer = window.setTimeout(() => { if (!this.disposed && this.loading === ticket) this.onLoad(true) }, 240)
      try {
        const build = await load[id]()
        if (this.disposed || ticket !== this.loading) return
        // Keep gestures, pause and section changes made while fetching this set.
        live = this.readLive?.() ?? live
        if (live.beat !== beat) { this.request = undefined; return }
        lens = build()
        lens.root.visible = false
        this.scene.add(lens.root)
      } catch (err) {
        if (!this.disposed && ticket === this.loading) this.onFailure(err)
        return
      } finally { window.clearTimeout(timer) }
    }
    this.onLoad(false)
    this.remember(id,lens)
    const from = this.r
    const same = !!from && from.lens === lens
    const owned = live.view.anchor !== undefined || live.view.yaw || live.view.pitch || live.view.zoom !== 1
    this.travel = from && !owned && !live.reduced && !live.trace && !this.traceMode && from.beat !== beat ? {
      from, same, reverse: beats.indexOf(beat) < beats.indexOf(from.beat), time: 0,
      duration: same ? 1.22 : beat === 'blood' || beat === 'villus' || beat === 'uptake' || beat === 'cell' ? 1.65 : 1.39,
    } : undefined
    const open = Number(live.open)
    if (!live.playing) this.playingTime = live.clock
    this.r = {
      lens, beat, shot: lens.shot(beat, !!live.trace && isReturning(live.trace.time)), view: { ...live.view },
      frame: {
        beat, dt: 0, time: this.playingTime, age: live.at, work: live.work, hours: live.hours,
        focus: live.focus, reduced: live.reduced, nutrient: sample(beat, live.pick),
        effort: Number(live.exercise), cut: same && from && !live.trace ? from.frame.cut : open,
        tracing: !!live.trace, returning: live.trace ? isReturning(live.trace.time) : false,
      },
    }
    this.resetId = live.reset
    this.lastView = { ...live.view }
    this.needs = true
    // A continuous trace is a single run. Its short shots can end before
    // Fine has accumulated enough samples to react to sustained stalls.
    if (!live.trace || !live.playing) this.fine.rest()
  }

  private resize() {
    const w = Math.max(this.canvas.clientWidth,1), h = Math.max(this.canvas.clientHeight,1)
    const base = Math.min(devicePixelRatio || 1, 2, Math.sqrt(3100000 / (w*h)))
    const ratio = this.fine.ratio(w, h, base) * this.detail
    if (this.size.w === w && this.size.h === h && this.size.ratio === ratio) return
    this.size = { w, h, ratio }
    this.renderer.setPixelRatio(ratio)
    this.renderer.setSize(w,h,false)
    this.framingReady = false
    this.needs = true
  }

  private pose(reel: Reel) {
    const { shot, frame: f, view } = reel
    const look = v3(...shot.look)
    const sphere = new T.Spherical().setFromVector3(v3(...shot.eye).sub(look))
    const age = view.anchor ?? f.age
    const drift = Number(view.anchor !== undefined || (!f.reduced && !view.yaw && !view.pitch && view.zoom===1))
    if (reel.beat === 'swallow' && drift) {
      const phase = age % 7.6, bolus = clamp((phase-.35)/6,0,1)
      const follow = ramp(.28,1.46,phase)*(1-ramp(5.7,7.59,phase))
      look.y = mix(look.y,6.54-6.51*bolus,follow*.92)
      sphere.radius *= 1 - .54*follow
      sphere.theta += .115*follow
    }
    // Inside a cell the camera catches up to the labelled trio and gently
    // lets the released carbon pass. Hold a wider composition on the way out.
    if (drift && reel.beat === 'cell') {
      const t = age % 10
      const arrive = ramp(1.8,5.2,t), depart = ramp(6.25,9.48,t)
      const close = arrive*(1-depart)*drift
      look.x += (.12+.45*depart)*close
      look.y -= (.235-.75*depart)*close
      look.z += .24*close
      sphere.radius *= 1-.16*close
      sphere.theta -= .19*close
      sphere.phi -= .098*close
    } else if (drift && reel.beat === 'uptake') {
      const {t,receive,release} = transport(age)
      const carry = ramp(.15,2.22,t)*(1-ramp(4.27,6.47,t))
      const reset = ramp(6,7.6,t)
      look.y += .28*(1-receive-release+2*reset)
      sphere.radius *= 1-.202*carry
      sphere.theta -= .169*carry
      sphere.phi += .172*carry
    } else if (drift && reel.beat === 'villus') {
      const wave = ramp(.1,2.7,age)*(1-ramp(3.25,6.1,age))
      look.y += .116*wave
      sphere.theta += .148*wave
      sphere.radius *= 1-.095*wave
    } else if (drift && reel.beat === 'blood' && !f.returning) {
      // Lean in while the molecule crosses the single layer of cells, then
      // let the stream lead the eye along the vessel before drawing back.
      const t = age % crossing.period
      const near = ramp(.9,2.9,t)*(1-ramp(6.4,8.8,t))
      const along = ramp(5,7.7,t)*(1-ramp(8.2,10,t))
      // Fat goes down behind the vessel instead. Look below it for the lymph duct.
      const duct = f.nutrient === 'fat' ? along : 0
      look.x += 1.25*along-.34*near-.8*duct
      look.y += .42*near-.95*along-1.7*duct
      sphere.radius *= 1-.23*near
      sphere.theta += .1*along-.07*near
      sphere.phi += .05*near
    } else if (drift && reel.beat === 'stomach') {
      // Follow the wave into the antrum, then open the frame again.
      const t = age % 5, wave = ramp(.5,3.65,t)*(1-ramp(3.68,5,t))
      look.x -= .43*wave
      look.y -= .51*wave
      sphere.theta += .106*wave
      sphere.radius *= 1-.15*wave
    } else if (drift && reel.beat === 'intestine') {
      // First pause at the entry of bile and pancreatic fluid. Pull back
      // before the faster sweep along the coils, leaving a steady horizon.
      const t = age % 13, gate = ramp(0,1.5,t)*(1-ramp(1.8,4.4,t))
      look.x -= 1.43*gate
      look.y += 1.07*gate
      sphere.radius *= 1-.24*gate
      sphere.theta += .17*gate
    } else if (drift && reel.beat === 'breath') {
      const t = age % 6
      const inwards = ramp(.25,2.08,t)*(1-ramp(2.86,4.5,t))
      const outwards = ramp(3.22,4.96,t)*(1-ramp(4.96,6,t))
      look.x += .23*outwards-.19*inwards
      look.y += .65*outwards-.44*inwards
      sphere.radius *= 1-.17*inwards
      sphere.theta -= .086*inwards
    }
    const slow = age * (reel.beat === 'meal' ? .38 : .29)
    sphere.theta += view.yaw + drift * .056 * Math.sin(slow)
    sphere.phi = clamp(sphere.phi - view.pitch + drift * .018 * Math.sin(slow*.67), .14, Math.PI-.14)
    sphere.radius *= (1 + drift * .012 * Math.sin(slow*.75)) / (1 + .25*(view.zoom-1))
    return { look, sphere, zoom: view.zoom / (1 + .25*(view.zoom-1)) }
  }

  private render(reel: Reel, old: boolean, amount: number) {
    const { w, h } = this.size, { x, y, fit } = this.screen
    const { lens, frame, beat } = reel
    // Keep the same anatomical landmarks registered when the cut surface
    // and the tracked contents change under one travelling camera.
    const pose = this.pose(old && this.travel?.same && this.r ? this.r : reel)
    const { look, sphere } = pose
    let zoom = pose.zoom
    if (lens.mist) {
      this.fog.color.set(lens.mist.color)
      this.fog.near = lens.mist.near
      this.fog.far = lens.mist.far
      this.scene.fog = this.fog
    } else this.scene.fog = null
    if (this.visibleSet !== lens.root) {
      if (this.visibleSet) this.visibleSet.visible = false
      this.visibleSet = lens.root
      lens.root.visible = true
    }
    // Arrive on the intact structure. The camera reveals a section as
    // its dolly settles, leaving the chosen section state under user control.
    const reveal = !old && this.travel && !this.travel.reverse &&
      (beat === 'villus' || beat === 'cell' || beat === 'breath')
    const shown = reveal ? { ...frame, cut: frame.cut * ramp(.49,.99,amount) } : frame
    lens.frame(shown)
    const tangent = this.traceMode ? this.tangent.setScalar(0) : undefined
    const traced = !!lens.marker?.(this.point,tangent)
    if (traced) { lens.root.updateMatrix(); this.point.applyMatrix4(lens.root.matrix) }
    this.tracer.visible = traced && !(beat==='meal' && this.clean)
    const trip = this.travel
    if (trip?.same) {
      const start = this.pose(trip.from), f = ease(amount)
      const arc = Math.sin(f*Math.PI)
      look.lerp(start.look,1-f)
      sphere.radius = start.sphere.radius * (sphere.radius/start.sphere.radius)**f * (1 + arc*.11)
      sphere.theta = start.sphere.theta + deltaAngle(start.sphere.theta,sphere.theta)*f - .11*arc
      sphere.phi = mix(start.sphere.phi,sphere.phi,f)
      zoom = mix(start.zoom,zoom,f)
    } else if (trip) {
      // Physical dolly plus focal-length change to cross the aperture without
      // clipping through tissue. Match the gold speck in the outgoing view.
      const move = old ? ramp(0,.68,amount) : 1-ramp(.28,1,amount)
      const approach = old !== trip.reverse
      const point = reel.shot.dive ? v3(...reel.shot.dive) : traced ? this.point : look
      if (approach) look.lerp(point,move*.89)
      sphere.radius *= approach ? 1 - .34*move : 1 + .56*move
      sphere.theta += (old ? .17 : -.165)*move
      sphere.phi = clamp(sphere.phi + (old ? -.045 : .07)*move, .14, Math.PI-.14)
      zoom *= approach ? 1 + 1.42*move*move : 1 - .105*move
    }
    const eye = this.camera
    eye.position.setFromSpherical(sphere).add(look)
    eye.near = Math.max(.001, sphere.radius / 310)
    eye.far = Math.max(80,sphere.radius*19)
    eye.zoom = fit * zoom
    eye.lookAt(look)
    eye.setViewOffset(w,h,(.5-x)*w,(.5-y)*h,w,h)
    eye.updateMatrixWorld()
    this.target.copy(look)
    if (!old && beat === 'fates') {
      const projected = v3()
      for (let j = 0; j < pinPoints.length; j++) {
        const [ax,ay,az] = pinPoints[j]
        projected.set(ax,ay,az).project(eye)
        const px = (.5+.5*projected.x)*w
        const py = (.5-.5*projected.y)*h
        this.onPin(j,px,py,amount>.8 && px>33 && px<w-33 && py>62 && py<h-62)
      }
    }
    if (!old) {
      const ndc = this.projected.copy(this.point).project(eye)
      let px = (.5+.5*ndc.x)*w, py = (.5-.5*ndc.y)*h
      const b = this.bounds
      if (traced && b) {
        // Even at maximum pinch, preserve the user's chosen orbit and
        // magnification while following the atom into the next frame.
        const close = ramp(1,2.7,reel.view.zoom)
        const side = Math.max(0,Math.min(68,(b.right-b.left)*.2))*close
        const end = Math.max(0,Math.min(60,(b.bottom-b.top)*.24))*close
        const nextX = clamp(px,b.left+side,Math.max(b.left+side,b.right-side))
        const nextY = clamp(py,Math.min(b.top+end,b.bottom-end),b.bottom-end)
        if (px !== nextX || py !== nextY) {
          // Offset the film gate, never the marker or molecule.
          eye.setViewOffset(w,h,(.5-x)*w+px-nextX,(.5-y)*h+py-nextY,w,h)
          px = nextX
          py = nextY
        }
      }
      let angle: number | undefined
      if (traced && tangent && tangent.lengthSq() > 1e-9) {
        // Project both points through the final camera, including any film
        // offset. Panning the view must not change the direction of flow.
        ndc.copy(this.point).project(eye)
        const next = tangent.transformDirection(lens.root.matrix).multiplyScalar(.08).add(this.point).project(eye)
        const dx = (next.x-ndc.x)*w, dy = (ndc.y-next.y)*h
        if (dx*dx+dy*dy > 1) angle = Math.round(Math.atan2(dy,dx)*180/Math.PI)
      }
      this.onMarker(px,py,traced && amount>.74 && ndc.z<1 && px>=18 && px<=w-18 && py>=44 && py<=h-60,angle)
    }
    if (traced) {
      const radius = Math.max(.001, this.point.distanceTo(eye.position) * .65 / eye.zoom)
      const px = clamp(.063*h, 33, 72)
      this.tracer.position.copy(this.point)
      this.tracer.scale.setScalar(radius * px / h * (1 + .082*Math.cos(frame.time*3.8)))
      this.halo.material.opacity = beat === 'meal' ? .94 : .96
      this.tag.visible = beat==='meal' || this.traceMode
      this.tag.scale.setScalar(clamp(.046*Math.min(w,h),31,48)/px)
    }
    this.sky.set(frame.returning ? 'vein' : beat,x,y,w/h,frame.time)
    if (!old) film({ camera: eye, focus: this.target, root: lens.root, frame: shown, renderer: this.renderer, travel: amount })
    this.finish.draw(this.scene,eye,old)
    return sphere.radius
  }

  readyFor(beat: Beat) { return this.r?.beat === beat && this.request === beat }

  tick(live: Live, seconds: number, redraw = false) {
    if (this.disposed) return
    if (this.request !== live.beat) void this.switchTo(live)
    const reel = this.r
    if (!reel) return
    this.resize()
    const dt = clamp(seconds,0,.08)
    const f = reel.frame
    const ready = reel.beat === live.beat
    const drift = dt * (live.playing && ready ? 1 : 0)
    this.playingTime += drift
    if (!ready && (this.traceMode || live.trace)) {
      this.onMarker(0,0,false)
      return
    }
    if (ready) {
      if (live.reset !== this.resetId) {
        this.resetId = live.reset
        this.travel = undefined
        this.lastView = { ...live.view }
        reel.view = { ...live.view }
        this.needs = true
        f.age = live.at
        f.work = live.work
        this.playingTime = live.clock
      }
      if (this.traceMode !== !!live.trace) {
        this.traceMode = !!live.trace
        this.travel = undefined
        this.needs = true
      }
      if (f.reduced !== live.reduced || f.focus !== live.focus || f.hours !== live.hours || f.nutrient !== sample(f.beat, live.pick)) this.needs = true
      f.tracing = !!live.trace
      f.focus = live.focus
      f.nutrient = sample(f.beat, live.pick)
      f.hours = live.hours
      f.reduced = live.reduced
      const adjust = (a: number, b: number, k = 7) => {
        if (a === b) return b
        this.needs = true
        return live.reduced || Math.abs(b-a)<.0002 ? b : T.MathUtils.damp(a,b,k,dt)
      }
      f.effort = adjust(f.effort,Number(live.exercise),4.5)
      f.cut = adjust(f.cut,Number(live.open),6)
      const aim = this.lastView.yaw
      reel.view.yaw = adjust(aim + deltaAngle(aim,reel.view.yaw),aim,14)
      for (const axis of ['pitch','zoom'] as const) reel.view[axis] = adjust(reel.view[axis],this.lastView[axis],14)
    }
    f.time = this.playingTime
    // A newly entered shot is mostly hidden for the first third of the
    // dolly. Ease its local clock in with visibility. This keeps the full
    // glucose and bicarbonate in view before either reaction starts.
    const entrance = this.travel ? ramp(.35,.86,this.travel.time/this.travel.duration) : 1
    f.dt = drift*(.1+.9*entrance)
    if (live.trace) {
      // Frame selection is reversible. Do not also advance the local loop
      // or a resumed scrub would show two different molecules at one time.
      const returning = isReturning(live.trace.time)
      if (f.age !== live.at || f.returning !== returning) this.needs = true
      if (f.returning !== returning) reel.shot = reel.lens.shot(reel.beat, returning)
      f.returning = returning
      f.age = live.at
      f.work = live.work
      f.time = this.playingTime = live.clock
      this.travel = undefined
    } else {
      if (f.returning) { this.needs = true; reel.shot = reel.lens.shot(reel.beat) }
      f.returning = false
      f.age += f.dt
      f.work += f.dt*f.effort
    }
    if (live.reduced) this.travel = undefined
    if (this.travel) {
      this.travel.time += dt
      if (this.travel.time >= this.travel.duration) this.travel = undefined
    }
    const hide = this.deck?.dataset.overlaysHidden === 'true' && this.deck?.dataset.guideAutoplay !== 'true'
    const { w, h } = this.size
    this.clean = hide
    const room = framing(w,h,reel.beat,hide,this.canvas.parentElement)
    this.bounds = room.bounds
    for (const k of ['x','y','fit'] as const) {
      if (room[k] === this.screen[k]) continue
      this.needs = true
      this.screen[k] = !this.framingReady || live.reduced || !!live.trace || Math.abs(room[k]-this.screen[k]) < .0002 ?
        room[k] : T.MathUtils.damp(this.screen[k],room[k],6,dt)
    }
    this.framingReady = true
    if (!drift && !this.needs && !redraw && !this.travel) {
      if (++this.stationary > 2) return
    } else this.stationary = 0
    this.needs = false
    const amount = this.travel ? clamp(this.travel.time/this.travel.duration,0,1) : 1
    const opacity = this.travel?.same ? ramp(.16,.76,amount) : ramp(.29,.65,amount)
    if (this.travel && opacity < 1) {
      const prev = this.travel.from
      prev.frame.dt = drift
      prev.frame.time = this.playingTime
      prev.frame.age += drift
      prev.frame.work += drift*prev.frame.effort
      this.render(prev,true,amount)
    }
    const distance = this.render(reel,false,amount)
    this.finish.finish(this.camera,distance,autofocus[f.beat],this.screen.x,this.screen.y,opacity,!!this.travel?.same)
    this.fine.show(this.renderer)
    if (!redraw) this.onDraw(f)
    if (!this.firstReady || this.canvas.dataset.beat !== f.beat) {
      this.firstReady = true
      this.canvas.dataset.beat = f.beat
    }
    if (this.travel || !drift || (!live.trace && seconds > .18)) return
    if (live.trace && seconds < .035) this.prepare(live)
    this.fine.tick(seconds)
    // Downshift on a sustained GPU stall, never on a single lazy import.
    if (!this.fine.on && this.detail > .63) {
      this.pressure = clamp(this.pressure + (seconds > .036 ? 1 : -1.5),0,22)
      if (this.pressure > 20) { this.detail *= .83; this.pressure = 0 }
    }
  }

  pick(x: number, y: number) {
    if (!this.r || (this.readLive && this.readLive().beat !== this.r.beat)) return null
    const box = this.canvas.getBoundingClientRect()
    this.ray.setFromCamera(new T.Vector2((x-box.left)/box.width*2-1, 1-(y-box.top)/box.height*2), this.camera)
    this.ray.params.Points.threshold = .002
    const hits = this.ray.intersectObject(this.r.lens.root,true)
    for (const hit of hits) {
      let key: string | undefined, visible = true
      for (let p: T.Object3D | null = hit.object; p; p = p.parent) {
        if (!p.visible) { visible = false; break }
        if (p.userData.inspect && !key) key = p.userData.inspect
      }
      if (!visible) continue
      const material = (hit.object as T.Mesh).material
      if (material instanceof T.Material) {
        if (material.transparent && material.opacity < .08) continue
        if (material.clippingPlanes?.some(plane=>plane.distanceToPoint(hit.point)<0)) continue
        if (this.r.beat === 'meal' && !key && material.depthWrite && !material.transparent) break
      }
      if (key) return key
    }
    return null
  }

  move(yaw: number, pitch: number, factor: number) {
    const intended = this.readLive?.()
    if (!this.r && !intended) return
    this.travel = undefined
    if (intended && (this.request !== intended.beat || this.r?.beat === intended.beat && this.resetId !== intended.reset)) {
      this.lastView = { ...intended.view }
    }
    const v = this.lastView
    if (this.r && (!intended || this.r.beat===intended.beat) && !this.r.frame.reduced &&
        v.anchor===undefined && !v.yaw && !v.pitch && v.zoom===1) {
      this.r.view.anchor = v.anchor = this.r.frame.age
    }
    v.yaw = deltaAngle(0,v.yaw+yaw)
    v.pitch = clamp(v.pitch+pitch,-1.25,1.25)
    v.zoom = clamp(v.zoom*factor,.6,3.4)
    this.needs = true
    this.onView({ ...v })
  }
  timecode() {
    const live = this.readLive?.()
    if (live && (this.r?.beat !== live.beat || this.resetId !== live.reset)) {
      return { at: live.at, clock: live.clock, work: live.work }
    }
    return { at: this.r?.frame.age ?? 0, clock: this.playingTime, work: this.r?.frame.work ?? 0 }
  }
  capture(live: Live) {
    if (!this.r || this.r.beat !== live.beat) return null
    this.tick(live,0,true)
    return this.canvas.toDataURL('image/jpeg',.92)
  }
  dispose() {
    if (this.disposed) return
    this.disposed = true
    if (this.idle !== undefined) window.cancelIdleCallback(this.idle)
    for (const l of this.cache.values()) this.discard(l)
    this.cache.clear()
    this.finish.dispose()
    this.env.dispose()
    free(this.scene)
    this.renderer.dispose()
  }
}
