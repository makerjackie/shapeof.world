import * as T from 'three'
import { bake, box, group, mat, pipe, rod } from '../kit'
import type { Journey } from '../journey'
import type { Assembly, P } from '../plan'
import { aperture, badge, body, disk, gold, ink, ivory, jacket, lan, led, live, mint, opening, panel, type Path, screw, solder, steel, traffic, wan } from './forms'
import { caps, chip, jack, legends, parts, pcb, plug, shield } from './pcb'

const opticalGreen='#179d74', teal='#466873', charcoal='#303f49', fibre='fibreDetail', data='ethernetDetail'
const blue=0x74e1ff, purple=0xc292ff

function enclosure(g:T.Group){
  const enamel=mat('#dbd8cc',.45,.24)
  panel(g,[0,0,-20],[548,423,48],16,5,enamel)
  panel(g,[0,0,3],[516,391,7],11,2,ink)
  panel(g,[0,0,7],[502,378,4],9,1.7,mat('#4c5961',.52,.39))
  for(const s of [-1,1]){
    box(g,[s*265,0,34],[18,401,69],enamel,5)
    box(g,[0,s*203,34],[542,17,69],enamel,5)
    box(g,[s*259,0,69],[2.8,386,3],solder,.8)
    for(const y of [-173,173])screw(g,[s*265,y,69],3.91)
    for(const y of [-118,118]) {
      box(g,[s*266,y,72],[13,46,8],steel,2)
      rod(g,[s*273,y-21,78],[s*273,y+21,78],4.21,solder)
    }
    for(let i=0;i<9;i++)box(g,[i*19-76,s*203,68.7],[13,4.8,1.33],ink,.64)
  }
  for(let i=0;i<17;i++)for(let k=0;k<12;k++){
    const x=(i-8)*29,y=(k-5.5)*31
    if((Math.abs(x)>32&&Math.abs(x)<207&&y>-35&&y<80)||y< -117)continue
    disk(g,[x,y,9.03],1.83,.4,'#263640',8)
  }
  for(const y of [77,3]) {
    box(g,[0,y,11],[486,23,4],steel,.67)
    for(const s of [-1,1])box(g,[0,y+s*10,14],[486,4,4],'#879397',.75)
    for(const s of [-1,1])screw(g,[s*236,y,14],2.37)
  }
  // The mains connection is enclosed. Only the two adapter outputs are visible.
  const power=group(g,[120,142,0],'media')
  panel(power,[0,0,26],[213,64,33],7,3,'#9aa4a3')
  for(let i=0;i<2;i++){
    const x=i?50:-50
    panel(power,[x,0,40],[91,49,29],6,3,charcoal)
    for(let k=0;k<5;k++)box(power,[x+22+3.6*k,0,54.65],[1.38,23,.42],ink)
    badge(power,[x-9,0,54.63],38,12,(c,w,h)=>{
      c.fillStyle='#b2c1c3';c.lineWidth=7;c.strokeStyle='#b2c1c3'
      c.beginPath();c.moveTo(9,h*.36);c.bezierCurveTo(w*.09,0,w*.17,h*.71,w*.25,h*.36);c.stroke()
      c.beginPath();c.moveTo(6,h*.69);c.lineTo(w*.27,h*.69);c.stroke()
      c.font='bold '+Math.floor(h*.64)+'px monospace';c.fillText('12V',w*.37,h*.73)
    },128)
    for(let s=0;s<2;s++)rod(power,[x, -22-s*3,37],[x,-27-s*3,37],6-s,ink)
  }
  box(power,[0,29,21],[31,28,21],'#d0bd96',3.5)
  pipe(power,[[0,25,29],[0,42,29],[0,42,7]],4.7,'#b57e42')
}

