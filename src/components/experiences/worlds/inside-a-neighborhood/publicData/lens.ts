import type { Journey } from '../journey'
import type { Frame, P } from '../plan'
import type { Lens } from '../views'
import { smooth } from '../model'

/** Standalone inspection has a scrubber. A passing route already shows the working parts. */
export function reveal(j:Journey,v:Frame) {
  if(j.track==='gate'||j.track==='broadcast'||j.track==='call')return 1
  return smooth(v.progress,.02,.93)
}

export function publicDataLens(j:Journey,v:Frame):Lens|undefined {
  if(v.focus!=='camera'&&v.focus!=='pa'&&v.focus!=='security')return
  const [x,y,z]=j.layout.p[v.focus],u=reveal(j,v)
  const shot=(d:P,from:P,width:number,height:number,fov=29):Lens=>({
    at:[x+d[0],y+d[1],z+d[2]],from,width,height,fov,
  })
  switch(v.focus) {
    case 'camera':return shot([-.047*u,-.047-.01*u,.107*u],[.38+.41*u,.077,1.36],.82+.22*u,.645+.002*u)
    case 'pa':return shot([.087+.20*u,-.015,0],[1.08-.39*u,.29+.068*u,1.14],1.095+.14*u,.91,31)
    case 'security':return shot([.022,-.014,.48+.235*u],[.245,.43+.68*u,1],.863,.564+.113*u,31)
  }
}
