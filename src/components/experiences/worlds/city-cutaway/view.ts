import type { PerspectiveCamera } from 'three'
import { clamp, mix, smooth } from './model'
import type { StepId } from './story'

/** Centre, azimuth, elevation, the height and width to keep in view (metres).
 * Resolution happens after interpolation, so rotation of a phone even during
 * a trip from one plant to another keeps the subject in frame. */
export type View = [number, number, number, number, number, number, number]
/** City limits include both works at the ends of the street. A narrow
 * display looks along the avenue, with the reservoir in the foreground. */
export const maxSpan=296, maxExtent=300
export function panorama(aspect:number):View {
  const wide=smooth(.6,1.48,aspect)
  const x=aspect<.96?-12:mix(6,26,smooth(.96,1.57,aspect))
  return [x,mix(5,14,wide),mix(-16,-11,wide),mix(-1.238,-.355,wide),mix(.61,.28,wide),
    mix(278,144,wide),mix(143,280,smooth(.59,1.23,aspect))]
}
export const overview: View = [1, .55, 5.6, .24, .117, 48.5, 44]
const shots: Record<StepId, View> = {
  street: [0, 4.2, 4.7, .399, .207, 59.2, 44.5],
  slice: overview,
  inlet: [2.65, 3.22, 7.78, .415, .224, 20.9, 10.4],
  outfall: [59.67, -.65, 7.02, .389, .228, 16.85, 15.4],
  tap: [-7.63, 10.48, 8.02, .443, .193, 2.63, 1.65],
  source: [-94.8, 6.8, -11.8, .22, .609, 37.9, 47.6],
  sewer: [-68.8, -1.32, -1.42, .277, .541, 22.15, 22.6],
  lamp: [9.786, 11.55, 6.38, .504, .094, 20.18, 11.86],
  generator: [95.34, 6.22, 6.4, .228, .233, 17.52, 24.34],
  cooling: [-27.63, 2.865, 7.24, .102, .108, 26.14, 35.23],
  gas: [25.78, 2.91, 7.23, -.317, .142, 10.76, 13.28],
  fiber: [-15.33, 10.694, 6.82, .093, .079, 26.36, 32.62],
  metro: [-9.5, -10.65, 5.8, .497, .055, 10.2, 13.6],
  waste: [118.19, 4.25, 6.09, .24, .24, 14.93, 21.74],
  furnace: [103.18, 9.61, -12.2, -.199, .421, 38.12, 54.7],
  storm: [1.378, 9.65, 5.62, .655, .499, 8.016, 8.34],
  tide: [60.31, -1.713, 7.31, .378, .266, 14.54, 14.65],
  return: [-.8, 3.592, -1.5, -.735, .266, 15.561, 15.34],
}
const barrier: View = [-15.403, 10.914, 8.085, .992, .417, 7.871, 9.688]
const focus: Partial<Record<StepId,View>> = {
  inlet: [2.62,9.556,6.13,.731,.72,3.144,3.656],
  outfall: [56.286,-3.913,6.484,.492,.202,8.883,7.9],
  source: [-81.7,6.89,-10,.377,.57,13.7,14.8],
  sewer: [-70.8,-1.16,-.03,.148,.589,10.32,10.8],
  lamp: [12.831,10.94,8.18,-.412,.124,4.92,4.26],
  generator: [89.91,5.867,7.77,.39,.26,7.304,7.918],
  cooling: [-38.288,3.54,7.338,.357,.138,11.26,12.44],
  gas: [24.3,3.345,7.9,.161,.137,5.243,4.305],
  fiber: [-3.28,6.727,7.37,-.323,.183,5.9,6.71],
  metro: [-9.5,-11.052,6.72,-.129,.039,5.899,6.247],
  waste: [114.65,3.86,7.36,.381,.206,6.456,7.956],
  furnace: [90.36,9.37,-13.65,.073,.342,20.9,22.68],
  storm: [2.62,9.632,6.09,.783,.547,2.62,3.49],
  tide: [62.154,-3.891,8.339,.951,.296,8.96,7.93],
}
export type ViewState = { step:StepId; detail:boolean; acted:boolean }
export function viewFor({ step, detail, acted }: ViewState, cut: number, aspect=1.6): View {
  if (step==='return' && acted) return panorama(aspect)
  if (step==='metro' && acted) return detail?[-12.9,10.278,8.157,1.206,.321,3.817,5.007]:barrier
  if (step==='tide' && detail && !acted) return [62.158,-1.378,5.185,.824,.332,7.34,7.76]
  if (detail && focus[step]) return focus[step]
  if (step==='cooling' && acted) return [-37.96,2.781,7.38,.265,.153,10.066,14.324]
  if (step==='slice') return blend([2,1.5,4.52,.303,.392,24.6,21],overview,cut)
  return shots[step]
}
export function blend(a:View, b:View, f:number):View {
  return a.map((v,i)=>mix(v,b[i],f)) as View
}

