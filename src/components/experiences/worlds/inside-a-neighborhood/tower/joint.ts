import type { Frame, P } from '../plan'

// This floor's wall axis is six metres east of the flat origin. All bars,
// labels and both lenses use this transform, including the off-centre tie.
export const bayJoint=(y:number,x=0,h=0,z=0):P=>[6+x,y+h,-1.25+z]
export const spacing=.18
export const wallOffset=.043
export const crossHeight=.016+2*spacing
export const closeTie=(y:number):P=>bayJoint(y,-.067,crossHeight,wallOffset)

export function contextWeight(v:Pick<Frame,'focus'|'span'>){
  if(v.focus!=='rebar')return 1
  const t=Math.min(1,Math.max(0,((v.span??0)-3.85)/12))
  return t*t*(3-2*t)
}

// Ease in log distance, then use the corresponding *linear* fraction for the
// target. That keeps the same crossing in view instead of panning past it.
export function jointMove(elapsed:number,dt:number,duration:number){
  const ease=(s:number)=>{
    const t=Math.max(0,Math.min(1,s/duration))
    return t*t*(3-2*t)
  }
  const a=ease(elapsed-dt),b=ease(elapsed)
  return a>=1?1:(b-a)/(1-a)
}
