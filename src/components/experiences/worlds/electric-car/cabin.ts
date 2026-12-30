import type { Sedan } from './sedan'
import * as T from 'three'
import { alloy, Bench, clamp, fade, surface, tau, type Point } from './fabrication'
import { chargePercent, type CarState } from './model'

/** Local occlusion on the flat carpet below a seat or case. A single small
 * texture is shared between all of the soft contacts in the cabin. */
function upholsteryShadow() {
  const size=56, data=new Uint8Array(size*size*4)
  for(let y=0;y<size;y++) for(let x=0;x<size;x++) {
    const i=4*(size*y+x)
    const a=(x+.5)/size*2-1, b=(y+.5)/size*2-1
    const r=Math.pow(a**4+b**4,.25)
    data[i]=data[i+1]=data[i+2]=255
    data[i+3]=Math.round(255*(1-fade(r,.29,1)))
  }
  const texture=new T.DataTexture(data,size,size)
  texture.magFilter=T.LinearFilter
  texture.minFilter=T.LinearMipmapLinearFilter
  texture.generateMipmaps=true
  texture.needsUpdate=true
  return (w:number,h:number,alpha:number)=>{
    const shade=new T.Mesh(new T.PlaneGeometry(w,h),new T.MeshBasicMaterial({
      map:texture,color:0x1b1511,transparent:true,opacity:alpha,depthWrite:false,toneMapped:false,
    }))
    shade.raycast=()=>{}
    shade.rotation.x=-Math.PI/2
    return shade
  }
}

/** The two screens are emissive surfaces inside the car. They also work when
 * viewed through the windscreen or in an exploded view. */
function display(width:number,height:number) {
  const canvas=document.createElement('canvas')
  canvas.width=width;canvas.height=height
  const g=canvas.getContext('2d')!
  const texture=new T.CanvasTexture(canvas)
  texture.colorSpace=T.SRGBColorSpace
  texture.anisotropy=2
  const material=new T.MeshBasicMaterial({map:texture,toneMapped:false})
  return {g,material,texture}
}

const displayPercent=(s:CarState)=>s.charging?chargePercent(s.soc):Math.round(s.soc*100)

