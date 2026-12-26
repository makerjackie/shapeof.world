import * as T from 'three'
import { ball, box, group, mesh, pipe, rod, shade } from '../kit'
import { ash, brass, chalk, cushion, disc, ink, ivory, oak, plant, profile, sheet, TAU, walnut, type Host, type Palette } from './forms'
import type { P } from '../plan'

/** Original layered mountain silhouettes in small frames, facing local +z. */
function print(parent:Host, at:P, w:number,h:number,variant:number){
  const g=group(parent,at)
  box(g,[0,0,0],[w,.024+h,.033],walnut,.005)
  box(g,[0,0,.019],[w-.029,h-.008,.014],ivory,.002)
  const frame=group(g,[0,0,.029])
  frame.scale.set(w-.085,h-.079,.6)
  const tints=variant===1?['#f1d4a4','#ea8e4b','#c65339','#624541','#273f43']:
    variant===2?['#d4cebb','#c67849','#839c8b','#497771','#24464b']:['#e8d5bd','#ae7156','#7f8370','#586559','#2a4844']
  box(frame,[0,0,0],[1,1,.003],tints[0])
  const sun=mesh(frame,new T.CircleGeometry(.115,24),tints[1],[.17,.167,.007])
  sun.scale.y=w/h
  for(let j=0;j<3;j++){
    const s=new T.Shape()
    s.moveTo(-.5,-.5)
    for(let i=0;i<=43;i++){
      const x=i/43-.5
      const curve=(.14-.035*j)*Math.sin(x*6.7-.127+1.774*j+variant)+.018*Math.sin(x*22+j)
      s.lineTo(x,-.02-.145*j+curve)
    }
    s.lineTo(.5,-.5)
    s.closePath()
    mesh(frame,new T.ShapeGeometry(s),tints[j+2],[0,0,.017+.006*j])
  }
  for(let j=0;j<4;j++){
    rod(frame,[-.31+.067*j,.204+j*.006,.062],[-.283+.067*j,.181+j*.006,.062],.0037,ink,undefined,5)
    rod(frame,[-.283+.067*j,.181+j*.006,.062],[-.237+.067*j,.203+j*.006,.062],.0032,ink,undefined,5)
  }
}
function clock(parent:Host,p:Palette,at:P) {
  const g=group(parent,at)
  rod(g,[0,0,0],[0,0,.037],.179,walnut,undefined,28)
  rod(g,[0,0,.037],[0,0,.043],.165,ivory,undefined,28)
  for(let i=0;i<12;i++){
    const a=-TAU*i/12
    const tick=group(g,[0,0,.045])
    tick.rotation.z=a
    box(tick,[0,.137,0],[i%3===0?.012:.005,.026,.003],ink)
  }
  rod(g,[0,0,.049],[0,.113,.049],.004,ink)
  rod(g,[0,0,.049],[-.043,-.074,.049],.006,ink)
  ball(g,[0,0,.052],[.021,.021,.013],p.bronze)
}

