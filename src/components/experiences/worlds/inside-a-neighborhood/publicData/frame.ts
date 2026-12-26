import * as T from 'three'
import { canvas, tau } from '../communications/forms'
import { smooth } from '../model'

/** A synthetic miniature arriving from the road. No camera, plate or identifying information. */
export function arrivalFrame() {
  const {ctx:c,map}=canvas(384,224)
  const sensor=canvas(192,112)
  for(const tex of [map,sensor.map]){
    tex.generateMipmaps=false;tex.minFilter=T.LinearFilter
  }
  const gradient=(a:number,b:number,colors:string[])=>{
    const x=c.createLinearGradient(0,a,0,b)
    colors.forEach((col,i)=>x.addColorStop(i/(colors.length-1),col))
    return x
  }
  const rect=(x:number,y:number,w:number,h:number,ink:string|CanvasGradient,r=0)=>{
    c.fillStyle=ink;c.beginPath();c.roundRect(x,y,w,h,r);c.fill()
  }
  const shape=(s:string,ink:string|CanvasGradient)=>{
    c.fillStyle=ink;c.fill(new Path2D(s))
  }
  const landscape=document.createElement('canvas')
  landscape.width=384;landscape.height=224
  rect(0,0,384,224,gradient(0,224,['#8ebcc2','#dfd4bf','#739597']))
  for(let i=0;i<9;i++){
    const x=i*47-13,y=-32+(i*41)%73
    rect(x,y,39,115,'#ddddc6')
    for(let j=0;j<7;j++)rect(x+3,y+14*j,26,9,'#709196')
    rect(x+30,y,3,108,'#a6b5ad')
  }
  for(let i=0;i<22;i++){
    const x=i*21-28
    rect(x,64,4,50,'#634d41')
    c.beginPath();c.ellipse(x,64+10*Math.sin(i*12.1),31,39,0,0,tau)
    c.fillStyle=['#35645a','#45684b','#758c5b','#548379'][i%4];c.fill()
  }
  rect(0,95,384,85,'#628470')
  shape('M90 90 L282 90 L510 224 L-131 224Z',gradient(90,224,['#6a777b','#414b4d']))
  shape('M87 90 L94 90 L-82 224 L-131 224 Z M275 90 L281 90 L511 224 L462 224 Z','#e6d8b7')
  for(const x of [68,310]){
    rect(x,62,9,43,'#ffd877',2)
    rect(x,69,9,10,'#514f45')
  }
  const base=landscape.getContext('2d')!
  base.filter='blur(2px)';base.drawImage(c.canvas,0,0)
  const car=document.createElement('canvas')
  car.width=256;car.height=156
  c.clearRect(0,0,384,224)
  c.fillStyle='#1323268c';c.beginPath();c.ellipse(128,137,128,18,0,0,tau);c.fill()
  for(const x of [26,194])rect(x,78,36,66,'#18222b',10)
  for(const x of [5,212])rect(x,47,39,17,'#273a45',8)
  shape('M18 108 Q13 75 38 57 L58 15 Q61 5 79 4 Q128 0 177 4 Q195 5 198 15 L218 57 Q243 75 238 108 L232 127 Q128 135 24 127 Z',gradient(0,128,['#fffff1','#cbd9db','#fbf8f0','#b0c5ce','#77949b']))
  shape('M47 56 L66 16 Q69 11 78 10 Q129 6 176 10 Q186 11 190 16 L209 56 Q129 46 47 56Z',gradient(10,57,['#496975','#162935']))
  shape('M72 12 L109 10 L82 51 L50 55Z M123 9 L139 9 L113 50 L100 50Z','#91b7c338')
  shape('M18 87 L77 96 Q132 99 180 96 L238 87 L230 118 L191 126 L65 126 L26 118 Z','#273742')
  shape('M26 75 L82 84 L91 94 L36 87 Z M230 75 L174 84 L165 94 L220 87 Z','#fffad2')
  rect(59,114,138,3,'#71848a',1.5)
  car.getContext('2d')!.drawImage(c.canvas,0,0)
  let last=-1,connected=false
  return {map,raw:sensor.map,paint(time:number,online:boolean) {
    const t=Math.floor(time*18)
    if(t===last&&online===connected)return
    last=t;connected=online
    const u=(t%81)/81,scale=.32+.72*smooth(u,0,.49)
    c.drawImage(landscape,0,0)
    c.save()
    c.translate(192,96+24*scale)
    c.scale(scale,scale);c.drawImage(car,-128,-77);c.restore()
    // The image plane ends at the sensor. Only the processor gets the event annotation.
    sensor.ctx.drawImage(c.canvas,0,0,192,112)
    sensor.map.needsUpdate=true
    c.fillStyle='#02192726'
    for(let i=1;i<224;i+=5)c.fillRect(0,i,384,1)
    if(u>.31){
      const col=u>.58?'#75ffd0':'#fff0a0'
      const w=136*scale,h=84*scale
      c.strokeStyle=col;c.lineWidth=5;c.lineCap='round'
      c.save();c.translate(192,96+24*scale)
      for(const s of [-1,1])for(const m of [-1,1]){
        c.beginPath();c.moveTo(s*w,m*(h-18));c.lineTo(s*w,m*h);c.lineTo(s*(w-18),m*h);c.stroke()
      }
      if(u<.58)rect(-w,2*h*smooth(u,.31,.58)-h,2*w,3,col)
      c.restore()
    }
    if(u>.62){
      const f=smooth(u,.62,.73),accent=online?'#85efd4':'#ffc579'
      c.save();c.globalAlpha=f
      rect(0,0,384,224,'#092435ef')
      c.strokeStyle=accent;c.lineCap='round';c.lineJoin='round';c.lineWidth=11
      c.stroke(new Path2D('M43 157 L43 108 L79 57 L174 57 L209 108 L209 157 Z M48 109 H204 M66 158 V172 M185 158 V172'))
      for(const x of [64,165])rect(x,127,23,10,accent,3)
      if(online)for(let i=0;i<3;i++){
        c.globalAlpha=f*(.35+.65*Math.pow(Math.cos((u-.62)*12-i*.94),2))
        const x=252+i*36
        c.beginPath();c.moveTo(x,84);c.lineTo(x+22,112);c.lineTo(x,140);c.stroke()
      }
      else for(const x of [267,306])rect(x,78,14,68,accent,6)
      c.restore()
    }
    if(u>.91)rect(0,0,384,224,'rgba(17,40,44,'+smooth(u,.91,1)+')')
    map.needsUpdate=true
  }}
}
