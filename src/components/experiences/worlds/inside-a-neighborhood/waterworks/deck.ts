import * as T from 'three'
import { bake, box, group, mat, mesh, rod, type Ink } from '../kit'
import { down, random, section, tau, type Host, type Metals } from './form'

/** Local x is south, z is west. The sawn face follows the drain down through a chase. */
export const west=.078, east=-.342, north=-.56, south=.226
export const tileY=(x:number,z:number)=>-.014+.014*Math.hypot(x,z)

function aggregate() {
  const w=512,h=256,data=new Uint8Array(w*h*4),rand=random(355)
  for(let i=0;i<w*h;i++){
    const t=152+16*(rand()+rand()-1)
    data.set([t+6,t+4,t,255],i*4)
  }
  // A 0.5 mm texel. Chips in the saw cut are larger than pores in the cement paste.
  for(let i=0;i<3500;i++){
    const a=rand()*w,b=rand()*h,r=1+Math.pow(rand(),6)*8.5
    const ca=Math.cos(i),sa=Math.sin(i),ratio=.35+rand()*.6,c=126+rand()*51
    for(let x=Math.floor(a-r);x<=a+r;x++)for(let y=Math.floor(b-r);y<=b+r;y++){
      const dx=x-a,dy=y-b,u=dx*ca+dy*sa,v=(dy*ca-dx*sa)/ratio
      const edge=Math.max(Math.abs(u),Math.abs(v),.73*Math.abs(u+v),.61*Math.abs(u-v))
      if(edge>r)continue
      const t=c+rand()*9-(edge>r-.72?12:0)
      data.set([t+6,t+3,t,255],4*((x+w)%w+w*((y+h)%h)))
    }
  }
  const texture=new T.DataTexture(data,w,h)
  texture.colorSpace=T.SRGBColorSpace
  texture.wrapS=texture.wrapT=T.RepeatWrapping
  texture.generateMipmaps=true
  texture.magFilter=T.LinearFilter
  texture.minFilter=T.LinearMipmapLinearFilter
  texture.anisotropy=4
  texture.needsUpdate=true
  return mat(0xffffff,.89,.02,{map:texture})
}

type Rect=[number,number,number,number]
const panels:Rect[]=[[north,-.064,east,west],[.064,south,east,west],[-.064,.064,east,-.051]]
function slab(parent:Host,metal:Metals){
  const concrete=aggregate()
  for(const [a,b,c,d] of panels){
    const g=new T.BoxGeometry(b-a,.12,d-c).translate((a+b)/2,-.12,(c+d)/2)
    const p=g.attributes.position
    for(let k=0;k<p.count;k++){
      const n=g.attributes.normal
      const u=Math.abs(n.getX(k))>.5?p.getZ(k):p.getX(k)
      const v=Math.abs(n.getY(k))>.5?p.getZ(k):p.getY(k)
      g.attributes.uv.setXY(k,u/.256,v/.128)
    }
    mesh(parent,g,concrete,undefined,'slab')
    const layer=(lo:number,hi:number,ink:Ink,key:string)=>
      box(parent,[(a+b)/2,(lo+hi)/2,(c+d)/2],[b-a,hi-lo,d-c],ink,0,key)
    layer(-.060,-.029,'#b3a18b','screed')
    layer(-.029,-.027,'#208a85','waterproof')
    // Keep the bed in contact with the underside of the 10 mm ceramic finish.
    const bed=new T.BoxGeometry(b-a,.01,d-c).translate((a+b)/2,-.022,(c+d)/2)
    const bp=bed.attributes.position
    for(let i=0;i<bp.count;i++)if(bp.getY(i)>-.02)bp.setY(i,tileY(bp.getX(i),bp.getZ(i))-.0101)
    bed.computeVertexNormals()
    mesh(parent,bed,'#d2c6b3',undefined,'tiles')
  }
  const tile=mat('#bfd0cb',.28,.06)
  function finish(a:number,b:number,c:number,d:number){
    const bevel=.0008
    const g=new T.BoxGeometry(b-a,.01,d-c,3,1,3)
    const p=g.attributes.position
    for(let i=0;i<p.count;i++){
      const x=(a+b)/2+p.getX(i),z=(c+d)/2+p.getZ(i)
      const drop=(Math.min(x-a,b-x,z-c,d-z)<.00001?bevel:0)
      p.setXYZ(i,x,tileY(x,z)+p.getY(i)-.005-drop,z)
    }
    g.computeVertexNormals()
    mesh(parent,g,tile,undefined,'tiles')
  }
  const xs=[north,-.12975,-.061,.061,south],zs=[east,-.061,.061,west]
  for(let i=0;i<xs.length-1;i++) for(let k=0;k<zs.length-1;k++){
    if(i===2 && k>0)continue
    const a=xs[i]+Number(i===1)*.0016,b=xs[i+1]-Number(i===0)*.0016
    finish(a,b,zs[k],zs[k+1])
  }
  const bar=mat('#595456',.42,.66)
  for(const x of [-.506,-.419,-.332,-.245,-.158,-.087,.086,.173]){
    for(const y of [-.088,-.152]){
      rod(parent,[x,y,west],[x,y,west+.0017],.00545,bar,'rebar',14)
      rod(parent,[x,y,west+.0016],[x,y,west+.0021],.0043,metal.steel,'rebar',12)
    }
  }
  // Sectioned sleeve and the sealed annulus are separate from the drain pipe.
  const sleeve=[down(-.044),down(-.18)]
  section(parent,sleeve,.051,.043,metal.steel,metal.nut,metal.nickel)
  section(parent,sleeve,.043,.0311,'#736f6b',metal.seal,'#726661')
  section(parent,[down(-.028),down(-.045)],.055,.031,'#287e78',metal.bore,'#499b8f')
  section(parent,[down(-.18),down(-.188)],.046,.0312,metal.nut,metal.seal,metal.steel)
}