function dashboard(f:ReturnType<typeof alloy>,root:T.Object3D) {
  const cluster=display(768,256), centre=display(720,450)
  // Independent suspended pedals. The wider foot plate follows the total
  // requested braking, including the part the generator can handle alone.
  function pedal(sign:number) {
    const width=sign>0?.101:.055
    const lever=new Bench()
    lever.drum(f.steel,[0,0,0],.014,.059,[Math.PI/2,0,0],12)
    lever.bar(f.steel,[0,0,0],[.042,-.176,0],.008,8)
    lever.box(f.steel,[.042,-.183,0],[.019,.101,width],.008,[0,0,-.246])
    for(let i=-2;i<=2;i++)lever.box(f.rubber,[.057+.004*i,-.183+.017*i,0],[.014,.007,width-.004],.002)
    const arm=lever.finish(sign>0?'Brake pedal':'Accelerator pedal','fixed')
    arm.position.set(-.94,.645,.41+sign*.082)
    root.add(arm)
    return arm
  }
  const brake=pedal(1), accelerator=pedal(-1)
  function feet(command:number,visible:boolean) {
    brake.visible=accelerator.visible=visible
    brake.rotation.z=-.185*clamp(-command)
    accelerator.rotation.z=-.147*clamp(command)
  }
  function monitor(d:ReturnType<typeof display>,width:number,height:number,at:Point,tilt:number) {
    const body=new Bench().box(f.structure,[0,0,0],[.024,height+.013,width+.013],.012,undefined,2)
      .box(f.black,[.008,0,0],[.014,height+.01,width+.01],.007).finish('monitor','fixed')
    body.position.set(...at); body.rotation.z=tilt
    const pixels=new T.Mesh(new T.PlaneGeometry(width,height),d.material)
    pixels.rotation.y=Math.PI/2;pixels.position.x=.016
    body.add(pixels);root.add(body)
  }
  monitor(cluster,.346,.115,[-.971,.93,.387],.152)
  monitor(centre,.33,.206,[-.827,.845,0],.202)
  function update(s:CarState) {
    const c=cluster.g
    c.fillStyle='#221f1f';c.fillRect(0,0,768,256)
    c.textAlign='center';c.fillStyle='#fdf8f2';c.font='500 148px system-ui'
    c.fillText(String(Math.round(s.speedKmh)),384,164)
    c.fillStyle='#cabcad';c.font='500 28px system-ui';c.fillText('km/h',384,212)
    c.fillStyle='#ffe6c4';c.font='600 46px system-ui';c.fillText(s.speed>0?'D':'P',103,127)
    c.font='500 33px system-ui';c.fillText(displayPercent(s)+'%',657,134)
    for(let j=0;j<2;j++) for(let i=0;i<24;i++) {
      c.fillStyle=i<(j?s.soc:s.speedKmh/190)*24?'#7eadd9':'#57524e'
      c.fillRect(166+j*414,211-i*7.6,20,4)
    }
    cluster.texture.needsUpdate=true
    const g=centre.g
    const sky=g.createLinearGradient(0,0,0,450)
    sky.addColorStop(0,'#f9f5ee');sky.addColorStop(1,'#e9e5e1')
    g.fillStyle=sky;g.fillRect(0,0,720,450)
    g.fillStyle='#4e4b48'; g.font='600 24px system-ui'
    g.fillText('DC',40,52);g.fillText(Math.round(s.voltage)+' V',595,52)
    g.fillStyle=s.current<-.1?'#145b87':'#191918'
    g.font='500 78px system-ui'
    g.fillText((Math.round(s.power*10)/10).toFixed(1),38,199)
    g.fillStyle='#4c5156';g.font='500 28px system-ui';g.fillText('kW',46,249)
    for(let i=0;i<35;i++) {
      g.fillStyle=i/35<s.soc?'#145b87':'#c4bfbb'
      g.fillRect(46+i*6,293,4,38)
    }
    // Axonometric battery floor, with the current charge shown by blue rows.
    for(let i=0;i<12;i++) {
      g.beginPath()
      const x=350+i*13,y=235-i*12
      g.moveTo(x,y);g.lineTo(x+125,y+62);g.lineTo(x+137,y+51);g.lineTo(x+12,y-11);g.closePath()
      g.fillStyle=i/12<s.soc?'#256da0':'#b6b6b6';g.fill()
      g.strokeStyle='#f1ede6';g.lineWidth=3;g.stroke()
    }
    g.fillStyle='#ddd8d3';g.fillRect(0,366,720,84)
    g.fillStyle='#242120';g.font='500 28px system-ui'
    g.fillText(Math.round(s.rpm)+' rpm',42,417)
    g.fillText(Math.round(s.current)+' A',293,417)
    g.strokeStyle='#4c5156';g.lineWidth=4
    g.beginPath();g.arc(504,406,16,0,tau);g.moveTo(510,406);g.arc(504,406,6,0,tau);g.stroke()
    g.strokeStyle='#c85516';g.lineWidth=8
    g.beginPath();g.arc(504,406,17,-.7,.7);g.stroke()
    g.fillText(s.brakeC.toFixed(1)+' °C',539,417)
    centre.texture.needsUpdate=true
  }
  return {root,update,feet}
}

