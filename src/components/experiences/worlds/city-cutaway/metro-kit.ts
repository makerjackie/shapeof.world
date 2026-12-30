import * as T from 'three'
import { Skin, type UV } from './architecture-batch'
import { PI, seeded, texture, type Workshop } from './workshop'

export const railY=-12.76, line=6.55, spacing=17.63, stopX=-12, floorY=1.205
export const cars=[-spacing,0,spacing], portals=[-6,-2,2,6]
export const gateMarks=cars.flatMap(car => portals.map(x=>stopX+car+x))
export const steel=0xaab2b5, nickel=0xd3d8d7, ink=0x2b363b, ruby=0xc73334, white=0xd8e0df
export const warm=0xffefce, orange=0xf2b858

const plates={
  led:[4,4,1016,132], station:[4,142,1016,171], route:[4,319,1016,106],
  exit:[4,432,490,132], fleet:[504,432,516,132], poster:[4,572,320,446],
  map:[331,572,368,446], access:[706,572,314,230], gap:[705,811,315,86],
  door:[705,906,315,112],
} as const
type Plate=keyof typeof plates

/** Single bilingual signage sheet. The destination board carries the luminous lettering only. */
function print() {
  return texture(1024,1024,g=>{
    function card(key:Plate,bg:string,paint:()=>void) {
      const [x,y,w,h]=plates[key]
      g.save()
      g.translate(x,y)
      g.fillStyle=bg
      g.fillRect(0,0,w,h)
      g.beginPath()
      g.rect(0,0,w,h)
      g.clip()
      paint()
      g.restore()
    }
    function label(text:string,x:number,y:number,size:number,color:string,width:number) {
      g.fillStyle=color
      g.font='650 '+size+'px system-ui, sans-serif'
      g.textBaseline='middle'
      g.textAlign='center'
      g.fillText(text,x,y,width)
    }
    card('led','#100f0c',()=>{
      g.shadowBlur=10
      g.shadowColor='#fa7f0c'
      label('2   南 岸',233,66,105,'#ffc052',398)
      label('SOUTH QUAY',706,67,79,'#ffac28',566)
    })
    card('station','#142d39',()=>{
      g.fillStyle='#ca3631'
      g.fillRect(0,0,166,171)
      label('2',83,82,138,'#fff4df',147)
      label('潮 湾 大 道',507,61,86,'#fff9e6',602)
      label('TIDEWATER   AVE',505,130,42,'#dfedeb',635)
      label('→',907,74,133,'#fcbb5a',172)
    })
    card('route','#f1f4ed',()=>{
      g.fillStyle='#cd3129'
      g.fillRect(45,61,919,8)
      ;['青屿','鹭洲','云桥','美术馆','潮湾大道','太平里','海光路','南岸'].forEach((name,i)=>{
        const x=50+130*i
        label(name,x,26,21,'#142934',112)
        g.beginPath()
        g.fillStyle=i===4?'#2a9c90':'#b53728'
        g.arc(x,64,i===4?20:12,0,2*PI)
        g.fill()
        g.beginPath()
        g.fillStyle='#fff'
        g.arc(x,64,7,0,2*PI)
        g.fill()
      })
    })
    card('exit','#183e38',()=>label('A   出口  EXIT   ↑',245,65,69,'#fffce2',443))
    card('fleet','#e8eeeb',()=>{
      g.fillStyle='#af282a'
      g.fillRect(11,11,121,110)
      label('2',73,65,97,'#ffefda',112)
      label('潮湾地铁',322,43,48,'#1c3847',324)
      label('TIDEWATER METRO',322,94,29,'#1c3847',337)
    })
    card('poster','#145068',()=>{
      const sky=g.createLinearGradient(0,0,0,440)
      sky.addColorStop(0,'#1a516e')
      sky.addColorStop(1,'#a5dac6')
      g.fillStyle=sky
      g.fillRect(0,0,320,446)
      g.beginPath()
      g.fillStyle='#ffbd76'
      g.arc(169,235,95,0,2*PI)
      g.fill()
      for(let j=0;j<4;j++) {
        g.beginPath()
        g.moveTo(0,447)
        for(let x=0;x<=320;x+=4)g.lineTo(x,266+44*j+Math.sin(x*.032+j*.95)*(44-j*7))
        g.lineTo(320,447)
        g.fillStyle=['#73a29f','#396b7c','#1b556d','#153f5e'][j]
        g.fill()
      }
      label('潮湾入夜',160,67,47,'#fff4dc',265)
      label('AFTER SUNSET',160,116,22,'#fcebc8',255)
    })
    card('map','#d7e5e8',()=>{
      label('线网图   NETWORK',184,32,24,'#1a3242',330)
      for(let k=0;k<6;k++){
        const color=['#008a79','#b63634','#aa8412','#3973ac','#ba7131','#744d8c'][k]
        g.lineWidth=6
        g.strokeStyle=color
        g.beginPath()
        for(let j=0;j<8;j++) {
          const x=k%2?31+43*j:51+44*k+(j>3?26:0)
          const y=k%2?87+47*k+(j>4?-46:0):81+42*j
          if(j===0)g.moveTo(x,y)
          else g.lineTo(x,y)
          g.fillStyle=color
          g.fillRect(x-7,y-7,14,14)
        }
        g.stroke()
      }
    })
    card('access','#137b88',()=>{
      label('优先座',157,82,65,'#fffcea',284)
      label('PRIORITY SEATS',157,160,32,'#eefffe',286)
    })
    card('gap','#f0b848',()=>label('小心空隙   MIND THE GAP',157,43,31,'#151e22',291))
    card('door','#b62e21',()=>label('请勿倚靠   KEEP CLEAR',157,56,32,'#fff5de',282))
  })
}

