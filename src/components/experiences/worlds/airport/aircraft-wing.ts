import * as THREE from 'three'
import { Skin, PI, sin, cos, sides, sub, sum, lerp, cross, unit, scale, wingRise, type Face, type Point } from './aircraft-shapes'
import { tailMap, type Livery } from './aircraft-paint'

// Span station, leading edge, trailing edge, chord height, thickness and local upturn.
type Section = [number, number, number, number, number, number]
const wing: Section[] = [
  [2.37,5.122,-.948,2.575,.774,0],
  [3.8,4.385,-.98,2.674,.669,0],
  [6.04,3.235,-1.018,2.828,.519,0],
  [9.8,1.277,-1.939,3.127,.37,0],
  [14.12,-.974,-2.997,3.511,.219,0],
  [16.66,-2.294,-3.622,3.772,.147,.13],
  [17.02,-2.489,-3.713,3.87,.135,.413],
  [17.28,-2.68,-3.80,4.078,.123,.878],
  [17.417,-2.827,-3.867,4.364,.109,1.265],
  [17.708,-3.314,-4.13,5.503,.085,1.33],
  [17.9,-3.79,-4.42,6.3,.052,1.359],
]
const glove: Section[] = [
  [.811,7.069,-3.717,2.428,1.101,0],
  [1.516,6.938,-3.163,2.474,1.27,0],
  [1.777,6.426,-2.353,2.538,1.197,0],
  [1.94,5.868,-1.663,2.551,.935,0],
  [2.143,5.411,-1.157,2.562,.836,0],
  wing[0],
]
const stabilizer: Section[] = [
  [.49,-11.319,-15.571,4.065,.487,0],
  [2.45,-12.547,-15.993,4.284,.353,0],
  [5.95,-14.834,-16.752,4.723,.217,0],
  [6.225,-15.027,-16.755,4.763,.144,0],
]
const fin = [
  [4.64,-10.88,-16.73,.281],
  [5.485,-8.965,-16.991,.392],
  [5.68,-10.418,-17.034,.392],
  [5.887,-11.239,-17.092,.373],
  [6.266,-11.912,-17.156,.35],
  [10.94,-15.428,-18.172,.147],
  [11.57,-15.928,-18.305,.122],
  [11.76,-16.151,-18.291,.108],
]
const sectionBetween = (a:Section,b:Section,t:number) => a.map((v,i)=>lerp(v,b[i],t)) as Section

// Scaled four-digit airfoil thickness law with a softly cambered centre line.
function shape(t: number) {
  return 10*(.2969*Math.sqrt(t)-.126*t-.3516*t*t+.2843*t*t*t-.1015*t*t*t*t)
}
function airfoil(q: Section, t: number, s: Face, face: number, offset=0): Point {
  const [span, nose, trailing, height, thick, roll]=q
  const rise = (nose-trailing)*(.018*(1-2*t)+.022*sin(t*PI)) + .5*face*thick*shape(t) + offset
  return [lerp(nose,trailing,t),height+rise*cos(roll),s*(span-rise*sin(roll))]
}
// Normals follow the same continuous airfoil on adjacent strips. In particular,
// the upper and lower surfaces meet tangentially at the rounded leading edge.
function contourNormal(q:Section, a:Section, b:Section, t:number, s:Face, f:Face) {
  const along:Point = t===0
    ? [0,f*cos(q[5]),-s*f*sin(q[5])]
    : sub(airfoil(q,Math.min(1,t+.0001),s,f),airfoil(q,Math.max(0,t-.0001),s,f))
  const k = wing.indexOf(q)
  const across = k>0 && k<wing.length-1
    ? sum(unit(sub(airfoil(q,t,s,f),airfoil(wing[k-1],t,s,f))),unit(sub(airfoil(wing[k+1],t,s,f),airfoil(q,t,s,f))))
    : sub(airfoil(b,t,s,f),airfoil(a,t,s,f))
  return scale(unit(cross(along,across)),s*f)
}

