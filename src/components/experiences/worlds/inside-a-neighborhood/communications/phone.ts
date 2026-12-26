import * as T from 'three'
import type { Journey } from '../journey'
import type { Assembly } from '../plan'
import { bake, box, group, mat, rod, shade } from '../kit'
import { body, canvas, disk, ink, panel, tau } from './forms'

/** A small moving print of the sunset shown on the television. Nothing leaves the page. */
function film(){
  const {ctx:c,map}=canvas(768,372)
  map.generateMipmaps=false;map.minFilter=T.LinearFilter
  const base=document.createElement('canvas')
  base.width=768;base.height=372
  const b=base.getContext('2d')!
  function gradient(ctx:CanvasRenderingContext2D,y:number,h:number,stops:string[]) {
    const g=ctx.createLinearGradient(0,y,0,y+h)
    stops.forEach((col,i)=>g.addColorStop(i/(stops.length-1),col));return g
  }
  b.fillStyle=gradient(b,0,299,['#205c80','#7f97ab','#f2b08c','#ffab70'])
  b.fillRect(0,0,768,372)
  const glow=b.createRadialGradient(519,132,50,519,132,227)
  glow.addColorStop(0,'#ffbe79b0');glow.addColorStop(1,'#ffba7000')
  b.fillStyle=glow;b.fillRect(0,0,768,372)
  b.fillStyle='#ffeec0';b.beginPath();b.arc(519,127,49,0,tau);b.fill()
  for(let j=0;j<5;j++){
    b.fillStyle=['#c28d85','#987e80','#645f73','#3b5265','#214151'][j]
    b.beginPath();b.moveTo(0,285)
    for(let x=0;x<=768;x+=2){
      const k=x/768,y=183+j*28-36*Math.cos(k*7.5+j*1.7)-13*Math.cos(k*17+j*3)-5*Math.sin(k*54+j*1.3)-2*Math.cos(k*156)
      b.lineTo(x,Math.min(274+j*2,y))
    }
    b.lineTo(768,285);b.fill()
  }
  b.fillStyle=gradient(b,280,92,['#ba8880','#567084','#144359'])
  b.fillRect(0,281,768,92)
  const curtain=gradient(b,0,363,['#0e1c3d61','#0a374000','#0a374000','#04132280'])
  const ring=(x:number,y:number,r:number)=>{c.beginPath();c.arc(x,y,r,0,tau);c.fill()}
  let previous=''
  return {map,paint:(time:number,playing:boolean,loading:boolean,online:boolean,wifi:boolean)=>{
    const t=playing||loading?Math.floor(time*18)/18:0
    const key=[t,playing,loading,online,wifi].join()
    if(key===previous)return
    previous=key;c.drawImage(base,0,0)
    for(let i=0;i<330;i++){
      const x=(i*79.68+38*Math.sin(i*2+.7*t)+60)%773,y=283+((i*39.23)%89),r=.25+.75*(y-280)/92
      const lit=Math.abs(x-519)<(14+49*r+22*Math.cos(i*3+t))
      c.fillStyle=lit?'#ffdf9e':'#8ea7b9';c.globalAlpha=(lit?.72:.28)+.16*Math.cos(i+t*2)
      c.fillRect(x,y,r*(lit?30:44),1.6*r)
    }
    c.globalAlpha=1
    for(let i=0;i<7;i++) {
      const x=223-18*i+174*Math.sin(t*.11+i*.019),y=75+11*Math.sin(t*.9-i)+i*3,d=7*Math.cos(3*t-i)
      c.strokeStyle='#243745';c.lineWidth=2.7
      c.beginPath();c.moveTo(x-8,y-d);c.quadraticCurveTo(x-4,y-d,x,y);c.quadraticCurveTo(x+3,y-d,x+8,y-d);c.stroke()
    }
    c.save();c.translate(205+172*Math.sin(t*.148),301+1.2*Math.cos(t*3))
    c.fillStyle='#182d38';c.beginPath();c.moveTo(-40,-1);c.lineTo(38,-4);c.lineTo(27,5);c.lineTo(-29,5);c.fill()
    c.fillRect(-2,-72,2,72);c.fillStyle='#ffe9ca'
    c.beginPath();c.moveTo(-4,-70);c.quadraticCurveTo(-25,-45,-30,-8);c.lineTo(-4,-8);c.fill()
    c.fillStyle='#e28860';c.beginPath();c.moveTo(1,-62);c.lineTo(26,-9);c.lineTo(1,-9);c.fill()
    c.restore()
    c.fillStyle=curtain;c.fillRect(0,0,768,372)
    c.fillStyle='#ffffff57';c.fillRect(43,344,674,3)
    const elapsed=playing?(time*.044)%1:.019
    c.fillStyle='#fbf9ee';c.fillRect(43,344,674*elapsed,3);ring(43+674*elapsed,345,5)
    c.fillStyle=online?'#fffff4':'#ffd397';c.strokeStyle=c.fillStyle
    ring(688,45,3)
    for(const r of [9,16,23]){
      c.lineWidth=3.6;c.beginPath();c.arc(688,45,r,-2.4,-.74);c.stroke()
    }
    if(!wifi){c.beginPath();c.moveTo(667,18);c.lineTo(702,49);c.stroke()}
    c.fillRect(719,26,20,11);c.fillRect(741,29,2,5)
    if(!playing){
      c.fillStyle='#091f3190';ring(384,186,54)
      c.strokeStyle=online?'#fffefa':'#ffc080';c.lineWidth=3
      const a=loading?t*4:0
      c.beginPath();c.arc(384,186,54,a,a+(loading?4:tau));c.stroke()
      c.fillStyle=c.strokeStyle
      if(!online){
        c.fillRect(380,161,8,30);ring(384,205,5)
      }else if(!loading){
        c.beginPath();c.moveTo(373,161);c.lineTo(410,186);c.lineTo(373,211);c.fill()
      }
    }
    map.needsUpdate=true
  }}
}

