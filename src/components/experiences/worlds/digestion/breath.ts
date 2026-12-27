import * as T from 'three'
import { network } from './capillaries'
import { ramp } from './model'
import type { Lens, Vec } from './lens'
import { dioxide, erythrocyte, field, glow, group, join, loop, mix, part, random, relief, sheet, soft, specks, tube, turn, v3 } from './tissue'

const { cos, sin, PI, sqrt } = Math

// A cluster of air spaces at the end of a short, uncartilaged alveolar duct.
// Its front sac and the capillaries share a surface so the mesh expands with it.
function wall(a: number, t: number, p: T.Vector3, radial = 1) {
  const b = PI * (t - .5)
  const x = Math.sin(a) * Math.cos(b), z = Math.cos(a) * Math.cos(b), y = Math.sin(b)
  return surface(x,y,z,p,radial)
}
function surface(x:number,y:number,z:number,p:T.Vector3,radial=1) {
  const lobe = 1 + .044*sin(5*x+2*y+.9*z) + .024*cos(5*z-4*y) + .018*sin(4*y-5*x)
  // A round superior ostium joins the duct. Its cross-section is shared by
  // the lining, vessel bed and cut rim, including during an inhalation.
  const neck = ramp(.73,.924,y), r = radial * mix(lobe,1,neck)
  return p.set(mix(1.019,1,neck)*x*r + mix(.096*y*y,.067,neck),
    .99*y*r, z*r*mix(.922,1,neck) + mix(.04*y,.03,neck))
}

// Intersect rays in each azimuth with the actual lobulated wall. The cut
// surface must stay attached while the pressure changes the sac's volume.
const opening = .932

function cutRim(host: T.Group) {
  const n = 128, m = 8, geometry = new T.TorusGeometry(1,.021,m,n)
  const lip = part(host,geometry,soft('#ffd1b6',{roughness:.32}),'alveolus')
  const pos = geometry.getAttribute('position')
  const normal = geometry.getAttribute('normal')
  const edge=Array.from({length:n},()=>v3())
  let last=-1
  return (z:number) => {
    lip.visible=z<.84
    if (!lip.visible || Math.abs(z-last)<.00019) return
    last=z
    const width = .022 * (1-ramp(.73,.84,z))
    for (let i=0;i<n;i++) {
      const angle=turn*i/n, dx=cos(angle), dy=sin(angle)
      const p=edge[i]
      let lo=0,hi=1
      for(let k=0;k<14;k++){
        const d=(lo+hi)*.5, r=sqrt(1-d*d)
        surface(dx*r,dy*r,d,p)
        if(p.z>z)hi=d
        else lo=d
      }
      p.y=Math.min(opening,p.y)
      p.z=z
    }
    for(let i=0;i<=n;i++) {
      const p=edge[i%n], a=edge[(i+n-1)%n], b=edge[(i+1)%n]
      const dx=b.x-a.x, dy=b.y-a.y, inv=1/Math.hypot(dx,dy)
      for(let j=0;j<=m;j++) {
        const turnAt=turn*j/m, index=i+j*(n+1)
        const x=dy*inv*cos(turnAt), y=-dx*inv*cos(turnAt), z=sin(turnAt)
        pos.setXYZ(index,p.x+x*width,p.y+y*width,p.z+z*width)
        normal.setXYZ(index,x,y,z)
      }
    }
    pos.needsUpdate = normal.needsUpdate = true
    geometry.computeBoundingSphere()
  }
}

function bubble(n: number) {
  return sheet(n, n/2, (u,v,p,c) => {
    wall(u*turn,v,p)
    const light = .57+.43*v+.12*cos(p.x*9+sin(p.y*7))*cos(p.y*8)
    c.setRGB(light,.94*light,.97*light)
  })
}