function casework(g:T.Group,optical:boolean){
  const w=optical?217:197,h=optical?164:115
  const paint=optical?ivory:teal
  panel(g,[0,0,19],[w,h,10],9,3,paint)
  panel(g,[0,0,24],[w-3,h-3,2],8,.75,ink)
  for(const side of [-1,1])box(g,[side*(w/2-3),0,35],[5,h-9,25],paint,1.64)
  box(g,[0,h*.5-3,35],[w-8,6,24],paint,1.3)
  const edge=optical?28:19
  box(g,[0,-h*.5+edge*.5,47],[w-6,edge,7],paint,2)
  const hinge=group(g,[0,h*.5-4,47])
  const face=group(hinge,[0,-(h-edge-4)/2,0])
  const ht=h-edge-4
  panel(face,[0,0,0],[w-5,ht,7],6.4,2.6,paint)
  for(let i=0;i<(optical?22:12);i++){
    const x=(optical?-86:-74)+i*(optical?8.16:13.5)
    for(let k=0;k<(optical?2:1);k++){
      const y=ht*.5-14-k*17
      for(const side of [-1,1])box(face,[x,y,side*3.69],[optical?2.46:5,12,.64],optical?'#928f84':'#28414a',.29)
    }
  }
  if(optical){
    // A small fibre mark, embossed on the cover.
    badge(face,[0,-11,3.65],42,29,(c,w,h)=>{
      c.lineWidth=11;c.strokeStyle='#98a19c'
      for(let i=-1;i<=1;i++){
        c.beginPath();c.moveTo(21,h*.5);c.bezierCurveTo(w*.63,h*.5,w*.5,h*(.5+.32*i),w*.91,h*(.5+.32*i));c.stroke()
        c.fillStyle='#7e8d8c';c.beginPath();c.arc(w*.91,h*(.5+.32*i),13,0,Math.PI*2);c.fill()
      }
    },172)
  }else legends(face,0,-9,3.67,['GE    •    05'],46,true)
  for(const side of [-1,1]){
    const x=side*(w*.5-12)
    screw(face,[x,-ht*.5+10,3.7],2.36)
    box(face,[x,0,-4.11],[1.84,ht-12,2.71],paint,.73)
    for(const sign of [-1,1]){
      disk(face,[x,sign*(ht*.5-10),-5.86],3.72,4.7,paint)
      disk(face,[x,sign*(ht*.5-10),-8.21],1.83,.15,steel)
    }
    rod(g,[side*(w*.5-24),h*.5-3.5,47],[side*(w*.5-11),h*.5-3.5,47],3,steel)
  }
  // Keep the hinge separate while batching the stationary base.
  g.remove(hinge)
  bake(hinge)
  return hinge
}

function opticalUnit(g:T.Group){
  const board=pcb(g,200,150,27,'ont')
  chip(board,-5,6,33,32,true)
  chip(board,33,9,14,29)
  chip(board,-49,38,17,14)
  caps(board,72,-40,4,true)
  caps(board,29,42,4)
  shield(board,-68,-6,27,21)
  parts(board,13,32,7);parts(board,-55,15,7)
  parts(board,55,-34,8,true);parts(board,53,17,6)
  parts(board,-19,-23,9);parts(board,-83,18,8,true)
  parts(board,-20,52,11)
  // Fibre socket, optical subassembly and Ethernet magnetics.
  const adapter=group(g,[-66,-80,35],fibre)
  box(adapter,[0,10,0],[17,24,14],opticalGreen,1.68)
  box(adapter,[0,21,0],[20,3,14],solder,.85)
  box(adapter,[0,-7,0],[13,13,11],'#136f5d',.96)
  box(adapter,[0,-12,0],[11,8,12],opticalGreen,.91)
  for(let i=0;i<5;i++)rod(adapter,[0,-15-i*2.76,0],[0,-17.2-i*2.76,0],5-i*.53,opticalGreen)
  const optic=group(g,[-66,-57,35],'ont')
  rod(optic,[0,-1,0],[0,7,0],6.1,mat('#bccace',.22,.75))
  rod(optic,[0,6,0],[0,11,0],8,mat('#c7ac6b',.23,.69))
  box(optic,[0,18,0],[24,17,14],mat('#8b9d9f',.31,.61),1.49)
  for(let i=0;i<5;i++)box(optic,[i*4-8,29,-5],[1.55,9,2],gold)
  jack(g,6,-81,35,wan)
  box(g,[6,-51,33],[27,14,11],ink,1.21)
  for(let i=0;i<8;i++)box(g,[i*3-4,-43,28],[1.37,5,1.5],solder)
  plug(g,78,-81,35)
  const leds=Array.from({length:4},()=>live())
  for(let i=0;i<4;i++)aperture(g,[-72+48*i,-61,50.5],2.6,leds[i])
  legends(g,0,-70,50.88,['PWR','PON','LOS','LAN'],48)
  return leds
}

