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
  slice: [-11.6, -2, 3.35, -.402, .114, 44, 84],
  lamp: [-23.16, .22, 2.46, .91, .112, 49.6, 83],
  tap: [-7, 7.4, 8, -.36, .197, 16.25, 22],
  pile: [-37, 1.6, 4, .30, .13, 58, 62],
  metro: [-1.3, -5.85, 4, -.39, .139, 34.6, 58.4],
  storm: [3.27, 7.45, 7.6, -.51, .535, 14.6, 21.3],
  tide: [60, 5.75, 7, .34, .15, 18.5, 25],
  outfall: [30.3, 4.2, 2, .35, .23, 45, 90],
  return: [8, 4, -8, .40, .32, 86, 218],
}
/** An upright phone shows a slice of the same picture, not a smaller one. */
const tall: Record<StepId, View> = {
  street: [-31, 2.2, 0, -.42, .20, 139, 58],
  slice: [4.2, -6.4, 6, -.10, .10, 58, 34],
  lamp: [4.3, 2.82, 5, -.402, .153, 64.5, 29],
  tap: [-6.6, 7.6, 9, -.30, .11, 21.4, 9.7],
  // Keep the end of every pile above the depth readout.
  pile: [-48, -4.6, 6, .22, .10, 79, 27],
  metro: [10.5, -4.18, 6, -.298, .13, 36, 25],
  storm: [2.25, 8.26, 7.8, -.425, .652, 22.25, 10],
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
  if (step==='street') return aspect<.96 ? tall.street : wide.street
  // Keep the train clear of the controls on a short screen.
  if (aspect>1.65 && step==='lamp') return blend(wide.lamp,[-23.16,-.51,2.46,.91,.112,52,91],smooth(1.65,1.78,aspect))
  // Short screens need room below the pile tips for the chapter bar.
  if (aspect>1.65 && step==='pile') return blend(wide.pile,[-37,-3,4,.30,.13,62,62],smooth(1.65,1.88,aspect))
  const f=smooth(.8,1.12,aspect)
  if(f>=1)return wide[step]
  // A short portrait has two controls below the drain. Keep the bend
  // into the horizontal pipe in view above the playback strip.
  const portrait=step==='storm'
    ?blend(tall.storm,[2.25,7.56,8.06,-.425,.62,25,10],smooth(.46,.56,aspect)):tall[step]
  return f<=0?portrait:blend(portrait,wide[step],f)
}
export const entrance=()=>gateView
export function blend(a:View, b:View, f:number):View {
  return a.map((v,i)=>mix(v,b[i],f)) as View
}

/** The cake turns a little under the first title, then rests. */
export function opening(t:number, aspect:number, still:boolean): View {
  const at=[...viewFor({step:'street',detail:false,acted:false},aspect)] as View
  // Hold the exact printed exposure for the half-second poster dissolve.
  const age=still?0:Math.max(0,t-.65), f=smooth(0,10.35,age)
  at[3]+=mix(-.17,.05,f)+.02*Math.sin(Math.min(age,10.35)*.19)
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
  at[1]+=mix(2.6,-2.4,depth)-(clearance+3.8*(1-upright))*smooth(.74,1,depth)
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
export function aim(camera:PerspectiveCamera, shot:View, w:number, h:number, first:number|boolean=false) {
  const [x,y,z,yaw,pitch,span,extent]=shot
  const aspect=w/h
  const portrait=aspect<.96
  // The prints are framed at 8:5 and 3:4. Crop the same negative
  // instead of moving the lens when the browser is a little wider.
  const cover=Number(first)
  const side=portrait?0:mix(mix(.05,.10,smooth(.96,1.59,aspect)),.162,cover)
  const low=portrait?mix(-.03,-.10,cover):mix(h<=510?.02:.035,.035,cover)
  const dy=mix(Math.max(span,extent/aspect),Math.max(span,extent/(portrait?.75:1.6)),cover)
  camera.zoom=mix(1,portrait?Math.max(1,aspect/.75):Math.min(aspect,1.6)/1.6,cover)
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
