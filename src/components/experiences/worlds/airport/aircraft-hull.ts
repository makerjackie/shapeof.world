import * as THREE from 'three'
import { Skin, HALF, PI, RZ, RY, CY, sides, frames, hatches, hull, normalAt, rad, lerp, sum, sub, type Hatch, type Face, type Point, type Pair } from './aircraft-shapes'
import { fuselageMap, paintUV, type Livery } from './aircraft-paint'

const shellColour = 0xffffff
const sectionA = -10.06, sectionB = 14.73
// Carry the far edge above the locker bank and the complete airline wordmark.
export const cutBase = -1.113, cutBack = 1.294
const l1=hatches[0]
// Extend only the educational section through the roof directly above L1.
// The intact exterior retains its entire crown, door frame and wordmark.
export const entryCut={aft:l1.x-l1.width/2, fore:l1.x+l1.width/2, top:rad(l1.y+l1.height)}
const isWorking = (d: Hatch) => d.side===-1 || (d.cargo ? d.x > 0 : d.x < 0)

function makeWindshield(trim: Skin, glass: Skin, high: boolean) {
  // Six individually framed glazing panels conform to the rounded nose.
  const shapes: Pair[][] = [
    [[16.806,1.511],[16.422,.723],[15.976,.898],[16.278,1.518]],
    [[16.348,.66],[15.686,.443],[15.491,.732],[15.895,.818]],
    [[15.605,.428],[14.996,.397],[15.033,.665],[15.403,.724]],
  ]
  for(const s of sides) {
    for(const [i,shape] of shapes.entries()) {
      const [a,b,c,d] = shape
      const sample = (u:number,v:number,offset=.019) => {
        const du=Math.max(.092,Math.min(.908,u)), dv=Math.max(.125,Math.min(.875,v))
        const r=Math.max(1, Math.hypot((u-du)/.092,(v-dv)/.125))
        const param = (k:number) => {
          const m=du+(u-du)/r
          return lerp(lerp(a[k],b[k],m),lerp(d[k],c[k],m),dv+(v-dv)/r)
        }
        return hull(param(0),param(1),s,offset)
      }
      if(!high) {
        glass.patch(3,3,0x1c3643,(u,v)=>sample(u,v,.067),s===1)
        continue
      }
      // Laminate with a cool sky reflected in the top third. An enamelled mullion
      // remains visible between adjacent seals, even at a raking viewing angle.
      const n=12
      const tint=[0x13252f,0x18303d,0x192e38,0x193544,0x1f3745,0x213c4b,0x284455,0x325261,0x425e72,0x537385,0x5c7d8e,0x527081,0x344f5c]
      for(let j=0;j<=n;j++) {
        for(let k=0;k<=n;k++) {
          const id=glass.vertex(sample(k/n,j/n,.024),tint[j])
          if(j&&k) glass.quad(id-n-2,id-n-1,id,id-1,s===1)
        }
      }
      for(let j=0;j<4;j++) {
        const onEdge = (f: number) => sample(j===0?f:j===2?1-f:j===1?1:0,j===1?f:j===3?1-f:j===2?1:0,.023)
        for(let k=0;k<n;k++) trim.rod(onEdge(k/n),onEdge((k+1)/n),j===0?.023:.017,0x22323b,6)
      }
      glass.patch(n,1,0x79919d,(u,v)=>sample(u,.794+v*.028-u*.056,.026),s===1)
      if(i===0) {
        const wiper=hull(16.779,.937,s,.036)
        trim.rod(wiper,sample(.488,.169,.055),.011,0x172332)
        trim.rod(sum(wiper,[-.011,-.025,.025*s]),sample(.512,.169,.054),.006,0x394454,5)
        for(let j=0;j<5;j++) {
          const blade=(t:number)=>sample(.116+.722*t,.141+.056*t,.053)
          trim.rod(blade(j/5),blade((j+1)/5),.012,0x172332,6)
        }
        trim.ball(wiper,[.027,.031,.028],0x3d4a4c,8,4)
      }
    }
    if(high) {
      // Pitot probes and skin-mounted static ports, shown schematically.
      for(let j=0;j<2;j++) {
        const foot=hull(16.49-.29*j,-.062-.24*j,s,.013)
        const tip=sum(foot,[.075,-.026,s*.184])
        trim.ball(foot,[.11,.042,.05],0x91a1a5,10,4)
        trim.rod(foot,tip,.026,0xa2adb0)
        trim.rod(tip,sum(tip,[.231,0,0]),.014,0xb7c4c6)
      }
      trim.ball(hull(15.45,-.40,s,.006),[.056,.051,.026],0x819399,8,4)
    }
  }
}