// A capillary plexus has many cross-connections rather than latitude bands.
// Connect adjacent triangles of an irregular spherical mesh by their dual
// edges, then embed all junctions and curved segments in the same wall.
function lace(siteCount:number, width:number, quality:number, radius=1.011) {
  const seed=random(1605)
  const segments=network(siteCount,seed)
  const venous=new T.Color('#545898'), arterial=new T.Color('#db3e51'), color=new T.Color()
  const sides=quality>2?6:5, count=segments.length*(quality+1)*sides
  const verts=new T.BufferAttribute(new Float32Array(count*3),3)
  const normals=new T.BufferAttribute(new Float32Array(count*3),3)
  const colors=new T.BufferAttribute(new Float32Array(count*3),3)
  const Indices=count>65535?Uint32Array:Uint16Array
  const index=new Indices(segments.length*quality*sides*6)
  const ring=Array.from({length:sides},(_,i)=>({x:cos(turn*i/sides),y:sin(turn*i/sides)}))
  let vertex=0, at=0
  const direction=v3(), tangent=v3(), sideways=v3(), normal=v3(), p=v3()
  const from=v3(), to=v3(), axis=v3(), radial=v3()
  const surfaceAt=(s:T.Vector3,out:T.Vector3)=>surface(s.x,s.y,s.z,out,radius)
  for(const [a,b] of segments) {
    axis.crossVectors(a,b).normalize()
    const bend=(seed()-.5)*.24*a.distanceTo(b)
    const size=width*(.78+.35*seed())
    const center=(u:number,out:T.Vector3)=>{
      direction.lerpVectors(a,b,u).addScaledVector(axis,bend*sin(u*PI)).normalize()
      surfaceAt(direction,out)
    }
    for(let j=0;j<=quality;j++){
      const t=j/quality
      center(t-.01,from)
      center(t+.01,to)
      center(t,p)
      tangent.subVectors(to,from).normalize()
      sideways.crossVectors(tangent,direction).normalize()
      normal.crossVectors(sideways,tangent)
      const fade=ramp(-.74,.77,p.x-.15*p.y+.11*p.z)
      color.copy(venous).lerp(arterial,fade)
      const r=mix(size,width*1.17,(2*t-1)**4)
      // Overlap short ends at bifurcations, keeping the light continuous.
      p.addScaledVector(tangent,(j===0?-.58:j===quality?.58:0)*r)
      const start=vertex
      for(let i=0;i<sides;i++,vertex++){
        radial.copy(normal).multiplyScalar(ring[i].x).addScaledVector(sideways,ring[i].y)
        verts.setXYZ(vertex,p.x+radial.x*r,p.y+radial.y*r,p.z+radial.z*r)
        normals.setXYZ(vertex,radial.x,radial.y,radial.z)
        colors.setXYZ(vertex,color.r,color.g,color.b)
        if(j<quality){
          const right=start+(i+1)%sides
          index[at++]=vertex; index[at++]=right; index[at++]=vertex+sides
          index[at++]=right; index[at++]=right+sides; index[at++]=vertex+sides
        }
      }
    }
  }
  const bed=new T.BufferGeometry()
  bed.setAttribute('position',verts)
  bed.setAttribute('normal',normals)
  bed.setAttribute('color',colors)
  bed.setIndex(new T.BufferAttribute(index,1))
  return bed
}

const trunk: Vec[] = [
  [.067,.916,.03],[.073,1.065,.023],[.162,1.4,-.092],[.3,1.82,-.12],
  [.65,2.31,-.14],[1.16,2.91,-.16],[1.56,3.75,-.2],[2.22,5.6,-.8],
]

