import { gold, light, newModel, peak, plate, polarity, solid } from './parts'
import { add, axes, curve, mul, type Assembly, type Pick, type V } from './space'

/** Local u runs along the calculation and v across a vector. Transform
 * centres once into the initial camera basis. The orbs are physical spheres
 * and every picking target, arc and glow moves with its 3D position. */
export function panel(tall:boolean, sx=1, sy=1) {
  const m=newModel(.118,.143,-.006)
  const {right,up,near}=axes(m.pose)
  function point([u,v,z]:V) {
    return add(add(mul(right,tall ? -v*sy : u*sx),
      mul(up,tall ? -u*sx : v*sy)),mul(near,z))
  }
  return {m,point,tall,sx,sy}
}
export type Panel=ReturnType<typeof panel>
export const fraction=(i:number,n:number)=>n===1 ? 0 : 2*i/(n-1)-1
export const relative=(value:number,max:number)=>Math.sqrt(Math.abs(value)/max)

export function badge(view:Panel, at:V, text:string, w:number, h:number, color:number, pick?:Pick, hot=false) {
  return plate(view.m,view.point(at),[w,h,.14],{title:text,large:true,mono:true},color,pick,hot)
}

/** Preserve a visible zero and keep it still. A ring always means selection,
 * independent of the magnitude sign or the currently travelling pulse. */
export function bead(view:Panel, q:V, value:number, maximum:number, cap:number, phase:number,
  pick?:Pick, ring?:number, color=polarity(value)) {
  const energy=relative(value,maximum)
  const d=cap*(.49+.51*energy)
  const hot=ring===gold
  const at=view.point(q)
  solid(view.m,at,[d,d,d],color,{
    surface:'orb',energy,pick,ring,hot,phase:value!==0 ? phase : undefined,
  })
  if (ring) light(view.m,at,d*2.68,ring,.36)
  else if (energy>.6 && d>.39) light(view.m,at,d*2.26,color,.16*energy)
}

/** An untimed lead is static. Its length, depth and drawing order do not
 * encode runtime, learned coefficients or measured attention. */
export function lead(view:Panel, path:V[], color:number, width:number, opacity:number,
  interval?:[number,number], pick?:Pick) {
  view.m.paths.push({points:path.map(view.point),color,width,opacity,pick,interval,moving:!!interval})
}

export function arc(a:V,b:V,depth=.18,n=13) {
  const span=(b[0]-a[0])*.37
  return curve(a,add(a,[span,0,depth]),add(b,[-span,0,depth]),b,n)
}

export function bank(view:Panel, values:readonly number[], place:(i:number,t:number)=>V,
  cap:number, phase:number, pick?:Pick) {
  const max=peak(values)
  return values.map((x,i)=>{
    const q=place(i,fraction(i,values.length))
    bead(view,q,x,max,cap,phase,pick)
    return q
  })
}

export function finish(view:Panel, focus:V, rate:number): Assembly {
  view.m.lookAt=view.point(focus)
  view.m.rate=rate
  return view.m
}
