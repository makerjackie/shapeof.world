import * as T from 'three'
import { ease } from './model'
import { sequence, Shapes, type XYZ } from './organic'
import { colonies, type Strip } from './osedax'

export const WHALE_X = -11.65

/** A schematic baleen whale fall, partly disarticulated on its side.
 * The long axis lies across the ROV's field of view. Z+ points to the rostrum. */
export function* skeleton() {
  const s = new Shapes(), random = sequence(786445)
  const { sin, cos } = Math
  const patches: Strip[] = []

  // Occipital shield, paired temporal openings, lower jaws and long maxillae.
  s.pebble([-.31,.53,3.19],[.512,.548,.54],1,.189,26)
  s.pebble([-.16,.777,3.28],[.427,.397,.608],1,.152,21)
  for (const f of [-1,1]) {
    const side = (x:number,y:number,z:number): XYZ => [x*f-.275+.27*(z-3), y-.13*f*x, z]
    const plate = [[2.78,.031,.085,.62],[2.95,.24,.278,.643],[3.21,.53,.343,.74],
      [3.45,.67,.205,.794],[3.73,.618,.173,.758],[3.97,.594,.124,.591],
      [4.42,.532,.103,.406],[4.78,.422,.082,.311],[5.14,.31,.069,.229],
      [5.6,.156,.061,.177],[5.96,.052,.028,.14],[6.06,.009,.008,.12]]
    s.loft(plate.length-1,26,1,(j,a,t)=>{
      const [z,w,h,y] = plate[j]
      const along = .5+.5*cos(a)
      return side(.025+along*w*1.13, y+sin(a)*h-.245*along*(1-t)+.028*sin(a*3.2+t*1.7),z+.034*sin(4*a))
    })
    s.shaft([side(.113,.974,3.24),side(.153,1.09,3.48),side(.107,.882,3.873),
      side(.098,.54,4.38),side(.074,.31,5.17),side(.022,.18,5.979)],[.087,.124,.082,.059,.043,.014],1,.68,12)
    s.shaft([side(.315,.81,3.09),side(.654,.88,3.17),side(.86,.69,3.365),
      side(.733,.441,3.767),side(.58,.408,3.898)],[.164,.132,.089,.081,.128],1,1.09,13,24)
    s.shaft([side(.346,.317,3.014),side(.677,.369,3.185),side(.86,.331,3.529),
      side(.68,.379,3.786)],[.221,.149,.085,.102],1,.77,11)
    s.shaft([side(.658,.207,3.021),side(.962,.174,3.49),side(1.05,.185,4.026),
      side(.976,.141,4.624),side(.681,.122,5.31),side(.32,.108,5.927),
      side(.134,.091,6.192)],[.173,.173,.141,.128,.115,.081,.068],1,.73,14,39)
    s.shaft([side(.988,.177,3.443),side(.939,.354,3.449),side(.871,.434,3.471)],[.124,.095,.033],1,.71,9)
  }

  // Vertebral centra have flared end plates, neural spines and paired processes.
  for (let i=0; i<38; i++) {
    if (i%8===0) yield
    const z = 2.782 - i*(.192+.00135*i) + .042*random()
    const t = i/37
    const x = -.36-.27*sin(7*t)-.623*t*t+.151*t*random()
    const r = .104+.065*sin(Math.PI*(t+.082))-.071*t*t
    const y = .229+.09*sin(t*6)+.055*random()-.106*t
    const len = .16+.068*sin(t*4.1)
    const b = .205*sin(i*1.343)+.452+.712*t
    const at = (dx:number,dy:number,dz:number): XYZ => [x+dx*cos(b)-dy*sin(b),y+dx*sin(b)+dy*cos(b),z+dz]
    const centrum = s.loft(8,15,1,(j,a,q)=>{
      const rd = r*[.14,.89,.995,1.029,.883,.971,1.02,.93,.113][j]*(1+.053*sin(3*a+.76*i)+.042*random())
      return at(rd*cos(a),rd*sin(a),(q-.5)*len+.008*sin(a*2))
    })
    const spine = s.shaft([at(0,.55*r,0),at(.04*r,1.55*r,.016),at(-.12*r,2.73*r,-.046),at(-.29*r,3.12*r,-.11)],[r*.49,r*.65,r*.341,r*.233],1,1.47,8,9)
    for (const f of [-1,1]) {
      s.shaft([at(.44*r*f,0,0),at(1.43*r*f,.33*r,.01),at(2.44*r*f,.43*r,-.032)],[r*.39,r*.38,r*.248],1,1.67,7,6)
    }
    if (i>3 && i<33 && i%5!==3) {
      patches.push({ start:centrum, sides:15, from:1, to:7, count:Math.round(310*r) })
      if (i%3!==1) patches.push({ start:spine, sides:8, from:4, to:8, count:Math.round(376*r) })
    }
  }

  yield
  // One side of the rib cage still arches above the sediment. The other side
  // has fallen flat. Several of the outer ribs have broken free and rotated.
  for (let i=0;i<12;i++) {
    const t=i/11, z = 2.276-i*.193+random()*.087
    const bow = Math.sin(Math.PI*(t*.875+.053))
    const h = .33+.972*bow+.116*random(), w = .51+.838*bow
    const tip = z-.35-.54*t
    const high:XYZ = [-.088,h+.043,z-.174-.082*t]
    const path:XYZ[] = [[-.451,.35,z],[-.446,.273+.69*h,z-.046],high,
      [.46*w,.93*h,z-.264],[.863*w,.53*h,z-.42-.17*t],[w,.096,tip],
      [w-.067,-.031,tip-.125]]
    if(i===6) path.splice(4)
    if(i===9 || i===1) for(const p of path) { p[1]*=.48; p[2]-=.28 }
    const rib=s.shaft(path,[.086,.078,.064,.053,.05,.046,.033],1,.73,12,27)
    if(i!==3 && i!==10) {
      const from=5+(i*5)%6, to=i===6 ? 25 : 12+(i*5)%7
      patches.push({ start:rib, sides:12, from, to, count:116+i%4*28 })
    }
    s.shaft([[-.581,.27,z],[-.846,.186,z+.081],[-.73-w*.46,.109,z-.043],
      [-.56-w,.061,tip+.122],[-.49-w,.036,tip-.279]],[.093,.065,.053,.048,.034],1,1.13,10,18)
  }
  yield
  // A blade-like scapula, humerus, radius and ulna, partly buried digits.
  s.loft(10,15,1,(_i,a,t)=>{
    const width = (.075+.549*t)*(1-.85*Math.max(0,t-.85)*6.66)
    return [.97+.89*t+.07*cos(a), .077+.17*t+.055*sin(a)+.041*cos(2*a),
      2.75+width*cos(a)-.254*t-.19*t*cos(a)**2]
  })
  const arm: XYZ[] = [[1.18,.143,2.636],[1.46,.186,2.197],[1.81,.11,1.899]]
  s.shaft(arm,[.165,.132,.148],1,.82,12,16)
  for (const f of [-1,1]) s.shaft([[1.78,.096,1.83],[1.897+.092*f,.122,1.546],[2+.106*f,.086,1.254]],[.096,.061,.074],1,.84,10)
  for (let i=-2;i<=2;i++) for(let j=0;j<4;j++){
    s.pebble([2+(i*.076)*(j*.34+1),.064+random()*.041,1.11-j*.131],[.038,.046,.061],1)
  }
  // Detached fragments and clumps of small bivalves.
  for(let i=0;i<59;i++){
    const x = random()*4-2.1, z = random()*10.4-5
    s.pebble([x,.034,z],[.056+random()*.061,.034+random()*.046,.087+random()*.144],1,.33,8,random()*4)
  }
  for(let i=0;i<164;i++) {
    const a=random()*Math.PI*2, r=1.08+random()**2
    s.pebble([r*cos(a),.04,r*sin(a)*2.4],[.045,.038,.066],3,.087,6,a)
  }
  yield
  const geometry = s.build()
  yield
  weather(geometry)
  geometry.translate(WHALE_X,0,0)
  yield
  return { geometry, plumes:colonies(geometry,patches) }
}

/** A local height envelope for sediment retained between bones. Encode
 * shelter in the fractional part of the bone material, from 1 to 2.
 * One pass over the static skeleton; no screen-space grain or stain mask. */
function weather(geometry:T.BufferGeometry) {
  const { position:p, kind }=geometry.attributes
  const stride=96, cells=new Float32Array(stride*233)
  const cell=(i:number)=>Math.round(46+p.getX(i)*16)+stride*Math.round(116+p.getZ(i)*16)
  for(let i=0;i<p.count;i++){
    if(kind.getX(i)===1) {
      const k=cell(i)
      cells[k]=Math.max(cells[k],p.getY(i))
    }
  }
  const offsets=[-stride-1,-stride,-stride+1,-1,1,stride-1,stride,stride+1]
  for(let i=0;i<p.count;i++){
    if(kind.getX(i)!==1) continue
    const k=cell(i), y=p.getY(i)
    let cover=0
    for(const d of offsets) {
      cover+=ease(.0,.14,cells[k+d]-y)+.52*ease(.0,.24,cells[k+2*d]-y)
    }
    kind.setX(i,1+.66*cover/(8*1.52)+.34*ease(.02,.18,cells[k]-y))
  }
}
