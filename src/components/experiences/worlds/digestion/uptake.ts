import * as T from 'three'
import type { Frame, Lens } from './lens'
import { ramp, transport } from './model'
import { field, glow, group, join, mix, part, random, sheet, soft, specks, turn, v3 } from './tissue'

const { sin, cos, PI } = Math
const pores = [0, -2.36, 2.36] as const
const depth = [.35,.047,-.048] as const

/** The hydrophilic head and two hydrocarbon tails of one schematic lipid.
 * Reuse the same indexed geometry for both leaflets. */
function phospholipid() {
  const head=sheet(8,5,(u,v,p,c)=>{
    const a=u*turn, b=(v-.5)*PI
    p.set(.098*sin(a)*cos(b),.103*sin(b),.098*cos(a)*cos(b))
    c.setRGB(1,.57+.14*v,.23+.08*v)
  })
  const tails=[-1,1].map(side=>sheet(5,5,(u,v,p,c)=>{
    const angle=u*turn, r=.028+.008*sin(v*8.3)
    const kink = side<0 ? ramp(.48,.72,v) : 0
    p.set(side*(.041+.016*sin(12*v))+.047*kink+r*sin(angle),
      -.043-.562*v,.025*sin(7*v+side)-.082*kink+r*cos(angle))
    c.setRGB(.81,.29,.137).multiplyScalar(.92-.53*v)
  }))
  // The tails run downwards. Reverse their winding while keeping the
  // normals and the two leaflet colours consistent.
  for (const g of tails) {
    const index=g.index!
    for(let i=0;i<index.count;i+=3){
      const j=index.getX(i)
      index.setX(i,index.getX(i+1))
      index.setX(i+1,j)
    }
    g.computeVertexNormals()
  }
  return join([head,...tails])
}

function bilayer(root:T.Group, clip:T.Plane) {
  const rng=random(732)
  const points: {x:number; z:number; t:number; tilt:number; overlap:number}[]=[]
  for(let j=0; j<21; j++) for(let i=0;i<65;i++){
    const x=(i-32+.49*(j%2)+.139*(rng()-.5))*.206
    const z=(j-11.6+.09*(rng()-.5))*.185
    if(Math.hypot(x,z-depth[0])<.935) continue
    const side=x<0?1:2
    const overlap=1-ramp(.68,.94,Math.hypot(x-pores[side],z-depth[side]))
    points.push({x,z,t:rng()*turn,tilt:rng()*turn,overlap})
  }
  const mat=soft('#fff5ed',{vertexColors:true,roughness:.32,clippingPlanes:[clip]})
  const lipids=field(root,phospholipid(),mat,points.length*2,'lipidHead')
  const color=new T.Color()
  for(let i=0;i<points.length*2;i++){
    const c = .81+.19*rng()
    lipids.cloud.setColorAt(i,color.setRGB(c,c*(.72+.25*rng()),c*(.79+.24*rng())))
  }
  return (time:number,effort:number)=>{
    let id=0
    for (const {x,z,t,tilt,overlap} of points) {
      // Rows are sorted back to front. Leave one lipid of clearance
      // for the moving tails, then omit the rest of the removed section.
      if(z>clip.constant+.24 || (clip.constant<.084 && z>.02)) break
      const wave=.064*sin(2.16*x+time*.77+.77*z)+.038*sin(2.5*z-.57*time+1.25*x)
      const s=Math.max(.0001,1-overlap*effort)
      const flex=.06*sin(t+2*time)
      for (let h=-1;h<=1;h+=2){
        const gate=s*(.97+.043*cos(t+.95*time+h))
        lipids.place(id++,x+.017*sin(time*2+t),h*(.598+.015*cos(1.4*time+t+h))+wave,
          z+.017*cos(time+t),gate,s,gate,h===1?flex:PI+flex,tilt+.4*sin(time+t),flex)
      }
    }
    lipids.cloud.count=id
    lipids.update()
  }
}

function paint(g:T.BufferGeometry, color:T.Color, shade:number) {
  const attrs=g.getAttribute('position'), colors:number[]=[]
  for(let j=0;j<attrs.count;j++) {
    const f=shade*(1+.07*sin(14*attrs.getY(j)+5*attrs.getX(j)))
    colors.push(color.r*f,color.g*f,color.b*f)
  }
  g.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  return g
}

/** Six membrane-spanning helices in each half of the carrier. The helical
 * ribbons and their short connecting loops form one continuous fold. No
 * atomic coordinates are implied. The binding site faces one side at a time. */
