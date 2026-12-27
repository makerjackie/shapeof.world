import * as T from 'three'
import { bake, box, group, mat, pipe, rod } from '../kit'
import type { Journey } from '../journey'
import type { Assembly } from '../plan'
import { bone, brass, carbon, fastener, lead, plate, porcelain, print, slate, steel, type, type Host } from './forms'

function casework(g:Host) {
  const navy=mat(0x1a4050,.35)
  plate(g,[0,87,-28],[29,29,5],4,.81,steel,[[0,4,8.6,13.5,4.3]])
  plate(g,[0,1,-14],[116,176,27],8.3,1.8,slate)
  const back=group(g,[0,0,-27.5])
  back.rotation.y=Math.PI
  plate(back,[0,-4,.65],[107,159,2.2],6,.64,lead,[[0,0,98,149,5]])
  for(const s of [-1,1]){
    box(back,[s*39,1,1.6],[4,116,3.41],slate,.51)
    for(const t of [-1,1]){
      rod(back,[s*41,t*65,-.2],[s*41,t*65,1.4],5.2,carbon)
      fastener(back,s*41,t*65,1.2,3.26)
    }
    plate(back,[s*23.5,-10,.71],[31,50,1.8],3,.52,lead,[[0,0,26,45,2]])
  }
  for(let n=0;n<8;n++)box(back,[0,29+n*4.6,.77],[44-2*n,1.7,2.7],carbon,.58)
  plate(g,[0,1,1.27],[114.8,174.5,6.1],8.6,1.7,lead)
  plate(g,[0,24,18.4],[114,128,32.1],8.5,2.2,porcelain)
  plate(g,[0,53,34.4],[105.8,60,4.5],6.6,1.7,navy)
  plate(g,[0,54,36.9],[97.8,48,2.6],4.9,.93,steel)
  plate(g,[0,54,38.4],[94.8,45,2.4],3.6,.66,carbon)
  plate(g,[0,54,39.4],[91.4,41.8,1.34],2.8,.52,0xc3ccb2)
  for(const s of [-1,1]) {
    box(g,[s*54.3,16,6],[3.7,132,8.7],bone,1.33)
    for(let i=0;i<9;i++)box(g,[s*56.87,-3+i*8,7.6],[1.35,4.05,14],lead,.5)
    rod(g,[s*48,-27,32],[s*48,-27,34.78],4.61,slate)
    fastener(g,s*48,-27,34.93,3.35)
  }
  // Optical readout, two lenses, and the button on a sealed display.
  rod(g,[-37,6,33.5],[-37,6,36.4],11.95,steel,undefined,40)
  rod(g,[-37,6,36.25],[-37,6,37.88],10.37,lead,undefined,40)
  rod(g,[-37,6,37.7],[-37,6,38.2],8.86,navy,undefined,40)
  for(const s of [-1,1]){
    const x=-37+s*3.28
    rod(g,[x,6,38.2],[x,6,38.9],2.86,brass,undefined,24)
    rod(g,[x,6,38.8],[x,6,39.43],2.29,carbon,undefined,24)
    rod(g,[x-.65,6.68,39.43],[x-.65,6.68,39.53],.56,lead)
  }
  plate(g,[38,7,34.7],[17,19,3.7],4,.81,navy)
  plate(g,[38,7,37],[13.95,15.5,3.1],3.8,.78,steel)
  const caret=group(g,[38,7,38.5])
  for(const t of [-1,1])box(caret,[0,1.98*t,.16],[6.35,1.55,.39],navy).rotation.z=t*-.72
  box(g,[0,-12,34.56],[93,1.34,.61],steel,.21)
  print(g,[3,10,34.57],46,21,384,c=>{
    type(c,'220 V ~ 50 Hz',23,6,5.4)
    type(c,'kWh',13.7,15.4,5.14,'#34495b',700)
  })
  rod(g,[14,5,34.3],[14,5,35.8],3.23,slate,undefined,24)
  print(g,[-2,-25.4,34.73],74,20,512,c=>{
    c.fillStyle='#314251'
    let x=3.21
    for(let i=0;i<69;i++) {
      const width=.26+(.073*i%1.02)
      if(i%2===0)c.fillRect(x,1.32,width,i%10===0?11.4:9.4)
      x+=width+.22
    }
    type(c,'0 4 2 7   3 1 9 2   7 5 0 6',37.5,16,4.4,'#455d63',600)
  })
  // Amber inspection seal over a covered terminal compartment, no live terminals shown.
  plate(g,[0,-61,17],[114,47,32],6.1,1.66,slate)
  plate(g,[0,-61,28.2],[113,46,14.8],5.47,2.59,bone)
  plate(g,[0,-61,35.55],[108,40,4.4],4.3,1.1,navy)
  for(let n=0;n<10;n++) {
    const x=(n-5)*9.25
    box(g,[x,-61,37.9],[3.33,27.8,1.43],0x3b5c66,.62)
  }
  for(const i of [-1,1]){
    const x=i*23
    rod(g,[x,-84,15],[x,-78,15],9.82,navy,undefined,24)
    rod(g,[x,-100,15],[x,-83,15],6.95,carbon,undefined,20)
    for(let n=0;n<4;n++)rod(g,[x,-83-n*2.7,15],[x,-84.45-n*2.7,15],8.21,lead,undefined,20)
  }
  plate(g,[-24,-59,39.2],[29.5,28.1,2.53],4,.57,navy)
  print(g,[-24,-59,40.63],26,25,144,c=>{
    c.fillStyle='#ffcc70';c.strokeStyle='#18282e';c.lineJoin='round';c.lineWidth=1.4
    c.beginPath();c.moveTo(13,1.9);c.lineTo(1.6,22.9);c.lineTo(24.4,22.9);c.closePath();c.fill();c.stroke()
    c.fillStyle='#17262b'
    c.beginPath();c.moveTo(13.41,7);c.lineTo(9.52,15);c.lineTo(13.09,15);c.lineTo(11.91,20.9)
    c.lineTo(17,12.88);c.lineTo(13.3,12.88);c.lineTo(16.17,7);c.closePath();c.fill()
  })
  const seal=group(g,[36,-58,39])
  fastener(seal,0,0,1,4.7)
  pipe(seal,[[-2,0,3],[-4,-9,6],[5,-13,8],[10,-4,8],[7,3,4],[1.2,1,3]],.48,steel,undefined,3)
  rod(seal,[4,-12,5],[4,-12,10],5.1,0xd68244,undefined,24)
  rod(seal,[4,-12,9.9],[4,-12,10.4],3.32,brass,undefined,16)
  box(seal,[4,-12,10.6],[1.7,4.11,.5],0xbd662a,.21).rotation.z=.57
}