// With fewer than four pixels across a plate even the mip levels include
// neighbouring tiles. Fade the lettering into that plate's own ground ink.
const groundInk:Record<Plate,number>={
  led:0x462f17,station:0x35515b,route:0xdadcd8,exit:0x38594f,fleet:0xb6c0ba,
  poster:0x447e89,map:0xb5c6c9,access:0x368491,gap:0xd7a24a,door:0xb24d3d,
}
export function printed(map:T.Texture) {
  const material=new T.MeshBasicMaterial({map,toneMapped:false,vertexColors:true})
  material.onBeforeCompile=p=>{
    p.fragmentShader=p.fragmentShader.replace('#include <color_fragment>', `
      vec2 footprint = 1024.*fwidth(vMapUv);
      float scale = max(footprint.x,footprint.y);
      // Give each diode a six-texel cell. Preserve its average flux as
      // either axis of the grid goes through the two-sample limit.
      if (vMapUv.y > .866) {
        vec2 cell=vec2(vMapUv.x,1.-vMapUv.y)*1024.-vec2(4.65);
        vec2 weight=1.-smoothstep(vec2(.95),vec2(2.94),footprint);
        vec2 duty=.787-weight*.212*cos(cell*1.047198);
        diffuseColor.rgb *= duty.x*duty.y;
      }
      diffuseColor.rgb = mix(diffuseColor.rgb,vColor.rgb,smoothstep(14.,55.,scale));
    `)
  }
  return material
}

export function finishes() {
  const map=print()
  map.anisotropy=8
  const coat=texture(128,256,g=>{
    const gradient=g.createLinearGradient(0,0,19,256)
    for (const [u,v] of [[0,.83],[.095,.37],[.241,.64],[.254,.35],[.773,.19],[1,.52]] as const)
      gradient.addColorStop(u,'rgba(214,232,236,'+v+')')
    g.fillStyle=gradient
    g.fillRect(0,0,128,256)
  })
  const glazing=new T.MeshStandardMaterial({
    map:coat,transparent:true,opacity:.33,depthWrite:false,side:T.DoubleSide,
    roughness:.16,metalness:.34,envMapIntensity:.61,
  })
  glazing.forceSinglePass=true
  const signs = printed(map)
  return { signs, glazing, platform:true }
}
export type Finishes=ReturnType<typeof finishes>

export class Panels {
  private readonly labels=new Skin()
  private readonly panes=new Skin()
  private words=0
  private windows=0
  label(key:Plate,x:number,y:number,z:number,w:number,h:number) {
    const [u,v,a,b]=plates[key]
    const bounds:UV=[(u+2)/1024,1-(v+b-2)/1024,(u+a-2)/1024,1-(v+2)/1024]
    this.labels.front(x,y,z,w,h,groundInk[key],bounds)
    this.words++
  }
  glass(x:number,y:number,z:number,w:number,h:number) {
    this.panes.front(x,y,z,w,h,0xffffff)
    this.windows++
  }
  finish(parent:T.Group,m:Finishes,sliding=false) {
    if(this.words)this.labels.finish(parent,'Wayfinding and destination boards',m.signs)
    if(this.windows){
      const glass=this.panes.finish(parent,'Laminated windows',m.glazing)
      // The train is nearer to the cut than the far platform screen.
      glass.renderOrder=(m.platform ? -6 : -3)+(sliding ? 1 : 0)
    }
  }
}

