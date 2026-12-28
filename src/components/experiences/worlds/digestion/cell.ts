import * as T from 'three'
import type { Lens, Vec } from './lens'
import { oxidation, ramp } from './model'
import { dioxide, field, glow, group, join, loop, mix, part, random, relief, sheet, soft, specks, tube, turn, v3 } from './tissue'

const { sin, cos, sqrt, abs, PI } = Math
const bow = (x: number) => -.24 + .19*sin(x*1.45-.2) + .048*x
const sizeAt = (x: number) => (.91-.067*cos(x*2.22)) * sqrt(Math.max(.00004,1-(x/2.41)**2))
const opening = (x: number) => 1.43*sqrt(Math.max(0,1-(x/2.27)**2))
function envelope(p: T.Vector3,x: number,a: number,offset: number) {
  const flutes = 1+.022*cos(5*a-3.1*x)+.017*sin(8*a+4*x)+.009*cos(13*a-11*x)
  const r = sizeAt(x)*(flutes+offset)
  return p.set(x,bow(x)-r*sin(a),r*cos(a)+.08*cos(2.1*x))
}

function wraps(main: T.Group, fine: T.Texture) {
  const parts = group(main,'membrane'), edges = group(parts)
  const shell = soft('#e8804e',{ vertexColors:true, side:T.DoubleSide, roughness:.4, bumpMap:fine,bumpScale:.071 })
  const membrane = soft('#c2493d',{vertexColors:true,side:T.DoubleSide,roughness:.52,bumpMap:fine,bumpScale:.044})
  const section = soft('#ffc785',{vertexColors:true,side:T.DoubleSide,roughness:.39})
  const w = 112, h = 104
  const layers: Array<{geo:T.BufferGeometry; side:number; depth:number; n:number}> = []
  for (const d of [0,-.11]) {
    const geo = sheet(w,h,(u,v,p,c)=>{
      const x = -2.41*cos(PI*v)
      envelope(p,x,turn*u,d)
      const stripe = .9 + .06*cos(94*u+4*x) + .032*sin(37*x-24*u)
      const shade = 1-.35*ramp(.14,.66,-p.y)
      c.setRGB(1,.88,.93).multiplyScalar(stripe*shade)
    })
    part(parts,geo,d ? membrane : shell)
    layers.push({geo,side:0,depth:d,n:w})
  }
  for (const side of [-1,1]) {
    const geo = sheet(6,h,(u,v,p,c)=>{
      const x = -2.41*cos(PI*v)
      envelope(p,x,side*opening(x),-.11*u)
      c.setScalar(u>.3 && u<.6 ? .32 : 1)
    },false)
    part(edges,geo,section)
    layers.push({geo,side,depth:0,n:6})
  }
  const point = v3()
  let last = -1
  const pores = field(parts,new T.TorusGeometry(.026,.006,5,10),soft('#f3b276',{roughness:.35}),165)
  const rnd = random(628)
  const sites = Array.from({length:165},() => [4.55*(rnd()-.5),rnd()])
  const stamp = new T.Object3D(), normal = v3(), z=v3(0,0,1)
  return (value: number) => {
    const cut = Math.round(64*value)/64
    if (last === cut) return
    last = cut
    edges.visible = cut > .001
    for (const {geo,side,depth,n} of layers) {
      const position = geo.getAttribute('position')
      for (let j=0;j<=h;j++) {
        const x = -2.41*cos(PI*j/h), aperture=opening(x)*cut
        for (let i=0;i<=n;i++) {
          const u=i/n
          const a=side ? aperture*side : turn*u + aperture*(1-2*u)
          envelope(point,x,a,side ? -.11*u : depth)
          position.setXYZ(j*(n+1)+i,point.x,point.y,point.z)
        }
      }
      position.needsUpdate = true
      geo.computeVertexNormals()
      if (!side) {
        const vertex = geo.getAttribute('normal')
        for (let j=0;j<=h;j++) {
          if (cut && opening(-2.41*cos(PI*j/h))>0) continue
          const k=j*(n+1)
          normal.fromBufferAttribute(vertex,k).add(z.fromBufferAttribute(vertex,k+n)).normalize()
          vertex.setXYZ(k,normal.x,normal.y,normal.z)
          vertex.setXYZ(k+n,normal.x,normal.y,normal.z)
        }
        z.set(0,0,1)
      }
      geo.boundingSphere = null
    }
    sites.forEach(([x,u],i)=>{
      const a=turn*u + opening(x)*cut*(1-2*u)
      envelope(stamp.position,x,a,.004)
      normal.copy(stamp.position).sub(envelope(point,x,a,-.1)).normalize()
      stamp.quaternion.setFromUnitVectors(z,normal)
      stamp.updateMatrix()
      pores.cloud.setMatrixAt(i,stamp.matrix)
    })
    pores.update()
  }
}