function wingStrip(batch:Skin, a:Section,b:Section, s:Face, t0:number, t1:number, colour:number, high:boolean) {
  const chord=high ? [0,.001,.005,.015,.042,.078,.105,.164,.264,.401,.52,.602,.677,.749,.836,.938,1] : [0,.044,.29,.72,1]
  const steps = chord.filter(x=>x>=t0 && x<=t1)
  for(const f of sides) {
    for(const q of [a,b]) {
      for(const [i,t] of steps.entries()) {
        const n=high ? contourNormal(q,a,b,t,s,f) : undefined
        const k=batch.vertex(airfoil(q,t,s,f),colour,undefined,n)
        if(q===b && i) batch.quad(k-steps.length-1,k-steps.length,k,k-1,s!==f)
        if(!high) continue
        const junction=1-.31*Math.max(0,1-(q[0]-1.65)/1.41)
        const wash=f<0 ? .805 : t>.6 ? .915 : t<.087 ? .93 : 1
        for(let c=0;c<3;c++) batch.rgb[3*k+c]*=wash*junction
      }
    }
  }
  if(high) {
    for(const t of [t0,t1]) {
      if(t===0) continue
      batch.panel(airfoil(a,t,s,-1),airfoil(a,t,s,1),airfoil(b,t,s,1),airfoil(b,t,s,-1),0x55656c)
    }
  }
}

function tipCap(batch: Skin, q: Section, s: Face, start: number, end:number, colour: number) {
  batch.patch(12,1,colour,(u,v)=>airfoil(q,lerp(start,end,u),s,2*v-1),s===1)
}

function spanLine(batch: Skin, a: Section, b: Section, s: Face, t: number, colour=0x758489, width=.021, y=.015) {
  batch.patch(1,1,colour,(u,v)=>{
    const q=v===0?a:b
    return airfoil(q,t+(u-.5)*width/(q[1]-q[2]),s,1,y)
  },s===-1)
}

function chordLine(batch: Skin, q: Section, s: Face, t0:number, t1:number, colour=0x809193, width=.016) {
  batch.patch(8,1,colour,(u,v)=>sum(airfoil(q,lerp(t0,t1,u),s,1,.014),[0,0,(v-.5)*width]),s===-1)
}

function dorsal(root: THREE.Group, scheme: Livery, high: boolean) {
  const finSkin=new Skin()
  const chord=high ? [0,.018,.069,.163,.328,.607,.751,.885,1] : [0,.18,.65,1]
  for(const s of sides) {
    const at = (u:number,v:number): Point => {
      const [y,nose,end,thick] = fin[Math.round(v*(fin.length-1))]
      const f=chord[Math.round(u*(chord.length-1))]
      return [lerp(nose,end,f),y,s*shape(f)*thick]
    }
    finSkin.patch(chord.length-1,fin.length-1,0xffffff,at,s===1,(u,v)=>{
      const [x,y]=at(u,v)
      return [(x+18.5)/9.62,(y-4.94)/6.82]
    })
  }
  finSkin.finish(root,new THREE.MeshStandardMaterial({map:tailMap(scheme,high),roughness:.36,metalness:.14,side:THREE.DoubleSide}), 'Vertical stabilizer')
}

// Stencilled registration follows the upper skin of the starboard wing. Glyphs
// run along the span and are drawn as thin strips, not an extra texture or draw.
function wingRegistration(paint:Skin) {
  const glyphs=[
    [[0,1,0,0,.70,0,1,.14,1,.33,.71,.5,0,.5],[.71,.5,1,.62,1,.84,.70,1,0,1]],
    [[0,0,.5,.47,1,0],[.5,.47,.5,1]],
    [[0,.5,.94,.5]],
    [[.18,.5,0,.35,0,.12,.2,0,.8,0,1,.12,1,.35,.82,.5,.18,.5,0,.64,0,.87,.2,1,.8,1,1,.87,1,.64,.82,.5]],
    [[0,.17,.2,0,.8,0,1,.14,1,.37,0,1,1,1]],
    [[0,.04,.76,0,1,.16,1,.37,.77,.5,.37,.5],[.77,.5,1,.63,1,.84,.75,1,0,.97]],
    [[.93,.08,.67,0,.28,.02,0,.31,0,.86,.27,1,.79,.98,1,.85,1,.59,.77,.47,.21,.47,0,.57]],
  ]
  for(const [index,segments] of glyphs.entries()) {
    for(const points of segments) {
      for(let j=0;j<points.length-2;j+=2) {
        const a=points[j], b=points[j+1]
        const dx=points[j+2]-a, dy=points[j+3]-b
        const norm=.02/Math.hypot(dx*.32,dy*.655)
        paint.patch(1,1,0x405966,(u,v)=>{
          const z=10.023+.485*index+(a+dx*u)*.32+(2*v-1)*dy*.655*norm
          const q=sectionBetween(wing[3],wing[4],(z-wing[3][0])/(wing[4][0]-wing[3][0]))
          const t=.427+((b+dy*u-.5)*.655-(2*v-1)*dx*.32*norm)/(q[1]-q[2])
          return airfoil(q,t,1,1,.012)
        },true)
      }
    }
  }
}

