import * as T from 'three'
import { AZIMUTH, ELEVATION, FOCUS } from './foundry'
import { ANCHOR, MOULD_BELL } from './layout'
import { ACTS, type Act } from './performance'
import { END, RETREAT, viewpoint } from './tour'

export const TILT = -Math.atan2(.28,.96)
export const axis = new T.Vector3(1,0,0)
export const soft = (x: number) => T.MathUtils.smoothstep(x,0,1)
export const weights = (act: Act) => Object.fromEntries(ACTS.map(a=>[a,Number(a===act)])) as Record<Act, number>
export const portrait = (w: number,h: number) => w/h<.91 || (w<=720 && h>510)

type Frame = {
  focus: T.Vector3
  view: T.Vector3
  span: number
  cx: number
  cy: number
}

function close(az: number, el: number, y: number,z: number, span: number,cx: number,cy: number): Frame {
  return {
    focus:new T.Vector3(0,y,z).applyAxisAngle(axis,TILT),
    view:new T.Vector3(Math.sin(az)*Math.cos(el), Math.sin(el),Math.cos(az)*Math.cos(el)).applyAxisAngle(axis,TILT),
    span,cx,cy,
  }
}

export function inHall(x: number,y: number,z: number) {
  return new T.Vector3(x-ANCHOR.x,y-ANCHOR.y,z-ANCHOR.z).divideScalar(ANCHOR.h)
}

// The excavated mould count is for M3-1. Carry that same bell into
// its own place on the rack when pulling back from the foundry.
export const castOffset = inHall(MOULD_BELL.x,MOULD_BELL.y,MOULD_BELL.z)
export const castSize = MOULD_BELL.h/ANCHOR.h

function frame(act: Act, w: number,h: number): Frame {
  const a=w/h, vertical=portrait(w,h), short=!vertical && h<=510
  const compact=soft((780-h)/160)
  const x=vertical ? .505 : short ? .673 : .666+.044*(1-soft((a-.92)/.48))
  switch(act) {
    case 'hear':
      return close(.39,-.134,.53,0,vertical ? Math.max(1.94+.25*compact,.909/a) : Math.max(short?1.74:1.525,1.60/a),
        short?.665:x,vertical?.588:short?.477:.478)
    case 'see':
      return close(.156,-.935,.322,0,vertical ? Math.max(1.58+.12*compact,1.045/a) : Math.max(short?1.24:1.12,1.82/a),
        short?.684:x,vertical?.622:short?.505:.513)
    case 'round': {
      // In low landscape the gold dot at the far rim moves up as the
      // mouth becomes circular. Allow 64px for the header and 23px for
      // the radius of the target. Keep the near rim above the step bar.
      const span=vertical ? Math.max(1.51+.08*compact,1.036/a)
        : short ? Math.max(1.148,416/h,1.68/a) : Math.max(1.02,1.68/a)
      const cy=vertical ? .587 : short ? Math.max(.466,88/h+.316/span) : .465
      return close(.042,-1.214,.207,0,span,x,cy)
    }
    case 'tune':
      return close(-.252,-.98,.33,-.218,vertical?Math.max(.519,.274/a):Math.max(short?.41:.358,.54/a),
        x,vertical?.575:short?.475:.485)
    case 'cast': {
      const f=close(AZIMUTH,ELEVATION,FOCUS,0,vertical?Math.max(3.26+.39*compact,1.676/a):Math.max(short?2.77:2.375,2.968/a),
        Math.min(x,.67),vertical?.577:short?.48:.476)
      f.focus.multiplyScalar(castSize).add(castOffset)
      f.span*=castSize
      return f
    }
    case 'rack': {
      // In the return to the wide view, follow the long beam into the
      // distance. A tablet has enough width to see more of its face.
      const tall=1-soft((a-.5)/.32)
      const az=vertical ? 1.112+.186*tall : .401, el=vertical ? .316+.224*tall : .123
      return {
        focus:vertical ? inHall(-.26,1.31,1.) : inHall(-.18,1.324,.759),
        view:new T.Vector3(Math.sin(az)*Math.cos(el),Math.sin(el),Math.cos(az)*Math.cos(el)),
        span:(vertical ? Math.max(9.5,(7.552-1.467*tall+.31*compact)/a) : Math.max(short?5.21:4.64,10.94/a))/ANCHOR.h,
        cx:vertical?.523:.504,cy:vertical ? .519+.032*soft((tall-.63)/.37) : .551,
      }
    }
    case 'play':
      return {
        focus:inHall(2.17,1.73,.017),
        view:new T.Vector3(vertical?.16:.244,-.175,1).normalize(),
        span:(vertical ? Math.max(2.28,2.088/a) : Math.max(.995,2.307/a))/ANCHOR.h,
        cx:vertical?.49:.504,cy:vertical?.553:.543,
      }
  }
}

