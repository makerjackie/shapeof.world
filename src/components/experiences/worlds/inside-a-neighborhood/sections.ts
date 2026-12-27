import type {Sample} from './tour'
import { bound, smooth } from './model'
import { floorY, B1, type P } from './plan'
import { belowLiftPit, pileX, pileZ } from './tower/mechanics'
import { bays } from './campus/layout'
import type { Journey } from './journey'

/** Thickness in mm, top to bottom. The opening animation only inserts space between layers. */
export type Layer=[key:string, zh:string,en:string,mm:number,color:string]
export const layers:Record<Sample,Layer[]>={
  living:[
    ['corner','木地板','Boards',14,'#cd965e'],
    ['underlay','弹性垫','Underlay',2,'#80604a'],
    ['screed','找平与线管','Screed and conduit',44,'#c6b6a1'],
    ['slab','钢筋混凝土','Reinforced slab',120,'#95938e'],
  ],
  bath:[
    ['tiles','瓷砖','Tiles',10,'#bdd2ca'],
    ['gradedBed','结合与找坡','Graded bed',17,'#d1b799'],
    ['waterproof','防水层','Membrane',2,'#3a9b97'],
    ['baseBed','基层','Base',31,'#c4ab91'],
    ['slab','钢筋混凝土','Reinforced slab',120,'#979995'],
  ],
  garden:[
    ['plantSoil','种植土','Planting soil',770,'#896044'],
    ['filterBed','过滤与排水层','Filter and drainage',90,'#c5b9a6'],
    ['protection','保护层','Protection',80,'#adada4'],
    ['rootStop','防水及耐根穿刺层','Root-resistant membrane',10,'#388c87'],
    ['roofSlab','车库顶板','Garage roof slab',350,'#a09d94'],
  ],
  parking:[
    ['wearing','耐磨面层与垫层','Wearing course',50,'#789893'],
    ['baseSlab','车库底板','Basement slab',400,'#a49e97'],
    ['baseSeal','防水构造','Waterproofing',10,'#4d9290'],
    ['blinding','混凝土垫层','Blinding concrete',100,'#b7a896'],
    ['naturalSoil','下卧土层节选','Soil sample',250,'#99734d'],
  ],
  tower:[
    ['baseFinish','地面面层','Floor finish',50,'#809693'],
    ['raft','桩筏基础的筏板','Concrete raft',1600,'#abab9f'],
    ['pile','桩头以下节选','Upper pile segment',1400,'#a09d93'],
  ],
}
export const separation={living:.203,bath:.15,garden:.145,parking:.178,tower:.325}
const ordinaryPiles=pileX.flatMap(x=>pileZ.filter(z=>!belowLiftPit(x,z)).map(z=>({x,z})))
export function samplePosition(j:Journey):P{
  const c=j.samplePoint,y=floorY(j.o.floor)
  const x=c?.[0],z=c?.[2]
  switch(j.sample){
    case 'bath':return [5.43,y,-1.91]
    case 'garden':{
      const u=(x??9)-9,v=(z??21)-21
      const k=Math.max(1,Math.hypot(u/6.3,v/4.6))
      return [9+u/k,0,21+v/k]
    }
    case 'parking':{
      const distance=(b:typeof bays[number])=>Math.hypot(b.x-(x??-13),b.z-(z??2.2))
      const nearest=bays.reduce((a,b)=>distance(a)<distance(b)?a:b)
      return [nearest.x,B1,nearest.z]
    }
    case 'tower':{
      // This section contains the standard 1.6 m raft, never the recessed lift pit.
      const distance=(p:typeof ordinaryPiles[number])=>(p.x-(x??4.5))**2+(p.z-(z??-3.3))**2
      const nearest=ordinaryPiles.reduce((a,b)=>distance(a)<=distance(b)?a:b)
      return [nearest.x,B1,nearest.z]
    }
    default:return [bound(x??.24,-1.5,1.91),y,3.66]
  }
}
export function layerStart(which:Sample,index:number,t:number){
  const list=layers[which]
  let h=0
  for(let i=0;i<index;i++)h-=list[i][3]/1000
  return h+((list.length-1)/2-index)*separation[which]*smooth(t)
}
export const sampleHeight=(k:Sample)=>k==='tower'?4.72:k==='garden'?3.14:k==='parking'?2.24:1.87
