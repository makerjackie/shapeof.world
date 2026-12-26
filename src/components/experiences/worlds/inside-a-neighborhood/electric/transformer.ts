import * as T from 'three'
import { bake, box, group, mat, mesh, pipe, rod, type Ink } from '../kit'
import type { Assembly, P } from '../plan'
import { bone, brass, carbon, copper, fastener, lead, plate, porcelain, print, slate, steel, type, type Host } from './forms'

const pi=Math.PI
const resin=mat(0xb74e32,.36)
const varnish=mat(0x853725,.35)
const band=mat(0xc96238,.39)
const flange=0x334a56
const legs=[-891,0,891]
const ends=[-1,1]

/** Closed cylindrical sectors. The revealed edges show radial build and insulation. */
function sleeve(g:Host,y:number,h:number,r:number,outer:number,opening:number,ink:Ink) {
  const n=opening>0?33:42
  const points:number[]=[],normals:number[]=[],index:number[]=[]
  const a=opening,b=pi*2-opening
  function quad(p:P,q:P,u:P,v:P,left:P,right:P=left){
    const i=points.length/3
    points.push(...p,...q,...u,...v)
    normals.push(...left,...right,...right,...left)
    index.push(i,i+1,i+2,i,i+2,i+3)
  }
  const pos=(w:number,radius:number,high=0):P=>[Math.sin(w)*radius,y+high,Math.cos(w)*radius]
  const normal=(w:number,d=1):P=>[Math.sin(w)*d,0,Math.cos(w)*d]
  for(let i=0;i<n;i++){
    const u=a+(b-a)*i/n,v=a+(b-a)*(i+1)/n
    quad(pos(u,outer),pos(v,outer),pos(v,outer,h),pos(u,outer,h),normal(u),normal(v))
    quad(pos(v,r),pos(u,r),pos(u,r,h),pos(v,r,h),normal(v,-1),normal(u,-1))
    quad(pos(u,outer,h),pos(v,outer,h),pos(v,r,h),pos(u,r,h),[0,1,0])
    quad(pos(u,r),pos(v,r),pos(v,outer),pos(u,outer),[0,-1,0])
  }
  if(opening>0){
    quad(pos(a,r),pos(a,outer),pos(a,outer,h),pos(a,r,h),[-Math.cos(a),0,Math.sin(a)])
    quad(pos(b,outer),pos(b,r),pos(b,r,h),pos(b,outer,h),[Math.cos(b),0,-Math.sin(b)])
  }
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(points,3))
  geo.setAttribute('normal',new T.Float32BufferAttribute(normals,3))
  geo.setIndex(index)
  mesh(g,geo,ink)
}

function chassis(g:Host) {
  for(const x of [-990,990]){
    const bogie=group(g,[x,0,0])
    for(const s of ends){
      const z=380*s
      rod(bogie,[-88,92,z],[88,92,z],92,carbon,undefined,26)
      for(const t of ends){
        const panel=group(bogie,[91*t,113,z])
        panel.rotation.y=t*pi/2
        box(panel,[0,20,0],[122,159,19],flange,7)
        fastener(panel,0,-22,13,30,steel,true)
      }
    }
    box(bogie,[0,203,0],[231,44,1007],flange,7)
    box(bogie,[0,180,0],[231,12,993],steel,3)
  }
  for(const y of [338,1936]){
    box(g,[0,y,0],[2235,248,296],0x47565b,6)
    for(let n=0;n<15;n++){
      const z=n*19-133
      box(g,[0,y+125,z],[2172,4.5,10.8],n%2?lead:steel)
    }
    for(const s of ends){
      const rail=group(g,[0,y,238*s])
      rail.rotation.y=s>0?0:pi
      box(rail,[0,0,0],[2766,178,160],flange,7)
      for(const t of ends){
        box(rail,[0,t*91,54],[2780,24,153],lead,6)
        box(rail,[0,t*99,128],[2780,12,26],steel,3.4)
      }
      for(let n=0;n<8;n++){
        const x=(n-3.5)*369
        box(rail,[x,0,89],[84,169,14],slate,3)
        fastener(rail,x,0,99,25,steel,true)
      }
    }
  }
  for(const s of ends){
    for(const t of ends) {
      const lug=group(g,[s*1161,2095,t*252])
      plate(lug,[0,0,0],[152,155,47],67,7,lead,[[0,11,79,79,39]])
      box(lug,[0,-65,0],[182,41,86],flange,6)
    }
  }
  plate(g,[0,334,347],[897,149,26],11,5,0x1b303b)
  for(const s of ends)fastener(g,413*s,334,361,14)
  print(g,[0,334,362],751,116,768,c=>{
    type(c,'10 / 0.4 kV    50 Hz',376,62,67,'#f4e4c9',600)
  })
}

