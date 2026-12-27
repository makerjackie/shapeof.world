/** Runs the picture: which view is on, where the camera is, what the visitor's hand does. */
import * as T from 'three'
import { film } from '~/components/experiences/world-kit/film'
import { Fine } from '~/lib/fine-screen'
import { CAR as DESCENT_CAR } from '~/lib/drive-compare/vehicle'
import { Car, cellAt, GRID, wheel } from './car'
import { shared } from './light'
import { still, type Live, type ModeId } from './lab'
import type { Spot } from './labels'
import { HEAT_MARKS, Thermal } from './thermal'
import { WARM, COLD, parked, NIGHT, heating } from './model'
import { Miles } from './miles'
import { GAP_MARKS, Micro } from './micro'
import { charging, CRUISE_KW, FULL_KW, powerAt, push, THIEVES, trip, type Push } from './model'
import { Night } from './night'
import { incomingAmps, type Recovery } from './recovery'
import { FACE, Layers, Roll, STACK } from './roll'
import { Stage } from './stage'
import { fitProbe, rig, type ProbeRoom, type Rig } from './view'

/** A separate set of labels is projected by each camera. */
export type MarkSet = 'road' | 'layers' | 'gap' | 'fill' | 'regen' | 'thermal' | 'temperatures' | 'cut' | ''
export { still }
export type { Live, ModeId }
const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v)), mix = (a: number, b: number, t: number) => a + (b - a) * t, ease = (a: number, b: number, v: number) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t) }

/** The cell that is taken out, and how far it is lifted. */
const PICKED = 44 * GRID.across + 12, CHOSEN = cellAt(PICKED), LIFT = 0.17
type Key = [at: number, tx: number, ty: number, tz: number, yaw: number, pitch: number, away: number]
const OPEN = 1.76, face = FACE + OPEN / 2
const METRES: Key[] = [
  [.217, .12, .265, -.05, -.92, .665, 4.43],
  [.4, CHOSEN[0], CHOSEN[1]+LIFT, CHOSEN[2], -.71, .32, .254],
  [.575, CHOSEN[0], CHOSEN[1]+LIFT+.005, CHOSEN[2], -.592, .406, .226],
  [.654, CHOSEN[0]+Math.cos(face)*.003, CHOSEN[1]+LIFT+.023, CHOSEN[2]+Math.sin(face)*.003, -.84, .544, .088],
  [.73, CHOSEN[0]+Math.cos(face)*.0068, CHOSEN[1]+LIFT+.0313, CHOSEN[2]+Math.sin(face)*.0068, -1.02, .5, .0075],
  [.8, CHOSEN[0]+Math.cos(face)*.0068, CHOSEN[1]+LIFT+.0315, CHOSEN[2]+Math.sin(face)*.0068, -1.02, .48, .0016],
]
const MICRONS: Key[] = [[0.72, 6, -12, -20, 0.34, 0.5, 900], [0.8, 4, -14, -16, 0.34, 0.46, 560], [0.94, 0, -8, 0, 0.12, 0.22, 90]]
/** The camera at `d` on its way, eased between the places in the list; distances shrink by equal factors. */
function path(keys: Key[], d: number, start: Rig): Rig {
  const all: Key[] = keys === METRES ? [[0, start.tx, start.ty, start.tz, start.yaw, start.pitch, start.away], ...keys] : keys; let i = 0; while (i < all.length - 2 && d > all[i + 1][0]) i++
  const p = all[i], q = all[i + 1], t = clamp((d - p[0]) / (q[0] - p[0])), m = (k: 1 | 2 | 3 | 4 | 5) => { const a = all[Math.max(0, i - 1)], b = all[Math.min(all.length - 1, i + 2)], near = q[6] / p[6], w = Math.abs(near - 1) < 0.01 ? t : (1 - near ** t) / (1 - near); void a; void b; return k <= 3 ? mix(p[k], q[k], w) : mix(p[k], q[k], t * t * (3 - 2 * t)) }
  return { ...start, tx: m(1), ty: m(2), tz: m(3), yaw: m(4), pitch: m(5), away: p[6] * (q[6] / p[6]) ** t }
}

