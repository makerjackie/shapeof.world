import * as T from 'three'
import { bake, ball, box, group, mat, mesh, pipe, rod } from '../kit'
import { aperture, body, disk, gold, ink, led, live, mint, panel, type Path, screw, tau, traffic } from '../communications/forms'
import { caps, chip, parts } from '../communications/pcb'
import type { Journey } from '../journey'
import type { Assembly, P } from '../plan'
import { smooth } from '../model'
import { reveal } from './lens'
import { alloy, board, carbon, collar, dark, frost, ice, removable, ring, signal } from './parts'
import { arrivalFrame } from './frame'

function housing(root:T.Group,head:T.Group) {
  const stand=group(root),base=group(head),cover=group(head)
  const metal=alloy(),graphite=dark(),cream=mat(frost,.43,.13)
  rod(stand,[0,-3740,0],[0,-275,0],98,carbon,undefined,44)
  for(const [y,r,h] of [[-295,101,9],[-268,104,31],[-253,91,18],[-232,63,37]])
    rod(stand,[0,y-h/2,0],[0,y+h/2,0],r,y===-295?metal:graphite,undefined,44)
  ball(stand,[0,-207,0],[131,103,131],metal,undefined,32)
  panel(base,[0,-150,45],[159,71,156],20,8,graphite)
  rod(base,[-94,-172,45],[94,-172,45],42,carbon,undefined,40)
  rod(base,[91,-172,45],[101,-172,45],31,metal,undefined,12)
  rod(base,[100,-172,45],[104,-172,45],19,graphite,undefined,6)
  // Rear cap, seals and two rails that carry the optical bench.
  panel(base,[0,0,-267],[407,280,43],42,8,cream)
  panel(base,[0,0,-243],[396,268,9],39,2,ink)
  panel(base,[0,0,-232],[394,267,16],38,4,metal)
  panel(base,[0,0,-219],[359,233,16],29,4,carbon)
  panel(base,[0,-126,12],[374,29,493],13,4,cream)
  panel(base,[0,-106,12],[330,13,486],6,3,graphite)
  panel(base,[-191,0,12],[24,235,489],11,5,cream)
  for(const x of [-152,152]){
    rod(base,[x,-86,-223],[x,-86,251],11,metal,undefined,24)
    for(const z of [-199,-97,12,211])box(base,[x,-95,z],[27,22,15],graphite,4)
  }
  for(const s of [-1,1]) {
    box(s>0?cover:base,[s*149,124,2],[32,17,498],carbon,4)
    box(base,[s*189,-113,5],[14,9,496],metal,4)
  }
  // Slotted side and sun visor are a single removable shell.
  panel(cover,[192,0,9],[23,246,491],11,4,cream)
  panel(cover,[0,124,10],[396,26,496],12,5,cream)
  panel(cover,[0,152,50],[444,44,589],20,9,cream)
  panel(cover,[0,133,264],[423,13,146],6,3,carbon)
  for(const s of [-1,1]){
    panel(cover,[s*210,123,53],[23,73,564],11,5,cream)
    box(cover,[s*222,115,42],[2,4,532],metal)
  }
  const side=group(cover,[204,0,0]);side.rotation.y=Math.PI/2
  for(const s of [-1,1])for(const a of [-1,1])screw(side,[s*222,a*87,0],6)
  for(let i=0;i<11;i++){
    panel(side,[105+i*8.8,24,1],[4.5,71,2.3],2,1,carbon)
    panel(side,[105+i*8.8,19,2],[2.5,55,2],1,.7,metal)
  }
  panel(side,[-13,-61,1],[364,7,2.1],3,1,carbon)
  panel(side,[-155,-61,2],[81,7.4,2.3],3,1,gold)
  bake(base);bake(stand)
  const visible=removable(cover)
  return (u:number)=>{
    const k=smooth(u,0,.56)
    cover.position.set(22*k,92*k,-37*k)
    visible(1-smooth(k,.16,.99))
  }
}

