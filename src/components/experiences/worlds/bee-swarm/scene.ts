import * as T from 'three'
import { film } from '~/components/experiences/world-kit/film'
import { observeWorldReducedMotion, worldPrefersReducedMotion } from '~/lib/world-motion'
import { Backdrop } from './backdrop'
import { Cluster, radius } from './cluster'
import { Air } from './flight'
import { framing, GROUP_MM, macroScale, oak, type Frame } from './layout'
import type { Macro } from './macro'
import {
  aim, clamp, dance, DEG, FAR, interpolatePose, mix, NEAR, pointToSite, SECOND, smooth, SPEED, timing, wrap,
  type Point, type Pose, type Shot, type Site,
} from './model'
import bough from './art/bough.webp'
import workers from './art/workers.webp'
import glade from './art/glade.webp'
import meadow from './art/meadow.webp'
import tree from './art/oak.webp'

const levels = {
  cluster: new T.Vector3(1,0,0), dance: new T.Vector3(0,1,0), flight: new T.Vector3(0,0,1),
}

type Drag = Point & { id: number }
type Output = {
  move: (site: Site) => void
  listen: (close: number, waggle: number, cloud: number) => void
  fail: () => void
}

export class Orchard {
  private gl: T.WebGLRenderer
  private scene = new T.Scene()
  private camera = new T.Camera()
  private backdrop: Backdrop
  private cluster: Cluster
  private flying: Air
  private cloud: Air
  private macro: Macro | null = null
  private textures: T.Texture[] = []
  private frame: Frame
  private view: T.Vector3
  private from: T.Vector3
  private observer: ResizeObserver
  private unwatch: () => void
  private abort = new AbortController()
  private calm = worldPrefersReducedMotion()
  private pending = 0
  private loaded = new Set<Shot>()
  private loader = new T.TextureLoader()
  private current: Pose
  private turn: { from: Pose; at: number } | null = null
  private movedAt = -Infinity
  private travel = 1
  private now = 0
  private elapsed = 0
  private last = 0
  private raf = 0
  private demo: { start: Site; t: number } | null = null
  private drag: Drag | null = null
  private hand = { x: -999, y: -999, press: 0, on: false }

  constructor(private canvas: HTMLCanvasElement, private shot: Shot, private site: Site, private output: Output) {
    const gl = this.gl = new T.WebGLRenderer({
      canvas, antialias: false, powerPreference: 'high-performance', alpha: false,
      // The site's poster waits for two samples. A still scene only draws once.
      preserveDrawingBuffer: this.calm,
    })
    gl.autoClear = false
    gl.info.autoReset = false
    this.view = levels[shot].clone()
    this.from = this.view.clone()
    this.current = aim(site)
    this.frame = framing(canvas.clientWidth, canvas.clientHeight)
    const mobile = matchMedia('(pointer:coarse)').matches
    const atlas = this.picture(workers)
    this.backdrop = new Backdrop()
    this.prepare(shot)
    this.cluster = new Cluster(atlas,mobile)
    this.flying = new Air(atlas,mobile,false)
    this.cloud = new Air(atlas,mobile,true)
    this.scene.add(this.backdrop.mesh,this.cluster.inside,this.cluster.mesh,this.flying.mesh,this.cloud.mesh)
    this.cluster.mesh.renderOrder = 1; this.flying.mesh.renderOrder = 2; this.cloud.mesh.renderOrder = 3
    this.observer = new ResizeObserver(this.fit)
    this.observer.observe(canvas)
    this.fit()
    this.unwatch = observeWorldReducedMotion(() => {
      this.calm = worldPrefersReducedMotion()
      if (this.calm) this.finish()
      this.wake()
    })
    const options = { signal: this.abort.signal }
    canvas.addEventListener('pointerdown',this.down,options)
    canvas.addEventListener('pointermove',this.move,options)
    canvas.addEventListener('pointerleave',this.up,options)
    canvas.addEventListener('pointerup',this.up,options)
    canvas.addEventListener('pointercancel',this.up,options)
    canvas.addEventListener('lostpointercapture',this.up,options)
    canvas.addEventListener('keydown',this.key,options)
    document.addEventListener('visibilitychange',() => { this.last = 0; this.wake() },options)
  }
  private failed = () => { if (!this.abort.signal.aborted) this.output.fail() }
  private loadedOne = () => {
    this.pending--
    this.wake()
  }
  private picture(url: string) {
    this.pending++
    const texture = this.loader.load(url, this.loadedOne, undefined, () => { this.failed(); this.loadedOne() })
    texture.flipY = false
    this.textures.push(texture)
    return texture
  }
  private prepare(shot: Shot) {
    if (this.loaded.has(shot)) return
    this.loaded.add(shot)
    if (shot === 'cluster') this.backdrop.image('bough',this.picture(bough))
    if (shot === 'flight') this.backdrop.image('meadow',this.picture(meadow))
    if (shot === 'dance') {
      this.backdrop.image('glade',this.picture(glade))
      this.backdrop.image('oak',this.picture(tree))
      this.pending++
      import('./macro').then(({ Macro }) => {
        if (!this.abort.signal.aborted) this.macro = new Macro()
      }).catch(this.failed).finally(this.loadedOne)
    }
  }
  private fit = () => {
    const w = this.canvas.clientWidth, h = this.canvas.clientHeight
    if (!w || !h) return
    this.frame = framing(w,h)
    this.gl.setPixelRatio(Math.min(2,Math.max(devicePixelRatio,1.16),Math.sqrt(2600000 / (w*h))))
    this.gl.setSize(w,h,false)
    this.wake()
  }

