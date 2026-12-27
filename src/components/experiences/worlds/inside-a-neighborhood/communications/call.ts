import * as T from 'three'
import type { Journey } from '../journey'
import type { Assembly } from '../plan'
import { bake, ball, box, group, mat, mesh, rod } from '../kit'
import { aperture, body, canvas, disk, ink, ivory, led, live, mint, panel, screw, tau } from './forms'

function chime(g:T.Group,x:number,y:number,z:number,r:number,finish:T.Material){
  const s=new T.Shape()
  s.moveTo(-.77,-.41);s.quadraticCurveTo(-.55,-.17,-.55,.12)
  s.bezierCurveTo(-.55,.91,.55,.91,.55,.12)
  s.quadraticCurveTo(.55,-.17,.77,-.41);s.closePath()
  mesh(g,new T.ShapeGeometry(s),finish,[x,y,z]).scale.setScalar(r)
  disk(g,[x,y-.57*r,z],.145*r,.18,finish)
  disk(g,[x,y+.694*r,z],.115*r,.18,finish)
}

export function bell(j:Journey):Assembly {
  const root=body('bell')
  root.position.fromArray(j.layout.p.bell)
  root.rotation.y=Math.PI
  const g=group(root),metal=mat('#ae885b',.29,.57),graphite=mat('#28333d',.28,.52)
  panel(g,[0,0,-26],[213,531,56],16,4,graphite)
  for(const x of [-101,101])box(g,[x,0,2.2],[2.7,498,1.2],ink)
  panel(g,[0,0,26],[190,328,79],15,6,metal)
  panel(g,[0,0,65],[181,318,4],12,1.3,mat('#d0ad78',.32,.51))
  for(const x of [-78,78])for(const y of [-145,145])screw(g,[x,y,67],3.01)
  panel(g,[0,43,70],[151,159,9],14,4,'#171c23')
  panel(g,[0,43,75],[143,152,3.3],11,1.49,mat('#0d161d',.15,.49))
  const lens=mat('#154658',.09,.57)
  disk(g,[0,66,77],35,4,'#373e42',48)
  disk(g,[0,66,79],32,4,'#0c1115',48)
  for(let i=0;i<4;i++){
    const ring=mesh(g,new T.TorusGeometry(28-i*2.4,.74,6,46),i===0?metal:graphite,[0,66,81+i*.2])
    ring.castShadow=false
  }
  ball(g,[0,66,82],[37,37,9],lens,undefined,28)
  disk(g,[0,66,86],12.7,2.6,mat('#080d10',.23,.44),36)
  ball(g,[0,66,87],[17,17,4],'#111f2c',undefined,18)
  ball(g,[-5,72,88],[6,4,2],'#98baca')
  ball(g,[5,62,89],[2.2,2.2,1],'#6d9fb3')
  for(const x of [-49,49]) {
    disk(g,[x,65,77],5.1,1.22,graphite)
    disk(g,[x,65,77.9],3.75,1.8,'#1e2b41')
  }
  const indicator=live()
  aperture(g,[0,110,77],1.38,indicator)
  for(let i=-8;i<=8;i++)for(let k=0;k<4;k++){
    const x=i*6.1+(k%2)*2.97
    disk(g,[x,5.5-k*6.15,76.82],1.95,.29,'#293742',10)
    disk(g,[x,5.3-k*6.15,77.01],1.37,.2,'#03070a',10)
  }
  const lamp=live(),button=group(root,[0,-95,72])
  disk(g,[0,-95,68],40,3,metal,52)
  disk(g,[0,-95,70],37,4,'#253137',52)
  disk(g,[0,-95,72],34,3,lamp,52)
  disk(button,[0,0,2],30,7,graphite,52)
  disk(button,[0,0,5],27.8,3,ink,52)
  chime(button,0,0,6.7,17,lamp)
  bake(g);bake(button)
  return {root,update(v){
    const active=j.track==='call'&&v.progress<=.06
    button.position.z=72-(active?2.42:0)
    led(indicator,j.net.lan)
    led(lamp,j.net.lan,active?mint:'#ffd999',.91+.46*Math.sin(v.time*3.1))
  }}
}