// The demonstration uses three identical 55 × 36 × 23 cm cases. Their
// inboard wheels rest on the boot floor at y=.567 m.
function suitcase(f:ReturnType<typeof alloy>, color:number) {
  const a=new Bench(), shell=surface(color,.225,.345)
  shell.envMapIntensity=.55
  a.box(shell,[0,0,0],[.506,.223,.344],.045,undefined,3)
  a.box(f.rubber,[0,.006,0],[.511,.016,.349],.008,undefined,2)
  a.box(f.steel,[0,.006,0],[.512,.003,.35],.001)
  for(const s of [-1,1]) {
    for(let i=-3;i<=3;i++) a.box(shell,[0,s*.11,.039*i],[.401,.009,.017],.004)
    a.box(f.graphite,[.242,0,s*.073],[.04,.053,.019],.008)
    a.box(f.steel,[.263,0,s*.073],[.011,.033,.012],.004)
    for(const e of [-1,1]) {
      a.box(f.graphite,[-.244,e*.071,s*.132],[.028,.044,.046],.008)
      a.drum(f.rubber,[-.261,e*.072,s*.135],.02,.034,[Math.PI/2,0,0])
      a.drum(f.steel,[-.261,e*.072,s*.135],.009,.037,[Math.PI/2,0,0])
    }
  }
  a.box(f.black,[.266,0,0],[.022,.031,.153],.01)
  a.box(f.aluminium,[.226,.109,0],[.022,.006,.076],.003)
  a.box(f.graphite,[.268,.035,-.101],[.015,.031,.065],.004)
  for(let n=-1;n<=1;n++) {
    a.drum(f.black,[.277,.036,-.101+n*.013],.009,.01,[Math.PI/2,0,0],10)
    a.box(f.steel,[.286,.036,-.101+n*.013],[.002,.006,.002])
  }
  for(const s of [-1,1]) {
    a.box(f.black,[.104,.005,.174*s],[.072,.022,.011],.003)
    for(const n of [-1,1]) a.box(f.steel,[.092+n*.021,-.006,.181*s],[.009,.025,.004],.001)
  }
  return a.finish('case','fixed')
}

export function createCabin(model: Sedan) {
  const f=alloy(), root=model.Room, sliders=model.Sliders
  const dash=dashboard(f,model.Instruments)
  const shadow=upholsteryShadow()
  for(const s of [-1,1]){
    const foot=shadow(.851,.676,.77)
    foot.position.set(-.329,.378,s*.387)
    sliders.add(foot)
    const bench=shadow(.844,.732,.78)
    bench.position.set(.742,.363,s*.452)
    root.add(bench)
  }
  root.add(sliders)
  root.name='cabin'
  const cases=[0x365778,0xca7e41,0xc9cbc7].map(c=>suitcase(f,c))
  root.userData.evPart='cabin'
  dash.root.userData.evPart='front'
  sliders.userData.evPart='rear'
  for(const bag of cases) bag.userData.evPart='cargo'
  const shadows=cases.map(()=>shadow(.765,.54,.82))
  root.add(dash.root,...cases,...shadows)
  let stamp=''
  function update(car:CarState,slide:number,loaded:number,inside:boolean,pedal=0,exposed=false) {
    dash.feet(pedal,inside||exposed)
    // Outside, avoid uploading two dashboard textures every frame. A cut,
    // a manual close-up, a stopped car or a seek must still show this run.
    if(inside||exposed||!stamp) {
      const next=inside?[car.speed>0,Math.round(car.speedKmh),displayPercent(car),Math.round(car.voltage),
        Math.round(car.power*10),Math.round(car.rpm),Math.round(car.current),Math.round(car.brakeC*10)].join():
        [Math.floor(car.elapsed*8),car.speed>0,Math.round(car.speedKmh),displayPercent(car),Math.sign(car.current)].join()
      if(next!==stamp){ dash.update(car); stamp=next }
    }
    sliders.position.x=slide
    // Each case clears the sill before dropping the last few centimetres.
    for(let i=0;i<3;i++) {
      const bag=cases[i], t=clamp(loaded-i)
      bag.visible=t>.001
      shadows[i].visible=t>.64
      if(!bag.visible) continue
      const down=fade(t,.72,1)
      bag.position.set(2.946-1.389*fade(t,0,.84),.683+.114*(1-down)+.046*Math.sin(t*Math.PI),(.369*(i-1))*fade(t,0,.54))
      shadows[i].position.set(bag.position.x,.569,bag.position.z)
      shadows[i].material.opacity=.83*fade(t,.64,.986)
      bag.rotation.z=.078*Math.sin(Math.PI*t)
      bag.scale.setScalar(fade(t,0,.22))
    }
  }
  return {root,update}
}