/** Interpolate framing, not rendered images. The same moving camera is also
 * used for picking, the mallet and projected controls. */
export class Lens {
  readonly camera = new T.PerspectiveCamera(28,1,.011,150)
  readonly mix = weights('hear')
  readonly forge = new T.Vector3(.5,.5,2.375)
  private readonly from = weights('hear')
  private changed = -1e5
  private duration = 0
  private act: Act = 'hear'
  private aim = new T.Vector3()
  private ensemble = false
  private revealTime = -1e5
  private reveal = 1
  private previous = 1
  private pan = 2.14
  travelling = 0
  private walk?: {start:number,stop:number}

  follow(start: number) { this.walk={start,stop:Infinity} }

  stop(instant=false) {
    if (instant) this.walk=undefined
    else if (this.walk) this.walk.stop=Math.min(this.walk.stop,performance.now())
  }

  private track(f:Frame,w:number,h:number,now:number) {
    if (!this.walk || !portrait(w,h)) return false
    const {start,stop}=this.walk
    const t=Math.min(now,stop)-start
    const back=Math.max(soft((now-stop)/983),soft((t-END+RETREAT)/RETREAT))
    if (back===1) {
      this.walk=undefined
      return false
    }
    const zoom=soft((t+1390)/1390)*(1-back)
    this.travelling=zoom
    const {az,el,x,y,z,width}=viewpoint(t)
    f.focus.lerp(inHall(x,y,z),zoom)
    f.view.lerp(new T.Vector3().setFromSphericalCoords(1,Math.PI/2-el,az),zoom)
    const span=width*Math.max(h/w,1.63)/ANCHOR.h
    f.span*=Math.pow(span/f.span,zoom)
    f.cx=T.MathUtils.lerp(f.cx,.5,zoom)
    f.cy=T.MathUtils.lerp(f.cy,.572,zoom)
    return true
  }

  // On phones the player can reach three large bells at a time. Move
  // along the rail by hand. Show all five together during a performance.
  listen(ensemble: boolean,instant: boolean) {
    if (this.ensemble===ensemble) return
    this.previous = this.reveal
    this.ensemble = ensemble
    this.revealTime = instant ? -1e5 : performance.now()
  }

  get casting() {
    const {mix} = this
    const single = mix.hear+mix.see+mix.round+mix.tune+mix.cast
    return single>0 ? mix.cast/single : 0
  }

  slide(dx: number) {
    this.pan = T.MathUtils.clamp(this.pan-dx*1.317,1.745,2.584)
  }

  revealKey(x: number) {
    if (Math.abs(this.pan-x)>.474) this.pan=T.MathUtils.clamp(x,1.745,2.584)
  }

  select(act: Act, instant: boolean) {
    if (act!==this.act) {
      if (act==='play') this.pan=2.14
      Object.assign(this.from,this.mix)
      this.duration = [act,this.act].some(a=>a==='rack' || a==='play') ? 1580 : 1180
      this.act = act
      this.changed = performance.now()
    }
    if (instant) this.changed = -1e5
  }

  look(w: number,h: number,now: number) {
    const {camera,mix,aim} = this
    const narrow = w<625 && portrait(w,h) && this.act==='play'
    const zoom = narrow ? soft((now-this.revealTime)/850) : 1
    this.reveal = T.MathUtils.lerp(this.previous,Number(!this.ensemble),zoom)
    const t = this.duration ? soft((now-this.changed)/this.duration) : 1
    this.travelling=0
    aim.set(0,0,0)
    camera.position.set(0,0,0)
    let scale=0, cx=0,cy=0, tracking=false
    for (const a of ACTS) {
      const weight = mix[a] = T.MathUtils.lerp(this.from[a],Number(a===this.act),t)
      if (!weight) continue
      const f = frame(a,w,h)
      if (a==='rack') tracking=this.track(f,w,h,now)
      if (a==='cast') this.forge.set(f.cx,1-f.cy,f.span/castSize)
      if (a==='play' && w<625 && portrait(w,h)) {
        f.focus.x += (this.pan-2.17)*this.reveal/ANCHOR.h
        f.span *= 1-.369*this.reveal
      }
      aim.addScaledVector(f.focus,weight)
      camera.position.addScaledVector(f.view,weight)
      scale += Math.log(f.span)*weight
      cx += f.cx*weight
      cy += f.cy*weight
    }
    camera.position.setLength(Math.exp(scale)/(2*Math.tan(camera.fov*Math.PI/360))).add(aim)
    camera.lookAt(aim)
    camera.setViewOffset(w,h,w*(.5-cx),h*(.5-cy),w,h)
    camera.updateMatrixWorld()
    return t<1 || zoom<1 || tracking
  }
}