/** Invented visitor, courtyard and parcel, redrawn in the indoor unit's video texture. */
function caller(){
  const {ctx:c,map}=canvas(640,360)
  map.generateMipmaps=false;map.minFilter=T.LinearFilter
  const oval=(x:number,y:number,a:number,b:number,col:string,angle=0)=>{
    c.fillStyle=col;c.beginPath();c.ellipse(x,y,a,b,angle,0,tau);c.fill()
  }
  const fill=(d:string,col:string)=>{c.fillStyle=col;c.fill(new Path2D(d))}
  const rect=(x:number,y:number,w:number,h:number,col:string)=>{c.fillStyle=col;c.fillRect(x,y,w,h)}
  const base=document.createElement('canvas')
  base.width=640;base.height=360
  const grad=c.createLinearGradient(0,0,0,360)
  grad.addColorStop(0,'#9fbec0');grad.addColorStop(1,'#fff2c7')
  c.fillStyle=grad;c.fillRect(0,0,640,360)
  for(let i=0;i<3;i++){
    const x=[24,436,556][i]
    rect(x,-90,99,288,'#e6dfce')
    for(let k=0;k<7;k++){
      rect(x+8,-8+k*30,78,21,'#688084')
      for(let t=0;t<5;t++)rect(x+9+t*17,-8+k*30,5,22,'#d2c2af')
      rect(x,-7+k*30,101,4,'#9c8d7c')
    }
  }
  rect(0,204,640,156,'#d9c8b6')
  fill('M271 214 L363 214 L651 360 L-50 360 Z','#eee4d4')
  for(let i=0;i<24;i++){
    const x=i*34-30
    rect(x,84,5,126,'#685c48')
    for(let k=0;k<8;k++)oval(x+21*Math.cos(k*13.2),123+26*Math.sin(i*7+k),34,43,
      ['#426658','#597b5e','#678358','#9baa6a'][k%4])
    oval(x,209,41,19,i%2?'#567254':'#486653')
  }
  for(const x of [10,600])rect(x,-2,31,368,'#433f38')
  rect(0,0,640,18,'#282b29')
  const b=base.getContext('2d')!
  b.filter='blur(3px)';b.drawImage(c.canvas,0,0)
  let last=-1
  return {map,paint:(time:number)=>{
    const t=Math.floor(time*15)/15
    if(t===last)return
    last=t
    c.drawImage(base,0,0)
    c.save();c.translate(6*Math.sin(.7*t),3*Math.sin(t*2))
    // Cuffed jacket and collar.
    fill('M128 371 Q138 276 182 263 L253 239 L367 236 Q483 251 504 323 L523 371 Z','#274d5e')
    fill('M232 265 L290 367 L377 262 L365 239 L254 236 Z','#f8f0d6')
    fill('M262 181 L260 252 Q310 302 348 250 L346 180 Z','#df996f')
    fill('M262 191 L260 222 Q291 266 348 230 L346 172 Z','#aa6453')
    fill('M258 232 L221 247 L199 285 L245 292 L220 316 L293 375 L310 343 Z','#ef9852')
    fill('M350 231 L401 248 L414 282 L370 291 L394 306 L334 366 L307 366 Z','#df7943')
    c.save();c.translate(304,140);c.rotate(Math.sin(t*1.26)*.045);c.translate(-304,-140)
    oval(304,125,86,94,'#302d32')
    for(const x of [228,383])oval(x,156,13,21,'#d6866d')
    fill('M234 96 Q237 60 294 62 Q363 62 379 104 L376 161 Q361 222 308 233 Q262 230 237 178 Z','#edaf88')
    fill('M224 153 Q214 91 226 67 Q253 24 328 29 Q378 30 394 96 L381 154 L353 84 Q303 114 250 104 L241 146 Z','#2b2d34')
    fill('M224 108 Q211 37 278 26 Q340 13 371 58 Q330 33 284 65 L300 50 Q264 57 224 108 Z','#474047')
    for(const x of [271,339]){
      oval(x,132,17,3.55,'#473537',x>305?.07:-.07)
      oval(x,151,5.25,t%3.79<.14?1:7,'#302631')
      oval(x-1.7,149,1.5,1.5,'#fff1db')
      oval(x,167,15,5,'#dd8c73')
    }
    fill('M303 143 L293 174 L309 177 Z','#c68163')
    fill('M281 185 Q304 198 331 183 Q308 229 281 185 Z','#763c3f')
    fill('M284 187 Q304 197 328 185 Q308 203 284 187 Z','#fcf3e6')
    c.restore()
    // Wave from the elbow and hold a wrapped parcel.
    c.save();c.translate(487,323);c.rotate(Math.sin(t*5)*.18)
    oval(0,-116,34,44,'#ea9f79')
    oval(-29,-107,11,33,'#efaa83',-.72)
    for(let k=0;k<4;k++)oval(-21+15*k,-150+Math.abs(1-k)*7,8.3,35,'#efad85',(k-1.5)*.124)
    rect(-21,-97,44,49,'#e39b74');rect(-31,-77,66,99,'#ef914c');rect(-30,-77,65,16,'#cb693e')
    c.restore()
    c.translate(81,300);c.rotate(-.13)
    rect(0,0,161,101,'#bf7444');rect(0,0,161,21,'#dd9b5e');rect(58,0,40,101,'#ecb47b')
    c.restore()
    rect(0,313,640,47,'#091f2c63')
    oval(29,337,7,7,mint)
    for(let i=0;i<14;i++) {
      const h=3+19*Math.abs(Math.cos(t*4+i*.5)*Math.sin(t*2+i*3))
      rect(50+i*6,337-h/2,3,h,ivory)
    }
    map.needsUpdate=true
  }}
}