type Surface = 'flap' | 'slat' | 'spoiler'
interface Joint {
  lo: number
  hi: number
  hinge: THREE.Vector3
  axis: THREE.Vector3
  angle: number
  kind: Surface
  travel: THREE.Vector3
}

function atSpan(z:number) {
  const i=Math.max(1,wing.findIndex(q=>q[0]>=z))
  const a=wing[i-1], b=wing[i]
  return sectionBetween(a,b,(z-a[0])/(b[0]-a[0]))
}

// All 24 moving surfaces stay in the same indexed draw. Each group of vertices
// rotates about its own swept hinge. No per-frame allocation or shader patches.
function animateWing(geometry:THREE.BufferGeometry, joints:Joint[]) {
  const pos=geometry.getAttribute('position') as THREE.BufferAttribute
  const normal=geometry.getAttribute('normal') as THREE.BufferAttribute
  const p=pos.array as Float32Array, n=normal.array as Float32Array
  const resting=p.slice(), restNormals=n.slice()
  pos.setUsage(THREE.DynamicDrawUsage)
  normal.setUsage(THREE.DynamicDrawUsage)
  geometry.computeBoundingSphere()
  if(geometry.boundingSphere) geometry.boundingSphere.radius+=1
  const v=new THREE.Vector3(), rotation=new THREE.Quaternion()
  let lastFlaps=0, lastSpoilers=0, lastLoad=0
  return (flaps:number, spoilers:number, load:number) => {
    if(lastFlaps===flaps && lastSpoilers===spoilers && lastLoad===load) return
    lastFlaps=flaps
    lastSpoilers=spoilers
    lastLoad=load
    p.set(resting)
    n.set(restNormals)
    for(const {lo,hi,hinge,axis,angle,kind,travel} of joints) {
      // Slats reach their intermediate position before the aft flaps finish travelling.
      const amount=kind==='spoiler' ? spoilers : kind==='slat' ? Math.sqrt(flaps) : flaps
      if(!amount) continue
      rotation.setFromAxisAngle(axis,angle*amount)
      for(let k=lo;k<hi;k+=3) {
        v.fromArray(resting,k).sub(hinge).applyQuaternion(rotation).add(hinge).addScaledVector(travel,amount)
        p[k]=v.x; p[k+1]=v.y; p[k+2]=v.z
        v.fromArray(restNormals,k).applyQuaternion(rotation)
        n[k]=v.x; n[k+1]=v.y; n[k+2]=v.z
      }
    }
    // A slight elastic rise outboard of the pylons. Apply the inverse transpose
    // to the normal so that the sky reflection follows the changing curvature.
    if(load>0) for(let k=0;k<p.length;k+=3) {
      const z=p[k+2]
      if(Math.abs(z)<=6.27) continue
      const rise=load*wingRise(z)
      p[k+1]+=rise
      n[k+2]-=Math.sign(z)*n[k+1]*2*rise/(Math.abs(z)-6.27)
    }
    pos.needsUpdate=true
    normal.needsUpdate=true
  }
}