export class Theatre {
  readonly stage: Stage
  private _car?: Car
  private _night?: Night
  private _miles?: Miles
  private _roll?: Roll
  private _layers?: Layers
  private _micro?: Micro
  private _thermal?: Thermal

  // Direct links build their own subject first. A first paint of a single cell should not require a forest.
  get car() {
    if (!this._car) {
      this._car = new Car(this.light)
      this.chosenSeed = (this._car.cells.geometry.getAttribute('aAt') as T.BufferAttribute).getW(PICKED)
    }
    return this._car
  }
  get night() { return this._night ??= new Night(this.light) }
  get miles() { return this._miles ??= new Miles(this.light) }
  get roll() {
    if (!this._roll) {
      this._roll = new Roll(this.light)
      this._roll.group.scale.setScalar(.001)
    }
    return this._roll
  }
  get layers() { return this._layers ??= new Layers(this.light) }
  get micro() { return this._micro ??= new Micro(this.light, wheel(this.light)) }
  get thermal() { return this._thermal ??= new Thermal(this.light) }
  get particles() { return this._micro }
  onHand: () => void = () => {}
  onFrame: (delta: number) => void = () => {}
  private warmTimer = 0
  private depth = 0
  private previousRide = 0
  /** What the pack is doing right now, for the readings on the page. */
  now: Push = push(CRUISE_KW, WARM)
  /** Battery temperature while charging. */
  packTemp = COLD
  onTick: (delta: number) => void = () => {}
  /** Where the names go, in pixels, and whether each is to be seen. */
  onPlace: (set: MarkSet, spots: Spot[]) => void = () => {}
  opening = false
  /** A card is open on the right; the road makes room for it. */
  carded = false
  seconds = 0
  /** Outside temperature on show; it follows the slider softly. */
  temp: number
  private raf = 0
  private last = 0
  private slow = 0
  private counted = 0
  private quality = 1; private fine = new Fine()
  wide = 1
  tall = 1
  private light: boolean
  private closed = false
  private bare = false
  private panelOpen = false
  onPanel: (open:boolean)=>void = ()=>{}
  private aim: Rig | null = null
  private spin = still()
  private was: ModeId | '' = ''
  private specimen = ''
  private selected?: Recovery['selected']
  private probeRoom?: ProbeRoom
  private wheelEpoch = 0
  /** How far the change from the last view to this one has come. */
  private turn = 1
  private scan = 0
  readonly camera = new T.PerspectiveCamera(30, 1, 0.05, 900)
  private watch: ResizeObserver
  private overlays?: MutationObserver
  private stopHands: () => void