// Recessed seven-segment glass, composed from vector segments so readings can zoom.
const digits=[0x3f,0x06,0x5b,0x4f,0x66,0x6d,0x7d,0x07,0x7f,0x6f]
function numberRow(c:CanvasRenderingContext2D,value:string,x:number,y:number,h:number) {
  c.save()
  c.translate(x,y);c.scale(h/20,h/20);c.transform(1,0,-.041,1,0,0)
  for(const ch of value) {
    if(ch==='.'){c.fillStyle='#122925';c.fillRect(-1.38,17.36,2.3,2.35);c.translate(3.3,0);continue}
    const mask=ch===' '?0:digits[Number(ch)]
    const segments=[[0,0],[8,1],[8,10],[0,18],[0,10],[0,1],[0,9]]
    for(const [i,[u,v]] of segments.entries()){
      const lit=(mask&(1<<i))!==0
      c.fillStyle=lit?'#122925':'rgba(48,62,33,.053)'
      c.save()
      c.translate(u+1,v+1)
      if(i!==0&&i!==3&&i!==6)c.rotate(Math.PI/2)
      c.beginPath();c.moveTo(.1,0);c.lineTo(1.08,-.88);c.lineTo(6.92,-.88)
      c.lineTo(7.9,0);c.lineTo(6.92,.88);c.lineTo(1.08,.88);c.closePath();c.fill()
      c.restore()
    }
    c.translate(12.6,0)
  }
  c.restore()
}

export function meter(j:Journey):Assembly {
  const root=new T.Group()
  root.userData.pick='meterPower'
  const body=group(root)
  casework(body)
  const {c,map,material}=print(body,[0,54,40.17],90,40,768,()=>{})
  material.emissiveMap=map;material.emissive.set(0xffffff)
  const lamp=mat(0x783330,.28,0,{emissive:0xff4816})
  lamp.userData.live=true
  rod(body,[14,5,35.78],[14,5,37.2],2.52,lamp,undefined,20)
  bake(body)
  let last=''
  return {
    root,
    update(){
      const {e,d}=j
      const energy=d.kwh.toFixed(4)
      const key=[energy,e.watts,e.feed.grid].join('/')
      if(key===last)return
      last=key
      c.clearRect(0,0,90,40)
      lamp.emissiveIntensity=e.watts>0?1.8:0
      material.emissiveIntensity=e.feed.grid?.42:0
      if(e.feed.grid) {
        const display=energy.padStart(8,'0')
        c.save();c.scale(Math.min(.9,7.12/display.length),1)
        numberRow(c,display,4.2,3.1,15.8)
        c.restore()
        type(c,'kWh',80,15,6.51,'#19352f',600)
        c.fillStyle='#526459';c.fillRect(3.6,21.1,82.7,.4)
        numberRow(c,String(e.watts).padStart(5,' '),33.4,24,12.41)
        type(c,'W',80,33.3,7.09,'#19352f',700)
        c.lineWidth=.92;c.strokeStyle='#354d48'
        c.beginPath();c.moveTo(6,31);c.bezierCurveTo(9,20,13,42,17,31);c.stroke()
      }
      map.needsUpdate=true
    },
  }
}