function ducts(host:T.Group, bump:T.Texture) {
  const wall = soft('#d59c8d',{roughness:.36,side:T.DoubleSide,transparent:true,opacity:.37,
    depthWrite:false,bumpMap:bump,bumpScale:.021})
  const lace = soft('#edc2a9',{transparent:true,opacity:.52,depthWrite:false})
  const wires:T.BufferGeometry[]=[]
  const paths: Vec[][]=[trunk,
    [[-1.33,.12,-.49],[-1.12,.81,-.55],[-.56,1.24,-.45],[.16,1.5,-.14]],
    [[1.44,.29,-.52],[1.18,.94,-.57],[.91,1.34,-.44],[.27,1.73,-.14]],
    [[-.31,1.15,-1.21],[-.07,1.74,-.69],[.38,2.03,-.19]],
    [[-1.7,-.07,-1.43],[-1.7,.79,-1.41],[-1.31,1.29,-1.18],[-.48,1.43,-.51]],
  ]
  const segs=paths.map((path,i)=>{
    const curve = new T.CatmullRomCurve3(path.map(p=>v3(...p)))
    const r=i===0?.339:.217, length=i===0?90:34
    const frames = curve.computeFrenetFrames(length,false)
    const point = (k:number,a:number,r:number) => {
      const p=curve.getPointAt(k/length)
      return p.addScaledVector(frames.normals[k],r*cos(a)).addScaledVector(frames.binormals[k],r*sin(a))
    }
    for(let k=0;k<length;k+=i===0?4:7) {
      const line = Array.from({length:18},(_,j)=>point(k,j/18*turn,r*(1+.04*sin(j/18*turn*4+.5*k))))
      wires.push(new T.TubeGeometry(new T.CatmullRomCurve3(line,true),32,.009,5,true))
    }
    return sheet(36,length,(u,v,p,c)=>{
      p.copy(point(Math.round(v*length),u*turn,r*(1+.041*cos(11*u*turn+v*8)+.022*sin(v*46))))
      c.setRGB(1,.85+.15*sin(v*74),.91)
    })
  })
  part(host,join(segs),wall,'airway')
  part(host,join(wires),lace,'airway')
}

function bed(parent:T.Group, texture:T.Texture) {
  const lacery=lace(74,.019,2), surface=bubble(38)
  const sacs=field(parent,surface,soft('#c78385',{vertexColors:true,roughness:.38,bumpMap:texture,bumpScale:.023}),12,'alveolus')
  const net=field(parent,lacery,soft('#fffffb',{vertexColors:true,roughness:.38}),12,'capillary')
  const nodes: Vec[]=[
    [-.97,-.46,-.94],[-1.35,.28,-.504],[-.68,.82,-.822],[.29,.8,-1.04],
    [1.48,.08,-.48],[.96,-.81,-.595],[.95,.69,-1.13],[-.59,-1,-1.21],
    [-1.96,-.15,-1.41],[-1.64,.83,-1.52],[1.9,-.6,-1.47],[1.8,.76,-1.8],
  ]
  return (t:number, stretch:number) => {
    let id=0
    for (const [x,y,z] of nodes) {
      const r=(.54+.135*cos(id*1.61)+.18*Number(id>7))*(1+.066*stretch+.01*sin(t*1.86+.75*id))
      // Keep neighbouring air spaces out of the opened lumen, including at
      // full inspiration. Let the back row recede as the foreground expands.
      const a=x*(1+.041*stretch), b=y*(1+.05*stretch)
      const separation=1.072*(1+.09*stretch)+1.072*r
      const depth=-sqrt(Math.max(z*z,separation**2-a*a-b*b))
      for (const thing of [sacs,net]) {
        thing.place(id,a,b,depth,r,.95*r,1.05*r,.2*cos(id),.29*sin(id*2.5),.09*cos(id*7))
      }
      id++
    }
    sacs.update()
    net.update()
  }
}