/** The front frame has a real through-hole. No opaque plate crosses the ray bundle. */
function optics(head:T.Group){
  const hood=group(head),middle=group(head),rear=group(head),slides=group(head,[0,0,233])
  const metal=alloy(),graphite=dark(),brass=mat('#d9a569',.32,.55)
  const shape=new T.Shape()
  shape.moveTo(-161,-140);shape.lineTo(161,-140);shape.quadraticCurveTo(203,-140,203,-98)
  shape.lineTo(203,98);shape.quadraticCurveTo(203,140,161,140);shape.lineTo(-161,140)
  shape.quadraticCurveTo(-203,140,-203,98);shape.lineTo(-203,-98);shape.quadraticCurveTo(-203,-140,-161,-140)
  const hole=new T.Path();hole.absarc(0,0,90,0,tau,true);shape.holes.push(hole)
  mesh(hood,new T.ExtrudeGeometry(shape,{depth:25,bevelSegments:3,bevelThickness:4,bevelSize:3,curveSegments:18}),frost,[0,0,258])
  for(const x of [-167,167])for(const y of [-98,98])screw(hood,[x,y,287.3],6)
  const lamp=live()
  aperture(hood,[152,-56,288],7,lamp)
  collar(hood,278,115,49,82,graphite)
  collar(hood,300,111,7,78,metal)
  collar(hood,310,108,16,74,ink)
  for(let i=0;i<48;i++){
    const a=i*tau/48
    const grip=box(hood,[107*Math.cos(a),107*Math.sin(a),309],[4,4,10],graphite,1.6)
    grip.rotation.z=a
  }
  for(let i=0;i<4;i++)ring(hood,[0,0,318],78+7.5*i,1.97,i===2?metal:graphite)
  collar(hood,311,77,29,56,graphite)
  ring(hood,[0,0,327],61,2,brass)
  ball(hood,[0,0,321],[117,117,36],mat('#123949',.088,.57),undefined,48)
  disk(hood,[0,0,337.3],29,1.7,mat('#101a27',.13,.57),52)
  ball(hood,[0,0,338],[43,43,8.5],mat('#172f42',.09,.69),undefined,36)
  ball(hood,[-15,13,340],[14,8,3.6],'#8ad0e4')
  ring(hood,[0,0,337],32,1.23,'#538b9c',44,1.58).rotation.z=.47
  ring(hood,[0,0,337],35,1.6,'#6196a5',44,.79).rotation.z=4.96
  for(const [g,z,r] of [[middle,168,71],[rear,66,54]] as const){
    collar(g,z,r+18,22,r,graphite)
    collar(g,z,r+19,6,r+16,brass)
    collar(g,z+12,r+13,5,r-2,metal)
    const glass=mat('#6ed5f4',.13,.35,{transparent:true,opacity:.44,depthWrite:false})
    ball(g,[0,0,z],[r*2,r*2,49],glass,undefined,40)
    ring(g,[0,0,z+2],r-1,1.76,'#80c8ca')
    for(const x of [-1,1]){
      rod(g,[x*(r+6),-20,z],[x*130,-85,z],5,metal)
      disk(g,[x*130,-85,z],12,17,graphite)
    }
  }
  // Narrow telescoping guides hold the extracted lens groups on their original axis.
  for(const side of [-1,1]) {
    rod(slides,[130*side,-85,0],[130*side,-85,239],5.1,metal,undefined,16)
    disk(hood,[side*130,-85,250],11,17,graphite)
    disk(hood,[side*130,-85,244],12,4,brass)
    box(rear,[side*140,-87,66],[33,15,9],graphite,2)
    box(middle,[side*140,-87,168],[33,15,9],graphite,2)
  }
  for(const g of [hood,middle,rear,slides])bake(g)
  // Three sample bundles narrow from the entrance lens to different sensor sites.
  const bundle=group(head,[0,0,-20])
  const soft=new T.MeshBasicMaterial({color:0x7ee8ff,transparent:true,opacity:.117,depthWrite:false,blending:T.AdditiveBlending})
  const body=mesh(bundle,new T.CylinderGeometry(45,14,312,36,1,true),soft,[0,0,156])
  body.rotation.x=Math.PI/2
  const cyan=new T.MeshBasicMaterial({color:0x9aefff,transparent:true,opacity:.68,depthWrite:false})
  const rays:Path[]=[]
  for(let i=-1;i<=1;i++){
    const ray={points:[[0,42*i,312],[0,-13*i,0]] as P[],r:3.15}
    rays.push(ray)
    pipe(bundle,ray.points,1.35,cyan)
  }
  bake(bundle)
  const flow=traffic(bundle,rays,[[0,1,ice],[1,1,ice],[2,1,ice]])
  return (u:number,time:number,power:boolean,online:boolean)=>{
    hood.position.z=215*u;middle.position.z=111*u;rear.position.z=38*u
    slides.scale.z=(24+215*u)/239
    bundle.visible=u>.08
    bundle.scale.z=1+215*u/312
    if(bundle.visible)flow(time*1.9,[true,true,true])
    led(lamp,power,online?mint:'#ffad56')
  }
}