  constructor(private canvas: HTMLCanvasElement, private host: HTMLElement, readonly live: Live) {
    this.light = window.matchMedia('(pointer: coarse)').matches || Math.min(window.innerWidth, window.innerHeight) < 600
    this.stage = new Stage(canvas, this.light ? 2 : 4)
    this.stage.fade = 1
    this.temp = live.temp
    this.packTemp = live.chargingTemp
    this.scan = Number(live.mode === 'night' && live.scan)
    this.spin = { ...live.hand }
    this.depth = live.deep
    this.watch = new ResizeObserver(() => { this.fit(); this.invalidate() })
    this.watch.observe(host)
    const page = host.closest('.experience-page')
    if (page) {
      const resizePicture = () => {
        // The guide keeps its title even with the other controls hidden.
        this.bare = page.getAttribute('data-overlays-hidden') === 'true' && page.getAttribute('data-guide-autoplay') !== 'true'
        const open = page.getAttribute('data-panel-open') === 'true'
        if (open !== this.panelOpen) {
          this.panelOpen = open
          this.onPanel(open)
          this.visibility()
        } else this.invalidate()
      }
      this.overlays = new MutationObserver(resizePicture)
      this.overlays.observe(page, { attributes:true, attributeFilter:['data-overlays-hidden','data-guide-autoplay','data-panel-open'] })
      resizePicture()
    }
    this.stopHands = this.hands()
    this.fit()
    this.warmTimer = window.setTimeout(() => void this.warm(), 1400)
    document.addEventListener('visibilitychange', this.visibility)
    this.invalidate()
  }
  /** A still view needs one frame for a new input, a resize, or a changed
   * label. A user-started timeline can still play in reduced motion. */
  invalidate() {
    if (!this.raf && !this.closed && !this.panelOpen && !document.hidden) this.raf = requestAnimationFrame(this.frame)
  }
  private visibility = () => {
    this.last = 0
    if (document.hidden || this.panelOpen) {
      cancelAnimationFrame(this.raf)
      this.raf = 0
    } else this.invalidate()
  }
  private frame = (now:number) => {
    this.raf = 0
    if (this.closed || document.hidden || this.panelOpen) return
    this.step(now)
    if (!this.live.still || this.live.playing || '__film' in globalThis) this.invalidate()
    else this.last = 0
  }
  /** Warm one related shader set at a time once the current picture is visible. */
  private async warm() {
    if (this.closed || document.hidden) return
    const mode = this.live.mode
    const scenes = mode === 'night' || mode === 'miles' ? [() => this.miles.scene]
      : mode === 'inside' ? [() => this.roll.group, () => this.layers.scene, () => this.micro.scene] : []
    for (const create of scenes) {
      if (this.closed || document.hidden) return
      await this.stage.gl.compileAsync(create(), this.camera).catch(() => {})
    }
  }
  get narrow() { return this.wide / this.tall < .99 }
  /** Measure the two overlays on layout changes only. The one projection
   * works for both states and never moves during a camera drag. */
  layout() {
    this.invalidate()
    if (!this.live.recovery || this.carded || this.bare) return
    const root = this.host.parentElement
    const words = root?.querySelector<HTMLElement>('.ev-probe')
    const rail = root?.querySelector<HTMLElement>('.wk-transport')
    if (words?.offsetWidth && rail?.offsetWidth) {
      this.probeRoom = {
        right:words.offsetLeft+words.offsetWidth,top:words.offsetTop,
        bottom:words.offsetTop+words.offsetHeight,
        rail:rail.offsetTop,
      }
    }
  }
  private fit() {
    const box = this.host.getBoundingClientRect(); if (box.width < 2 || box.height < 2) return
    this.wide = box.width; this.tall = box.height
    this.layout()
    const budget = (this.light ? 1.5e6 : 3.1e6) * this.quality; this.stage.resize(box.width, box.height, this.fine.ratio(box.width, box.height, Math.min(clamp(window.devicePixelRatio || 1, 1, 2), Math.sqrt(budget / (box.width * box.height)))))
  }
  private step(now: number) {
    const delta = this.last ? Math.min(.1,(now-this.last)/1000) : 1/60
    if (delta <= 0) return
    // Idle time between two deliberate inputs says nothing about frame rate.
    if (this.last) {
      if (this.fine.tick(delta)) { this.counted = 0; this.slow = 0; this.fit() }
      this.slow = mix(this.slow || delta, delta, 0.05)
      if (++this.counted > 90 && this.slow > 0.0235 && this.quality > 0.3) { this.quality *= 0.72; this.counted = 0; this.slow = 0; this.fit() }
    }
    this.last = now
    this.onTick(delta)
    this.paint(delta)
    this.fine.show(this.stage.gl)
    this.onFrame(delta)
  }
  private paint(delta: number) {
    if (this.closed) return
    const l = this.live
    const quick = l.still
    const soft = (rate:number) => quick ? 1 : 1 - Math.exp(-delta * rate)
    const entering = l.mode !== this.was
    const inside = l.mode === 'inside'
    const heating = l.mode === 'heat'
    if (entering || l.playing || quick) this.depth = l.deep
    else this.depth = mix(this.depth,l.deep,soft(13))
    if (Math.abs(this.depth-l.deep) < .00012) this.depth = l.deep
    this.seconds += quick ? 0 : delta
    this.temp = mix(this.temp, l.temp, soft(7))
    const cold = clamp((WARM - this.temp)/(WARM - COLD))
    shared.uTime.value = this.seconds
    shared.uCold.value = cold
    shared.uNight.value = l.mode === 'night' ? l.hours / NIGHT : .18
    shared.uSnow.value = ease(.49, .81, cold)
    const parkedNow = parked(this.temp, l.hours)
    shared.uPack.value = clamp((parkedNow.pack-COLD) / (20-COLD))
    if (this._thermal) this._thermal.group.visible = heating
    if (heating) {
      this.thermal.group.visible = true
      this.thermal.update(this.temp,l.help,delta,quick)
      if (this.thermal.group.parent !== this.car.group) this.car.group.add(this.thermal.group)
    }
    this.scan = mix(this.scan, l.mode === 'night' && l.scan ? 1 : 0, soft(7))
    if (!inside && l.mode !== 'charge') {
      this.car.uniforms.uScan.value = heating ? 1 : this.scan
      this.car.uniforms.uCabin.value = heating ? 1 : clamp((parkedNow.cabin - COLD)/41)
    }
    shared.uHeat.value = inside ? .14 * (1-ease(.12,.4,l.deep)) : .26 * this.scan
    shared.uBeam.value = inside ? 1-ease(.03,.2,l.deep) : l.mode === 'miles' ? .65 : heating ? .09 : 1
    if (this.was && entering) {
      this.stage.keep()
      this.turn = 0
      this.aim = null
      this.spin = { ...l.hand }
    }
    this.was = l.mode
    if (l.mode !== 'charge') this.specimen = ''
    if (!l.recovery) this.selected = undefined
    this.turn = quick ? 1 : Math.min(1,this.turn+delta/.53)
    // Only one stored frame is needed. A cell crossfade takes priority over a chapter transition.
    if (inside && ((this.depth > .73 && this.depth < .79) || (this.depth > .88 && this.depth < .94))) this.turn = 1
    const to = rig(inside ? 'night' : l.mode, this.narrow, this.wide/this.tall, this.opening, this.bare, this.tall < 480)
    if (l.mode === 'night' && !this.bare) {
      to.pitch += this.scan*.096
      to.yaw -= this.scan*.124
    }
    const a = this.aim ??= { ...to }, k = soft(5)
    for (const key of Object.keys(to) as Array<keyof Rig>) a[key] = mix(a[key],to[key],k)
    const s = this.spin, e = soft(9)
    s.yaw = mix(s.yaw,l.hand.yaw,e)
    s.pitch = mix(s.pitch,l.hand.pitch,e)
    s.zoom = mix(s.zoom,l.hand.zoom,e)
    if (l.mode === 'miles') this.above(a,cold,entering ? 1 : soft(7))
    else if (inside) this.inward(a,cold,delta)
    else if (l.mode === 'charge') this.filling(delta)
    else this.outside(a,cold)
    if (this.turn < 1) this.stage.melt(1-ease(0,1,this.turn))
    film({ theatre:this,live:l,seconds:this.seconds,aim:a })
    this.stage.show()
    this.name()
    if (this.canvas.dataset.ready !== 'true') this.canvas.dataset.ready = 'true'
  }
  private spot = new T.Vector3()
  private at(x: number, y: number, z: number, seen = true): [number, number, boolean] { const p = this.spot.set(x, y, z).project(this.camera); return [(p.x + 1) * 0.5 * this.wide, (1 - p.y) * 0.5 * this.tall, seen && p.z > -1 && p.z < 1 && Math.abs(p.x) <= 1.02 && Math.abs(p.y) <= 1.02] }
  private name() {
    const l = this.live
    if (this.turn < .75 || this.bare || this.carded) return this.onPlace('',[])
    if (l.mode === 'night' && l.scan) {
      this.onPlace('temperatures',[this.at(-.27,.99,-.34),this.at(.1,.22,-.61)])
    } else if (l.mode === 'heat') {
      const running = heating(l.temp,l.help).heat > .04
      this.onPlace('thermal',HEAT_MARKS.map(([x,y,z],i) =>
        this.at(x,y,z,running && (i < 2 ? l.help.pump : i === 4 ? l.help.seats : true))))
    } else if (l.mode === 'miles') {
      const m = this.miles, t = trip(l.temp,l.way,l.help,l.hours)
      this.onPlace('road',[
        ...THIEVES.map((k,i)=>this.at(m.places[i].x,m.places[i].y+.1,m.places[i].z,t.lost[k]/t.full>.018)),
        this.at(m.end.x,m.end.y+2.5,m.end.z,t.full-t.left>5),this.at(m.here.x,m.here.y+.7,m.here.z),
      ])
    } else if (l.mode === 'inside' && this.depth > .475 && this.depth < .642) {
      this.onPlace('cut',[
        this.at(CHOSEN[0],CHOSEN[1]+LIFT+.044,CHOSEN[2],this.depth<.602),
        this.at(CHOSEN[0]+.006,CHOSEN[1]+LIFT+.011,CHOSEN[2]+.0027),
      ])
    } else if (l.mode === 'inside' && this.depth > .78 && this.depth < .885) {
      this.onPlace('layers',([['copper',40],['graphite',26],['separator',48],['cathode',0],['aluminium',16]] as const)
        .map(([k,top]) => this.at((STACK[k][0]+STACK[k][1])/2,top+6,0)))
    } else if (l.mode === 'inside' && this.depth > .95) this.onPlace('gap', GAP_MARKS.map(([x,y,z])=>this.at(x,y,z)))
    else if (l.recovery) {
      const hub = this.at(0,43,-1), rim = this.at(0,53,-1)
      this.onPlace('regen', [
        ...GAP_MARKS.slice(0,3).map(([x,y,z])=>this.at(x,y+2,z)),
        [...hub, Math.hypot(rim[0]-hub[0],rim[1]-hub[1])],
      ])
    } else if (l.mode === 'charge') this.onPlace('fill',GAP_MARKS.map(([x,y,z],k)=>
      this.at(k===4 ? -12 : x,k===4 ? 16 : y+(k===1 ? 5 : 2),z,k!==3 && (k!==4 || this.micro.metal>.14))))
    else this.onPlace('',[])
  }
  /** The picture without the page, for a shared card. */
  snapshot() {
    const { aim, bare, stage } = this, fade = stage.fade
    try {
      this.bare = true; this.aim = null; stage.fade = 1
      this.paint(0)
      return this.canvas.toDataURL('image/jpeg', 0.92)
    } finally {
      this.aim = aim; this.bare = bare; stage.fade = fade
      this.paint(0)
      this.fine.show(stage.gl)
    }
  }
  /** Points the camera at a place, with that place shifted on the screen to where there is room. */
  look(a: Rig, yaw: number, pitch: number, zoom: number) {
    const c = this.camera, away = a.away / zoom; c.fov = a.fov; c.near = away * 0.04; c.far = Math.max(900, away * 60); if (away < 1) c.far = away * 900; c.aspect = this.wide / this.tall; c.position.set(a.tx + Math.cos(yaw) * Math.cos(pitch) * away, a.ty + Math.sin(pitch) * away, a.tz + Math.sin(yaw) * Math.cos(pitch) * away)
    c.lookAt(a.tx, a.ty, a.tz); c.updateProjectionMatrix(); c.projectionMatrix.elements[8] = -a.x; c.projectionMatrix.elements[9] = -a.y; c.projectionMatrixInverse.copy(c.projectionMatrix).invert(); c.updateMatrixWorld(); shared.uEye.value.copy(c.position)
  }
  private outside(a: Rig, cold: number) {
    const gl = this.stage.gl, s = this.spin, drift = this.live.still ? 0 : Math.sin(this.seconds * 0.12) * 0.05, pitch = clamp(a.pitch + s.pitch, 0.02, 1.3)
    this.look(a, a.yaw + s.yaw + drift, pitch, s.zoom); if (this.camera.position.y < 0.35) { this.camera.position.y = 0.35; this.camera.lookAt(a.tx, a.ty, a.tz); this.camera.updateMatrixWorld() }
    this.garage(cold, 0); gl.setRenderTarget(this.stage.light); gl.clear(); this.night.draw(gl, this.camera, this.stage.light.height)
  }
  /** From the car down to the gap between two layers, in one move. */
  private section(d:number, rest:Rig, cold:number, into:T.WebGLRenderTarget) {
    const gl = this.stage.gl, s = this.spin, v = path(METRES,d,rest)
    const pack = ease(.04,.205,d) * (1-ease(.255,.405,d))
    const cell = ease(.25,.4,d) * (1-ease(.59,.68,d))
    if (!this.bare) {
      const short = this.tall < 480
      const aspect = this.wide/this.tall
      if (this.narrow) {
        v.away *= 1+pack*Math.max(0,1.08/aspect-1)+cell*.33
        v.y = mix(v.y,-.105,Math.max(pack,cell))
      } else {
        v.away *= 1+pack*(short ? .315 : Math.max(.06,1.62/aspect-1))
        v.away *= 1+cell*(short ? .61 : .061)
        v.x = mix(v.x,short ? .407 : .31,Math.max(pack,cell))
        v.y = mix(v.y,short ? .107 : .055,Math.max(pack,cell))
      }
    }
    this.look(v,v.yaw+s.yaw*(1-ease(.6,.75,d)*.7),clamp(v.pitch+s.pitch*.6,.05,1.4),s.zoom)
    const out = ease(.219,.398,d), focus = ease(.275,.446,d)
    if (out > 0) {
      const r = this.roll
      r.group.visible = true
      r.group.position.set(CHOSEN[0],CHOSEN[1]+LIFT*out,CHOSEN[2])
      r.uniforms.uOpen.value = OPEN * ease(.423,.556,d)
      r.uniforms.uLift.value = ease(.409,.551,d)
      if (!focus && r.group.parent !== this.night.scene) this.night.scene.add(r.group)
      if (focus && r.group.parent === this._night?.scene) r.group.removeFromParent()
    }
    if (focus < 1) this.garage(cold,d)
    gl.setRenderTarget(into)
    gl.clear()
    if (focus < 1) this.night.draw(gl,this.camera,into.height)
    if (focus) this.roll.show(gl,this.camera,focus,v.x,v.y)
  }
  private inward(a: Rig, cold: number, delta: number) {
    const gl = this.stage.gl, d = this.depth, s = this.spin, { light, old } = this.stage, melt = d < 0.8 ? ease(0.73, 0.79, d) : 1 + ease(0.88, 0.94, d)
    this.power(delta, cold)
    const draw = (which: number, into: T.WebGLRenderTarget) => {
      if (which === 0) this.section(d,a,cold,into)
      else if (which === 1) { const v = path(MICRONS, d, a); if (this.narrow) { v.away *= Math.max(1.42,1.14*this.tall/this.wide); v.y = this.bare ? 0 : -0.102 } else if (!this.bare) { const g = ease(0.86, 0.95, d); v.away *= 1.29; v.x = mix(this.tall < 480 ? 0.42 : 0.34, v.x, g); v.y = .027 } this.look(v, Math.PI / 2 + v.yaw + s.yaw * 0.4, clamp(v.pitch + s.pitch * 0.4, 0.05, 1.2), s.zoom); gl.setRenderTarget(into); gl.clear(); gl.render(this.layers.scene, this.camera) }
      else { this.gap(into, 1, ease(0.88, 1, d)) }
    }
    const first = Math.floor(melt), part = melt - first; if (part > 0.001 && first < 2) { draw(first, old); draw(first + 1, light); this.stage.melt(1 - part) } else draw(first, light)
  }
  /** The battery answers the foot on the pedal. */
  private power(delta: number, cold:number) {
    const l = this.live, t = WARM + (COLD - WARM)*cold
    this.now = push(l.pedal ? FULL_KW : CRUISE_KW, t)
    if (this.depth < .85) return
    const m = this.micro
    if (m.way < 0) m.restart(1)
    m.celsius = t
    m.stuck = 0
    m.amps = mix(m.amps,this.now.amps,l.still ? 1 : 1-Math.exp(-delta*8))
    m.tick(l.still ? 0 : Math.min(delta,.05),0)
  }
  private gap(into: T.WebGLRenderTarget, way: 1 | -1, near: number) {
    const gl = this.stage.gl, s = this.spin, m = this.micro
    const probe = this.live.recovery && !this.bare
    const base = rig(way > 0 ? 'inside' : 'charge', probe ? this.wide<=this.tall : this.narrow,
      this.wide/this.tall,this.opening,this.bare,this.tall<480)
    const v = probe && this.probeRoom ? fitProbe(base,this.wide,this.tall,this.probeRoom) : base
    m.wheel.visible = way > 0 || !!this.live.recovery
    m.supply.visible = !m.wheel.visible
    const away = v.away * (1 + 1.4 * (1 - near) ** 2)
    this.look({ ...v, away }, Math.PI / 2 + v.yaw + clamp(s.yaw, -0.8, 0.8) + (this.live.still ? 0 : 0.03 * Math.sin(this.seconds * 0.17)), clamp(v.pitch + s.pitch * 0.7, -0.5, 1.2), s.zoom); m.u.uMilk.value = away / s.zoom - 18; m.u.uSize.value.set(into.width, into.height); m.u.uShift.value.set(v.x, v.y)
    gl.setRenderTarget(into); gl.clear(); gl.render(m.scene, this.camera)
  }
  private filling(delta:number) {
    const l = this.live, m = this.micro
    const sample = l.recovery ? 'regen' : l.warmed ? 'warm' : l.limit ? 'protect' : 'metal'
    const changed = this.specimen !== sample || m.way > 0
    this.specimen = sample
    if (l.recovery) {
      const { peak } = l.recovery.selected
      if (changed) this.wheelEpoch = this.seconds
      if (this.selected !== l.recovery.selected) {
        this.selected = l.recovery.selected
        m.captureRecovery(peak.soc,incomingAmps(peak))
      }
      this.packTemp = m.celsius = peak.packC
      shared.uCold.value = clamp((WARM-this.packTemp)/(WARM-COLD))
      m.stuck = m.metal = 0
      m.brakeShare.value = peak.brakeKW > 0 ? clamp(peak.frictionKW/peak.brakeKW) : 0
      const dt = l.still ? 0 : delta
      const omega = peak.speedKmh/3.6/DESCENT_CAR.radius
      // Show this instant's speed at 1/20. A temperature change cannot
      // introduce a jump in wheel phase.
      m.wheel.rotation.z = -peak.car.wheelAngle - omega*(this.seconds-this.wheelEpoch)/20
      m.tick(Math.min(dt,.05),0)
      this.gap(this.stage.light,-1,1)
      return
    }
    if (changed) m.restart(-1)
    const target = l.warmed ? 35 : -10
    const gap = target - l.chargingTemp
    if (!l.chargeHeld) l.chargingTemp += l.still ? gap : clamp(gap,-delta*31,delta*14)
    this.packTemp = l.chargingTemp
    const c = charging(powerAt(l.power),this.packTemp,l.limit)
    shared.uCold.value = clamp((WARM-this.packTemp)/(WARM-COLD))
    m.celsius = this.packTemp
    m.stuck = c.stuck
    m.amps = mix(m.amps,c.rate*5,l.still || changed ? 1 : 1-Math.exp(-delta*9))
    const deposit = clamp(c.stuck * 1.1 * Math.min(1,.25 + c.rate/1.6))
    // Each comparison is a separate virtual specimen. Warming is not a cure for plated lithium.
    const retained = l.chargeHeld ? l.metal : Math.max(l.metal,deposit)
    m.metal = l.limit ? 0 : l.still ? retained : l.metal
    m.tick(l.still ? 0 : Math.min(delta,.05),l.limit ? 0 : retained)
    l.metal = m.metal
    this.gap(this.stage.light,-1,1)
  }
  /** Puts the car into the snow, takes it apart as far as `d` says, and lifts one cell out. */
  private garage(cold: number, d: number) {
    const group = this.car.group; if (group.parent !== this.night.scene) { group.position.set(0, 0, 0); group.quaternion.identity(); group.scale.setScalar(1); this.night.scene.add(group); group.updateMatrixWorld(true) } shared.uHome.value.identity()
    const u = this.car.uniforms
    const hours = this.live.hours
    u.uFrost.value = ease(.47,1,cold) * (.11 + .89 * ease(0,7,hours))
    const heat = this.live.mode === 'heat'
    // Opaque floor panels hide the cells outside a thermal scan or an open battery pack.
    this.car.cells.visible = heat || this.scan > .001 || d > .002
    u.uGlowCabin.value = heat ? Math.min(.53,heating(this.temp,this.live.help).heat * .23) : this.scan * .72
    if (this.live.mode === 'inside') u.uScan.value = ease(0,.086,d)
    this.car.near.depthWrite = u.uScan.value < .05 && d < .016
    u.uGhost.value = 1 - ease(.05,.2,d)
    u.uEmber.value = (.22 + this.scan * .6) * (1 - ease(.28, .47, d))
    this.car.peel.value = d > 0 ? mix(1.6,.31,ease(.03,.2,d)) : 9
    this.night.snowfall.value = ease(.57,.95,cold) * (1 - ease(.29,.42,d))
    u.uHide.value = d > .219 ? this.chosenSeed : -1
    if (d <= .219 && this._roll) this._roll.group.visible = false
    this.night.shade(this.stage.gl, group)
  }
  private chosenSeed = 0
  private above(a: Rig, cold: number, k: number) {
    const gl = this.stage.gl, s = this.spin, sway = this.live.still ? 0 : Math.sin(this.seconds * 0.1) * 0.03, l = this.live
    this.look(a, a.yaw + clamp(s.yaw, -0.9, 0.9) + sway, clamp(a.pitch + s.pitch, 0.3, 1.35), s.zoom); this.miles.lay(trip(l.temp,l.way,l.help,l.hours),this.car.group,this.narrow ? .64 : .48,k,l.road)
    this.car.roll((l.road - this.previousRide)*100)
    this.previousRide = l.road
    this.car.near.depthWrite = true
    this.car.cells.visible = false
    if (this.car.group.parent !== this.miles.scene) this.miles.scene.add(this.car.group)
    { const u = this.car.uniforms; u.uFrost.value = ease(0.45, 1, cold); u.uGhost.value = 1; u.uGlowCabin.value = 0; u.uEmber.value = 0; u.uScan.value = 0; u.uHide.value = -1; this.car.peel.value = 9 } gl.setRenderTarget(this.stage.light); gl.clear(); gl.render(this.miles.scene, this.camera)
  }
  private hands() {
    const c = this.canvas, held = new Map<number, { x: number; y: number }>(), l = this.live; let gap = 0
    const down = (e: PointerEvent) => { held.set(e.pointerId, { x: e.clientX, y: e.clientY }); try { c.setPointerCapture(e.pointerId) } catch { /* already gone */ } }
    const move = (e: PointerEvent) => {
      const was = held.get(e.pointerId); if (!was) return; const dx = e.clientX - was.x, dy = e.clientY - was.y
      if (held.size === 1) { l.hand.yaw = clamp(l.hand.yaw + (dx / this.tall) * 2.2, -3.2, 3.2); l.hand.pitch = clamp(l.hand.pitch + (dy / this.tall) * 1.6, -0.6, 1) }
      held.set(e.pointerId, { x: e.clientX, y: e.clientY }); if (held.size === 2) { const [p, q] = [...held.values()], d = Math.hypot(p.x - q.x, p.y - q.y); if (gap) l.hand.zoom = clamp((l.hand.zoom * d) / gap, 0.6, 3.5); gap = d }
      this.invalidate()
    }
    const up = (e: PointerEvent) => { if (held.delete(e.pointerId)) { gap = 0; this.onHand() } }
    const wheel = (e: WheelEvent) => {
      e.preventDefault()
      l.hand.zoom = clamp(l.hand.zoom * Math.exp(-e.deltaY*.0014),.6,3.5)
      this.invalidate()
      this.onHand()
    }
    c.addEventListener('pointerdown', down); c.addEventListener('pointermove', move); c.addEventListener('pointerup', up); c.addEventListener('pointercancel', up); c.addEventListener('wheel', wheel, { passive: false })
    c.addEventListener('lostpointercapture',up)
    return () => { c.removeEventListener('pointerdown', down); c.removeEventListener('pointermove', move); c.removeEventListener('pointerup', up); c.removeEventListener('pointercancel', up); c.removeEventListener('lostpointercapture',up); c.removeEventListener('wheel', wheel) }
  }
  dispose() {
    this.closed = true
    cancelAnimationFrame(this.raf)
    document.removeEventListener('visibilitychange', this.visibility)
    clearTimeout(this.warmTimer)
    this.watch.disconnect()
    this.overlays?.disconnect()
    this.stopHands()
    this._thermal?.group.removeFromParent()
    this._car?.group.removeFromParent()
    this._roll?.group.removeFromParent()
    this._thermal?.dispose()
    this._car?.dispose()
    this._night?.dispose()
    this._miles?.dispose()
    this._roll?.dispose()
    this._layers?.dispose()
    this._micro?.dispose()
    this.stage.dispose()
  }
}