/** The front tyre first reaches the crossing. The lens stays beside it for
 * the second splash and rises clear of the kerb before the section opens. */
export function opening(t:number, x:number, cut:number, still:boolean): View {
  if (still) return [-.02,1.12,4.8,.684,.109,5.63,6.931]
  const first: View = [Math.min(3.26,x),1.12-.251*smooth(.18,1.45,t),4.8,
    .636+.108*Math.sin(t*.896),.096+.023*Math.cos(t*2.44),5.52-.476*smooth(.05,1.8,t),6.397]
  const nearby: View = [2.887,1.701,2.17,.667,.32,17.3,15.86]
  const fly = blend(blend(first,nearby,smooth(2.01,4.46,t)),shots.street,smooth(3.45,7.46,t))
  fly[1] += 5.181*cut*(1-smooth(4.27,7.82,t))
  fly[3] -= .178*smooth(7.47,16.26,t)
  return fly
}

/** Detours show the actual pipe or cable under the street before following
 * it across town. The end points keep moving if someone grabs the slider. */
type Leg = { via?:View; seconds:number; aerial?:boolean }
export function journey(previous:StepId, next:StepId, a:View, b:View):Leg {
  if(previous==='return' && next==='return' && Math.abs(Math.log(b[5]/a[5]))>.6) return {aerial:true,seconds:3.96}
  if(previous==='tap' && next==='source') return {via:[-19.53,.25,6.66,.422,.104,18.2,15.44], seconds:3.52}
  if(previous==='lamp' && next==='generator')return {via:[38.91,5.38,6.67,-.34,.102,18.6,20.44], seconds:3.35}
  if(previous==='inlet' && next==='outfall')return {via:[29.12,-3.75,8.08,-.499,.084,13.87,13.31], seconds:2.97}
  if(previous==='storm' && next==='tide') return {via:[13.21,2.221,7.36,-.38,.241,25.34,23.11], seconds:2.83}
  const d = Math.hypot(b[0]-a[0],b[1]-a[1],b[2]-a[2])
  const mid=blend(a,b,.5)
  mid[4]=Math.max(mid[4],Math.min(.249,d*.009))
  mid[5]=Math.max(mid[5],Math.min(d*.494+3,58))
  mid[6]=Math.max(mid[6],Math.min(d*.389+2,52))
  return {via:mid, seconds:.843+Math.min(1.83,d*.019)+Math.min(.48,Math.abs(a[5]-b[5])*.021)}
}
export function travelling(from:View, to:View, leg:Leg, t:number): View {
  const f=smooth(0,leg.seconds,t)
  if(f>=1)return to
  if(leg.aerial){
    // Ease apparent size in log space, so the first few metres of the
    // pullback have the same visual speed as the last hundred.
    const v=blend(from,to,f)
    const arc=Math.sin(Math.PI*f)
    v[1]+=5.32*arc
    v[4]+=.108*arc
    v[5]=from[5]*Math.pow(to[5]/from[5],f)
    v[6]=from[6]*Math.pow(to[6]/from[6],f)
    return v
  }
  if(!leg.via)return to
  // Two quadratic arcs joined with the same derivative at the middle.
  const mid=leg.via
  const tangent=blend(from,to,.5)
  const control=mid.map((v,i)=>v+(v-tangent[i])*.48) as View
  return blend(blend(from,control,f),blend(control,to,f),f)
}
export function aim(camera:PerspectiveCamera, shot:View, w:number, h:number, replay?:StepId, tide=1) {
  const [x,y,z,yaw,pitch,span,extent]=shot
  const aspect=w/h
  const portrait=aspect<.96
  // On a phone the storm plot occupies the lower third in portrait and
  // the right edge in landscape. Leave the grate and outlet tappable.
  const side=portrait?0:replay && h<=700?-.026:mix(.055,.127,smooth(.96,1.59,aspect))
  let low=portrait?(replay?-.078:.058):replay==='tide' && h<=510?(h<=345?-.13:-.11):0
  if(portrait && replay && w<=520){
    // At these narrow aspect ratios the framing is set by the view's
    // horizontal extent. Projected offsets from centre scale with width.
    // Keep a fingertip clear of the plot, following the active outlet.
    const offset=replay==='tide'?mix(.217,-.043,tide):replay==='metro'?.122:.072
    const reserve=h<=735?338:380
    low=Math.min(low,.5-(reserve+offset*w)/h)
  }
  const dy=Math.max(span,extent/aspect)
  const r=dy/(2*Math.tan(Math.PI*camera.fov/360))
  camera.setViewOffset(w,h,-w*side,-h*low,w,h)
  camera.near=clamp(r*.006,.009,.42)
  camera.updateProjectionMatrix()
  camera.position.set(x+r*Math.sin(yaw)*Math.cos(pitch),y+r*Math.sin(pitch),z+r*Math.cos(yaw)*Math.cos(pitch))
  camera.lookAt(x,y,z)
  camera.updateMatrixWorld()
  return r
}
