import * as T from 'three'
import type { Journey } from '../journey'
import type { Assembly, Frame } from '../plan'
import { bake, box, group, mat, mesh, rod } from '../kit'
import { body, type Host, ivory, opening, tau, traffic } from './forms'

/** Annular cut ends, outside and bore share the same radius at each seam. */
function sleeve(parent:Host,outer:number,inner:number,finish:T.Material) {
  const r=outer,q=inner
  const wall=[
    [q,0],[r,0],[r,0],[r,1],[r,1],[q,1],[q,1],[q,0],
  ].map(([x,y])=>new T.Vector2(x,y))
  const surface=new T.LatheGeometry(wall,56)
  const item=mesh(parent,surface,finish)
  item.rotation.z=-Math.PI/2
  return item
}

type Detail={root:T.Group;paint:(v:Frame,a:number)=>void}
const start=-216,end=199
function fibre(j:Journey):Detail {
  const root=new T.Group()
  root.userData.pick='fibreDetail'
  const shell=sleeve(root,54,46,mat('#efa92a',.46,.09))
  const yarn=group(root),warm=mat('#e2a542',.43,.25)
  // The aramid strength yarn carries pull load. It is outside the fibre buffer.
  const support=sleeve(root,42.8,25.8,mat('#e5b449',.71))
  for(let i=0;i<64;i++) {
    const points:T.Vector3[]=[]
    for(let q=0;q<=8;q++) {
      const phase=i*tau/64+q*.073
      const r=43+1.1*Math.cos(i*24+q*.8)
      points.push(new T.Vector3((1-.014*(1+Math.cos(i*32)))*q/8,r*Math.sin(phase),r*Math.cos(phase)))
    }
    // Model in millimetres, then normalise axially for the sliding cut.
    for(const p of points)p.x*=140
    const strand=new T.TubeGeometry(new T.CatmullRomCurve3(points),10,2.03,6,false)
    strand.scale(1/140,1,1)
    mesh(yarn,strand,i%3?'#f4cf67':warm)
  }
  bake(yarn)
  const buffer=sleeve(root,25.6,14,mat('#efeee4',.33))
  const coating=sleeve(root,14,8,mat('#4d899f',.23,.14))
  const cladding=sleeve(root,8,1.52,mat('#9fddea',.15,.38,{transparent:true,opacity:.31,depthWrite:false,side:T.DoubleSide}))
  const glass=group(root)
  for(const side of [-1,1])rod(glass,[0,side*7.78,0],[1,side*7.78,0],.23,'#8bcedf')
  rod(root,[start,0,0],[end,0,0],1.52,mat('#d5d5ee',.26,.43),undefined,24)
  const lights=group(root)
  const pulse=traffic(lights,[{points:[[-20,0,0],[end,0,0]],r:1.99}],
    [[0,1,0x89dfff,0],[0,1,0x89dfff,.45],[0,1,0x89dfff,.53],[0,-1,0xc69aff,.115],[0,-1,0xc69aff,.18]])
  // Thicknesses are intentionally differentially magnified, particularly the glass core.
  const skins:[T.Object3D,number,number][]=[
    [shell,start,-116],[yarn,-117,-54],[support,start,-56],[buffer,start,1],
    [coating,start,58],[cladding,start,171],[glass,58,171],
  ]
  return {root,paint(v,a) {
    for(const [g,x0,x1] of skins){
      const lo=x0===start?start:end+(x0-end)*a,hi=end+(x1-end)*a
      g.position.x=lo
      g.visible=hi-lo>.05
      if(g===glass||g===yarn)g.scale.x=Math.max(.001,hi-lo)
      else g.scale.y=Math.max(.001,hi-lo)
    }
    lights.scale.x=Math.max(.001,a);lights.position.x=end*(1-a)
    lights.visible=a>.03
    pulse(v.time,[j.net.ont&&j.net.fiber])
  }}
}

