import { hub, plan } from '../plan'
import { ramps } from './drive'
import { random } from './seed'

type Bounds = [number,number,number,number]
export const pit:Bounds=[hub.sump[0]-.96,hub.sump[0]+.96,hub.sump[2]-1.1,hub.sump[2]+1.1]
export const slot:Bounds=[-6,18,-10.8,-4.5]
export const slab:Bounds=plan.garage as Bounds
export const ground:Bounds=plan.site as Bounds
export const shaft:Bounds=plan.tower as Bounds
// The ramp remains open at the top down to station 32.2 (over 3 m of headroom).
export const rampVoids=ramps.map(({x,z,sign}):Bounds=>[x-3.94,x+3.94,Math.min(z,z+sign*32.2),Math.max(z,z+sign*32.2)])
export const shafts: Bounds[]=[[-49.3,-46.5,36,39.6],[58.95,61.36,-30,-26.7]]
export const holes = [shaft,...rampVoids,...shafts]

export type Bay={x:number; z:number; width:number; depth:number; sign:1|-1; ev:number; index:number}
export function parkingPlan() {
  const bays:Bay[]=[]
  const stripes=[-32.85,-18.61,-13.39,-2.61,2.61,13.39,18.61,29.39,34.61]
  // Three stalls fit between typical 8 m axes. Two are wider at the demonstration space.
  for(let row=0;row<stripes.length;row++) {
    const z=stripes[row]
    for(let x=-50;x<=54;x+=8) {
      if(x<-34&&row>=3)continue // approach and ramp
      if(x>=46&&row<5)continue // north ramp and merge
      if(x>=-34&&x<-2&&row<3)continue // services
      if(x===-2&&row<4)continue // cross aisle
      if(row===2 && x>=-2 && x<=10)continue // B1 lobby crossing
      if(x===22)continue // through aisle
      if(x===-34&&row>=5)continue // other through aisle
      if(row===3&&x<22)continue // charging manoeuvring apron
      if(row===4&&x>=-10&&x<22)continue // continuous tower walls
      if(row===8&&x===54)continue // stairs
      const west=row===4&&x>=-34&&x<=-18
      const east=row===7&&x>=30&&x<=46
      const back=row===7&&x>=-26&&x<=-10
      const pair=west&&x===-18||east&&x===46||back&&x===-10
      const centres=pair?(west?[2,5]:[2.2,5.8]):[1.5,4,6.5]
      for(let i=0;i<centres.length;i++){
        const ev=west?8-(x+34)/8*3-i:east?9+(x-30)/8*3+i:back?17+(x+26)/8*3+i:0
        bays.push({x:x+centres[i],z:west?hub.parking[2]:z,width:pair?(west?3:3.4):2.5,depth:west||row===0?5.3:5.14,
          sign:west||row%2===1?1:-1,ev,index:bays.length+1})
      }
    }
  }
  return bays
}
export const bays=parkingPlan()
// Generate occupancy once for the physical vehicles and the walk overhead.
// E01 is separate because it has its own animated car.
const rng=random(589)
export const parkedByBay=bays.map(({ev})=>{
  const visible=!!ev||rng()<.63
  const car=visible&&ev!==1?{tint:Math.floor(rng()*13),estate:rng()<.38}:undefined
  return {visible,car}
})
export const plugs=bays.filter(b=>b.ev).sort((a,b)=>a.ev-b.ev)
export const pillars=Array.from({length:13},(_,i)=>-42+i*8).flatMap(x=>
  Array.from({length:9},(_,i)=>-28+i*8).map(z=>({x,z}))).filter(({x,z})=>
    !(x===-42 && z>=4 || x===54 && z<=4 || x>=-6&&x<=18&&z>=-12&&z<=4))