function half(side:number) {
  const shapes:T.BufferGeometry[]=[]
  const positions=[
    [-.166,.013,-.15,.23],[-.083,-.315,.19,-.027],[.255,-.329,.18,-.11],
    [.326,.032,-.11,-.18],[.15,.304,.074,.082],[-.13,.324,-.13,.03],
  ]
  const tint=new T.Color(side>0?'#379ed5':'#62e3c6')
  const inside=new T.Color(side>0?'#83d7f4':'#cdfbf1')
  let end: T.Vector3 | undefined
  for(const [i,[x,z,k,w]] of positions.entries()) {
    const axis=(v:number,out:T.Vector3)=>{
      const h=(v-.5)*(i%2 ? -1:1)
      return out.set(side*(x+k*h+.061*cos(4*h+i)),1.53*h+.071*cos(i*13),z+w*h+.068*sin(h*5+i))
    }
    const radius=.123+.013*sin(1.695*i)
    const start=axis(0,v3())
    if (end) {
      const mid=start.clone().lerp(end,.5)
      mid.y += Math.sign(start.y)*(.157+.08*cos(i*1.42))
      mid.x += .109*cos(i*2.4)
      const line=new T.CatmullRomCurve3([end,mid,start])
      shapes.push(paint(new T.TubeGeometry(line,17,.047,7),tint,1.19))
    }
    end=axis(1,v3())
    const knots=Array.from({length:12},(_,j)=>axis(j/11,v3()))
    const spine=new T.CatmullRomCurve3(knots)
    shapes.push(paint(new T.TubeGeometry(spine,14,.094,9),tint,.52))
    // A ribbon winds around the local axis. Its convex face and rim catch
    // different amounts of light as the binding pocket turns.
    shapes.push(sheet(6,92,(u,v,p,c)=>{
      // Reverse both axial travel and azimuth on the return trip.
      // With the helix along Y, increasing XZ azimuth turns towards −Y.
      const theta=(i%2 ? 1 : -1)*(5.98+.21*sin(i))*v*turn+i*1.448
      const a=turn*u, d=radius+.029*sin(a)
      axis(v,p)
      p.x+=d*cos(theta)
      p.z+=d*sin(theta)
      p.y+=.105*cos(a)
      const light=.78+.15*sin(2*theta+.7)+.09*cos(i*2.58)
      c.copy(tint).lerp(inside,.31+.18*cos(a)).multiplyScalar(light)
    }))
  }
  // Ridges face the binding pocket. They represent contact surfaces of
  // the fold, not additional transmembrane helices or individual residues.
  for(const face of [-1,1]) {
    const edge=new T.CatmullRomCurve3([
      v3(-.13*side,.66*face,.326),v3(-.206*side,.556*face,.309),
      v3(-.209*side,.496*face,.187),v3(-.194*side,.57*face,-.028),
      v3(-.134*side,.602*face,-.188),
    ])
    shapes.push(paint(new T.TubeGeometry(edge,28,.101,12),inside,.94))
  }
  return gates(join(shapes),side)
}

/** Each face of the pocket has a separate deformation. The ends of the
 * inward-facing helices bend towards the symmetry axis. At occlusion the
 * central binding cavity remains, while both ends meet. */
function gates(g:T.BufferGeometry, side:number) {
  const p=g.getAttribute('position'), n=g.getAttribute('normal')
  g.morphTargetsRelative=true
  g.morphAttributes.position=[]
  g.morphAttributes.normal=[]
  const unit=v3()
  for(const face of [1,-1]) {
    const move=(x:number,y:number)=>-side*.139*ramp(.23,.493,y*face)*(1-ramp(.04,.41,x*side))
    const delta=new T.BufferAttribute(new Float32Array(3*p.count),3)
    const normal=new T.BufferAttribute(new Float32Array(3*p.count),3)
    for(let i=0;i<p.count;i++){
      const x=p.getX(i),y=p.getY(i)
      delta.setX(i,move(x,y))
      // The normal uses the inverse transpose of this local deformation.
      const dx=(move(x+.001,y)-move(x-.001,y))*500
      const dy=(move(x,y+.001)-move(x,y-.001))*500
      const nx=n.getX(i)/(1+dx)
      unit.set(nx,n.getY(i)-dy*nx,n.getZ(i)).normalize()
      normal.setXYZ(i,unit.x-n.getX(i),unit.y-n.getY(i),unit.z-n.getZ(i))
    }
    g.morphAttributes.position.push(delta)
    g.morphAttributes.normal.push(normal)
  }
  return g
}

/** The same six carbon markers appear in the next view. While the molecule
 * binds, turn its long axis into the cleft. Only the middle carrier has
 * a labelled molecule. Oxygen, hydrogen and chemical bonds are omitted. */
function cargo(parent:T.Group, tagged:boolean, sphere:T.SphereGeometry) {
  const sugar=group(parent,tagged?'carbon':'glut')
  const cyan=soft(tagged?'#c2f5ec':'#8fcec6',{
    emissive:'#41978c',emissiveIntensity:tagged ? .56 : .21,roughness:.26,
  })
  const amber=tagged ? soft('#ffcd68',{emissive:'#ffab23',emissiveIntensity:1.64,roughness:.23}) : cyan
  const dots=Array.from({length:6},(_,i)=>{
    const dot=part(sugar,sphere,i===2 ? amber:cyan)
    dot.position.set(.156*(i-2.5),.074*(i%2-.5),.038*cos(i*.72))
    return dot
  })
  if(tagged) glow(dots[2],'#ffbe4d',.8,1.57)
  const trace=dots[2]
  return {sugar, trace}
}