function circulation(parent:T.Group, clippingPlanes:T.Plane[], plexus:T.BufferGeometry) {
  const paths:Vec[][] = [
    [[-.64,8.12,-1.23],[-.85,4.86,-.92],[-.73,2.18,-1],[-1.27,1.38,-.79],[-1.18,.84,-.08],[-1.046,.43,.055],
      [-1.113,.26,.051],[-1.16,.075,.046],[-1.117,-.218,.036],[-1.021,-.354,.033]],
    [[.946,-.46,.018],[1.034,-.33,.022],[1.105,-.066,.025],[1.07,.245,.042],[.986,.41,.042],
      [.898,.72,-.048],[.87,1.357,-.13],[1.3,2.135,-.25],[1.95,3.46,-.44],[2.31,4.88,-.92],[3.68,8.04,-1.33]],
  ]
  const count=56
  const cells=field(parent,erythrocyte(14),soft('#c72c36',{roughness:.36,clippingPlanes}),count,'redCell')
  const vessel=plexus.getAttribute('position')
  const taper=(lane:number,u:number)=>.23+.77*ramp(0,.071,lane ? u:1-u)
  const streams=paths.map((p,i)=>{
    // Taper each feeder into a real strand of this irregular capillary bed.
    const k=i ? 0 : p.length-1, hint=v3(...p[k]), nearest=v3(), vertex=v3()
    let distance=Infinity
    for (let j=0;j<vessel.count;j++) {
      vertex.fromBufferAttribute(vessel,j)
      const d=vertex.distanceToSquared(hint)
      if (d<distance) { distance=d; nearest.copy(vertex) }
    }
    p[k]=[nearest.x, nearest.y, nearest.z]
    const pipe=tube(p,.093,104,12), track=pipe.parameters.path
    const points=pipe.getAttribute('position'), hub=v3()
    for(let j=0;j<=104;j++){
      const u=j/104, size=taper(i,u)
      if (size===1) continue
      track.getPointAt(u,hub)
      for(let side=0;side<=12;side++){
        const index=13*j+side
        vertex.fromBufferAttribute(points,index).lerp(hub,1-size)
        points.setXYZ(index,vertex.x,vertex.y,vertex.z)
      }
    }
    pipe.computeVertexNormals()
    part(parent,pipe,soft(i?'#e35151':'#465c9b',{transparent:true,opacity:.59,side:T.DoubleSide,depthWrite:false,roughness:.35,clippingPlanes}),'capillary')
    return track
  })
  const q=v3()
  return (time:number)=>{
    for (let i=0;i<count;i++) {
      const lane=i%2, s=loop(i/count+time*.122)
      streams[lane].getPointAt(s,q)
      const r=.072*taper(lane,s)*ramp(0,.014,s)*(1-ramp(.986,1,s))
      cells.place(i,q.x,q.y,q.z,r,r,r,.63+sin(time+i)*.28,.82*i,cos(time+i*1.8)*.38)
    }
    cells.update()
  }
}

