import { plan } from './plan'

type Run=['light'|'solid'|'bath','x'|'z',number,number,number,number,number,string?]
type Rect=readonly number[]
// Kind, axis, start, end, fixed coordinate, cut height, thickness and paint.
// Full-height openings are intentionally left out. Door thresholds stay in
// the floor area. The cutaway and the plan use these same physical walls.
export const partitions:Run[]=[
  ['light','x',-5.8,-2.6,-1.25,0.98,0.1,'#ece5d8'],
  ['light','x',-2.6,-2.15,-1.25,0.98,0.1],
  ['light','x',-5.8,-2.15,1.05,0.97,0.1,'#ece4d4'],
  ['bath','x',2.6,5.9,-1.25,0.74,0.1,'#ebe5da'],
  ['solid','z',-4.4,-2.43,-2.6,1.12,0.2],
  ['light','z',-1.45,-1.3,-2.6,0.1,0.1],
  ['light','z',-4.4,-3.876,2.6,1.16,0.1],
  ['light','z',-2.88,-1.3,2.6,1.37,0.1,'#dbded1'],
  ['light','z',-1.2,-1.112,-2.15,1.02,0.1],
  ['light','z',-0.07,0.32,-2.15,1.2,0.1],
  ['light','z',0.32,1.478,-2.15,2.677,0.1,'#e5d9c6'],
  ['light','z',1.478,3.04,-2.15,1.87,0.1,'#e5d9c6'],
  ['light','z',3.99,4.3,-2.15,0.89,0.1],
  ['light','z',-1.2,-1.13,2.6,0.95,0.1],
  ['solid','z',-0.118,2.16,2.6,1.01,0.2],
  ['light','z',2.16,4.3,2.6,1.01,0.1,'#ddd4c5'],
]
export const inside=[-5.8,5.9,-4.4,4.3] as const
export const wallFootprints=partitions.map(([,axis,a,b,c,,w])=>axis==='x'?[a,b,c-w/2,c+w/2]:[c-w/2,c+w/2,a,b])

// Sweep the orthogonal floor plate in x. Within each open strip, merge
// the intervals covered by walls. T-junctions are only subtracted once.
export function remaining(region:Rect,occupied:Rect[]) {
  const [west,east,north,south]=region
  const xs=[west,...new Set(occupied.flatMap(r=>[r[0],r[1]]).filter(x=>x>west&&x<east)),east].sort((a,b)=>a-b)
  const pieces:number[][]=[]
  for(let i=1;i<xs.length;i++){
    const a=xs[i-1],b=xs[i]
    const hits=occupied.filter(r=>r[0]<b&&r[1]>a&&r[2]<south&&r[3]>north).sort((p,q)=>p[2]-q[2])
    let start:number=north
    for(const hit of hits){
      if(hit[2]>start)pieces.push([a,b,start,hit[2]])
      start=Math.max(start,hit[3])
    }
    if(start<south)pieces.push([a,b,start,south])
  }
  return pieces
}

// Compute the boundary of a union of non-overlapping patches. Interior
// joints disappear even when a neighbouring patch touches only half an edge.
export function perimeter(list:readonly Rect[]) {
  const points=new Map<number,Map<number,number>>()
  const edges:number[][]=[]
  for(const axis of [0,2]){
    points.clear()
    const other=2-axis
    for(const slab of list){
      for(const fixed of [slab[axis],slab[axis+1]]){
        const at=points.get(fixed)??new Map<number,number>()
        points.set(fixed,at)
        for(const start of [slab[other],slab[other+1]])at.set(start,1-(at.get(start)??0))
      }
    }
    for(const [fixed,ends] of points){
      const ticks=[...ends.keys()].filter(x=>ends.get(x)).sort((a,b)=>a-b)
      for(let i=1;i<ticks.length;i+=2){
        const a=ticks[i-1],b=ticks[i]
        edges.push(axis===0?[fixed,fixed,a,b]:[a,b,fixed,fixed])
      }
    }
  }
  return edges
}
export const outlines={gross:[plan.flat],inside:[inside],clear:remaining(inside,wallFootprints),balcony:[plan.balcony]}
export type Area=keyof typeof outlines
export const areaOf=(list:readonly Rect[])=>list.reduce((total,[x0,x1,z0,z1])=>total+(x1-x0)*(z1-z0),0)
export const area=(mode:Area)=>areaOf(outlines[mode])
export const areaMode=(key:string):Area=>Object.hasOwn(outlines,key)?key as Area:'clear'
export const areaNames:Record<Area,[string,string]>={
  gross:['户型矩形','Plan outline'],inside:['外围墙内侧','Inside perimeter'],
  clear:['扣去内墙','Between walls'],balcony:['阳台另看','Balcony'],
}
