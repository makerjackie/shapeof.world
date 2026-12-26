import * as T from 'three'
import { bake, box, group, mat, mesh } from '../kit'
import { aperture, body, canvas, disk, led, live, panel, screw, tau } from '../communications/forms'
import type { Journey } from '../journey'
import type { Assembly } from '../plan'

/** A fictional, read-only annunciator. No real site, zone codes or controls. */
function display(g:T.Group) {
  const {ctx:c,map}=canvas(768,336)
  const lcd=mesh(g,new T.PlaneGeometry(288,126),new T.MeshBasicMaterial({map}),[-39,19,69.1])
  lcd.castShadow=false;lcd.receiveShadow=false
  c.lineCap='round';c.lineJoin='round'
  const line=(d:string,w:number,col:string)=>{
    c.strokeStyle=col;c.lineWidth=w;c.stroke(new Path2D(d))
  }
  const ring=(x:number,y:number,r:number,col:string,w:number)=>{
    c.beginPath();c.arc(x,y,r,0,tau);c.lineWidth=w;c.strokeStyle=col;c.stroke()
  }
  let previous=-1
  return (powered:boolean,received:boolean)=>{
    const state=powered?received?2:1:0
    if(previous===state)return
    previous=state
    map.needsUpdate=true
    const bg=c.createLinearGradient(0,0,768,336)
    bg.addColorStop(0,powered?'#193746':'#172630')
    bg.addColorStop(1,powered?'#08141e':'#101b23')
    c.fillStyle=bg;c.fillRect(0,0,768,336)
    if(!powered)return
    const accent=received?'#ff674e':'#73e1c2'
    const pale='#d1e4e9'
    c.fillStyle='#2d4450'
    for(let i=18;i<768;i+=24)for(let k=18;k<336;k+=24)c.fillRect(i,k,2,2)
    // The detector silhouette matches the rim and two horizontal vents.
    line('M89 105 H255 M94 125 H250 L235 167 Q233 181 218 184 H126 Q111 181 109 167 Z',10,pale)
    for(let i=0;i<8;i++)line('M'+(124+14*i)+' 148 h5',6,pale)
    line('M160 172 h24',8,accent)
    for(let i=0;i<3;i++){
      c.save();c.translate(129+i*42,201)
      line('M0 54 C-21 36 21 20 0 0',7,received?accent:'#385462')
      c.restore()
    }
    c.setLineDash([8,21])
    line('M290 167 H447',7,received?accent:'#567481')
    c.setLineDash([])
    line('M438 146 L463 167 L438 188',8,received?accent:'#567481')
    ring(608,168,98,'#42606b',3)
    ring(608,168,86,accent,9)
    if(received){
      line('M608 117 L608 179 M608 210 L608 213',18,'#ffd3b8')
    }else line('M566 165 L596 194 L649 140',14,accent)
  }
}

export function alarmPanel(j:Journey):Assembly {
  const root=body('alarmPanel'),g=group(root)
  const red=mat('#ab3730',.39,.31),rim=mat('#692724',.42,.41)
  const edge=mat('#72241d',.36,.51),steel=mat('#797d7c',.31,.72)
  const fascia=mat('#27323b',.42,.36),black=mat('#131e25',.25,.49)
  panel(g,[0,0,-6],[477,323,104],9,3,rim)
  panel(g,[0,0,41],[475,321,9],8,2,black)
  panel(g,[0,0,52],[480,326,17],8,3.8,red)
  for(const sign of [-1,1]){
    for(const y of [-97,97]){
      box(g,[sign*236,y,39],[9,50,9],steel,2.5)
      for(let i=0;i<4;i++)box(g,[sign*238,y-15+i*9,-10],[2.16,3.55,47],edge,1.4)
    }
    for(const y of [-144,144])screw(g,[sign*217,y,60.6],3.83)
  }
  panel(g,[0,18,61.6],[407,186,6],10,2,edge)
  panel(g,[0,18,64.5],[403,182,5],9,1.7,fascia)
  panel(g,[-39,19,67],[304,141,3.96],6,1.46,black)
  const screen=display(g)
  const received=live(),supply=live()
  for(const [y,light] of [[48,received],[-11,supply]] as const){
    disk(g,[157,y,68],15,3,steel,36)
    aperture(g,[157,y,69.5],10.8,light)
  }
  // Narrow stamped sound slots with a dark acoustic backing.
  for(let i=0;i<19;i++){
    const x=i*9.6-86
    panel(g,[x,-112,60.62],[4.8,25,1.23],2.4,.45,edge)
    panel(g,[x,-111,61.15],[3.8,23,.62],1.9,.23,'#271f20')
  }
  bake(g)
  return {root,update(v){
    const on=j.alarmOn
    screen(v.emergency,on)
    led(received,on,'#ff2b10',1.8+1.34*Math.sin(v.time*tau))
    led(supply,v.emergency,'#5ad7ae',1.23)
  }}
}
