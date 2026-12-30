import type { PerspectiveCamera } from 'three'
import { clamp, mix, smooth } from './model'
import type { StepId } from './story'

/** Centre, azimuth, elevation, the height and width to keep in view (metres).
 * Resolution happens after interpolation, so rotation of a phone even during
 * a move keeps the subject in frame. */
export type View = [number, number, number, number, number, number, number]
export const maxSpan=296, maxExtent=300

const wide: Record<StepId, View> = {
  street: [3.4, 1.5, -8, -.44, .30, 88, 211],
  slice: [2, -5.6, 4, -.14, .13, 45, 92],
  lamp: [4, 10.6, 2, -.30, .20, 22, 52],
  tap: [-6, 6.5, 9, -.34, .13, 14.1, 15],
  pile: [-37, 1.6, 4, .30, .13, 58, 62],
  metro: [5, -7.8, 5, -.30, .11, 30, 58],
  storm: [4.6, 6.68, 7.6, -.40, .35, 14.2, 15],
  tide: [60, 5.75, 7, .34, .15, 18.5, 25],
  outfall: [32, 3.4, 2, .30, .20, 38, 92],
  return: [8, 4, -8, .40, .32, 86, 218],
}
/** An upright phone shows a slice of the same picture, not a smaller one. */
const tall: Record<StepId, View> = {
  street: [-31, 2.2, 0, -.42, .20, 139, 58],
  slice: [4.2, -6.4, 6, -.10, .10, 58, 34],
  lamp: [6.4, 9.8, 4, -.26, .16, 24, 19],
  tap: [-6.6, 7.6, 9, -.30, .11, 21.4, 9.7],
  // Keep the end of every pile above the depth readout.
  pile: [-48, -4.6, 6, .22, .10, 79, 27],
  metro: [10.5, -3.6, 6, -.24, .09, 32, 25],
  storm: [3.2, 6.55, 8, -.34, .39, 21, 9],
  tide: [59.1, 6.1, 8, .28, .13, 29.5, 13.5],
  outfall: [55, 4.6, 4, .30, .17, 36, 27],
  return: [55, 14, 0, .44, .22, 128, 60],
}
const closer: Partial<Record<StepId, View>> = {
  lamp: [12.8, 10.4, 8.6, -.36, .12, 6.4, 7],
  tap: [-7.5, 10.4, 8.4, -.42, .16, 2.9, 2.6],
  pile: [-50, -18, 8, .24, .08, 14, 20],
  metro: [-10, -11, 6.6, -.22, .05, 7, 12],
  storm: [2.62, 9.5, 6.4, -.56, .52, 3.4, 4.2],
  tide: [61.6, 4.2, 8.4, .62, .16, 7, 9],
  outfall: [57, 6.4, 8, .34, .12, 13, 14],
}
/** The entrance, for links that were shared from the station's own view. */
const gateView: View = [-14.4, 10.8, 8.2, .66, .30, 7.6, 10.4]

export type ViewState = { step:StepId; detail:boolean; acted:boolean }
export function viewFor({ step, detail }: ViewState, aspect=1.6): View {
  if (detail && closer[step]) return closer[step]
  // Short screens need room below the pile tips for the chapter bar.
  if (aspect>1.65 && step==='pile') return blend(wide.pile,[-37,-3,4,.30,.13,62,62],smooth(1.65,1.88,aspect))
  const f=smooth(.8,1.12,aspect)
  return f<=0?tall[step]:f>=1?wide[step]:blend(tall[step],wide[step],f)
}
export const entrance=()=>gateView
export function blend(a:View, b:View, f:number):View {
  return a.map((v,i)=>mix(v,b[i],f)) as View
}

/** The cake turns a little under the first title, then rests. */
export function opening(t:number, aspect:number, still:boolean): View {
  const at=[...viewFor({step:'street',detail:false,acted:false},aspect)] as View
  if (still) return at
  const f=smooth(0,11,t)
  at[3]+=mix(-.17,.05,f)+.02*Math.sin(Math.min(t,11)*.19)
  at[4]+=mix(.06,0,f)
  at[5]*=mix(1.07,1,f); at[6]*=mix(1.07,1,f)
  return at
}
/** Walking down: the lens sinks a little with the reader. */
export function descent(depth:number, aspect:number): View {
  const at=[...viewFor({step:'slice',detail:false,acted:false},aspect)] as View
  // An upright frame cannot contain both the eastern rain pipe and the
  // western piles. Follow the cut face west only once we pass the pipe.
  const upright=1-smooth(.8,1.12,aspect)
  at[0]-=44.2*smooth(.53,.93,depth)*upright
  // Keep the exposed bedrock above the transport on phones.
  const clearance=2.8*upright+7.6*smooth(1.61,1.78,aspect)
  at[1]+=mix(2.6,-2.4,depth)-clearance*smooth(.74,1,depth)
  at[4]+=mix(.10,-.03,depth)
  return at
}

type Leg = { via?:View; seconds:number }
export function journey(a:View, b:View):Leg {
  const d=Math.hypot(b[0]-a[0],b[1]-a[1],b[2]-a[2])
  const mid=blend(a,b,.5)
  mid[5]=Math.max(mid[5],Math.min(d*.42+3,64))
  mid[6]=Math.max(mid[6],Math.min(d*.6+2,96))
  return {via:mid, seconds:Math.min(1.6,.95+d*.01+Math.abs(a[5]-b[5])*.006)}
}
export function travelling(from:View, to:View, leg:Leg, t:number): View {
  const f=smooth(0,leg.seconds,t)
  if(f>=1)return to
  if(!leg.via)return to
  // Two quadratic arcs joined with the same derivative at the middle.
  const mid=leg.via
  const tangent=blend(from,to,.5)
  const control=mid.map((v,i)=>v+(v-tangent[i])*.48) as View
  return blend(blend(from,control,f),blend(control,to,f),f)
}
export function aim(camera:PerspectiveCamera, shot:View, w:number, h:number, first=false) {
  const [x,y,z,yaw,pitch,span,extent]=shot
  const aspect=w/h
  const portrait=aspect<.96
  // Words stand on the left of a wide screen and above and below an upright one.
  const side=portrait?0:(first?1.62:1)*mix(.05,.10,smooth(.96,1.59,aspect))
  const low=portrait?(first?-.10:-.03):h<=510?.02:.035
  const dy=Math.max(span,extent/aspect)
  const r=dy/(2*Math.tan(Math.PI*camera.fov/360))
  camera.setViewOffset(w,h,-w*side,h*low,w,h)
  // Project an envelope around the block onto the viewing axis. The sky
  // writes at infinity. Leave room for the soft shadow on the table, but
  // keep the near plane in front of the nearest roof in a wide shot.
  const dx=Math.sin(yaw)*Math.cos(pitch), dyAxis=Math.sin(pitch), dz=Math.cos(yaw)*Math.cos(pitch)
  const center=r+(x-10)*dx+(y-13)*dyAxis+(z+14)*dz
  const radius=72*Math.abs(dx)+40*Math.abs(dyAxis)+28*Math.abs(dz)
  camera.near=Math.max(clamp(r*.038,.024,1.2),center-radius)
  camera.far=Math.max(camera.near+1,center+radius+52)
  camera.updateProjectionMatrix()
  camera.position.set(x+r*dx,y+r*dyAxis,z+r*dz)
  camera.lookAt(x,y,z)
  camera.updateMatrixWorld()
  return r
}
