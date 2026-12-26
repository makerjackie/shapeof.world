import { type P } from './plan'
import type { Lens } from './views'

/** The two parallel gravity paths modelled in tower/frame.ts meet on the same raft.
 * These are examples of what a member can support, not a tributary-area solver. */
export const supportOf={
  slab:['shear','beam'],beam:['column'],column:['raft'],shear:['raft'],
  raft:['pile','soil'],pile:['soil'],soil:[],
} as const
export type Member=keyof typeof supportOf
export const isMember=(key:string):key is Member=>Object.hasOwn(supportOf,key)
export function membersAt(key:string){
  const above=Object.keys(supportOf).filter(k=>isMember(k)&&(supportOf[k] as readonly string[]).includes(key))
  const below=isMember(key)?supportOf[key]:[]
  return {above,below}
}
export function memberLocations(y:number):Record<Member,P>{
  // South slab edge / end of the party wall, rear edge beam / columns,
  // south face of the raft, front row of piles and exposed ground section.
  return {
    slab:[4.248,y-.12,4.5],shear:[5.73,y+.99,4.5],
    beam:[0,y-.34,-10.679],column:[-1.52,y-1.41,-10.73],
    raft:[4.5,-6.05,5.02],pile:[4.5,-17.8,3.15],soil:[-6.67,-17.9,5.56],
  }
}
export function memberLens(k:Member,y:number):Lens{
  const {slab,shear,beam,column,raft,pile,soil}=memberLocations(y)
  const shot=(at:P,from:P,width:number,height:number,fov=38)=>({at,from,width,height,fov})
  switch(k){
    case 'slab':return shot(slab,[.37,.28,1],4.95,3.59)
    case 'shear':return shot(shear,[-.34,.21,1],8.46,9.97)
    case 'beam':return shot(beam,[-.27,.21,-1],5.56,4.88)
    case 'column':return shot(column,[.28,.24,-1],7.49,8.18)
    case 'raft':return shot(raft,[.34,.12,1],15.51,9.84)
    case 'pile':return shot(pile,[.132,.081,1],23.4,31,31)
    case 'soil':return shot(soil,[1,.083,.24],27.4,33,31)
  }
}