function jamb(d: Hatch, shell: Skin) {
  const [a,b] = [rad(d.y),rad(d.y+d.height)]
  const [lo,hi] = [d.x-d.width/2,d.x+d.width/2]
  for(const x of [lo,hi]) {
    shell.patch(14,1,0x9babae,(u,v)=>hull(x,lerp(a,b,u),d.side,lerp(-.101,.004,v)),x===lo)
    shell.patch(14,1,0x324455,(u,v)=>hull(x+(v-.5)*.025,lerp(a,b,u),d.side,.006),d.side===1)
  }
  let header=0
  for(const t of [a,b]) {
    if(t===b) header=shell.faces.length
    shell.patch(4,1,0x8e9da3,(u,v)=>hull(lerp(lo,hi,u),t,d.side,lerp(-.099,.004,v)),t===a)
    shell.patch(4,1,0x233644,(u,v)=>hull(lerp(lo,hi,u),t+(v-.5)*.019,d.side,.008),t===a)
  }
  if(d.cargo) {
    for(let i=0;i<7;i++) {
      const p=hull(lerp(lo+.151,hi-.151,i/6),a,d.side,.011)
      shell.rod(sum(p,[-.053,.008,0]),sum(p,[.053,.008,0]),.024,0x45545c,7,true)
    }
    for(const x of [lo+.11,hi-.11]) {
      const p = hull(x,b,d.side,.013)
      shell.rod(sum(p,[-.081,0,0]),sum(p,[.081,0,0]),.028,0xb2bcbe,9,true)
    }
  }
  return header
}

function doorLining(d:Hatch, pivot:Point, leaf:THREE.Mesh, finish:THREE.Material) {
  const lining=new Skin()
  const at=(u:number,v:number,offset:number):Point=>sub(hull(d.x+(u-.5)*d.width, lerp(rad(d.y),rad(d.y+d.height),v), d.side, -offset),pivot)
  lining.patch(5,15,d.cargo ? 0x718387 : 0xcdd4d4,(u,v)=>at(u,v,.032))
  for (const i of [0,1]) {
    lining.patch(1,16,0xe4e4df,(u,v)=>at(i,v,u*.076))
    lining.patch(4,1,0x9aabad,(u,v)=>at(u,i,v*.076))
  }
  if(d.cargo) {
    for(let j=0;j<6;j++) {
      const u=.045+.91*j/5
      for(let k=0;k<8;k++) lining.rod(at(u,k/8,.049),at(u,(k+1)/8,.049),.025,0xa2b2b6,6)
    }
    for(const v of [.084,.631,.94]) {
      lining.rod(at(.023,v,.061),at(.977,v,.061),.026,0xbfc9ca,6)
    }
  } else {
    lining.block(at(.49,.206,.11),[.616,.274,.174],0xb5bfbd)
    lining.block(at(.49,.227,.204),[.342,.022,.039],0x813632)
    lining.ball(at(.5,.44,.035),[.119,.17,.053],0x29424e,10,7)
  }
  return lining.finish(leaf,finish,'Door stiffeners',false)
}

interface Panel {
  data: Skin
  indices: Map<number,number>
}
const panel = (): Panel => ({data:new Skin(), indices:new Map()})
const sorted = (x: number[]) => Array.from(new Set(x)).sort((a,b) => a-b)
const steps = (a:number,b:number,n:number) => Array.from({length:n+1},(_,i)=>lerp(a,b,i/n))