export function intercom(j:Journey):Assembly {
  const root=body('intercom'),g=group(root)
  panel(g,[0,0,-1],[268,195,44],16,5,ivory)
  panel(g,[0,15,22],[242,145,7],11,2,'#c7c7bf')
  panel(g,[0,15,25],[237,139,7],9,3,mat('#141d23',.18,.45))
  const face=caller(),video=new T.MeshBasicMaterial({map:face.map})
  const glass=mat('#1e333f',.13,.54)
  panel(g,[0,15,28.56],[222,125,.7],5,.3,glass)
  const feed=panel(root,[0,15,29.1],[222,125,.58],5,.25,video)
  const light=live()
  for(let i=-1;i<=1;i++){
    const x=i*55
    panel(g,[x,-71,21.6],[34,18,3.8],5,1.61,i===0?light:'#cbc7be')
    if(!i){
      const symbol=group(g,[0,-71,23.8])
      symbol.rotation.z=.64
      box(symbol,[0,0,0],[11,2.5,.4],ivory,.19)
      for(const s of [-1,1])box(symbol,[s*5,-1.2,0],[4,4,.5],ivory,.23)
    }else{
      box(g,[x,-71,23.6],[10,1.53,.4],ink)
      if(i===1)box(g,[x,-71,23.6],[1.53,10,.38],ink)
    }
  }
  for(let k=0;k<8;k++)for(let i=0;i<3;i++)disk(g,[89+k*4,-67-i*3,21.03],.91,.27,'#8d867b',8)
  const status=live()
  aperture(g,[-103,-71,21.1],1.47,status)
  bake(g)
  return {root,update(v){
    root.position.fromArray(j.layout.p.intercom)
    feed.visible=v.bell&&j.net.intercom
    if(feed.visible)face.paint(v.time)
    led(light,feed.visible,'#168b78',.42+.21*Math.sin(v.time*7))
    led(status,v.grid,j.net.intercom?mint:'#ff9753')
  }}
}