/** Each crista has two faces that join at a rounded lip. The folded sheets
 * stop short of the opposite wall and project through the matrix in depth. */
function cristae(main:T.Group, noise:T.Texture) {
  const folds = group(main,'cristae')
  const pieces:T.BufferGeometry[] = [], rims:T.BufferGeometry[] = []
  const heads = field(folds,new T.SphereGeometry(1,7,6),soft('#ffd58d',{emissive:'#712812',roughness:.41}),1000,'atp')
  const rnd = random(887)
  const a = v3(), b = v3()
  let k = 0
  const lip = new T.Color('#ffbf7c'), red = new T.Color('#a63b33')
  for (let i=0;i<15;i++) {
    const base = -2.06 + i*.289 + rnd()*.034, sign=i%2 ? 1:-1
    const reach = .38+.34*rnd(), pitch = .072+.049*rnd(), phase = i*1.433
    const width = .69+.085*rnd()
    function surface(u:number,v:number,p:T.Vector3, face = 1) {
      const a = PI*(u-.5), z = sin(a)
      const distal = reach - .13*z*z + .07*sin(3.2*z+phase)
      const y = sign*mix(.941,-distal,v)
      // Rounded free edge and an asymmetric, corrugated attachment.
      const wave = v * (.038*sin(9*v + i+z) + pitch*sin(v*2.85+phase))
      const x = base + wave + .038*cos(3.85*u+i) + .028*z*sin(5*v+i)-.026*y
      const thickness = .05*cos(a)*sqrt(Math.max(0,1-v**7))
      const r = sizeAt(x)
      const depth = (width+.035*cos(11*v+phase))*sqrt(Math.max(0,1-y*y))*z
      p.set(x+face*thickness, bow(x)+r*y, .082*cos(2.1*x)+r*(depth + .042*sin(6*v+i)))
      return p
    }
    for (const side of [1,-1]) {
      pieces.push(sheet(19,28,(u,v,p,c)=>{
        surface(u,v,p,side)
        c.copy(red).lerp(lip, .12+.86*(1-(1-v**5)*(1-u**5)))
        c.multiplyScalar((.49+.51*u)*(.56+.44*sin(PI*(.14+.62*v)))*(.962+.038*cos(32*v+8*u)))
      },false))
    }
    const points: Vec[] = []
    for (let j=0;j<=23;j++) points.push(surface(1,j/23,a).toArray())
    for (let j=1;j<=10;j++) points.push(surface(1-j/10,1,a).toArray())
    rims.push(tube(points,.011,44,7))
    for (let j=0;j<25;j++) {
      const t=(j+.16)/25
      surface(1,t,b)
      const s=.012+rnd()*.007
      if (j===0 || j===24 || j%9===i%6) continue
      heads.place(k++,b.x-.017,b.y,b.z+.012,s,s,s*1.24)
      heads.place(k++,b.x+.016,b.y,b.z+.017,s*.81,s*.81,s*.93)
    }
    for (let j=0;j<12;j++) {
      surface(.4+.6*j/12,1,b)
      heads.place(k++,b.x,b.y-sign*.018,b.z,.014,.018,.014)
    }
  }
  heads.cloud.count = k
  heads.update()
  part(folds,join(pieces),soft('#ffffff',{side:T.DoubleSide,vertexColors:true,bumpMap:noise,bumpScale:.032,roughness:.43}))
  part(folds,join(rims),soft('#ffba72',{emissive:'#ac4421',emissiveIntensity:.27}))
  return heads.cloud.material as T.MeshStandardMaterial
}