function switchUnit(g:T.Group){
  const board=pcb(g,181,104,27,'switch')
  chip(board,0,11,27,24,true)
  chip(board,38,19,14,13)
  caps(board,-70,23,3)
  caps(board,75,-6,3,true)
  parts(board,-44,-5,7);parts(board,28,-3,8)
  parts(board,-24,34,11);parts(board,-74,-2,5)
  const leds=Array.from({length:5},()=>live())
  for(let i=0;i<5;i++){
    const x=(i-2)*34
    jack(g,x,-57,35,i?ivory:lan)
    box(board,[x,-25,4.9],[23,12,9],ink,.83)
    for(let k=0;k<6;k++)box(board,[x-8.75+k*3.5,-18,1.2],[1.63,3.1,2.1],solder)
    aperture(g,[x,-43.6,50.53],2.25,leds[i])
  }
  legends(g,0,-51.6,50.7,['LAN','2','3','4','5'],34,true)
  plug(g,88,-57,35)
  return leds
}

function splice(g:T.Group) {
  const tray=group(g,[-166,-124,10],fibre)
  panel(tray,[0,0,7],[155,103,14],11,4,'#b9c5c5')
  panel(tray,[0,0,14],[144,91,6],9,2,ivory)
  for(const x of [-66,66])screw(tray,[x,-36,17],2.26)
  for(const x of [-22,22])disk(tray,[x,0,24],19,15,'#bdc9c4')
  for(const x of [-22,22])disk(tray,[x,0,31],16,3,ivory)
  for(let i=0;i<2;i++){
    const r=23+i*4.25
    const pts:P[]=[[0,-r,22],[22,-r,22],[22+r,-r,22],[22+r,r,22],[-22-r,r,22],[-22-r,-r,22],[0,-r,22]]
    pipe(tray,pts,1.83,jacket,fibre,31)
  }
  for(const s of [-1,1])box(tray,[s*48,0,31],[21,7,5],ivory,1.6)
  box(tray,[-12,-25,23],[37,8,6],steel,.96)
  for(const s of [-1,1])box(tray,[-12+15*s,-25,23],[4,9,9],'#6b9f9a',.75)
  // Four labelled wall drops after the return LAN cable.
  const patch=group(g,[122,-149,0],data)
  panel(patch,[0,0,22],[154,57,24],6,2,'#a5b1b0')
  panel(patch,[0,0,34],[145,51,9],5,2,ivory)
  for(let i=0;i<4;i++){
    const x=(i-1.5)*34
    box(patch,[x,6,40.5],[27,24,11],ink,2.22)
    box(patch,[x,6,46.4],[20,14,2.5],'#4b595b',.67)
    box(patch,[x,10,48.5],[12,19,8],ivory,1.52)
    rod(patch,[x,18,48.5],[x,25,48.5],4.87,'#cdd7ce')
    for(let t=0;t<3;t++)rod(patch,[x,16+t*2.1,48.5],[x,17+t*2.1,48.5],5.38,ivory)
  }
  legends(patch,0,-15,38.68,['01','02','03','04'],34)
}

