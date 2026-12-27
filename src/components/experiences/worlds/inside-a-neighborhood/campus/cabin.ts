import * as T from 'three'
import { bake, box, group, mat, mesh, pipe, rod } from '../kit'
import { type Frame } from '../plan'
import { instrument } from './drive'
import { ink, type Holder } from './drawing'

const rubber=0x141c21, leather=0x25303a, satin=0x75848a, warm=0x926e56
function cluster(g:Holder) {
  if(typeof document==='undefined')return (_speed:number)=>{}
  const canvas=document.createElement('canvas')
  canvas.width=676;canvas.height=208
  const ctx=canvas.getContext('2d')
  if(!ctx)return (_speed:number)=>{}
  const tex=new T.CanvasTexture(canvas)
  tex.colorSpace=T.SRGBColorSpace
  tex.anisotropy=4
  const face=mesh(g,new T.PlaneGeometry(.381,.117),new T.MeshBasicMaterial({map:tex,toneMapped:false}),[.32,.882,.83])
  face.castShadow=false
  face.rotation.y=Math.PI
  let old=-1
  return (speed:number)=>{
    if(old===speed)return
    old=speed
    ctx.fillStyle='#0b131d';ctx.fillRect(0,0,676,208)
    const arc=(x:number,r:number,a:number,b:number,px:number,ink:string)=>{
      ctx.beginPath();ctx.arc(x,121,r,a,b)
      ctx.strokeStyle=ink;ctx.lineWidth=px;ctx.stroke()
    }
    const label=(word:string,x:number,y:number,font:string,color:string)=>{
      ctx.fillStyle=color;ctx.textAlign='center';ctx.font=font;ctx.fillText(word,x,y)
    }
    for(const x of [139,537]){
      const from=.846*Math.PI,to=2.155*Math.PI
      arc(x,86,from,to,8,'#19363f')
      arc(x,87,from,from+(to-from)*(x===139?Math.min(.96,speed/20):.71),7,'#77ecd6')
      for(let j=0;j<=30;j++){
        const a=from+(to-from)*j/30
        arc(x,74,a,a+.022,j%5===0?13:6,'#b1d7dc')
      }
    }
    label(String(speed),338,126,'bold 113px system-ui','#f5fbfb')
    label('km/h',338,171,'600 27px system-ui','#9bc9c9')
    label(speed?'D':'P',139,137,'bold 59px system-ui','#f8f4dc')
    ctx.strokeStyle='#82cabd';ctx.lineWidth=5;ctx.strokeRect(504,98,64,34)
    ctx.fillStyle='#77e9cc';ctx.fillRect(512,105,47,20);ctx.fillRect(572,109,6,12)
    tex.needsUpdate=true
  }
}

export function cockpit(parent:Holder,paint:number) {
  const dash=group(parent,undefined,'car'),fixed=group(dash)
  // Hood, sealed lower windscreen and soft-touch fascia. The pillar bases are
  // in front of the eye even when looking into the second bend.
  box(fixed,[0,.721,1.553],[1.69,.192,1.164],paint,.086)
  for(const s of [-1,1]){
    pipe(fixed,[[s*.799,.771,1.071],[s*.793,.813,1.448],[s*.74,.769,2.003]],.027,paint,'car',.225)
    pipe(fixed,[[s*1.061,.607,1.013],[s*.916,.927,.836],[s*.741,1.57,.072]],.069,rubber,'car',.054)
    pipe(fixed,[[s*1.06,.602,.947],[s*.912,.917,.786],[s*.731,1.566,.016]],.047,0x655c54,'car',.064)
    box(fixed,[s*1.009,.466,.516],[.296,.749,1.253],leather,.065)
    box(fixed,[s*.906,.752,.532],[.129,.144,1.227],rubber,.042)
    box(fixed,[s*1.042,.894,.659],[.287,.147,.125],paint,.047)
    box(fixed,[s*1.048,.896,.596],[.258,.118,.044],0x596c79,.022)
  }
  box(fixed,[0,.349,.786],[2.49,.837,.561],rubber,.071)
  box(fixed,[0,.713,.914],[2.485,.204,.694],leather,.088)
  box(fixed,[0,.804,1.093],[2.06,.054,.18],rubber,.023)
  box(fixed,[0,.808,1.006],[2.056,.018,.021],satin,.008)
  box(fixed,[0,.74,.484],[2.056,.019,.021],warm,.006)
  box(fixed,[0,.716,.474],[2.01,.012,.015],satin,.005)
  for(const s of [-1,1]){
    const x=s===1?.763:-.378
    box(fixed,[x,.814,.703],[.324,.044,.147],rubber,.018)
    for(let i=0;i<4;i++)box(fixed,[x,.836,.662+.028*i],[.274,.012,.009],satin)
  }
  box(fixed,[.32,.876,.904],[.463,.187,.143],rubber,.044)
  box(fixed,[.32,.891,.855],[.414,.147,.045],0x10171e,.022)
  box(fixed,[.32,.965,.871],[.393,.009,.064],leather,.004)
  const display=cluster(fixed)
  // A slim centre vent and a pair of physical controls, no decorative readout.
  box(fixed,[-.12,.758,.528],[.373,.19,.102],ink,.028)
  for(let i=0;i<6;i++)box(fixed,[-.12,.719+.017*i,.471],[.309,.008,.013],satin)
  for(const x of [-.241,-.012]){
    rod(fixed,[x,.689,.478],[x,.689,.441],.02,satin)
    rod(fixed,[x,.689,.464],[x,.689,.437],.015,rubber)
  }
  bake(fixed)
  const tilt=group(dash,[.32,.919,.472])
  tilt.rotation.x=.244
  tilt.scale.setScalar(.86)
  const wheel=group(tilt)
  const leatherRim=mat(0x141b20,.765,.025)
  mesh(wheel,new T.TorusGeometry(.186,.0187,10,64),leatherRim)
  mesh(wheel,new T.TorusGeometry(.178,.0031,6,48),warm,[0,0,-.0156])
  box(wheel,[0,0,-.009],[.143,.114,.067],leather,.033)
  box(wheel,[0,.002,-.041],[.121,.09,.027],rubber,.013)
  box(wheel,[0,.009,-.057],[.054,.006,.006],satin,.002)
  for(const s of [-1,1]){
    const arm=group(wheel,[s*.109,-.006,0])
    arm.rotation.z=.088*s
    box(arm,[0,0,0],[.145,.047,.041],leather,.015)
    box(arm,[0,-.023,-.021],[.116,.01,.012],satin,.003)
    box(arm,[0,0,-.022],[.091,.03,.011],rubber,.0045)
    for(const x of [-.024,0,.024])box(arm,[x,0,-.029],[.011,.003,.002],0xaebebf)
    pipe(wheel,[[s*.055,-.033,.011],[s*.026,-.128,.002],[s*.042,-.176,0]],.015,satin,'car',.024)
  }
  box(wheel,[0,.186,-.001],[.014,.039,.041],0xe3bb79,.006)
  bake(wheel)
  return {dash,update(v:Frame){
    const {speed,turn}=instrument(v.drive)
    display(speed)
    wheel.rotation.z=turn
  }}
}