function cytosol(root:T.Group) {
  const rng=random(119)
  const strands:T.BufferGeometry[] = []
  for (let i=0;i<46;i++) {
    const y=(rng()-.5)*15, z=-2-rng()*6
    const points:Vec[]=[]
    for (let j=0;j<11;j++) {
      const x=(j-5)*4.9
      points.push([x,y+.22*sin(x*.53+i)+x*.43,z+.32*cos(x*.67+i)])
    }
    strands.push(tube(points,.023+.08*rng(),34,7))
  }
  part(root,join(strands),soft('#2b6c80',{roughness:.68}),'cytosol')
  const hub = field(root,new T.IcosahedronGeometry(1,1),soft('#559991',{roughness:.46}),650,'cytosol')
  const t = v3()
  for (let i=0;i<26;i++) {
    t.set((rng()-.5)*13,(rng()-.5)*9,-1.6-rng()*6)
    for (let j=0;j<25;j++) {
      const a=j*2.4, h=(j/25-.5)*2, r=sqrt(1-h*h)
      hub.place(i*25+j,t.x+.25*r*cos(a),t.y+.25*h,t.z+.25*r*sin(a),.07+rng()*.056)
    }
  }
  hub.update()
  const motes = field(root,new T.IcosahedronGeometry(1,1),soft('#64b1b4',{emissive:'#1c453f'}),320)
  for (let i=0;i<320;i++) {
    const s=.012+rng()*.038
    motes.place(i,(rng()-.5)*12,(rng()-.5)*9,(rng()-.73)*10,s)
  }
  motes.update()
  return motes.cloud
}

function chemistry(main:T.Group) {
  const atoms=group(main,'carbon')
  const ball=new T.SphereGeometry(.105,20,14)
  const marked = soft('#ffc452',{emissive:'#ffae28',emissiveIntensity:1.6,roughness:.24})
  const carbon = soft('#90e1d5',{emissive:'#258478',emissiveIntensity:.46,roughness:.32})
  const units = Array.from({length:6},(_,i)=>part(atoms,ball,i===0 ? marked:carbon))
  const { root:molecule, core, left, right } = dioxide(main,.118)
  // Keep the same gold atom. Only bring the oxygen symbols into view.
  core.visible = false
  const shine=glow(atoms,'#ffbe49',.86,1.36)
  const trace = v3(), a = v3(), tangent = v3(), shift = v3()
  const displacement = (out:T.Vector3, release:number, exit:number) =>
    out.set(.47*release+exit*1.03, .23*release+exit*1.41, .42*release+.56*sin(exit*PI)+.33*exit)
  const shineLight = new T.PointLight('#ffb74e',1.23,1.89,1.02)
  main.add(shineLight)
  const path=new T.CatmullRomCurve3([[ -1.31,1.22,.51],[-.76,1.14,.5],[-.41,.625,.52],
    [-.29,.2,.553],[.14,-.155,.51]].map(p=>v3(...p)))
  return {
    trace, tangent,
    show(seconds:number, cut:number) {
      const {t,split,enter,release,exit,visible} = oxidation(seconds)
      path.getPointAt(enter,a)
      for (let i=0;i<6;i++) {
        const unit = units[i]
        // The six dots only represent the carbon skeleton. C3 is tagged.
        const order = [2,1,0,3,4,5][i]
        const step = order-2.5
        unit.position.set(-1.48+.221*step+.105*t,1.43+.126*(order%2)-.048*step,.42+.057*sin(step+t))
        const near = i<3
        // Preserve the order within each trio while the two products separate.
        // First lift the far trio, then carry it left clear of the marked carbon.
        const j = near ? 2-i : i-3
        const link = v3((j-1)*.231,j%2*.071,.016*cos(j*3))
        if (near) link.add(a)
        else {
          link.add(v3(-1.72-.83*enter,1.82+.51*enter,.11-.25*enter))
          link.y += .34*(1-split)
        }
        unit.position.lerp(link,split)
        unit.scale.setScalar(visible * (near ? (i===0 ? 1+.42*exit : 1-ramp(6.4,7.6,t)) : 1-ramp(3.4,4.44,t)))
        unit.visible = unit.scale.x>.005
      }
      const target=units[0].position
      molecule.position.copy(target).add(displacement(shift,release,exit))
      // Compute a local direction from the same curve as the carbon.
      // A still, a rewind and a forward pass must give the same answer.
      if (t>=5.45 && t<9.6) {
        const next = oxidation(t+.09)
        displacement(tangent,next.release,next.exit).sub(shift)
      } else if (enter>0 && enter<1) path.getTangentAt(enter,tangent)
      else tangent.setScalar(0)
      molecule.rotation.set(.006,.21*cos(t),-.37+exit*.79)
      molecule.scale.setScalar(visible*(1+.42*exit))
      left.scale.setScalar(release)
      right.scale.setScalar(release)
      molecule.visible=visible*release>.004
      target.copy(molecule.position)
      trace.copy(target)
      shine.position.copy(trace)
      shineLight.position.copy(trace)
      shineLight.position.z+=.155
      shineLight.intensity=visible*(.43+1.55*release)
      shine.material.opacity=visible*(1-.33*release)
      return visible>.1 && (cut>.57 || enter<.46 || exit>.41)
    },
  }
}