export function makeBreath():Lens {
  const root=new T.Group()
  const acinus=group(root), centre=group(acinus,'alveolus')
  acinus.position.y=-.58
  const texture=relief(371,4,3), flex=bed(acinus,texture)
  ducts(centre,texture)
  const clip=new T.Plane(v3(0,0,-1),1.4), neck=new T.Plane(v3(0,-1,0),opening)
  const clippingPlanes=[clip,neck]
  const plexus=lace(179,.0185,4,1.034)
  const flow=circulation(centre,[clip],plexus)
  // The vascular bed sits behind a continuous, translucent air-facing
  // lining. The second back face keeps other sacs out of the cutaway.
  const sac=bubble(104)
  const stroma=soft('#cd827f',{roughness:.48,vertexColors:true,side:T.BackSide,clippingPlanes})
  const lining=soft('#f1aaa1',{roughness:.38,vertexColors:true,bumpMap:texture,bumpScale:.027,
    transparent:true,opacity:.74,side:T.BackSide,clippingPlanes})
  const skin=soft('#f3b4a2',{vertexColors:true,transparent:true,opacity:.47,depthWrite:false,roughness:.32,
    bumpMap:texture,bumpScale:.028,clippingPlanes})
  part(centre,sac,stroma,'alveolus').scale.setScalar(1.042)
  part(centre,sac,lining,'alveolus').renderOrder=1
  const outer=part(centre,sac,skin,'alveolus')
  outer.scale.setScalar(1.025)
  outer.renderOrder=2
  const capillaries=soft('#fffffe',{vertexColors:true,roughness:.285,clippingPlanes})
  part(centre,plexus,capillaries,'capillary')
  // Type-I lining and the rim of the section remain visible when opened.
  const section=cutRim(centre)
  const nuclei=field(centre,new T.SphereGeometry(1,10,8),
    soft('#d98987',{roughness:.36,clippingPlanes}),112,'alveolus')
  const pos=v3()
  for(let i=0;i<112;i++) {
    const a=2.39996*i, t=Math.acos((i+.5)/56-1)/PI
    wall(a,t,pos,.996)
    const rotX=Math.atan2(-pos.y,pos.z), rotY=Math.asin(pos.x/pos.length())
    nuclei.place(i,pos.x,pos.y,pos.z,.049,.032,.016,rotX,rotY,3*a)
  }
  nuclei.update()
  const tracer=group(centre,'carbon')
  const molecule=dioxide(tracer,.094,true)
  const aura=glow(tracer,'#ffd977',1.16,.57)
  const dust=specks(root,6.2,1136,'#d8fff6',.47,.077)
  const air=field(centre,new T.SphereGeometry(1,9,6),new T.MeshBasicMaterial({
    color:'#bef7ff',transparent:true,depthWrite:false,opacity:.39,blending:T.AdditiveBlending,
  }),105,'airway')
  const airpath=new T.CatmullRomCurve3([v3(.07,-.27,.17),...trunk.map(p=>v3(...p))])
  // A mark follows carbon across the blood–air interface. O=C=O is
  // shown after bicarbonate has been converted back to molecular CO₂.
  const path=new T.CatmullRomCurve3([
    v3(-1.27,1.38,-.79),v3(-1.18,.84,-.08),v3(-1.046,.43,.055),v3(-1.154,.083,.046),
    v3(-1.115,-.218,.036),v3(-.735,-.32,.103),v3(-.344,-.28,.165),v3(-.29,-.07,.181),
    v3(.05,.27,.14),v3(...trunk[0]),v3(...trunk[1]),v3(...trunk[2]),v3(...trunk[3]),v3(...trunk[4]),v3(...trunk[5]),v3(...trunk[6]),
  ])
  const marker = v3(), rnd=random(38)
  const breeze=Array.from({length:105},()=>({w:rnd(),a:rnd()*turn,u:rnd(),r:.005+.012*rnd()}))
  let alive=false, fraction=0
  return {
    root, mist:{color:'#174157',near:8.9,far:14.1},
    shot:()=>({eye:[.61,.82,8.21],look:[.02,.04,.16],dive:[.1,.46,.16]}),
    frame(f) {
      const t=f.age%6
      const stretch=ramp(.32,2.8,t)*(1-ramp(3,5.6,t))
      const radius=1+.086*stretch
      acinus.position.y=-.58-.045*stretch
      centre.scale.set(radius,radius+.015*stretch,radius)
      centre.position.y=-.043*stretch
      neck.constant=acinus.position.y+centre.position.y+centre.scale.y*opening
      clip.constant=radius*mix(1.112,.135,f.cut)
      section(clip.constant/radius)
      flow(f.age+.51*f.work)
      flex(f.time,stretch)
      dust.rotation.y=.017*f.time
      const release=ramp(1.08,1.83,t)
      const u=t<1.63 ? .259*ramp(0,1.63,t) : t<3 ? mix(.259,.515,ramp(1.63,3,t)) : mix(.515,1,ramp(3,5.6,t))
      fraction = u
      path.getPoint(u,tracer.position)
      tracer.position.x+=.021*sin(7.4*t)
      tracer.rotation.set(t*.36,.37*cos(t*2),1.12*sin(.85*t)-.35)
      tracer.scale.setScalar(ramp(.01,.39,t)*(1-ramp(5,5.56,t)))
      molecule.bicarbonate(1-release)
      aura.material.opacity=.53+.14*sin(t*3.45)
      alive=t>.12&&t<5.31
      marker.copy(tracer.position).multiply(centre.scale).add(centre.position).add(acinus.position)
      for(let i=0;i<breeze.length;i++) {
        const b=breeze[i], v=loop(b.u-.79*stretch)
        airpath.getPointAt(v,pos)
        const a=b.a+t*.62, w=(.1+.13*b.w)*(1+1.9*(1-ramp(0,.23,v)))
        const s=b.r*ramp(0,.085,v)*(1-ramp(.84,1,v))
        air.place(i,pos.x+w*cos(a),pos.y+.058*sin(2*a),pos.z+w*sin(a),s,1.65*s,s)
      }
      air.update()
    },
    marker(out,tangent) {
      out.copy(marker)
      if (tangent) path.getTangent(fraction,tangent).multiply(centre.scale)
      return alive
    },
  }
}