function grate(parent:Host,m:Metals){
  const g=group(parent,undefined,'drain')
  // Through grate. There is only one water seal, in the P-bend below.
  section(g,[down(-.019),down(-.024)],.0605,.046,m.nickel,m.nut,m.nickel)
  section(g,[down(-.024),down(-.028)],.0595,.042,m.steel,m.bore,m.brass)
  for(const dir of [-1,1]){
    box(g,[dir*.059,-.022,0],[.007,.014,.121],m.steel,.0011)
    box(g,[dir*.058,-.028,0],[.011,.003,.122],'#2f787a',.0008)
    box(g,[dir*.0568,-.0167,0],[.0084,.008,.122],m.nickel,.0011)
    box(g,[0,-.0167,dir*.0568],[.106,.008,.0084],m.nickel,.0011)
    box(g,[0,-.0187,dir*.051],[.106,.004,.004],m.nut,.0006)
    for(const side of [-1,1]){
      const x=.0568*dir,z=.0568*side
      rod(g,[x,-.0128,z],[x,-.01235,z],.0027,m.nut,undefined,12)
      box(g,[x,-.0122,z],[.0038,.00025,.00055],m.steel)
    }
  }
  for(let i=-5;i<=5;i++)box(g,[i*.009,-.0146,0],[.0038,.004,.105],m.nickel,.00068)
  rod(g,[0,-.0158,0],[0,-.0121,0],.0175,m.steel,undefined,30)
  rod(g,[0,-.0121,0],[0,-.0118,0],.013,m.nickel,undefined,24)
}

function ceiling(parent:Host,m:Metals){
  const g=group(parent,undefined,'ceiling')
  const frame=mat('#839195',.46,.42)
  for(const x of [-.454,.135]){
    const z=-.215
    box(g,[x,-.185,z],[.055,.01,.05],frame,.001)
    rod(g,[x,-.189,z],[x,-.638,z],.0035,m.steel)
    for(const y of [-.191,-.206,-.578,-.604]){
      rod(g,[x,y,z],[x,y-.008,z],.007,m.nickel,undefined,6)
    }
    box(g,[x,-.603,z],[.033,.05,.056],m.nut,.001)
    for(const a of [-1,1])box(g,[x+a*.015,-.605,z],[.003,.045,.058],m.steel)
  }
  const w=south-north,mid=(north+south)/2
  // Folded channels leave a hollow profile at the edge of the cut.
  for(const z of [-.217,.015]){
    box(g,[mid,-.595,z],[w,.004,.043],m.steel)
    box(g,[mid,-.620,z],[w,.004,.043],m.steel)
    box(g,[mid,-.607,z-.019],[w,.024,.004],frame)
    box(g,[mid,-.603,z+.018],[w,.016,.004],frame)
  }
  for(const x of [-.491,-.191,.018]){
    const z=(east+west)/2,d=west-east
    for(const s of [-1,1]) {
      box(g,[x+s*.014,-.651,z],[.003,.058,d],frame)
      box(g,[x+s*.017,-.677,z],[.010,.005,d],m.nickel)
    }
    box(g,[x,-.623,z],[.026,.003,d],m.nickel)
    box(g,[x,-.662,z],[.026,.008,d],m.steel)
  }
  for(const [a,b] of [[north,-.302],[-.299,south]]){
    box(g,[(a+b)/2,-.691,(east+west)/2],[b-a,.018,west-east],'#eeeae1',.0015)
    box(g,[(a+b)/2,-.681,(east+west)/2],[b-a-.004,.003,west-east-.004],'#b6b3a9')
  }
  const lamp=group(g,[.126,-.7,-.101],'lamp')
  rod(lamp,[0,0,0],[0,.063,0],.046,m.nut,undefined,36)
  for(let i=0;i<6;i++)rod(lamp,[0,.028+i*.005,0],[0,.031+i*.005,0],.049,m.steel,undefined,28)
  rod(lamp,[0,-.009,0],[0,.008,0],.058,'#f5f2e7',undefined,32)
  rod(lamp,[0,-.012,0],[0,-.008,0],.048,m.brass,undefined,32)
  const glow=mat('#ede5d3',.35,.16,{emissive:'#ffda98'})
  rod(lamp,[0,-.013,0],[0,-.009,0],.043,glow,undefined,32)
  for(let i=0;i<6;i++){
    const a=tau*i/6, x=.053*Math.cos(a),z=.053*Math.sin(a)
    rod(lamp,[x,-.01,z],[x,-.008,z],.0015,m.nut)
  }
  bake(g)
  return {g,glow}
}

export function deck(parent:Host,m:Metals){
  const g=group(parent,undefined,'drain')
  slab(g,m)
  grate(g,m)
  bake(g)
  return ceiling(parent,m)
}