export function phone(j:Journey):Assembly {
  const root=body('phone'),set=group(root),casework=group(root)
  const leather=mat('#744127',.74,.03)
  const {ctx,map}=canvas(256,256)
  const noise=ctx.createImageData(256,256)
  for(let i=0;i<noise.data.length;i+=4){
    const value=105+Math.round(35*Math.sin(i*32.8)*Math.cos(i*.76))
    noise.data.set([value,value,value,255],i)
  }
  ctx.putImageData(noise,0,0)
  map.colorSpace=T.NoColorSpace;map.wrapS=map.wrapT=T.RepeatWrapping;map.repeat.set(6,7)
  leather.bumpMap=map;leather.bumpScale=.108
  const pad=group(set,[2,-18,2])
  pad.rotation.x=-Math.PI/2
  panel(pad,[0,0,-7],[191,229,14],18,4,'#662f1d')
  panel(pad,[0,0,3],[191,229,6],18,2,leather)
  for(const d of [-1,1]){
    for(let i=-17;i<=17;i++)box(pad,[i*4.6,d*109,6.05],[2.9,.29,.15],'#ddaf81')
    for(let i=-21;i<=21;i++)box(pad,[d*90,i*4.6,6.05],[.29,2.9,.15],'#ddaf81')
  }
  const top=rod(set,[-14,-67,-3],[-14,-26,-3],426,'#e7dbbf',undefined,60)
  top.scale.x*=1.124
  shade(set,[2,-25.68,2],330,390,.38)
  shade(set,[-1,-11.76,1],136,207,.58).rotation.z=-.49
  bake(set)
  const frame=group(casework)
  frame.rotation.order='YXZ';frame.rotation.set(-Math.PI/2,-Math.PI/2,0)
  const alloy=mat('#697681',.235,.76)
  panel(frame,[0,0,-5.32],[169,84,11.22],14.4,2.45,alloy)
  panel(frame,[0,0,-.23],[168,83,2.27],14.22,.89,'#151b21')
  panel(frame,[0,0,1.22],[166.9,82,1.64],14,.8,mat('#101923',.15,.51))
  panel(frame,[27,-42,-5],[25,1.86,4.6],.9,.45,alloy)
  for(let i=0;i<2;i++)panel(frame,[20+i*16,42,-5],[13,1.86,4.6],.9,.43,alloy)
  for(const y of [-1,1])for(const x of [-58,58])box(frame,[x,y*42.02,-5.4],[1.45,.12,7.15],ink)
  const sky=film()
  panel(frame,[0,0,2.04],[158.4,76.8,.33],11.75,.12,new T.MeshBasicMaterial({map:sky.map}))
  panel(frame,[73,0,2.25],[4.68,19,.42],2.3,.15,'#081019')
  disk(frame,[73,5,2.53],1.54,.33,mat('#182e49',.09,.42))
  disk(frame,[73.3,5.3,2.75],.58,.2,'#496678')
  const glass=mat('#7eb6e5',.092,.38,{transparent:true,opacity:.095,depthWrite:false})
  panel(frame,[0,0,2.39],[165,81,.3],13.1,.14,glass)
  for(const dir of [-1,1])for(let i=0;i<6;i++)
    rod(frame,[-84.17,(15+i*2.7)*dir,-5.1],[-84.64,(15+i*2.7)*dir,-5.1],.87,ink)
  box(frame,[-84.52,0,-5.16],[.12,11,3.26],ink)
  bake(casework)
  return {root,update(v){
    root.position.fromArray(j.layout.p.phone)
    set.visible=v.phone==='living'
    casework.rotation.set(set.visible?0:.91,set.visible?-.49:Math.PI/2,0)
    const preload=j.step==='packet'&&j.track!=='packet'
    sky.paint(v.time,!preload&&v.video,j.track==='packet'&&v.progress<.94&&v.network,v.network,j.net.wifi)
  }}
}