function foyer(parent:Host,p:Palette) {
  const g=group(parent,[-1.543,0,-4.392],'entry')
  // Flush cabinetry surrounds a recessed communications cabinet. The removable
  // service panel and the separate electrical panel stay accessible.
  box(g,[0,1.24,.011],[1.788,2.465,.022],'#bd9273')
  for(let i=0;i<=29;i++) box(g,[-.836+i*.057,.981,.025],[.015,2.001,.012],i%2?oak:ash)
  box(g,[-.631,1.202,.208],[.484,2.385,.415],walnut,.009)
  box(g,[-.638,1.18,.424],[.461,2.30,.032],'#35574f',.013)
  rod(g,[-.46,.809,.457],[-.46,1.371,.457],.011,p.bronze)
  for(const y of [.811,1.365])rod(g,[-.46,y,.436],[-.46,y,.46],.007,p.bronze)
  box(g,[.248,2.267,.228],[1.26,.447,.454],oak,.014)
  for(let i=0;i<3;i++){
    box(g,[-.175+i*.421,2.264,.461],[.414,.423,.029],ash,.005)
    box(g,[-.175+i*.421,2.093,.485],[.125,.011,.018],brass)
  }
  box(g,[.251,2.026,.255],[1.176,.019,.172],p.lamp,.004,'lamp')
  box(g,[.252,.187,.211],[1.214,.336,.392],walnut,.012)
  for(const d of [-1,1])box(g,[.251+.30*d,.18,.41],[.59,.287,.028],ash,.006)
  box(g,[.252,.372,.213],[1.235,.049,.422],oak,.006)
  cushion(g,[.252,.425,.223],[1.218,.103,.422],'#405f55',0,ivory)
  shade(g,[.254,.003,.325],2.19,.71)
  const rail=group(g,[.218,1.713,.046])
  box(rail,[0,0,0],[1.035,.056,.03],walnut,.009)
  for(const offset of [-.44,-.22,0,.22,.44]) {
    rod(rail,[offset,0,0],[offset,.014,.081],.011,p.bronze)
    ball(rail,[offset,.014,.081],[.031,.031,.03],brass)
  }
  // Shoulder straps and a soft-sided bag hung on the peg.
  const bag=group(rail,[-.44,.011,.078])
  pipe(bag,[[-.11,-.299,0],[-.071,-.036,-.013],[0,.007,0],[.053,-.034,.006],[.088,-.298,.058]],.013,walnut,undefined,.061)
  box(bag,[0,-.433,.052],[.303,.325,.139],'#b66c41',.046)
  box(bag,[0,-.38,.117],[.286,.151,.031],'#a25639',.014)
  box(bag,[0,-.436,.137],[.057,.029,.011],p.bronze,.003)
  const base=group(parent,[1.591,0,-4.394],'entry')
  box(base,[0,.563,.012],[1.852,1.124,.021],'#789487')
  for(let j=0;j<4;j++){
    const x=(j-1.5)*.453
    for(const z of [-1,1]) {
      box(base,[x+z*.19,.55,.03],[.013,.816,.015],'#87a294')
      box(base,[x,.55+z*.404,.03],[.378,.012,.015],'#87a294')
    }
  }
  box(base,[0,1.125,.033],[1.887,.036,.068],ash,.006)
  print(base,[.602,1.748,.029],.431,.566,1)
  clock(base,p,[.033,2.167,.016])
  const umbrella=group(base,[.683,0,.231])
  profile(umbrella,[0,0,0],[[.013,0],[.128,0],[.138,.362],[.137,.394],[.12,.395],[.114,.346],[0,.346]],ink)
  const coat=group(umbrella,[.032,.366,.013])
  coat.rotation.z=-.094
  profile(coat,[0,0,0],[[.016,0],[.058,.172],[.067,.317],[.061,.438],[0,.434]],'#b57147',12)
  pipe(coat,[[0,.407,0],[0,.55,0],[.074,.55,0],[.074,.501,0]],.012,walnut,undefined,.032)
}

/** Tracks bolt to the reveal. A warm pendant stays below the removed ceiling plane. */
function diningLight(parent:Host,p:Palette) {
  const g=group(parent,[-.924,0,-2.463],'lamp')
  box(g,[0,2.575,-.903],[.051,.047,2.057],walnut,.005)
  disc(g,[0,2.552,0],.108,.042,ink)
  rod(g,[0,2.551,0],[0,1.928,0],.006,ink)
  disc(g,[0,1.953,0],.041,.092,p.bronze)
  profile(g,[0,1.732,0],[[.311,0],[.307,.025],[.208,.102],[.113,.182],[.054,.198],[0,.197]],'#31544d',36)
  profile(g,[0,1.731,0],[[.312,.004],[.316,.002],[.316,-.013],[.31,-.016],[.287,-.016],[.29,.004]],p.bronze,36)
  ball(g,[0,1.719,0],[.498,.103,.498],p.lamp,undefined,26)
  const s=group(parent,[-.708,2.168,-4.36],'lamp')
  pipe(s,[[0,0,0],[0,0,.119],[0,.124,.12]],.014,p.bronze)
  ball(s,[0,.164,.122],[.105,.105,.105],p.lamp)
}

