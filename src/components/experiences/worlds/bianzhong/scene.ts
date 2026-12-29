import * as T from 'three'
import { Fine } from '~/lib/fine-screen'
import { Lens, TILT, axis, castOffset, castSize, portrait, soft } from './camera'
import { Ensemble } from './ensemble'
import { Grinding, groove } from './grinding'
import { SEATS } from './layout'
import type { Casting } from './load'
import { Mould } from './mould'
import { bronze, hall } from './materials'
import {
  FACE, HZ, SIDE, SLOWDOWN, START_CENTS, STRIKES, STRIKE, SWELL, displacement,
  profile, rim, strikeAt, type Point, type Strike,
} from './model'
import { pitchKey, start, type Act, type Turn } from './performance'
import { PLAYABLE } from './register'

export const LEAD = .108
export type Mark = Strike | 'left' | 'right' | 'stone' | 'cast' | `key${number}`
export type Targets = Partial<Record<Mark,HTMLDivElement>>
const lerp = T.MathUtils.lerp
const hook = new T.Vector3(0,1.146,.161)
const suspended = hook.clone().applyAxisAngle(axis,TILT)

export class BellScene {
  private readonly gl: T.WebGLRenderer
  // At 1440 × 900 start at native resolution. The shared sampler can
  // raise it after a sustained run with frame time to spare.
  private readonly fine = new Fine(.32)
  private readonly scene = new T.Scene()
  private readonly lens = new Lens()
  private readonly camera = this.lens.camera
  private readonly pivot = new T.Group()
  private readonly metal: ReturnType<typeof bronze>
  private readonly room: ReturnType<typeof hall>
  private readonly hammer: T.Mesh
  private readonly grinding: Grinding
  private mould?: Mould
  private ensemble?: Ensemble
  private castingLoad?: Promise<void>
  private rackLoad?: Promise<void>
  private readonly resize = new ResizeObserver(() => this.fit())
  private readonly normal = new T.Vector3()
  private readonly projected = new T.Vector3()
  private readonly screen = new Map<Mark,T.Vector2>()
  private readonly carry = new T.Vector2()
  private w = 0
  private h = 0
  private pose = start('hear')
  private calm = false
  private answering = false
  private lastKey = -1
  private keyTime = -1e5
  private first = true
  // The opening poster probes the canvas every 64 ms and verifies the
  // next frame. WebGL can discard the drawing buffer after compositing.
  private initialFrames = 14
  private wasSide = 0
  private wasRound = 0
  private changed = 0
  private last = 0
  private request = 0
  private disposed = false

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly art: Casting,
    private readonly pins: Targets,
  ) {
    this.gl = new T.WebGLRenderer({ canvas, antialias:true, powerPreference:'high-performance' })
    this.metal = bronze(art)
    this.room = hall(art,this.metal.uniforms.stone.value,this.lens.forge)
    this.pivot.renderOrder = 2
    this.scene.add(this.room.mesh,this.pivot)
    for (const part of art.body) this.pivot.add(new T.Mesh(part,this.metal.material))
    this.hammer = new T.Mesh(art.wood,this.metal.material)
    this.grinding = new Grinding(this.metal.uniforms.stone.value)
    this.grinding.group.renderOrder = this.pivot.renderOrder
    this.pivot.add(this.hammer,this.grinding.group)
    this.resize.observe(canvas)
    this.fit()
    document.addEventListener('visibilitychange',this.wake)
    canvas.addEventListener('webglcontextrestored',this.restore)
  }

  prepare(act: Act) {
    if (act==='cast' && !this.mould) {
      return this.castingLoad ??= this.art.loadMould().then(([geometry,room])=>{
        if (this.disposed) { geometry.dispose(); room.dispose(); return }
        const mould=new Mould(geometry,this.art.depth,this.metal.uniforms.stone.value,room)
        try {
          // The clay is first visible halfway through the move. Link its
          // shader and upload the workshop before the camera starts.
          this.gl.compile(mould.mesh,this.camera,this.scene)
          this.gl.initTexture(room)
          for (const program of this.gl.info.programs ?? []) program.getUniforms()
        } catch (error) {
          mould.dispose()
          throw error
        }
        this.mould=mould
        this.room.uniforms.workshop.value=room
        this.pivot.add(mould.mesh)
      })
    }
    if ((act==='play' || act==='rack') && !this.ensemble) {
      return this.rackLoad ??= this.art.loadRack().then(art=>{
        if (this.disposed) { art.dispose(); return }
        const ensemble = new Ensemble(art,this.metal.uniforms.stone.value)
        try {
          ensemble.prepare(this.gl,this.camera)
        } catch (error) {
          ensemble.dispose()
          throw error
        }
        this.ensemble = ensemble
        ensemble.root.visible=false
        this.scene.add(ensemble.root)
      })
    }
  }

  select(selection: Turn, reduced: boolean, performing: boolean, answering: boolean) {
    // With no camera move, the first note can arrive before React
    // commits the title change. Clear the marker only on leaving playback.
    if (this.answering && !answering) this.lastKey=-1
    this.answering=answering
    if (reduced) this.lens.stop(true)
    this.lens.listen(performing,this.first || reduced)
    this.lens.select(selection.act,this.first || reduced)
    if (selection.when!==this.pose.when || selection.act!==this.pose.act || selection.opened!==this.pose.opened) {
      this.changed = performance.now()
      this.carry.copy(this.metal.uniforms.deflection.value)
      this.wasSide = this.metal.uniforms.side.value
    }
    if (selection.act==='round') this.wasRound = selection.round
    this.first = false
    this.calm = reduced
    this.pose = selection
    this.wake()
  }

  private fit() {
    const w = this.canvas.clientWidth, h = this.canvas.clientHeight
    if (!w || !h || this.disposed) return
    this.w = w
    this.h = h
    this.room.uniforms.aspect.value = w/h
    const ratio = Math.min(devicePixelRatio||1, 2, Math.sqrt(4.2e6/(w*h)))
    const scale = this.fine.ratio(w,h,ratio)
    if (this.gl.getPixelRatio()!==scale || this.canvas.width!==Math.floor(w*scale) ||
      this.canvas.height!==Math.floor(h*scale)) this.gl.setDrawingBufferSize(w,h,scale)
    this.wake()
  }

  private swing(age: number) {
    // Hold the suspension point still as the body recoils.
    const { force,struck,act } = this.pose
    const t = Math.max(age,0)
    const swing = this.calm || act==='tune' || t>1.8 ? 0 : .019*force*Math.sin(t*6.06)*Math.exp(-t*2.06)
    const turn = struck===SIDE ? .68 : 0
    const g = this.pivot
    g.rotation.set(TILT+swing*(1-turn),0,-swing*turn)
    const cast = this.lens.casting
    const scale = Math.pow(castSize,cast)
    g.scale.setScalar(scale)
    g.position.copy(hook).applyQuaternion(g.quaternion).negate().add(suspended)
      .multiplyScalar(scale).addScaledVector(castOffset,cast)
    g.updateMatrixWorld()
    this.metal.uniforms.eye.value.copy(this.camera.position).sub(g.position)
      .applyQuaternion(g.quaternion.clone().invert()).divideScalar(scale)
  }

  private target(strike: Strike, face: number, side: number) {
    const { angle,height } = STRIKE[strike]
    return this.pose.act==='round'
      ? rim(angle,this.pose.round,lerp(height,.038,this.lens.mix.round))
      : strikeAt(strike,face,side)
  }

  private hit(strike: Strike, age: number, face: number, side: number) {
    const { angle, height } = STRIKE[strike]
    let { nx, nz } = profile(angle,height)
    const { force, act, round } = this.pose
    const head = this.hammer
    this.metal.uniforms.impact.value.set(...this.target(strike,0,0),age<0 || act==='tune' ? 100 : age)
    head.visible = !this.calm && age<.58 && age>=-LEAD && act!=='tune'
    if (!head.visible) return
    const inbound = Math.max(0,-age/LEAD)
    const t = Math.max(0,age)
    const ease = 1-Math.exp(-t*15)
    // The first excursion is very small, then the wrist withdraws.
    const bounce = .032*Math.sin(Math.min(Math.PI,t*24))*Math.sqrt(force)
    const away = Math.max(0,(t-.095)/.475)**2.4 + inbound**1.75
    const low = this.lens.mix.round
    nx = lerp(nx,Math.sin(angle),round)
    nz = lerp(nz,Math.cos(angle),round)
    const turn = Math.atan2(nx,nz)+(strike===FACE ? -.227 : .238)*(ease+inbound)
    this.normal.set(nx,.08-.48*low,nz).normalize()
    head.position.set(...this.target(strike,face,side))
      .addScaledVector(this.normal,.002+bounce+.116*ease+.33*away)
    head.position.x += (strike===FACE ? .34 : .58)*away
    head.position.y -= .082*ease+1.23*away
    head.rotation.set(-.08+.53*low+.16*ease+.32*away,turn,.87-.128*ease-.23*away,'YXZ')
    head.updateMatrix()
    this.metal.uniforms.woodToBell.value.copy(head.matrix)
  }

  private at(point: Point) {
    const v=this.projected.set(...point).applyMatrix4(this.pivot.matrixWorld).project(this.camera)
    return new T.Vector2((1+v.x)*this.w*.5,(1-v.y)*this.h*.5)
  }

  private pin(name: Mark,p: T.Vector2,opacity=1,dx=0,dy=0) {
    this.screen.set(name,p)
    const el = this.pins[name]
    if (!el) return
    const outside=p.x<11 || p.x>this.w-11 || p.y<0 || p.y>this.h
    el.style.visibility=outside?'hidden':''
    el.style.opacity = String(opacity)
    if (name.startsWith('key')) el.style.setProperty('--strike',`${-dx}px ${-dy}px`)
    el.style.transform = `translate3d(${(p.x+dx).toFixed(2)}px,${(p.y+dy).toFixed(2)}px,0)`
  }

  private placePins(age: number,now: number) {
    const { x:a,y:b } = this.metal.uniforms.deflection.value
    const { act,round } = this.pose
    this.screen.clear()
    if (act==='play' && this.ensemble) PLAYABLE.forEach(({row},i)=>{
      const points = STRIKES.map(strike=>{
        const pos=this.ensemble!.point(row,strike,this.camera)
        return new T.Vector2(this.w*.5*(1+pos.x),this.h*.5*(1-pos.y))
      })
      // Keep gold at the physical strike sites. Enlarge the finger areas
      // outwards. At the widest phone view divide above/below instead.
      const span = points[1].x-points[0].x
      const x = span<25 ? 0 : Math.max(0,19-span/2)
      const y = span<25 ? Math.max(0,19-(points[1].y-points[0].y)/2) : 0
      STRIKES.forEach((strike,j)=>{
        const sign = j===0 ? -1 : 1
        const key=pitchKey(i,strike)
        const echo=key===this.lastKey ? (this.calm ? 1 : 1-soft((now-this.keyTime-112)/391)) : 0
        const opacity=this.answering ? .224+.776*echo : 1
        this.pin(`key${key}`,points[j],soft((this.lens.mix.play-.72)/.28)*opacity,sign*x,sign*y)
      })
    })
    if (act==='hear' || act==='see' || act==='round') {
      for (const strike of STRIKES) {
        const clear = this.calm || strike!==this.pose.struck ? 1 : soft((age-.076)/.127)
        this.pin(strike,this.at(this.target(strike,a,b)),clear)
      }
      if (act==='round') {
        this.pin('left',this.at(rim(-Math.PI/2,round)),this.lens.mix.round)
        this.pin('right',this.at(rim(Math.PI/2,round)),this.lens.mix.round)
      }
    }
    if (act==='tune') {
      this.pin('stone',this.at(this.grinding.centre.toArray()),soft((this.lens.mix.tune-.71)/.29))
    }
    if (act==='cast') this.pin('cast',this.at([0,.681,.353]),this.lens.mix.cast*(this.mould?.pin ?? 0))
  }

  walk(wait: number) {
    if (this.calm || !portrait(this.w,this.h)) return 0
    const lead=wait ? 2200 : 1390
    this.lens.follow(performance.now()+lead)
    this.wake()
    return lead
  }

  stopWalk() {
    this.lens.stop()
  }

  slide(dx: number) {
    this.lens.slide(dx/this.w)
    this.wake()
  }

  illuminate(row: number,strike: Strike,force: number,follow=false) {
    if (follow) this.lens.revealKey(SEATS[row-1].x)
    if (this.pose.act==='play') {
      this.keyTime=performance.now()
      this.lastKey=pitchKey(PLAYABLE.findIndex(key=>key.row===row),strike)
    }
    this.ensemble?.strike(row,performance.now(),strike,force,this.calm)
    this.wake()
  }

  pan(row: number) {
    if (!this.ensemble) return 0
    return T.MathUtils.clamp(this.ensemble.point(row,FACE,this.camera).x*.7,-.77,.77)
  }

  private restore = () => {
    this.ensemble?.reset()
    this.initialFrames = 14
    this.wake()
  }

  get compactKeys() {
    return this.w<625 && portrait(this.w,this.h)
  }

  get pushDistance() {
    return Math.min(this.w,this.h)*.195
  }

  get strokeDistance() {
    return Math.max(64,this.at(groove(0)).distanceTo(this.at(groove(1))))
  }

  /** The small patch of bronze around a mark is touchable, too. */
  pick(x: number, y: number) {
    const point = new T.Vector2(x,y)
    const {act} = this.pose
    const face = this.screen.get(FACE), side = this.screen.get(SIDE)
    if (face && side) {
      const a = point.distanceTo(face), b = point.distanceTo(side)
      if (Math.min(a,b)<=Math.max(26,face.distanceTo(side)*.54)) return a<=b ? FACE : SIDE
    }
    if (act==='round') {
      for (const id of ['left','right'] as const) {
        const pos = this.screen.get(id)
        if (pos && point.distanceTo(pos)<this.pushDistance*1.41) return id
      }
    }
    if (act==='tune') {
      const p = this.screen.get('stone')
      if (p && Math.abs(p.x-x)<this.strokeDistance*.65 && Math.abs(p.y-y)<this.strokeDistance*1.1) return 'stone'
    }
    if (act==='cast') return 'cast'
    if (act==='play') {
      let which: Mark | null = null, distance = Math.max(48,Math.min(this.w,this.h)*.189)
      for (const [key,pos] of this.screen) {
        const d=Math.hypot((point.x-pos.x)*1.51,point.y-pos.y)
        if (d<distance) { which=key; distance=d }
      }
      return which
    }
    return null
  }

  private draw(now: number) {
    const { struck,act,when,stone,cents,filed } = this.pose
    const age = struck ? (now-when)/1000 : 100
    const moving = this.lens.look(this.w,this.h,now)
    const {mix} = this.lens
    const u = this.metal.uniforms
    u.study.value = mix.see
    this.room.uniforms.study.value = mix.see+mix.round+mix.tune
    const since = struck ? age : (now-this.changed)*.001
    u.side.value = lerp(this.wasSide, struck===SIDE ? 1 : 0, this.calm ? 1 : soft(since/.4))
    u.roundness.value = this.wasRound*mix.round
    u.polish.value = mix.tune
    u.ground.value = (START_CENTS-cents)/START_CENTS
    this.swing(age)
    const amount = struck && act==='see' ? (this.calm ? -SWELL : displacement(struck,age)) : 0
    const fade = this.calm ? 0 : 1-soft(since/.16)
    const face = this.carry.x*fade+(struck===FACE ? amount*mix.see : 0)
    const side = this.carry.y*fade+(struck===SIDE ? amount*mix.see : 0)
    u.deflection.value.set(face,side)
    this.hit(struck ?? FACE,age,face,side)
    this.grinding.draw(stone,filed,now,soft((mix.tune-.58)/.42),this.calm,this.gl.getPixelRatio())
    u.abrasive.value.copy(this.grinding.centre)
    const casting = this.mould?.draw(now,this.pose.opened,mix.cast,u.eye.value,this.calm,act==='cast',
      this.lens.forge.z*this.w/this.h,this.changed)
    const room = this.room.uniforms
    room.foundry.value = u.foundry.value = soft((mix.cast-.24)/.72)
    // The glow belongs to the foundry. Let the clay close before it
    // shows through the seams and lose the heat as we leave the shop.
    u.hot.value = (this.mould?.heat.value ?? 0)*soft((mix.cast-.618)/.354)
    u.aligning.value = act==='cast' ? this.mould?.aligning ?? 0 : 0
    room.heat.value = u.hot.value*(this.mould?.exposure.value ?? 0)
    room.air.value = this.mould?.air.value ?? 0
    const weight = mix.rack+mix.play
    const enter = soft((weight-.16)/.334)
    const ringing = this.ensemble?.draw(this.gl,this.camera,now,weight,mix.play,this.calm,enter,this.lens.casting,this.lens.travelling)
    this.room.uniforms.veil.value = 1-enter
    this.room.mesh.visible = enter<1
    this.pivot.visible = enter<1
    this.placePins(age,now)
    this.gl.render(this.scene,this.camera)
    this.fine.show(this.gl)
    if (this.calm) return false
    // Use the pause after the core falls. This only prepares the next
    // view offscreen. Direct links and fast navigation can still request it.
    if (act==='cast' && this.pose.opened!==null && this.mould?.settled && !moving &&
      this.initialFrames<=1 && !this.rackLoad) {
      void this.prepare('rack')?.catch(()=>{ this.rackLoad=undefined })
    }
    const duration = struck && act==='see' ? 3*SLOWDOWN/HZ[struck] : 1.8
    return age<duration || ringing || casting || moving || now-filed<680
  }

  private paint = (now: number) => {
    this.request = 0
    if (document.hidden || !this.w || this.first || this.disposed) return
    if (this.last>0 && this.fine.tick((now-this.last)/1000)) this.fit()
    this.last = now
    const moving = this.draw(now)
    if (this.initialFrames>0) this.initialFrames--
    if (moving || this.initialFrames>0) this.wake()
    else this.last = 0
  }

  private wake = () => {
    if (!this.request && !this.disposed) this.request = requestAnimationFrame(this.paint)
  }

  snapshot() {
    if (!this.w || this.disposed) return null
    this.draw(performance.now())
    return this.canvas.toDataURL('image/jpeg',.92)
  }

  dispose() {
    this.disposed = true
    cancelAnimationFrame(this.request)
    document.removeEventListener('visibilitychange',this.wake)
    this.canvas.removeEventListener('webglcontextrestored',this.restore)
    this.resize.disconnect()
    this.ensemble?.dispose()
    this.mould?.dispose()
    this.grinding.dispose()
    this.metal.dispose()
    this.room.dispose()
    this.art.dispose()
    this.gl.dispose()
  }
}