export function makeWings(root:THREE.Group, airframe:Skin, finish:THREE.Material, scheme:Livery, high:boolean) {
  const paint=high ? new Skin() : airframe
  const joints:Joint[]=[]
  function joint(lo:number,kind:Surface,a:Section,b:Section,s:Face,t:number,face:number,angle:number,travel:Point) {
    const hinge=airfoil(a,t,s,face)
    const axis=new THREE.Vector3(...sub(airfoil(b,t,s,face),hinge)).normalize()
    joints.push({lo,hi:paint.pos.length,hinge:new THREE.Vector3(...hinge),axis,kind,angle:angle*s,travel:new THREE.Vector3(...travel)})
  }

  // The centre section above the engine is fixed. Five slats on either side
  // translate forwards on paired tracks, then rotate down around the hinge.
  function leadingEdge(a:Section,b:Section,s:Face,moves:boolean) {
    const start=paint.pos.length
    wingStrip(paint,a,b,s,0,.105,0xbac7cb,true)
    spanLine(paint,a,b,s,.042,0x9dabb0,(a[1]-a[2])*.042,.009)
    chordLine(paint,a,s,.016,.105,0x66777e,.019)
    if(!moves) return
    for(const q of [a,b]) tipCap(paint,q,s,0,.105,0x4b5961)
    for(const f of [.21,.78]) {
      const q=sectionBetween(a,b,f)
      const origin=airfoil(q,.094,s,0)
      paint.rod(origin,sum(origin,[-.247,-.008,0]),.027,0x455565,6)
    }
    joint(start,'slat',a,b,s,.105,0,-.288,[.176,-.064,0])
  }

  function spoiler(inner:number,outer:number,s:Face) {
    const a=atSpan(inner+.012), b=atSpan(outer-.012)
    const local=(u:number,v:number,h:number) => airfoil(sectionBetween(a,b,v),lerp(.602,.744,u),s,1,h)
    paint.patch(3,1,0x54636b,(u,v)=>local(u,v,.006),s===-1)
    const start=paint.pos.length
    paint.patch(3,1,0xb9c7cc,(u,v)=>local(.014+.966*u,.006+.988*v,.019),s===-1)
    paint.patch(3,1,0x687a85,(u,v)=>local(.014+.966*u,.006+.988*v,-.005),s===1)
    for(const v of [.006,.994]) {
      paint.patch(3,1,0x586b74,(u,y)=>local(.014+.966*u,v,lerp(-.005,.019,y)))
    }
    paint.panel(local(.98,.006,.019),local(.98,.994,.019),local(.98,.994,-.005),local(.98,.006,-.005),0x859598)
    for(const f of [.147,.5,.853]) paint.rod(local(.081,f,-.021),local(.828,f,-.021),.021,0x88959f,5)
    joint(start,'spoiler',a,b,s,.602,1,-.785,[0,0,0])
  }
  dorsal(root,scheme,high)
  if(high) wingRegistration(paint)
  for(const s of sides) {
    const fairing=high ? glove : [glove[0],glove[2],glove[5]]
    for(let i=1;i<fairing.length;i++) {
      wingStrip(paint,fairing[i-1],fairing[i],s,0,1,0xd4dcde,high)
    }
    if(high) chordLine(paint,glove[4],s,.114,.808,0x52606a,.022)
    const low = high ? wing : [wing[0],wing[2],wing[4],wing[6],wing[8],wing[10]]
    for(let i=1;i<low.length;i++) {
      const a=low[i-1],b=low[i]
      const tint=b[0]<=17.28 ? 0xd0d9db : b[0]<17.6 ? scheme.sea : scheme.dark
      const moves=high && i<=4
      const slatted=high && i<=5
      wingStrip(paint,a,b,s,slatted ? .105 : 0,moves ? .749 : 1,tint,high)
      if(!high) continue
      if(slatted) {
        if(i===2) {
          const pylon=atSpan(5.346)
          leadingEdge(a,pylon,s,true)
          leadingEdge(pylon,b,s,false)
        } else if(i===3) {
          const pylon=atSpan(6.308)
          leadingEdge(a,pylon,s,false)
          leadingEdge(pylon,b,s,true)
        } else leadingEdge(a,b,s,true)
      }
      if(i<=6) {
        spanLine(paint,a,b,s,.105,0x727c80)
        spanLine(paint,a,b,s,.164,0x98a9b0,.013)
        if(!moves) spanLine(paint,a,b,s,.602,0x879899,.026)
        spanLine(paint,a,b,s,.749,0x576976,.028)
        for(let j=0;j<2;j++) {
          const q=sectionBetween(a,b,j/2)
          chordLine(paint,q,s,.105,.164)
          if(!moves) chordLine(paint,q,s,.602,.741,0x64757c,.022)
          if(j===0) chordLine(paint,q,s,.167,.596,0x9aa7a8,.013)
        }
        if(i<=4) {
          spanLine(paint,a,b,s,.258,0x495760,.032,.019)
          spanLine(paint,a,b,s,.594,0x495760,.03,.019)
        }
        if(i===1) {
          const base=sectionBetween(a,b,.09)
          chordLine(paint,base,s,.256,.59,0x495760,.037)
          for(let j=0;j<3;j++) {
            const q=sectionBetween(a,b,.314)
            const mark=airfoil(q,.463+.024*j,s,1,.021)
            paint.rod(mark,sum(mark,[0,.016,s*.207]),.021,0xc08c41,4)
          }
        }
      } else if(i===9) {
        for(const f of sides) {
          paint.patch(10,1,scheme.trim,(u,v)=>airfoil(sectionBetween(a,b,.23+.37*u+v*.113),u,s,f,.004*f),s!==f)
        }
      }
    }
    tipCap(paint,wing[10],s,0,1,scheme.dark)
    for(let i=1;i<stabilizer.length;i++) {
      const a=stabilizer[i-1],b=stabilizer[i]
      wingStrip(paint,a,b,s,0,1,0xd5dee0,high)
      if(high) {
        spanLine(paint,a,b,s,.042,0x899da6,.127)
        spanLine(paint,a,b,s,.72,0x79888d,.032)
        chordLine(paint,a,s,.115,.72)
      }
    }
    tipCap(paint,stabilizer[3],s,0,1,0x748894)
    if(!high) continue

    paint.ball([-2.69,4.016,s*17.302],[.099,.066,.073],s===1?0x00b768:0xc41b21)
    const panels=[2.602,4.19,6.04,8.652,11.448,14.083]
    for(let i=1;i<panels.length;i++) spoiler(panels[i-1],panels[i],s)

    // Two independent hinge lines at the break in trailing-edge sweep.
    for(const [lo,hi] of [[0,2],[2,4]]) {
      // A fixed forebody houses the track. The streamlined aft sleeve travels
      // with the flap, preventing the canoe from poking through the lowered skin.
      const stations=lo
        ? [wing[3],sectionBetween(wing[3],wing[4],.82)]
        : [sectionBetween(wing[0],wing[1],.79),wing[2]]
      const tracks=stations.map(q=>({
        p:airfoil(q,.744,s,-1,-.093), chord:q[1]-q[2], r:q[0]>8 ? .143 : .193,
      }))
      for(const {p,chord,r} of tracks) {
        paint.lathe(p,[1,.093,0],[[-.089*chord,0],[-.077*chord,r*.58],[.007*chord,r*.92],[.127*chord,r*.54],[.159*chord,0]],0xb3bec3,10)
        paint.rod(sum(p,[-.221,0,0]),sum(p,[.13,.038,0]),.052,0x6e7c85,8)
      }
      const start=paint.pos.length
      for(let i=lo;i<hi;i++) {
        const a=wing[i],b=wing[i+1]
        wingStrip(paint,a,b,s,.749,1,0xc1cdd2,true)
        spanLine(paint,a,b,s,.842,0x81969d,.017)
        chordLine(paint,a,s,.754,.994,0x48545c,.021)
        chordLine(paint,sectionBetween(a,b,.57),s,.754,.994,0x87989e,.014)
      }
      tipCap(paint,wing[lo],s,.749,1,0x48565a)
      tipCap(paint,wing[hi],s,.749,1,0x48565a)
      for(const {p,chord,r} of tracks) {
        paint.lathe(p,[1,.093,0],[
          [-.371*chord,0],[-.324*chord,r*.58],[-.242*chord,r*.818],
          [-.083*chord,r],[-.021*chord,r*.942],[.039*chord,r*.628],[.042*chord,0],
        ],0xc2ced1,12)
      }
      joint(start,'flap',wing[lo],wing[hi],s,.749,0,.542,[-.288,-.079,.005*s])
    }

    // Wing-body fairing, exposed tracks and vents.
    paint.ball([1.263,2.127,s*1.316],[4.776,.422,.723],0xaebdc1,26,9)
    for (let j=0;j<3;j++) {
      const q=sectionBetween(wing[1],wing[2],j*.305+.19)
      const p=airfoil(q,.416,s,1,.008)
      paint.rod(p,sum(p,[0,.009,0]),.103,0x75818a,16,true)
      paint.rod(sum(p,[0,.009,0]),sum(p,[0,.012,0]),.082,0xc0cccf,16,true)
      paint.rod(sum(p,[-.053,.013,0]),sum(p,[.053,.013,0]),.01,0x63737c,5)
    }
    for(let k=0;k<3;k++) {
      const q=sectionBetween(wing[4],wing[5],.33+k*.283)
      const end=airfoil(q,.994,s,0)
      paint.rod(end,sum(end,[-.286,0,s*.011]),.011,0x566367,5)
    }
  }

  if(!high) return () => {}
  const mesh=paint.finish(root,finish,'Wings · slats, spoilers and flaps')
  return animateWing(mesh.geometry,joints)
}
