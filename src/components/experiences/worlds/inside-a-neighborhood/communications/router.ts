import * as T from 'three'
import { bake, box, group, mat, mesh, pipe, rod } from '../kit'
import type { Assembly, P } from '../plan'
import type { Journey } from '../journey'
import { body, disk, gold, ink, ivory, lan, led, live, mint, opening, panel, type Path, screw, steel, traffic, wan } from './forms'
import { caps, chip, jack, parts, pcb, plug, shield } from './pcb'

export function router(j:Journey):Assembly {
  const root=body('router')
  const device=group(root,[0,-33,0]),base=group(device)
  device.rotation.x=-Math.PI/2
  const frame=mat('#517878',.38,.34),cream=mat('#eeeae1',.42,.08)
  panel(base,[0,0,6],[234,145,10],14,4,frame)
  panel(base,[0,0,12],[232,143,10],13,4,cream)
  panel(base,[0,0,17],[221,134,4],12,1,ink)
  panel(base,[0,-64,31],[227,18,31],7,3,cream)
  panel(base,[0,55,43],[228,32,9],10,3,cream)
  for(const s of [-1,1]){
    panel(base,[s*112,-6,29],[9,116,30],4,2,cream)
    for(const a of [-1,1])disk(base,[s*88,a*47,.7],8,3,'#434e55')
  }
  const board=pcb(base,205,106,21,'router')
  chip(board,1,-7,35,34,true)
  chip(board,39,-12,14,30)
  shield(board,-55,-8,44,36)
  shield(board,75,13,35,29)
  caps(board,-87,26,3)
  caps(board,65,-33,3)
  parts(board,-85,-37,12);parts(board,-16,-36,14)
  parts(board,55,-32,6,true);parts(board,-23,-22,9,true)
  parts(board,26,5,7);parts(board,-40,17,5)
  const indicators=[live(),live(),live()]
  panel(base,[0,-73.2,29],[78,2.1,14],.9,.43,'#293947')
  for(let i=0;i<3;i++){
    box(base,[(i-1)*22,-74.4,29],[9,1.48,3.86],indicators[i],.66)
  }
  const rear=group(base)
  rear.rotation.z=Math.PI
  jack(rear,51,-72,28,wan)
  jack(rear,25,-72,28,lan)
  jack(rear,-23,-72,28)
  jack(rear,-49,-72,28)
  plug(rear,-71,-72,28)
  const aerials=[-1,0,1]
  for(const i of aerials) {
    const x=i*83
    disk(base,[x,55,50],10,11,ink)
    disk(base,[x,55,57],8.2,6,frame)
    const hinge=group(base,[x,55,61])
    hinge.rotation.y=i*.244
    hinge.rotation.x=-.115
    rod(hinge,[-8,0,0],[8,0,0],7.5,ivory)
    rod(hinge,[-8.36,0,0],[-8.03,0,0],4.2,steel)
    rod(hinge,[8.03,0,0],[8.36,0,0],4.2,steel)
    const antenna=mesh(hinge,new T.CylinderGeometry(5.26,7.34,140,16),cream,[0,0,72])
    antenna.rotation.x=Math.PI/2
    disk(hinge,[0,0,14],7.57,3,frame)
    disk(hinge,[0,0,141],5.32,4,ivory)
    const sx=i===0?-40:i===1?75:-63,sy=i===0?10:i===1?27:9
    const lead:P[]=[[sx,sy,30],[sx,sy+4,39],[i*83,36,39],[i*83,56,34],[i*83,56,42]]
    pipe(base,lead,1.17,ink)
    disk(base,[sx,sy,29.92],2.61,2,gold)
  }
  const wires:Path[]=[
    {points:[[-51,95,28],[-51,124,28],[-36,149,15],[-36,164,14]],r:3.72},
    {points:[[-25,95,28],[-25,127,28],[-21,151,15],[-21,164,14]],r:3.72},
    {points:[[-51,95,28],[-51,46,28],[-51,30,36],[0,6,36],[0,-7,36],[-55,-7,35],[-83,32,35],[-83,51,40]],r:1.77},
  ]
  pipe(base,wires[0].points,3.72,wan,'ethernetDetail',19)
  pipe(base,wires[1].points,3.72,lan,'ethernetDetail',19)
  pipe(base,[[71,92,28],[71,133,28],[38,154,15],[38,164,14]],2.25,ink,'router',18)
  panel(base,[0,166,16],[111,12,32],5,1.4,'#555f60')
  for(const x of [-36,-21,38])rod(base,[x,157,14],[x,161,14],6,ink)
  const lid=group(device,[110,0,46])
  panel(lid,[-110,-7,0],[222,101,8],8,3,cream)
  for(let i=0;i<21;i++){
    const x=-110+(i-10)*9.5
    box(lid,[x,19,4.29],[3,27,.61],'#8f958f',.28)
    box(lid,[x,19,-4.16],[3,27,.56],'#858e8a',.21)
  }
  for(const s of [-1,1]){
    const mount=group(lid,[-110+s*101,-47,-4.21]);mount.rotation.x=Math.PI
    screw(mount,[0,0,0],2.6)
    box(lid,[-110+s*94,-7,-5],[2,86,2.54],ivory,.62)
  }
  for(let k=0;k<3;k++){
    const arc=mesh(lid,new T.TorusGeometry(7+k*5,1.04,6,24,1.66),frame,[-110,-32,4.53])
    arc.rotation.z=.74
  }
  disk(lid,[-110,-32,4.42],2.25,1,frame)
  bake(lid);bake(base)
  const glow=traffic(device,wires,[[0,-1,0x80ddff],[1,1,0x90deee],[2,1,0x9deafa],[2,-1,0xcd98ff,.53]])
  const open=opening(.89)
  return {root,update(v){
    root.position.fromArray(j.layout.p.router)
    root.rotation.y=v.router==='living'?Math.PI/2:0
    const f=open(v,j.detail!=='case')
    lid.rotation.y=f*1.71
    const n=j.net,radio=n.router&&j.o.radio,online=n.router&&n.fiber&&n.ont
    led(indicators[0],n.router)
    led(indicators[1],n.router,online?mint:'#ff8e49')
    led(indicators[2],radio,'#68c8ee',1+.41*Math.sin(v.time*12))
    glow(v.time,[online,online&&j.e.switchPowered&&v.powered.tv,f>.33&&n.connected])
  }}
}
