import type { Journey } from '../journey'
import type { Frame, P } from '../plan'
import type { Lens } from '../views'
import { bound } from '../model'

// flat/walls.ts, second west opening. +x looks in, +z is the near saw cut.
export const centre = -5.98, back = -.32, front = .18, sill = .96, stile = -.14
export function spread(progress:number) {
  const p=bound(progress)
  return {facade:-.42*p, insulation:-.21*p, outer:-.26*p, spacer:-.13*p}
}

export function envelopePoints(v:Pick<Frame,'y'|'progress'>) {
  const d=spread(v.progress)
  const p=(x:number,h:number,z=front):P=>[centre+x,v.y+h,z]
  return {
    outside:p(-.12+d.facade,.5), inside:p(.18,.5),
    wall:p(.109,.715), insulation:p(-.06+d.insulation,.715), facade:p(-.11+d.facade,.715),
    frame:p(.032,sill+.021), sill:p(.214,sill,.046),
    glass:p(.0085,1.25), outerGlass:p(-.0085+d.outer,1.25), cavity:p(d.spacer,1.25),
    seal:p(.015,sill+.057),
  }
}

export function envelopeLens(j:Journey,v:Frame):Lens|undefined {
  if(v.focus!=='envelope' && !(v.focus==='measure'&&j.measure==='wall'))return
  const t=bound(v.progress)
  return {
    at:[centre+.032-.205*t,v.y+1.105,-.07],
    from:[.72-.18*t,.34,1],width:.90+.36*t,height:1.52+t*.08,fov:26,
  }
}