function limb(g:Host,x:number){
  const side=group(g,[x,0,0])
  // Stacks of grain-oriented steel, drawn in packets rather than as individual sheets.
  for(let i=-6;i<=6;i++){
    const z=24*i
    const width=2*Math.sqrt(177**2-(Math.abs(z)+11)**2)
    box(side,[0,1134,z],[width,1376,23.65],i%2?lead:0x546672)
  }
  for(let i=-4;i<=4;i++){
    box(side,[i*16.4,1140,156.4],[7.7,1352,1.8],0x536677)
  }
  const a=x===0?1.08:x>0?.28:0
  // The central phase is cut deeper than the other two, exposing the inner foil.
  const lv=x===0?.67:0
  sleeve(side,495,1283,188,199,lv,0xe5c693)
  sleeve(side,512,1249,201,x===0?201.8:253,lv,0x965632)
  if(x===0) {
    for(let i=0;i<9;i++)sleeve(side,522+i*137,130,202,260,lv,copper)
  }
  sleeve(side,496,1280,261,270,a,0xcfad80)
  const primary=x===0?1.19:x>0?.4:0
  sleeve(side,508,1252,289,x===-891?330:291.8,primary,0x743823)
  // These are groups of coils. The visible strip count does not represent turns.
  if(x!==-891){
    for(let j=0;j<12;j++){
      for(let i=0;i<3;i++)
        sleeve(side,522+103*j+30*i,27.5,292,338,primary,i===1?copper:brass)
    }
  }
  const hull=x===0?1.56:x>0?1.09:0
  sleeve(side,481,1315,342,367,hull,resin)
  for(let i=0;i<12;i++)sleeve(side,503+i*111,29,366,381,hull,band)
  for(const y of [486,1759])sleeve(side,y,32,341,379,hull,varnish)
  // Clamping shoes and a clear air gap between the two coils.
  for(const s of ends){
    for(const t of ends){
      const z=215*t
      for(const y of [465,1803])box(side,[s*189,y,z],[130,63,127],0x9e734f,10)
      box(side,[s*317,1140,t*226],[41,1334,38],varnish,5)
    }
  }
  if(x===-891){
    const resinBlock=group(side,[0,1142,372])
    plate(resinBlock,[0,0,0],[183,828,96],23,13,resin)
    for(let i=0;i<6;i++){
      const y=(i-2.5)*116
      rod(resinBlock,[0,y,38],[0,y,75],40,varnish,undefined,22)
      fastener(resinBlock,0,y,80,19,brass,true)
    }
    box(resinBlock,[0,0,71],[38.5,149,19],copper,3)
  }
  // Porcelain bushing and the separate bus bar on the low-voltage side.
  rod(side,[0,2051,65],[0,2328,65],72.4,porcelain,undefined,32)
  for(let n=0;n<4;n++) {
    const y=2091+53*n
    rod(side,[0,y,65],[0,y+22,65],121,bone,undefined,32)
    rod(side,[0,y+20,65],[0,y+27,65],103,porcelain,undefined,32)
  }
  rod(side,[0,2025,65],[0,2068,65],97,lead,undefined,26)
  rod(side,[0,2315,65],[0,2367,65],48,brass,undefined,16)
  pipe(side,[[0,2366,65],[0,2460,65],[0,2490,-22],[0,2490,-439]],31,carbon,undefined,82,14)
  rod(side,[0,2490,-451],[0,2490,-380],41,lead)
  rod(side,[184,2026,-316],[184,2026,-432],42,porcelain,undefined,20)
  for(let i=0;i<3;i++)rod(side,[184,2026,-334-i*33],[184,2026,-344-i*33],60,bone,undefined,20)
  const tab=group(side,[184,1966,-446])
  plate(tab,[0,0,0],[121,580,29],11,4,copper,[[0,217,53,53,26]])
  box(tab,[0,-284,129],[121,26,286],copper,4)
  const lug=group(tab,[0,60,-16]);lug.rotation.y=pi
  fastener(lug,0,0,0,23,steel,true)
  return side
}

/** Balanced, qualitative flux traces on the three legs. No electrical path crosses the gap. */
function flux(g:Host,x:number,phase:number){
  const marks=group(g,[x,1135,161])
  const tint=new T.MeshBasicMaterial({color:0x72e1ff})
  if(x===0)for(let n=0;n<6;n++){
    for(const s of ends){
      const chevron=box(marks,[s*24,(n-2.5)*182,0],[65,17,8],tint,3)
      chevron.rotation.z=-s*.66
      chevron.castShadow=false
    }
  }
  bake(marks)
  const tile=group(g,[x,1936,337])
  plate(tile,[0,0,0],[218,124,22],15,4,carbon)
  print(tile,[-52,0,11.6],74,83,96,c=>type(c,'Φ',38,44,68,'#bdd0d8'))
  bake(tile)
  const indicator=group(tile,[45,0,15])
  for(const s of ends){
    box(indicator,[14*s,14,0],[43,9,5],tint,1.7).rotation.z=-s*.69
  }
  box(indicator,[0,-3,0],[9.8,58,5],tint,1.7)
  bake(indicator)
  const up=new T.Color(0xffbf66),down=new T.Color(0x64ddff)
  return (angle:number,active:boolean)=>{
    const d=Math.sin(angle-phase)
    marks.visible=active&&Math.abs(d)>.05&&x===0
    indicator.visible=active&&Math.abs(d)>.05
    marks.position.y=1135+36*d
    marks.rotation.z=indicator.rotation.z=d<0?pi:0
    indicator.scale.setScalar(.64+.56*Math.abs(d))
    tint.color.copy(d>0?up:down).multiplyScalar(.17+1.92*Math.abs(d))
  }
}

export function transformer():Assembly {
  const root=new T.Group()
  root.userData.pick='transformer'
  const deck=group(root,[0,-1470,0])
  const body=group(deck)
  chassis(body)
  legs.forEach(x=>limb(body,x))
  bake(body)
  const fields=legs.map((x,i)=>flux(deck,x,i*2*pi/3))
  return {
    root,
    update(v){
      for(const field of fields)field(v.time*pi,v.grid)
    },
  }
}