function ethernet():Detail {
  const root=new T.Group()
  root.userData.pick='ethernetDetail'
  const sheath=sleeve(root,55.88,47,mat('#347dc0',.53))
  const split=group(root),pairs=group(root),insulation=group(root)
  const origin=-101,span=end-origin
  // Four independent differential pairs, coloured conductor and marked mate.
  const colours=['#2c9e67','#c96832','#246cac','#885232']
  const copper=mat('#ca7445',.25,.66)
  box(split,[0,0,0],[77,90,2.15],'#c4cacf')
  box(split,[0,0,0],[77,2.15,90],'#c4cacf')
  for(let i=0;i<4;i++) {
    const sy=i<2?1:-1,sz=i%2?1:-1
    const tilt=[.6,.2,-.2,-.6][i]
    for(let k=0;k<2;k++) {
      const path:T.Vector3[]=[]
      const spanTo=span-20*(i%2)-k*6
      for(let t=0;t<=90;t++) {
        const u=t/90,a=k*Math.PI+tau*(u*(2.13+i*.224)+i*.17)
        const f=u*u*(3-2*u),len=10.18+Math.max(0,u-.86)*74
        const x=spanTo*u, y=sy*20+f*(tilt*173-sy*20)+Math.sin(a)*len
        const z=sz*(20+f*13)+Math.cos(a)*len
        path.push(new T.Vector3(x,y,z))
      }
      const curve=new T.CatmullRomCurve3(path)
      const lead=new T.TubeGeometry(curve,72,5.71,9,false)
      const coat=new T.TubeGeometry(new T.CatmullRomCurve3(path.slice(0,84)),66,9.4,10,false)
      const p=path.at(-1)!
      const axis=p.clone().sub(path.at(-2)!).normalize()
      mesh(pairs,lead,copper)
      const face=mesh(pairs,new T.CircleGeometry(5.71,12),copper,p.toArray())
      face.quaternion.setFromUnitVectors(new T.Vector3(0,0,1),axis)
      mesh(insulation,coat,k?ivory:colours[i])
      const ring=mesh(insulation,new T.RingGeometry(5.48,9.4,12),k?ivory:colours[i],path[83].toArray())
      ring.quaternion.setFromUnitVectors(new T.Vector3(0,0,1),path[83].clone().sub(path[82]).normalize())
      if(k)for(let h=1;h<11;h++){
        const point=path[h*7]
        const tube=mesh(insulation,new T.CylinderGeometry(9.68,9.68,2.4,20,1,true),colours[i],point.toArray())
        tube.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),path[h*7+1].clone().sub(path[h*7-1]).normalize())
      }
    }
  }
  bake(pairs);bake(insulation);bake(split)
  // Closed end: round cross-section with all eight copper conductors.
  const section=group(root)
  box(section,[-1,0,0],[1.8,2.15,90],ivory)
  box(section,[-1,0,0],[1.8,90,2.15],ivory)
  for(let i=0;i<4;i++)for(let k=0;k<2;k++) {
    const y=(i<2?1:-1)*20+(k?10:-10),z=i%2?20:-20
    rod(section,[-3,y,z],[0,y,z],9.4,k?ivory:colours[i])
    rod(section,[0,y,z],[.56,y,z],5.71,copper)
  }
  bake(section)
  const back=section.clone()
  back.rotation.y=Math.PI;back.position.x=start
  root.add(back)
  return {root,paint(_v,a){
    const edge=end-a*span
    sheath.scale.y=edge-start;sheath.position.x=start
    section.position.x=edge;section.visible=a<.012
    split.position.x=edge+a*38.5
    for(const g of [split,pairs,insulation]){
      g.visible=!section.visible;g.scale.x=Math.max(.001,a)
      if(g!==split)g.position.x=edge
    }
  }}
}

export function cables(j:Journey):Assembly {
  const root=body('media')
  root.rotation.z=.27
  const open=opening(1.08)
  let optic:Detail|undefined,copper:Detail|undefined
  return {root,update(v){
    const [x,y,z]=j.layout.p.media
    root.position.set(x,y,z+.045)
    if(optic)optic.root.visible=false
    if(copper)copper.root.visible=false
    const detail=v.focus==='ethernetDetail'?(copper??=ethernet()):(optic??=fibre(j))
    if(!detail.root.parent){
      detail.root.traverse(o=>{o.userData.stay=true})
      root.add(detail.root)
    }
    detail.root.visible=true
    detail.paint(v,open(v,j.detail!=='case'))
  }}
}