export function makeCell():Lens {
  const root = new T.Group(), main=group(root,'mitochondrion')
  const fine=relief(34,6,9)
  const shell=wraps(main,fine), heads=cristae(main,fine)
  const free=cytosol(root)
  const lights=specks(root,6.3,720,'#87fff4',.59,.138)
  const cycle=chemistry(main), atp=field(main,new T.IcosahedronGeometry(1,1),
    soft('#60fff2',{emissive:'#44bda6',emissiveIntensity:1.3}),78,'atp')
  const fill=new T.PointLight('#ff8736',4.2,6,1.8)
  fill.position.set(0,.13,.55)
  main.add(fill)
  const rim=new T.PointLight('#76e6ff',12,9,1.4)
  rim.position.set(-2,1.9,-1.86)
  root.add(rim)
  let visible=true
  return {
    root, mist:{color:'#0b2639',near:8.5,far:15.3},
    shot:()=>({eye:[1.35,1.92,7.38],look:[-.08,.31,.08],dive:[1.54,1.42,.92]}),
    frame(f) {
      const {time,age,cut,effort}=f
      shell(cut)
      const elapsed=age+.74*f.work
      main.rotation.set(-.15+.057*sin(time*.53),-.083+.064*cos(time*.38),.102+.029*sin(time*.59))
      main.scale.set(1+.012*sin(time*2),1+.019*cos(time*1.63),1)
      main.position.y=.042*sin(.84*time)
      lights.rotation.y=time*.026
      free.rotation.z=sin(time*.21)*.12
      visible=cycle.show(age,cut) || !!f.tracing
      const intensity=.44+effort*.45
      heads.emissiveIntensity=.4+.17*sin(elapsed*3.45)+intensity
      fill.intensity=2.34+intensity*.65+.36*sin(elapsed*3.45)
      for (let i=0;i<78;i++) {
        const u=loop(i/78+elapsed*.37), x=-1.84+((i*37)%78)/78*3.68
        const z=.53+.26*cos(i*2.33)+u*.62
        const r=(.017+.013*effort)*sin(PI*u)*((i%3===0 || i/78<effort) ? 1:.08)
        atp.place(i,x+.078*sin(i+u*5),bow(x)+.55*sin(i*.64)+u*.35,z,r)
      }
      atp.update()
      atp.cloud.visible=cut>.6
    },
    marker(out,tangent) {
      main.updateWorldMatrix(true,false)
      out.copy(cycle.trace).applyMatrix4(main.matrixWorld)
      tangent?.copy(cycle.tangent).transformDirection(main.matrixWorld)
      return visible
    },
  }
}