  enter(shot: Shot, site: Site) {
    this.prepare(shot)
    this.hand.on = false; this.drag = null; this.demo = null; this.turn = null
    this.movedAt = -Infinity
    this.canvas.style.cursor = ''
    this.from.copy(this.view)
    this.shot = shot
    if (shot === 'dance') {
      this.site = site
      this.elapsed = 0
      this.current = aim(site)
    }
    this.travel = this.from.equals(levels[shot]) || this.calm ? 1 : 0
    if (this.calm) this.finish()
    this.wake()
  }
  show() {
    if (this.calm) this.update(SECOND)
    else { this.pivot(); this.demo = { start: this.site, t: 0 } }
    this.wake()
  }
  private finish() {
    this.view.copy(levels[this.shot]); this.travel = 1
    if (this.demo) { this.demo = null; this.update(SECOND) }
  }
  private pivot() {
    this.turn = { from:this.current, at:this.now }
    this.elapsed = 0
  }
  private update(site: Site) {
    if (this.elapsed > 0) this.pivot()
    this.site = site; this.movedAt = this.now
    this.output.move(site)
    this.wake()
  }
  private where(e: PointerEvent) {
    const rect = this.canvas.getBoundingClientRect()
    const x = e.clientX - rect.left, y = e.clientY - rect.top
    const tree = oak(this.frame, this.site)
    const over = Math.abs(x - tree.x) < Math.max(26,tree.side * .58) && y > tree.y - tree.side && y < tree.y + 16
    return { x, y, tree, over }
  }
  private down = (e: PointerEvent) => {
    if (!e.isPrimary || e.button !== 0) return
    if (this.shot === 'cluster') { this.move(e); return }
    if (this.shot !== 'dance') return
    const { x, y, tree, over } = this.where(e)
    if (!over) return
    e.preventDefault()
    this.canvas.setPointerCapture(e.pointerId)
    this.canvas.style.cursor = 'grabbing'
    this.drag = { id: e.pointerId, x: x - tree.x, y: y - tree.y }
    this.demo = null; this.pivot(); this.movedAt = this.now; this.wake()
  }
  private move = (e: PointerEvent) => {
    if (!e.isPrimary) return
    const { x, y, over } = this.where(e)
    const { cx, cy, minR, maxR, anchorX, anchorY, mm } = this.frame
    if (this.shot === 'cluster') {
      const f = (y - anchorY) / (GROUP_MM * mm)
      const hand = this.hand
      hand.on = f >= -.06 && f <= 1.04 && Math.abs(x - anchorX) < mm * (radius(f) + 18)
      if (hand.on) { hand.x = x; hand.y = y }
      this.canvas.style.cursor = hand.on ? 'pointer' : ''
      this.wake()
    } else if (this.shot === 'dance') {
      if (this.drag?.id === e.pointerId) {
        this.update(pointToSite(x - this.drag.x - cx, cy - y + this.drag.y, minR, maxR, this.site.bearing))
      } else this.canvas.style.cursor = over ? 'grab' : ''
    }
  }
  private up = (e: PointerEvent) => {
    if (!e.isPrimary) return
    // A mouse is still hovering after a click. A lifted fingertip has left the cluster.
    if (this.shot === 'cluster' && e.pointerType === 'mouse' && e.type === 'pointerup') return
    if (this.drag?.id === e.pointerId) {
      if (e.type === 'pointerleave' && this.canvas.hasPointerCapture(e.pointerId)) return
      this.drag = null; this.canvas.style.cursor = ''
      if (this.elapsed === 0) this.pivot()
    }
    this.hand.on = false
    this.wake()
  }
  private key = (e: KeyboardEvent) => {
    if (this.shot !== 'dance' || !['ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(e.key)) return
    e.preventDefault()
    this.demo = null
    const metres = clamp(this.site.metres + (e.key === 'ArrowUp' ? 50 : e.key === 'ArrowDown' ? -50 : 0), NEAR, FAR)
    const bearing = wrap(this.site.bearing + (e.key === 'ArrowLeft' ? -5 : e.key === 'ArrowRight' ? 5 : 0) * DEG)
    this.update({ metres, bearing })
  }

  private wake = () => {
    if (!this.raf && !document.hidden && !this.abort.signal.aborted && !this.pending) this.raf = requestAnimationFrame(this.tick)
  }
  private tick = (stamp: number) => {
    this.raf = 0
    if (this.pending || document.hidden) { this.last = 0; return }
    const dt = this.last ? clamp((stamp - this.last) / 1000,0,.1) : 0
    this.last = stamp
    if (!this.calm) {
      this.now += dt
      if (this.travel < 1) {
        this.travel = Math.min(1,this.travel + dt / 1.08)
        this.view.lerpVectors(this.from,levels[this.shot],smooth(this.travel))
      }
      if (this.demo) {
        const { start } = this.demo, f = smooth(this.demo.t += dt / 1.2)
        this.update({ metres: Math.round(mix(start.metres,SECOND.metres,f) / 10) * 10, bearing: mix(start.bearing,SECOND.bearing,f) })
        if (f >= 1) this.demo = null
      } else if (this.shot === 'dance' && this.travel >= 1 && (!this.drag || this.now - this.movedAt > .46)) {
        // Ease from the indicated bearing into the first, slightly off-axis run.
        if (this.elapsed === 0 && !this.turn) this.pivot()
        this.elapsed += dt
      }
    }
    const hand = this.hand
    hand.press = mix(hand.press,Number(hand.on), this.calm ? 1 : 1 - Math.exp(-dt * (hand.on ? 20 : 7)))
    this.draw()
    if (!this.calm) this.wake()
  }

  private draw() {
    const v = this.view, { gl, frame, hand } = this
    const time = this.now
    const still = this.calm || !!this.demo || (this.drag !== null && this.now - this.movedAt <= .46) || this.travel < 1
    const { waggle } = timing(this.site.metres)
    if (this.shot === 'dance') {
      let target = still ? aim(this.site,this.calm) : dance(this.site,this.elapsed)
      if (this.turn && !this.calm) {
        const t = (time - this.turn.at) / .24
        if (t < 1) target = interpolatePose(this.turn.from,target,t)
        else this.turn = null
      }
      this.current = target
    }
    const pose = this.current
    const size = macroScale(frame,this.site.metres)
    const reach = (SPEED * waggle * .5 + 8) * size
    const zoom = 1 + 4.1 * v.y * v.y
    const near = size * (.6 + .4 * v.y)
    gl.info.reset()
    const detail = this.macro && v.y > .0001 ? this.macro.render(gl,pose,time,!still) : null
    this.backdrop.set(frame,v,this.site,pose,near,reach * v.y,detail,!!this.drag)
    const visibility = smooth(v.x * 1.26)
    this.cluster.set(frame,time,zoom,visibility,hand.x,hand.y,hand.press)
    this.flying.set(frame,time,v.x,zoom)
    this.cloud.set(frame,time,v.z,1 + .28 * (1-v.z))
    gl.clear()
    gl.render(this.scene,this.camera)
    if (!this.canvas.style.opacity) this.canvas.style.opacity = '1'
    this.canvas.toggleAttribute('data-waggle',v.y > .98 && pose.waggle > .26)
    this.output.listen(v.y,pose.waggle * v.y,v.z)
    film({ frame, site: this.site, shot: this.shot, pose, elapsed: this.elapsed, gl })
  }
  snapshot() {
    if (this.pending) return null
    this.draw()
    return this.canvas.toDataURL('image/jpeg',.91)
  }
  dispose() {
    this.abort.abort(); this.unwatch(); this.observer.disconnect()
    cancelAnimationFrame(this.raf)
    this.cluster.dispose(); this.flying.dispose(); this.cloud.dispose()
    this.macro?.dispose(); this.backdrop.dispose()
    for (const t of this.textures) t.dispose()
    this.gl.dispose()
  }
}
