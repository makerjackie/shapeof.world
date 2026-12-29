import * as T from 'three'
import { Fine } from '~/lib/fine-screen'
import type { Casting } from './load'
import { bronze, hall } from './materials'
import { FACE, HZ, SIDE, SLOWDOWN, STRIKES, STRIKE, SWELL, displacement, profile, strikeAt, type Strike } from './model'

export type Act = 'hear' | 'see'
export type Selection = { act: Act; struck: Strike | null; when: number }
type Targets = Record<Strike, HTMLDivElement>
const { sin, cos } = Math
const lerp = T.MathUtils.lerp
const soft = (x: number) => T.MathUtils.smoothstep(x,0,1)
const origin = new T.Vector3()

export class BellScene {
  private readonly gl: T.WebGLRenderer
  private readonly fine = new Fine(.49)
  private readonly scene = new T.Scene()
  private readonly camera = new T.PerspectiveCamera(28,1,.025,18)
  private readonly pivot = new T.Group()
  private readonly metal: ReturnType<typeof bronze>
  private readonly room: ReturnType<typeof hall>
  private readonly hammer: T.Mesh
  private readonly resize = new ResizeObserver(() => this.fit())
  private readonly centre = new T.Vector3()
  private readonly localEye = new T.Vector3()
  private readonly normal = new T.Vector3()
  private readonly screen = { face: new T.Vector2(), side: new T.Vector2() }
  private readonly carry = new T.Vector2()
  private w = 0
  private h = 0
  private pose: Selection = { act: 'hear', struck: null, when: 0 }
  private calm = false
  private movedAt = -1e5
  private from = 0
  private study = 0
  private wasSide = 0
  private last = 0
  private request = 0
  private disposed = false

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly art: Casting,
    private readonly pins: Targets,
  ) {
    this.gl = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' })
    this.room = hall(art)
    this.metal = bronze(art)
    this.scene.add(this.room.mesh, this.pivot)
    this.pivot.rotation.x = -Math.atan2(.28,.96)
    for (const part of art.body) this.pivot.add(new T.Mesh(part,this.metal.material))
    this.hammer = new T.Mesh(art.wood,this.metal.material)
    this.pivot.add(this.hammer)
    this.resize.observe(canvas)
    this.fit()
    document.addEventListener('visibilitychange',this.wake)
    canvas.addEventListener('webglcontextrestored',this.wake)
  }

  select(selection: Selection, reduced: boolean) {
    if (selection.act !== this.pose.act) {
      this.from = this.study
      this.movedAt = performance.now()
    }
    if (selection.when !== this.pose.when) {
      this.carry.copy(this.metal.uniforms.deflection.value)
      this.wasSide = this.metal.uniforms.side.value
    }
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
    this.gl.setPixelRatio(this.fine.ratio(w,h,ratio))
    this.gl.setSize(w,h,false)
    this.wake()
  }

  /** Continuous orbit down to the mouth. Framing is independent of field
   * of view, so the two strike targets always use the same perspective. */
  private frame(t: number) {
    const { w, h, camera, pivot } = this
    const aspect = w/h
    const portrait = aspect < .91 || (w<=720 && h>510)
    const short = !portrait && h<=510
    const az = lerp(.39,.156,t), el = lerp(-.134,-.935,t)
    const close = 1-soft((aspect-.92)/.48)
    const cx = portrait ? .505 : short ? lerp(.665,.684,t) : .666+.044*close
    const cy = portrait ? lerp(.588,.622,t) : short ? lerp(.477,.505,t) : lerp(.478,.513,t)
    const compact = soft((780-h)/160)
    const span = portrait
      ? Math.max(lerp(1.94+.25*compact,1.58+.12*compact,t),lerp(.909,1.045,t)/aspect)
      : Math.max(lerp(short?1.74:1.525,short?1.24:1.12,t),lerp(1.60,1.82,t)/aspect)
    const range = span/(2*Math.tan(camera.fov*Math.PI/360))
    this.centre.set(0,lerp(.53,.322,t),0)
    this.localEye.set(sin(az)*cos(el),sin(el),cos(az)*cos(el)).multiplyScalar(range).add(this.centre)
    pivot.updateMatrixWorld()
    camera.position.copy(this.localEye).applyMatrix4(pivot.matrixWorld)
    camera.lookAt(this.centre.applyMatrix4(pivot.matrixWorld))
    camera.setViewOffset(w,h,w*(.5-cx),h*(.5-cy),w,h)
    camera.updateMatrixWorld()
    this.metal.uniforms.eye.value.copy(this.localEye)
  }

  private hit(strike: Strike, age: number, face: number, side: number) {
    const { angle, height } = STRIKE[strike]
    const { nx, nz } = profile(angle,height)
    const head = this.hammer
    const hit = strikeAt(strike,face,side)
    this.metal.uniforms.impact.value.set(...strikeAt(strike),age)
    head.visible = !this.calm && age < .565
    if (!head.visible) return
    // Short rebound along the local strike normal, then drop the wrist.
    // The head must clear the rim before it starts to turn.
    const recoil = 1-Math.exp(-age*21)
    const down = Math.max(0,(age-.068)/.497)**2.23
    const turn = Math.atan2(nx,nz) + (strike===FACE ? -.235 : .239)*recoil
    this.normal.set(nx,.1,nz).normalize()
    head.position.set(...hit).addScaledVector(this.normal,.003+.125*recoil+.28*down)
    head.position.x += (strike===FACE ? .28 : .49)*down
    head.position.y -= .079*recoil+1.07*down
    head.rotation.set(-.1+.16*recoil+.32*down,turn,.87-.128*recoil-.23*down,'YXZ')
    head.updateMatrix()
    this.metal.uniforms.woodToBell.value.copy(head.matrix)
  }

  private placePins(age: number) {
    const { x: a, y: b } = this.metal.uniforms.deflection.value
    for (const strike of STRIKES) {
      origin.set(...strikeAt(strike,a,b)).applyMatrix4(this.pivot.matrixWorld).project(this.camera)
      const p = this.screen[strike].set((1+origin.x)*this.w*.5,(1-origin.y)*this.h*.5)
      const clear = this.calm || strike!==this.pose.struck ? 1 : soft((age-.076)/.127)
      this.pins[strike].style.opacity = String(clear)
      this.pins[strike].style.transform = `translate3d(${p.x.toFixed(2)}px,${p.y.toFixed(2)}px,0)`
    }
  }

  /** The whole small patch of bronze around a mark is touchable. */
  pick(x: number, y: number) {
    const point = new T.Vector2(x,y)
    const { face, side } = this.screen
    const a = point.distanceTo(face), b = point.distanceTo(side)
    if (Math.min(a,b) > Math.max(29,face.distanceTo(side)*.56)) return null
    return a<=b ? FACE : SIDE
  }

  private draw(now: number) {
    const { struck, act, when } = this.pose
    const age = struck ? Math.max(0,(now-when)/1000) : 100
    const to = act === 'see' ? 1 : 0
    const turn = this.calm ? 1 : soft((now-this.movedAt)/1180)
    const t = this.study = lerp(this.from,to,turn)
    const u = this.metal.uniforms
    u.study.value = this.room.uniforms.study.value = t
    u.side.value = lerp(this.wasSide, struck === SIDE ? 1 : 0, this.calm ? 1 : soft(age/.4))
    this.frame(t)

    const amount = struck && act === 'see' ? (this.calm ? -SWELL : displacement(struck,age)) : 0
    const fade = this.calm ? 0 : 1-soft(age/.16)
    const face = this.carry.x*fade+(struck===FACE ? amount*t : 0)
    const side = this.carry.y*fade+(struck===SIDE ? amount*t : 0)
    u.deflection.value.set(face,side)
    this.hit(struck ?? FACE,this.calm ? 100 : age,face,side)
    this.placePins(age)
    this.gl.render(this.scene,this.camera)
    this.fine.show(this.gl)
    if (this.calm) return false
    const duration = struck && act==='see' ? 3*SLOWDOWN/HZ[struck] : 1.35
    return age<duration || turn<1
  }

  private paint = (now: number) => {
    this.request = 0
    if (document.hidden || !this.w || this.disposed) return
    if (this.last>0 && this.fine.tick((now-this.last)/1000)) this.fit()
    this.last = now
    if (this.draw(now)) this.wake()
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
    this.canvas.removeEventListener('webglcontextrestored',this.wake)
    this.resize.disconnect()
    this.metal.dispose()
    this.room.dispose()
    this.art.dispose()
    this.gl.dispose()
  }
}