function port(root:T.Group,id:number,sides:T.BufferGeometry[],sphere:T.SphereGeometry) {
  const prime=id===0, body=group(root,'glut')
  const mat=soft('#ffffff',{vertexColors:true,side:T.DoubleSide,roughness:.32})
  if(!prime){
    mat.color.set('#81b9c2')
    mat.transparent=true
  }
  const lobes=sides.map(g=>part(body,g,mat))
  const {sugar,trace}=cargo(body,prime,sphere)
  const diffuse=prime ? new T.PointLight('#ffbb4e',1.14,1.36,1.4) : null
  if(diffuse) body.add(diffuse)
  return {
    trace,
    show(f:Frame){
      const amount=prime?1:f.effort
      body.visible=amount>.028
      if(!body.visible) return
      const at=f.age+[0,1.61,4.69][id]
      const {t,receive,release,outside,inside,visible}=transport(at)
      const sway=cos(f.time*1.13+id*1.57)
      const rock=outside-inside, bound=receive-release
      const x=pores[id],z=depth[id]
      body.position.set(x,.064*sin(2.16*x+f.time*.77+.77*z)+.038*sin(2.5*z-.57*f.time+1.25*x),z)
      // Compare membrane occupancy with a dissolve. Vesicle fusion is
      // outside this view and the transported proteins keep their size.
      if(!prime) mat.opacity=ramp(0,.96,amount)
      body.rotation.y=.034*sway+(id===1 ? .4 : id===2 ? -.47 : 0)
      for(const [i,port] of lobes.entries()){
        const side=i===0?-1:1
        port.position.x=side*(.418+.061*Math.abs(rock)+.005*sway)
        port.rotation.set(.022*side*rock,.04*rock*side,-side*(.154*rock+.007*sway))
        port.morphTargetInfluences![0]=1-outside
        port.morphTargetInfluences![1]=1-inside
      }
      const wind=.154*sin(2*t+.38)+.113*sin(3.54*t)
      const above=1-receive
      // Align the carbon chain before it reaches the mouth of the fold.
      // Keep the same transverse position until the far end has cleared.
      const align=ramp(.16,1.27,t)*(1-ramp(5.56,6.29,t))
      sugar.visible=visible>.008 && amount>.56
      sugar.position.set(((-.37+wind)*above+(.41+wind)*release)*(1-align),1.83*above-1.93*release,
        .307+.108*cos(3*t)*(1-align))
      sugar.rotation.set(.21*sin(t),.11+.06*sin(3*t),mix(.12+.22*sin(2*t),PI/2,align))
      sugar.scale.setScalar((1-.18*align-.23*bound)*visible*ramp(.56,.91,amount))
      if(diffuse){
        diffuse.intensity=visible*(.51+.29*bound)
        diffuse.position.copy(sugar.position)
        diffuse.position.z+=.26
      }
    },
  }
}

/** Soft, far-field fibres give the two faces of the plasma membrane
 * different depths when the reader orbits. */
function scaffold(root:T.Group) {
  const rng=random(9145)
  const back=group(root)
  const shapes:T.BufferGeometry[]=[]
  for(let i=0;i<22;i++) {
    const side=i%2===0?1:-1
    const y=side*(1.43+rng()*3.42), z=-2.13-2.69*rng()
    const theta=side*rng()*.15,phase=rng()*turn
    const line=Array.from({length:28},(_,k)=>{
      const x=(k-14)*.62
      return v3(x,y+.29*sin(x*.96+phase)+theta*x,z+.141*cos(x+phase))
    })
    const g=new T.TubeGeometry(new T.CatmullRomCurve3(line),96,.021+rng()*.062,6)
    shapes.push(paint(g,new T.Color(side>0?'#276286':'#325362'),.41+.48*rng()))
  }
  part(back,join(shapes),soft('#ffffff',{vertexColors:true,roughness:.64}))
  const dust=specks(root,6.8,1638,'#9ce7ff',.53,.074)
  return (time:number)=>{
    back.rotation.y=.051*sin(.42*time)
    dust.rotation.set(.043*time,.048*time,.036*time)
  }
}

export function makeUptake():Lens {
  const root=new T.Group()
  const chamber=group(root)
  const cut=new T.Plane(v3(0,0,-1),.25)
  const sway=bilayer(chamber,cut)
  const sides=[half(-1),half(1)]
  const ball=new T.SphereGeometry(.081,20,14)
  const ports=pores.map((_,i)=>port(chamber,i,sides,ball))
  const float=scaffold(root)
  let tracked=false
  return {
    root,
    mist:{color:'#113140',near:8.75,far:14.1},
    shot:()=>({eye:[.76,1.43,7.46],look:[0,.04,.24],dive:[.09,-1.24,.45]}),
    frame(f) {
      cut.constant=mix(1.94,.065,f.cut)
      chamber.rotation.z=.053+.018*sin(f.time*.53)
      sway(f.time,f.effort)
      for(const p of ports) p.show(f)
      float(f.time)
      tracked=transport(f.age).visible>.24
    },
    marker(out) {
      if(!tracked) return false
      ports[0].trace.getWorldPosition(out)
      return true
    },
  }
}