/** The cut sheet surrounds an actual hole. All frame pieces can be merged with the painted metal. */
export function windowFrame(w:number,h:number,hole:number,rise:number,r:number,offset=0) {
  const plate=new T.Shape()
  plate.moveTo(-w/2,-h/2)
  plate.lineTo(-w/2,h/2)
  plate.lineTo(w/2,h/2)
  plate.lineTo(w/2,-h/2)
  plate.closePath()
  const p=new T.Path(), l=-hole/2,b=offset-rise/2,t=offset+rise/2
  p.moveTo(l+r,b)
  p.lineTo(-l-r,b)
  p.quadraticCurveTo(-l,b,-l,b+r)
  p.lineTo(-l,t-r)
  p.quadraticCurveTo(-l,t,-l-r,t)
  p.lineTo(l+r,t)
  p.quadraticCurveTo(l,t,l,t-r)
  p.lineTo(l,b+r)
  p.quadraticCurveTo(l,b,l+r,b)
  p.closePath()
  plate.holes.push(p)
  return new T.ShapeGeometry(plate,4)
}

const front=new T.Quaternion(), back=new T.Quaternion().setFromAxisAngle(new T.Vector3(0,1,0),PI)
const unit=new T.Vector3(1,1,1), location=new T.Vector3()
export function fitFrame(c:Workshop,frame:T.BufferGeometry,x:number,y:number,z:number,color:number,side=1) {
  c.put(frame,color,'paint',location.set(x,y,z),side>0?front:back,unit)
}

/** Contact shadows are painted into the floor at construction time, with the
 * same grain, tactile paving and queue markings as the load-bearing surface. */
export function deck(parent:T.Group,x:number,z:number,w:number,d:number,platform:boolean,mobile:boolean) {
  const scale=(platform ? 2048 : 1024)/(mobile ? 2 : 1)/w
  const width=Math.round(w*scale),height=Math.round(d*scale)
  const canvas=document.createElement('canvas')
  canvas.width=width
  canvas.height=height
  const g=canvas.getContext('2d')!
  const random=seeded(4332)
  g.fillStyle=platform?'#c9ccc6':'#8a9597'
  g.fillRect(0,0,width,height)
  for(let i=0;i<width*height*.08;i++){
    g.fillStyle=i%2?'#f6f9ef29':'#5a625f33'
    g.fillRect(random()*width,random()*height,1+random(),1)
  }
  g.scale(scale,scale)
  g.translate(w/2-x,d/2-z)
  if(platform){
    g.fillStyle='#8f959188'
    for(let i=x-w/2;i<x+w/2;i+=.79)g.fillRect(i,z-d/2,.015,d)
    for(let j=z-d/2;j<z+d/2;j+=.79)g.fillRect(x-w/2,j,w,.016)
    const edge=z<6?z+d/2:z-d/2, side=z<6?-1:1
    g.fillStyle='#e6b253'
    g.fillRect(x-w/2,edge+.428*side,w,.376*side)
    g.fillStyle='#ab7629'
    for(let i=x-w/2;i<x+w/2;i+=.118)for(let j=0;j<3;j++){
      g.fillRect(i,edge+(.473+.115*j)*side,.045,.045)
    }
    g.fillStyle='#f0e9ca'
    g.fillRect(x-w/2,edge+.09*side,w,.047*side)
    for(const u of gateMarks){
      for(const k of [-1,1]) {
        g.fillStyle='#e2e5d3'
        g.fillRect(u+k*.93,edge+.864*side,.047,side*.811)
        g.fillRect(u+k*.93,edge+.864*side,k*.559,side*.053)
      }
      g.fillStyle='#d49b47'
      for(const k of [-1,1]) {
        g.beginPath()
        g.moveTo(u,edge+1.6*side)
        g.lineTo(u,edge+1.386*side)
        g.lineTo(u+.272*k,edge+1.205*side)
        g.fill()
      }
    }
  }
  const mark=(cx:number,cz:number,rx:number,rz:number,strength:number)=>{
    g.save()
    g.translate(cx,cz)
    g.scale(rx,rz)
    const fade=g.createRadialGradient(0,0,0,0,0,1)
    fade.addColorStop(0,'rgba(40,38,34,'+strength+')')
    fade.addColorStop(.49,'rgba(40,38,34,'+(strength*.64)+')')
    fade.addColorStop(1,'rgba(40,38,34,0)')
    g.fillStyle=fade
    g.fillRect(-1,-1,2,2)
    g.restore()
  }
  const map=new T.CanvasTexture(canvas)
  map.colorSpace=T.SRGBColorSpace
  map.anisotropy=8
  const floor=new T.Mesh(new T.PlaneGeometry(w,d),new T.MeshStandardMaterial({map,roughness:.43,metalness:.15}))
  // The paving is seen almost edge on. Avoid a repeating two-texel
  // dot pattern in the warning strips when they run into the distance.
  floor.material.onBeforeCompile=p=>{
    p.fragmentShader=p.fragmentShader.replace('#include <map_fragment>', `
      diffuseColor *= texture2D(map,vMapUv,.4);
    `)
  }
  floor.rotation.x=-PI/2
  floor.position.set(x,floorY+.002,z)
  floor.name=platform?'Platform paving and queue markings':'Rubber floor'
  parent.add(floor)
  return mark
}
export type Mark=ReturnType<typeof deck>
