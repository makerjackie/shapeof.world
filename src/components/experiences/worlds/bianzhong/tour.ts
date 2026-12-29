import { MathUtils } from 'three'
import { SEATS, type Seat } from './layout'
import { FACE, SIDE, type Strike } from './model'
import { CHIMES } from './register'

type Stop = {
  x: number, y: number, z: number, az: number, el: number, width: number,
}
const { lerp, smoothstep } = MathUtils
const range=(a:number,b:number)=>Array.from({length:Math.abs(a-b)+1},(_,i)=>a+i*Math.sign(b-a))

// Equal pitches occur on different arms. In the close view take one
// ascending run per group. Leave a breath for rounding the corner or
// moving up a tier. Times in milliseconds, positions in metres.
const runs: [number[],number,number][] = [
  [range(53,55),592,0],
  [[65,64,63,61,62,...range(60,56)],377,1880],
  [range(30,20),273,1260],
  [range(52,43),312,1910],
  [range(42,31),273,570],
  [range(19,13),293,1910],
  [range(12,7),293,1280],
  [range(6,1),314,1480],
]

function stop(seat: Seat): Stop {
  const {x,y,z,at,h,cross,row}=seat
  const bass=row>52
  const az=cross ? 1.032+.141*at : .12+.414*(1-smoothstep(at,-3.15,-.428))+.107*smoothstep(at,0,1)-.209*smoothstep(at,1.51,3.)
  const width=bass ? .436+1.77*h : row<20 ? .356+1.452*h : .327+1.836*h
  const el=bass ? .099 : row<20 ? -.084 : -.049
  const aim: Stop={x,y:y+.563*h,z,width,az,el}
  // The bo stands between two bass runs. Its side note falls between
  // the notes of its neighbours. Hold both mouths in view for the pair.
  if (row===61 || row===62) {
    aim.x=row===61 ? .37 : .117
    aim.width=2.32
  }
  return aim
}

let elapsed=0
export const WALK=runs.flatMap(([rows,beat,gap],run)=>rows.map((row,i)=>{
  elapsed+=i===0 ? gap : beat
  const bell=CHIMES[row-1]
  const strike: Strike = row===1 || row===61 ? SIDE : FACE
  return { bell,strike,ms:elapsed,run,focus:stop(SEATS[row-1]) } as const
}))
export const LAST = WALK[WALK.length-1].ms
export const RETREAT = 1570
export const END = LAST+436+RETREAT

/** C1 interpolation within a run. A pause in the hand doesn't stop the
 * camera at each small bell. At both ends the tangent falls to zero. */
export function viewpoint(ms:number) {
  const i=WALK.findIndex(event=>event.ms>=ms)
  if (i===0) return WALK[0].focus
  if (i<0) return WALK.at(-1)!.focus
  const p=WALK[i-2],a=WALK[i-1],b=WALK[i],q=WALK[i+1]
  const gap=b.ms-a.ms, t=(ms-a.ms)/gap
  const crossing=a.run!==b.run
  const ease=crossing ? smoothstep(ms-a.ms,Math.min(gap*.14,238),gap-61) : smoothstep(t,0,1)
  function axis(key: keyof Stop) {
    const v=a.focus[key], w=b.focus[key]
    const before=crossing || p?.run!==a.run ? 0 : (w-p.focus[key])*.5
    const after=crossing || q?.run!==b.run ? 0 : (q.focus[key]-v)*.5
    return lerp(v,w,ease)+t*(1-t)*((1-t)*before-t*after)
  }
  // Give longer traversals room before closing in on the next line.
  const dist=Math.hypot(b.focus.x-a.focus.x,b.focus.z-a.focus.z)
  const extra=crossing ? 4*ease*(1-ease)*Math.min(3.1,dist*.48) : 0
  return {x:axis('x'),y:axis('y'),z:axis('z'),az:axis('az'),
    el:axis('el')+.041*extra,width:axis('width')+extra}
}