/** Integrated tiling masks the upturned membrane in the assembled view. */
function bathroomFinish(parent:Host,p:Palette){
  const g=group(parent,undefined,'tiles')
  const hues=['#629589','#749f95','#83aa9b','#6d9888','#87a899']
  for(let i=0;i<14;i++)for(let j=0;j<7;j++){
    const w=3.240/14
    box(g,[2.66+w*(i+.5),.076+j*.151,-4.381],[w-.005,.148,.026],hues[(i*13+j*7)%5])
  }
  box(g,[4.279,1.082,-4.368],[3.238,.041,.046],ash,.005)
  // A small access chase in the corner, not an exposed pipe through the tub.
  box(g,[5.688,1.216,-4.262],[.391,2.418,.248],'#9fb8ae',.008)
  box(g,[5.689,.98,-4.134],[.284,.454,.017],'#bacec3',.006,'stack')
  rod(g,[5.743,1.04,-4.113],[5.809,1.04,-4.113],.009,p.chrome)
  const holder=group(g,[3.381,1.503,-4.226],'bath')
  for(const d of [-1,1])rod(holder,[d*.273,0,-.153],[d*.273,0,.027],.012,p.chrome)
  rod(holder,[-.277,0,.023],[.277,0,.023],.014,p.chrome)
  sheet(holder,[[0,-.332,-.009],[0,.009,-.003],[0,.022,.021],[0,0,.05],[0,-.332,.049],[0,-.402,.052]],.314,p.fabric,.007,'x')
  const shelf=group(g,[4.72,1.409,-4.269],'tub')
  box(shelf,[0,0,0],[.726,.029,.207],oak,.004)
  for(let i=0;i<3;i++){
    const a=-.204+i*.092,h=.127+.039*i
    disc(shelf,[a,.015+h/2,0],.034,h,i===0?'#53776a':i===1?'#a87448':chalk)
    disc(shelf,[a,.027+h,0],.021,.024,p.bronze)
  }
  plant(shelf,[.206,.019,0],.414,57,'#d5b38c','herb')
}
function bedroomWall(parent:Host,p:Palette,small:boolean) {
  const g=group(parent,small?[-5.796,0,2.734]:[5.895,0,2.014],small?'smallBedroom':'bedroom')
  g.rotation.y=small?Math.PI/2:-Math.PI/2
  const width=small?2.894:3.422
  const shade=small?'#839da6':'#8f9d83'
  box(g,[0,.683,.01],[width,1.348,.018],shade)
  for(let i=-11;i<=11;i++)box(g,[i*width/24,.682,.023],[.017,1.342,.015],small?'#92a7aa':'#a2ab90')
  box(g,[0,1.364,.039],[width,.037,.067],ash,.005)
  if(small) {
    print(g,[-.221,1.971,.033],.784,.873,1)
    print(g,[.465,1.903,.026],.386,.473,2)
  }else {
    print(g,[0,1.983,.032],1.483,.792,2)
  }
  for(const x of [-1.096,1.096]){
    rod(g,[x,1.746,.021],[x,1.746,.134],.018,p.bronze)
    ball(g,[x,1.764,.143],[.154,.155,.154],p.lamp,'lamp')
  }
}

export function dressNorth(parent:Host,p:Palette) {
  foyer(parent,p)
  diningLight(parent,p)
  bathroomFinish(parent,p)
}
export function dressSide(parent:Host,p:Palette,left:boolean) {
  bedroomWall(parent,p,left)
}