/** The hull is continuous across joins. The upper starboard sector can be sectioned
 * progressively by shortening its index range, without transparency or clipping shaders. */
export function makeFuselage(root: THREE.Group, trim: Skin, glass: Skin, scheme: Livery, high: boolean) {
  makeWindshield(trim,glass,high)
  const finish = new THREE.MeshStandardMaterial({
    map: fuselageMap(scheme,high), vertexColors:true, roughness:.32, metalness:.17, side:THREE.DoubleSide,
  })
  const fixed = panel(), peel = panel()
  const doors = high ? hatches.filter(isWorking).map(d=>({d, p: panel()})) : []
  const xs = sorted([
    ...frames.flatMap(([x],i) => {
      if(!high) return [x]
      const right=frames[i+1]?.[0]??x
      if(x===-10.05) return [x]
      return steps(x,right,x>12.5 ? 3 : 2)
    }),
    ...(high ? steps(sectionA,sectionB,36) : []),
    ...doors.flatMap(({d})=>[d.x-d.width/2,d.x+d.width/2]),
  ])
  const ts = sorted([
    ...steps(-PI/2,PI/2,high ? 44 : 10),
    ...(high ? [cutBase,cutBack] : []),
    ...doors.flatMap(({d})=>[rad(d.y),rad(d.y+d.height)]),
  ])
  const ranges: number[] = []
  const edges: number[] = []
  for(let i=1;i<xs.length;i++) {
    const x = (xs[i-1]+xs[i])/2
    for(const s of sides) {
      const door = doors.find(({d})=>d.side===s && Math.abs(d.x-x)<d.width*.5)
      const rim = s>0 ? cutBase : door?.d===l1 ? entryCut.top : cutBack
      for(let j=1;j<ts.length;j++) {
        const t = (ts[j-1]+ts[j])/2
        const section = high && x>sectionA && x<sectionB && t>rim
        let p = section ? peel : fixed
        if(door && t>rad(door.d.y) && t<rad(door.d.y+door.d.height)) p=door.p
        const vertex = (ix:number,it:number) => {
          const k=(s===1?1:0)*xs.length*ts.length+ix*ts.length+it
          const id=p.indices.get(k)
          if(id!==undefined) return id
          const xx=xs[ix], tt=ts[it]
          const added=p.data.vertex(hull(xx,tt,s),shellColour,paintUV(xx,tt,s),normalAt(xx,tt,s))
          p.indices.set(k,added)
          return added
        }
        p.data.quad(vertex(i-1,j-1),vertex(i,j-1),vertex(i,j),vertex(i-1,j),s===-1)
      }
    }
    if(high && x>sectionA && x<sectionB) {
      ranges.push(peel.data.faces.length)
      edges.push(xs[i])
    }
  }
  fixed.data.finish(root,finish,'Airframe · monocoque')
  if(!high) return () => {}
  const skin=peel.data.finish(root,finish,'Airframe · section')
  const hardware=new THREE.MeshStandardMaterial({vertexColors:true,metalness:.3,roughness:.41,side:THREE.DoubleSide})
  const moving = doors.map(({d,p}) => {
    const pivot=hull(d.x,rad(d.y+d.height),d.side)
    const m=p.data.finish(root,finish,d.cargo?'Cargo hatch':d.side===1?'Galley door':'Boarding door')
    const liner = new Skin()
    const header=jamb(d,liner)
    const border=liner.finish(root,hardware,'Door frame',false)
    m.geometry.translate(-pivot[0],-pivot[1],-pivot[2])
    m.position.set(...pivot)
    return {d,m,border,pivot,header,inside:doorLining(d,pivot,m,hardware)}
  })

  // Thin amber perimeter distinguishes a sectional view from a real opening.
  const edge=new Skin(), rib=new Skin()
  const arc = (batch: Skin, x: number) => {
    const point = (f: number): Point => {
      const t=lerp(cutBase, PI-cutBack,f)
      return t<PI/2 ? hull(x,t,1) : hull(x,PI-t,-1)
    }
    for (let i=0;i<41;i++) batch.rod(point(i/41),point((i+1)/41),.034,0xffb440,5)
  }
  arc(edge,sectionB)
  arc(rib,0)
  const counts=[0]
  // The rim follows the narrowing nose above the L1 passage.
  for(let i=edges.length-1;i>=0;i--) {
    const a=edges[i], b=i>0?edges[i-1]:sectionA
    for(const [s,t] of [[1,cutBase],[-1,cutBack]] as const) {
      if(s===-1 && b>=entryCut.aft && a<=entryCut.fore) {
        // Two short returns leave an unobstructed sightline through the doorway.
        for(const x of [a,b]) {
          if(x!==entryCut.aft && x!==entryCut.fore) continue
          let prev=hull(x,t,s)
          for(let n=1;n<=5;n++) {
            const next=hull(x,lerp(t,entryCut.top,n/5),s)
            edge.rod(prev,next,.027,0xffb440,5)
            prev=next
          }
        }
      } else edge.rod(hull(a,t,s),hull(b,t,s),.031,0xffb440,5)
    }
    counts.push(edge.faces.length)
  }
  const strip=new THREE.MeshBasicMaterial({ vertexColors:true })
  const edgeMesh=edge.finish(root,strip,'Section rim',false)
  const ribMesh=rib.finish(root,strip,'Section frame',false)
  edgeMesh.visible=ribMesh.visible=false

  // The tapered tail ends in a recessed auxiliary exhaust.
  trim.lathe([-HALF,4.32,0],[1,0,0], [[-.002,0],[-.01,.157],[0,.178],[.048,.191]],0x262a2d,24)
  trim.lathe([-HALF,4.32,0],[1,0,0], [[-.015,.157],[-.015,.19],[.036,.193]],0x99a39e,24)
  for (const x of [11.52,7.74,-7.79]) {
    const p = hull(x,-PI/2,1)
    trim.panel(sum(p,[-.23,.03,0]),sum(p,[-.24,-.216,0]),sum(p,[-.158,-.205,0]),sum(p,[.165,.03,0]),0xe8e9e2)
  }
  trim.ball([-12.75,5.483,0],[.76,.179,.324],0xe8ebea,16,7)

  let previousCut=-1
  return (cut:number, pax:number, cargo:number, galley:number) => {
    const i = Math.max(0,Math.min(ranges.length,Math.round((1-cut)*ranges.length)))
    const end = i ? edges[i-1] : sectionA
    if(i!==previousCut) {
      previousCut=i
      skin.geometry.setDrawRange(0,i ? ranges[i-1] : 0)
      skin.visible=i>0
      edgeMesh.visible=ribMesh.visible=i<ranges.length
      edgeMesh.geometry.setDrawRange(0,counts[ranges.length-i])
      const centre=hull(end,0,1)
      const yScale=(hull(end,PI/2,1)[1]-centre[1])/RY
      ribMesh.scale.set(1,yScale,centre[2]/RZ)
      ribMesh.position.set(end,centre[1]-CY*yScale,0)
    }
    for(const {d,m,border,pivot,header,inside} of moving) {
      const t = d.cargo ? cargo : d.side===1 ? galley : pax
      m.visible=border.visible=!d.cargo || end>d.x
      if(d===l1) border.geometry.setDrawRange(0,end<=entryCut.aft && t>.1 ? header : Infinity)
      inside.visible=t>.004
      const [x,y,z]=pivot
      if(d.cargo) {
        m.rotation.x=-2.704*t
      } else {
        const lift=Math.min(1,t/.26)
        m.position.set(x+Math.max(0,(t-.16)/.84)*.89,y+.061*lift,z+d.side*.196*lift)
      }
    }
  }
}