export function cabinet(j:Journey):Assembly {
  const root=body('media'),g=group(root)
  enclosure(g);splice(g)
  const ont=group(g,[-119,42,0],'ont'),sw=group(g,[113,21,0],'switch')
  const a=casework(ont,true),b=casework(sw,false)
  const lights=opticalUnit(ont),ports=switchUnit(sw)
  const edge:P=[-185,-66,35]
  const routes:Path[]=[
    {points:[[-245,157,8],[-245,157,29],[-245,-149,29],[-193,-149,33]],r:2.21,bend:22},
    {points:[[-173,-149,34],[-110,-149,34],[-110,-92,35],[-185,-92,35],edge],r:2.15,bend:27},
    {points:[[-185,-66,35],[-185,-18,35],[-185,10,44]],r:1.8},
    {points:[[-185,10,44],[-185,47,43],[-124,47,41],[-113,47,41],[-113,8,40],[-113,-38,35]],r:1.7},
    {points:[[-113,-38,35],[-113,-69,35],[-57,-69,35],[-57,-157,35],[-57,-157,8]],r:3.82,bend:23},
    {points:[[8,-157,8],[8,-157,35],[8,-97,35],[45,-97,35],[45,-58,35]],r:3.82,bend:24},
  ]
  for(let i=0;i<4;i++){
    const x=79+i*34
    routes.push({points:[[x,-59,35],[x,-86,35],[x-8,-99,48.5],[x-8,-124,48.5]],r:3.44})
  }
  // Switched traffic to drop 01 (the TV) is separate from the wireless phone.
  const insideSwitch=routes.push({points:[[45,-59,35],[45,-7,39],[45,10,39],[73,10,39],[88,32,40],
    [113,32,40],[113,8,40],[79,8,39],[79,-59,35]],r:1.9,bend:9})-1
  for(const [i,{points,r,bend}] of routes.entries()){
    if(i===2||i===3||i===insideSwitch)continue
    pipe(g,points,r,i===0?'#c9c5b4':i===1?jacket:i===4?wan:i===5?lan:ivory,i<2?fibre:data,bend??16,12)
  }
  for(const [x,y] of [[-245,157],[-57,-157],[8,-157]]){
    disk(g,[x,y,11],10.4,3.7,ink)
    disk(g,[x,y,13],7.67,2.4,steel)
  }
  for(const y of [115,46,-46])box(g,[-245,y,29],[12,8,7.34],ivory,1.43)
  // Barrel outputs return along separate sides of the tray.
  pipe(g,[[70,112,37],[70,91,37],[-2,91,37],[-2,-81,34],[-41,-81,35],[-41,-59,35]],2.45,'#242f36','ont',19)
  pipe(g,[[170,112,37],[170,96,37],[231,96,37],[231,-85,37],[201,-85,35],[201,-58,35]],2.45,'#242f36','switch',18)
  bake(g)
  const ah=group(root,[-119,42,0],'ont'),bh=group(root,[113,21,0],'switch')
  ah.add(a);bh.add(b)
  const openA=opening(),openB=opening()
  const flow=traffic(root,routes,[
    [0,1,blue],[1,1,blue],[2,1,blue],[3,1,blue],[4,1,blue],[5,1,blue],[6,1,blue],[insideSwitch,1,blue],
    [0,-1,purple,.58],[1,-1,purple,.58],[2,-1,purple,.58],[3,-1,purple,.58],[4,-1,purple,.58],
  ])
  return {root,update(v){
    root.position.fromArray(j.layout.p.media)
    const covers=(id:string)=>j.detail==='open'&&(v.focus===id||v.focus==='media')||j.detail!=='case'&&v.focus===id
    const show=openA(v,covers('ont'))
    a.rotation.x=-2.08*show
    const showSwitch=openB(v,covers('switch'))
    b.rotation.x=-2.055*showSwitch
    const n=j.net,t=v.time,ok=n.ont&&n.fiber,wire=n.router&&n.ont,lanLink=n.router&&j.e.switchPowered
    led(lights[0],n.ont)
    led(lights[1],ok)
    led(lights[2],n.ont&&!n.fiber,'#ef553b',1+.76*Math.cos(t*6.8))
    led(lights[3],wire,mint,1.05+.68*Math.cos(t*11.2))
    for(let i=0;i<5;i++){
      const powered=i===0?lanLink:i===1&&v.powered.tv&&j.e.switchPowered
      led(ports[i],powered,i?'#ffca65':mint,1.03+.59*Math.cos(t*12+i*2))
    }
    const active=ok&&wire,downstream=active&&lanLink&&v.powered.tv
    const activeRoutes=[ok,ok,ok&&show>.53,active&&show>.53,active,downstream,downstream]
    activeRoutes[insideSwitch]=showSwitch>.5&&downstream
    flow(t,activeRoutes)
  }}
}