function conversion(head:T.Group){
  const base=group(head)
  const plate=board(base,[0,0,-33],226,174)
  panel(plate,[0,0,4],[133,107,8],7,2,ink)
  panel(plate,[0,0,9],[115,87,3],4,1,gold)
  panel(plate,[0,0,11],[110,82,4],4,1,mat('#243344',.18,.48))
  for(const s of [-1,1]){
    for(let k=0;k<25;k++)box(plate,[s*68,3.75*k-45,2],[5,2,1.8],'#d5b17f')
    caps(plate,-67,s*69,11);parts(plate,s*87,-54,27,true)
  }
  const side=group(base,[88,0,-130]);side.rotation.y=Math.PI/2
  const cpu=board(side,[0,0,0],166,187)
  chip(cpu,32,-52,42,44,true);chip(cpu,-34,-54,35,33)
  caps(cpu,16,58,5);parts(cpu,-46,59,13)
  panel(cpu,[0,10,7],[149,93,9],7,3,ink)
  for(const z of [-201,-52])box(base,[2,-96,z],[191,13,17],carbon,3)
  for(let i=0;i<7;i++){
    const y=-38+i*3.3
    pipe(base,[[112,y,-35],[132,y,-35],[132,y,-91],[96,y,-91]],1.73,i%2?0xc79145:0xe2b568,undefined,14)
  }
  pipe(base,[[69,-79,-189],[75,-110,-189],[57,-112,-189],[25,-112,-82],[0,-176,37]],6,ink,undefined,28)
  const c=arrivalFrame()
  const sensor=mesh(head,new T.PlaneGeometry(100,61),new T.MeshBasicMaterial({map:c.raw}),[0,0,-19.6])
  sensor.rotation.z=Math.PI
  const image=mesh(head,new T.PlaneGeometry(142,83),new T.MeshBasicMaterial({map:c.map}),[100.4,10,-130]);image.rotation.y=Math.PI/2
  image.castShadow=sensor.castShadow=false
  const dots=[live(),live(),live()]
  for(let k=0;k<3;k++)aperture(cpu,[0,-43-12*k,4],3.1,dots[k])
  const wires:Path[]=[
    {points:[[36,-29,-21],[133,-29,-31],[133,-29,-91],[107,-29,-91],[107,-51,-96]],r:4.65},
    {points:[[108,-51,-96],[108,-51,-175],[108,-79,-201],[84,-80,-212],[0,-80,-230]],r:5.7},
  ]
  const flow=traffic(head,wires,[[0,1,ice],[1,1,signal],[1,1,signal,.42]])
  bake(base)
  return (u:number,time:number,power:boolean,online:boolean)=>{
    const event=(time%4.5)/4.5
    const seen=event>.58&&event<.92
    sensor.visible=image.visible=power&&u>.046
    if(image.visible)c.paint(time,online)
    for(let i=0;i<3;i++)led(dots[i],power&&event>.58+i*.055&&event<.92,online?mint:'#ffad56')
    flow(time,[image.visible,online&&seen&&image.visible])
  }
}

export function camera(j:Journey):Assembly {
  const root=body('camera'),head=group(root)
  head.rotation.set(.342,-.38,0)
  const shell=housing(root,head),lens=optics(head),sensor=conversion(head)
  return {root,update(v){
    const t=reveal(j,v),u=smooth(t,.14,1)
    const eventTime=j.track==='gate'&&j.net.lan?1.73+2.28*smooth(v.progress,0,.092):v.time
    shell(t);lens(u,v.time,v.emergency,j.net.lan);sensor(u,eventTime,v.emergency,j.net.lan)
  }}
}
