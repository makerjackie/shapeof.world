import * as T from 'three'
import { pigment, type Lens, type Nutrient, type Vec } from './lens'
import { endpoints, phaseIndex, pulseAt, ramp } from './model'
import { erythrocyte, field, glow, group, join, loop, part, random, relief, sheet, soft, tube, turn, v3 } from './tissue'

const { sin, cos, sqrt, pow, abs, exp, PI } = Math
const left: Vec = [-1.3,.3,0], high: Vec = [1.5,.98,0], low: Vec = [1.4,-.95,0]
const positions = { liver:left, chyle:left, colon:left, glycogen:high, build:high, adipose:high, ferment:high, muscle:low, kidney:low, residue:low }

/** Vessel walls and cell membranes: clear in the middle, bright at the edge,
 * so that what travels inside stays visible. */
function clear(tint:string, body=.1, edge=.78) {
  return new T.ShaderMaterial({
    transparent:true, depthWrite:false,
    uniforms:{ tint:{value:new T.Color(tint)}, body:{value:body}, edge:{value:edge} },
    vertexShader:`varying vec3 n, e;
      void main() {
        vec4 p = modelViewMatrix*vec4(position,1.);
        n = normalMatrix*normal; e = -p.xyz;
        gl_Position = projectionMatrix*p;
      }`,
    fragmentShader:`varying vec3 n, e;
      uniform vec3 tint;
      uniform float body, edge;
      void main() {
        vec3 a = normalize(n), v = normalize(e);
        float f = pow(1.-abs(dot(a,v)),2.);
        float s = pow(max(0.,dot(a,normalize(v+normalize(vec3(-.3,.9,.5))))),46.);
        gl_FragColor = vec4(tint*(.42+.9*f)+vec3(1.,.9,.76)*s*.5, clamp(body+edge*f+.55*s,0.,1.));
      }`,
  })
}

/** The liver in coronal section. Outline and back share one formula, so the
 * cut face closes exactly on the capsule. */
function liver(host:T.Group, grain:T.Texture) {
  const at=(x:number,b:number)=>.75*sin(b)*(.88-.34*x)+.25*x-.17*x*x-.108*cos(x*2.3)
  const back=sheet(64,52,(u,v,p,c)=>{
    const a=PI*(.5+u), b=(v-.5)*PI, x=cos(b)*sin(a)
    p.set(1.14*x,at(x,b),.6*cos(b)*cos(a)-.11*x)
    c.setScalar(.8+.2*v)
  },false)
  part(host,back,soft('#6d3027',{vertexColors:true,bumpMap:grain,bumpScale:.03,roughness:.38}))
  const rnd=random(515), lobules=Array.from({length:190},()=>[(rnd()-.5)*2.3,(rnd()-.5)*1.7] as const)
  const face=sheet(132,92,(u,v,p,c)=>{
    const b=(v-.5)*PI, x=cos(b)*(2*u-1), y=at(x,b)
    let d=9, e=9
    for(const [q,r] of lobules) {
      const w=(q-1.14*x)**2+(r-y)**2
      if(w<d) { e=d; d=w } else if(w<e) e=w
    }
    // Faint seams between lobules, a paler band just under the capsule.
    const seam=exp(-((sqrt(e)-sqrt(d))**2)*1500), rim=pow(Math.min(1,abs(2*u-1)),14)
    p.set(1.14*x,y,-.11*x+.05*cos(b)*(1-(2*u-1)**2)-.0024*seam)
    c.set('#8e4032').multiplyScalar(.84+.09*sin(x*3+y*4)-.1*seam).lerp(new T.Color('#c97a5c'),.42*rim)
  },false)
  part(host,face,soft('#ffffff',{vertexColors:true,bumpMap:grain,bumpScale:.016,roughness:.4}))
  const outline:Vec[]=[]
  for(let i=0;i<72;i++) {
    const right=i<36, b=(right ? i/36-.5 : .5-(i-36)/36)*PI, x=(right?1:-1)*cos(b)
    outline.push([1.14*x,at(x,b),-.11*x+.006])
  }
  part(host,tube(outline,.024,150,8,true),soft('#d99a7c',{roughness:.5}))

  // Portal branches fan out from the gate below. Hepatic veins gather to the top right.
  const portal:T.BufferGeometry[]=[], veins:T.BufferGeometry[]=[], lanes:T.CatmullRomCurve3[]=[]
  const z=(x:number)=>.045-.096*x
  const gate:Vec=[.02,-.44,.1]
  const reach:Vec[]=[[-.86,-.12,0],[-.66,.24,0],[-.24,.38,0],[.36,.27,0],[.78,.29,0],[-.42,-.34,0]]
  reach.forEach(([x,y],i)=>{
    const bend:Vec=[x*.42,(y-.44)*.5+.02+(i%2?.05:-.03),z(x*.42)]
    const path:Vec[]=[[.02,-.72,.12],gate,bend,[x*.8,y*.86-.02,z(x*.8)],[x,y,z(x)-.02]]
    portal.push(tube(path,i===3||i===1 ? .036:.029,34,8))
    lanes.push(new T.CatmullRomCurve3(path.map(p=>v3(p[0],p[1],p[2]+.045))))
    for(let k=0;k<5;k++) {
      const s=.42+.12*k, q=new T.CatmullRomCurve3(path.map(p=>v3(...p))).getPoint(s), side=k%2?1:-1
      const a=Math.atan2(y+.44,x)+side*(.75+.3*rnd()), l=.2-.022*k
      portal.push(tube([q.toArray(),[q.x+cos(a)*l*.55,q.y+sin(a)*l*.5,z(q.x)],[q.x+cos(a+side*.2)*l,q.y+sin(a+side*.2)*l,z(q.x)-.018]],.0125,8,6))
    }
  })
  for(const [x,y,w] of [[-.62,.05,.6],[.12,.02,.5],[.6,.02,.44]] as const)
  {
    const mid:Vec=[.2+(x-.2)*.72,.41-.1*w,z(x*.7)-.012]
    veins.push(tube([[.22,.62,.03],[.2+(x-.2)*.3,.5,z(x*.3)-.01],mid,[x,y,z(x)-.02],[x+.05*Math.sign(x),y-.17,z(x)-.03]],.02,30,7))
    veins.push(tube([mid,[mid[0]-.05,mid[1]-.14,mid[2]],[mid[0]-.02,mid[1]-.27,mid[2]-.02]],.011,10,6))
  }
  part(host,join(portal),soft('#5f6fa0',{roughness:.34}))
  part(host,join(veins),soft('#54182a',{roughness:.36}))
  const drops=field(host,new T.IcosahedronGeometry(1,1),new T.MeshStandardMaterial({color:'#ffc458',emissive:'#ffa62e',emissiveIntensity:.9,roughness:.3}),42)
  const p=v3()
  host.userData.flow=(time:number,amount:number,tint:T.Color)=>{
    const m=drops.cloud.material as T.MeshStandardMaterial
    m.color.copy(tint); m.emissive.copy(tint)
    for(let i=0;i<42;i++) {
      const u=loop(i*.381+time*.16)
      lanes[i%lanes.length].getPointAt(u,p)
      drops.place(i,p.x,p.y,p.z,.021*amount*ramp(0,.12,u)*(1-ramp(.86,1,u)))
    }
    drops.update()
  }
  host.rotation.z=.06
}

function chyle(host:T.Group) {
  const seed=random(68)
  const skin=field(host,new T.SphereGeometry(1,10,8),soft('#ffc070',{roughness:.27}),436)
  const core=field(host,new T.SphereGeometry(1,13,9),soft('#f38d39',{emissive:'#56260a'}),147)
  for(let i=0;i<436;i++){
    const a=i*2.4,y=1-(i+.5)/218,r=sqrt(1-y*y)
    const x=r*cos(a),z=r*sin(a)
    const slice=x>.025 && z>.08
    skin.place(i,x*.815,y*.815,z*.815,slice ? .0001:.079)
    if(i<147) {
      const rad=seed()**.32*.64
      core.place(i,x*rad,y*rad,z*rad,.066+seed()*.069)
    }
  }
  skin.update();core.update()
}

function adipose(host:T.Group) {
  const mat = soft('#eaaa4c',{roughness:.28,emissive:'#492411',emissiveIntensity:.68})
  const layer=field(host,new T.SphereGeometry(1,24,16),mat,47)
  const nuclei=field(host,new T.SphereGeometry(1,13,8),soft('#ab6146'),47)
  const rnd=random(92)
  for(let i=0;i<47;i++) {
    const a=i*2.4,y=1-(i+.5)/23.5,r=sqrt(1-y*y),s=.135+rnd()*.065
    const x=r*cos(a)*.66,z=r*sin(a)*.42
    layer.cloud.setColorAt(i,new T.Color(1,.69+.31*rnd(),.6+rnd()*.28))
    layer.place(i,x,y*.52,z,s,s*.95,s)
    nuclei.place(i,x+.65*s,y*.52+s*.21,z+s*.71,.064,.031,.029,0,0,a)
  }
  layer.update();nuclei.update()
}
function glycogen(host:T.Group) {
  const rnd=random(111)
  const tree=group(host)
  tree.scale.setScalar(.8)
  part(host,new T.SphereGeometry(.86,48,32),clear('#ffd59a',.05,.62))
  const sugars = field(tree,new T.IcosahedronGeometry(1,1),soft('#ffb956',{emissive:'#784016',roughness:.32}),352,'glycogen')
  const branches:T.BufferGeometry[]=[]
  let n=0
  function twig(origin:T.Vector3,dir:T.Vector3,size:number,rank:number) {
    const p=origin.clone()
    const pts:Vec[]=[origin.toArray()]
    for(let i=0;i<4;i++) {
      const jitter = v3(rnd()-.5,rnd()-.5,rnd()-.5)
      dir.addScaledVector(jitter,.46).normalize()
      p.addScaledVector(dir,size)
      sugars.place(n++,p.x,p.y,p.z,size*.63)
      pts.push(p.toArray())
    }
    branches.push(tube(pts,size*.21,6,5))
    if (rank>0) for(const bend of [-1,1]) {
      const off=v3(rnd()-.5,rnd()-.5,rnd()-.5).normalize().multiplyScalar(bend*1.7)
      twig(p,dir.clone().add(off).normalize(),size*.835,rank-1)
    }
  }
  for(let i=0;i<11;i++) {
    const a=turn*i/11
    twig(v3(),v3(cos(a),sin(a),.62*sin(3*a)),.09,2)
  }
  sugars.cloud.count=n
  sugars.update()
  part(tree,join(branches),soft('#fbd59a'))
}
/** Fibres in bundles, finely striped, with the capillaries that feed them. */
function muscle(host:T.Group,noise:T.Texture) {
  const strand=sheet(18,96,(u,v,p,c)=>{
    const a=u*turn,r=.083*(.34+.66*pow(sin(v*PI),.6))
    p.set(r*sin(a),2.3*(v-.5),r*cos(a))
    const end=ramp(.74,1,abs(v-.5)*2)
    c.set('#8c2f29').multiplyScalar(.9+.12*sin(300*v)).lerp(new T.Color('#e6cdb4'),end*.92)
  })
  const bundle=field(host,strand,soft('#ffffff',{vertexColors:true,bumpMap:noise,bumpScale:.03,roughness:.4}),44)
  const rnd=random(77)
  for(let i=0;i<44;i++) {
    const a=i*2.4,r=.078*sqrt(i), taper=.13/Math.max(.13,r)
    bundle.place(i,cos(a)*r,0,sin(a)*r,1.05+.14*rnd(),1-.017*sqrt(i),1.05+.14*rnd(),sin(a)*.05*(1-taper),.05,-cos(a)*.05*(1-taper))
    bundle.cloud.setColorAt(i,new T.Color().setScalar(.84+.3*rnd()))
  }
  bundle.update()
  const net:T.BufferGeometry[]=[]
  for(let i=0;i<9;i++) {
    const a=-.9+i*.36, r=.575
    const q=(y:number,s:number):Vec=>{ const w=r*(.86+.14*cos(y*1.7)); return [sin(a+s)*w,y,cos(a+s)*w] }
    net.push(tube([q(-.72,.06),q(-.4,-.05),q(-.05,.05),q(.31,-.04),q(.7,.05)],.0085,30,5))
    if(i%2) net.push(tube([q(-.3+.05*i,0),q(-.24+.05*i,.18),q(-.2+.05*i,.36)],.007,10,5))
  }
  part(host,join(net),soft('#e0563f',{roughness:.3}))
  host.rotation.set(.5,.09,-1.16)
}

function protein(host:T.Group) {
  part(host,new T.SphereGeometry(.9,48,32),clear('#bfe6d2',.045,.55))
  const points:Vec[]=[]
  const beads=field(host,new T.SphereGeometry(1,12,9),soft('#91e8d1',{roughness:.32}),70)
  for(let i=0;i<70;i++){
    const t=i/69,a=t*turn*9,s=t*turn
    const p:Vec=[.705*cos(s)+.151*cos(a),.4*sin(s*2)+.14*sin(a),.41*sin(s)+.088*cos(a)]
    points.push(p)
    beads.place(i,...p,.071)
    beads.cloud.setColorAt(i,new T.Color(i%3 ? '#c3d3fa':'#f8d7a4'))
  }
  beads.update()
  part(host,tube(points,.031,113,6),soft('#8fceca'))
}

/** Cut the same way as the liver: cortex outside, seven striped pyramids,
 * and the pale pelvis that drains into the ureter. */
function kidney(host:T.Group,noise:T.Texture) {
  const back=sheet(40,44,(u,v,p,c)=>{
    const a=PI*(.5+u), b=PI*(v-.5), x=cos(b)*sin(a)
    p.set(.54*x+.34*pow(Math.max(0,-x),4),.77*sin(b),.41*cos(b)*cos(a))
    c.setScalar(.84+.14*v)
  },false)
  part(host,back,soft('#6d2c26',{vertexColors:true,bumpMap:noise,bumpScale:.03,roughness:.42}))
  const pyramid=new T.Color('#7a2027'), pelvis=new T.Color('#ecd2a6'), fat=new T.Color('#d79b5c'), capsule=new T.Color('#dcab90')
  const face=sheet(360,46,(u,v,p,c)=>{
    const t=turn*(.5-u), s=pow(v,.8), x=cos(t), k=abs(t)/.672, f=abs(k-Math.round(k)), w=.43*ramp(.28,.72,s)
    p.set(-.08+s*(.54*x+.34*pow(Math.max(0,-x),4)+.08),.77*s*sin(t),.012-.075*exp(-14*s*s))
    const inner=abs(t)<2.35 ? 1:0, cone=inner*ramp(w,w-.08,f)*ramp(.27,.33,s)*ramp(.77,.71,s)
    c.set('#a5523e').multiplyScalar(.95+.07*sin(t*47)*sin(s*61))
    c.lerp(pyramid,cone*(.86+.14*sin(t*58)))
    c.lerp(fat,.8*ramp(.36,.27,s)).lerp(pelvis,ramp(.24,.17,s)+inner*(1-ramp(.1,.2,f))*ramp(.36,.31,s)*(1-ramp(.24,.17,s)))
    c.lerp(capsule,.7*ramp(.955,.985,s))
  },false)
  part(host,face,soft('#ffffff',{vertexColors:true,bumpMap:noise,bumpScale:.012,roughness:.4}))
  const tubeColors=['#c74439','#5b8aa4','#fad79e']
  for(let i=0;i<3;i++){
    const y=i*.11-.15
    part(host,tube([[-.1,y,.03],[-.31,y,.05],[-.54,y-.07,.04],i===0?[-.88,.267,.08]:i===1?[-.82,.44,.016]:[-.63,-.86,.071]],.042,20,8),soft(tubeColors[i===2?2:1-i]))
  }
  host.rotation.z=-.19
}

/** Three muscle bands run along the colon and gather its wall into pouches. */
function debris(host:T.Group,skin:T.Texture) {
  const band=new T.Color('#e9bb9b')
  const wall=sheet(84,128,(u,v,p,c)=>{
    const a=turn*u
    let strap=0
    for(let i=0;i<3;i++) {
      const q=a+.42-i*turn/3, d=Math.atan2(sin(q),cos(q))
      strap+=exp(-d*d*70)
    }
    // Pouches in neighbouring strips are staggered. The step hides under a band.
    const strip=Math.floor(loop((a+.42)/turn)*3)
    const pouch=pow(abs(sin(PI*(4.3*v+.37*strip+.09*sin(8*v+2*strip)))),.7)
    const r=.4+.12*pouch*(1-.9*Math.min(1,strap))+.012*sin(5*a+9*v)+.008*sin(23*v+3*a)
    p.set(r*sin(a)+.12*sin(v*5),1.96*(v-.5),r*cos(a)*.8)
    c.set('#ab6152').multiplyScalar(.6+.4*pouch).lerp(band,.5*strap)
  })
  part(host,wall,soft('#ffffff',{bumpMap:skin,bumpScale:.04,roughness:.5,vertexColors:true,side:T.DoubleSide}))
  host.rotation.z=.41
}
function fibre(host:T.Group) {
  const seeds=random(1980), pieces:T.BufferGeometry[]=[]
  for(let i=0;i<17;i++){
    const y=(seeds()-.5)*.69,z=(seeds()-.5)*.63
    pieces.push(tube([[-.53,y+.04,z],[0,y+.14*cos(i),z+.15*sin(i)],[.59,y+.11*sin(i),z-.065]],.04,16,6))
  }
  part(host,join(pieces),soft('#a9b75e',{roughness:.63}))
  host.rotation.z=-.32
}
function microbes(host:T.Group) {
  const bugs=field(host,new T.CapsuleGeometry(.05,.17,5,12),soft('#ffffff',{roughness:.48}),36)
  const seed=random(1)
  for(let i=0;i<36;i++){
    const a=i*2.39996, r=.108*sqrt(i+.4), s=.8+.5*seed()
    bugs.place(i,cos(a)*r,sin(a)*r*.88,(seed()-.5)*.6,s,s*(.6+.8*seed()),s,.9*(seed()-.5),0,seed()*PI)
    bugs.cloud.setColorAt(i,new T.Color(['#efdc98','#93bd8e','#d8946c','#c9c27a'][i%4]))
  }
  bugs.update()
}

export function makeFates():Lens {
  const root=new T.Group()
  const material=relief(199,4,6)
  const objects = {liver, chyle, colon:debris, glycogen, build:protein, adipose, ferment:microbes, muscle, kidney, residue:fibre}
  const stations=new Map<string,T.Group>()
  for (const [key,make] of Object.entries(objects)) {
    const model=group(root,key)
    model.position.set(...positions[key as keyof typeof positions])
    make(model,material)
    stations.set(key,model)
  }

  // One vessel leaves the liver and divides. The gut side comes up from below.
  const runs = [
    [[-1.95,-1.95,.1],[-1.72,-1.45,.16],[-1.4,-1.02,.2],[-1.27,-.62,.17],[-1.24,-.34,.14]],
    [[-.62,.5,0],[-.2,.34,.16],[.12,.4,.22],[.5,.86,.18],[1.02,1.02,.04]],
    [[-.62,.5,0],[-.2,.34,.16],[.14,.12,.24],[.36,-.52,.22],[.86,-.86,.12]],
  ] satisfies Vec[][]
  const inks=soft('#ffcd76',{emissive:'#fdb43c',roughness:.31,emissiveIntensity:.77})
  const disc=erythrocyte(18), blood=soft('#c4302a',{vertexColors:true,roughness:.36})
  const rails=runs.map((nodes,lane)=>{
    const curve=new T.CatmullRomCurve3(nodes.map(p=>v3(...p)))
    const wire=part(root,new T.TubeGeometry(curve,72,lane ? .078:.092,14),clear('#e0745a',.13,.8),'cargo')
    const cells=field(root,disc,blood,20,'cargo')
    const dots=field(root,new T.IcosahedronGeometry(1,1),inks,25,'cargo')
    return {curve,wire,dots,cells}
  })
  const walls={ portal:new T.Color('#9a7fb0'), artery:new T.Color('#e0705a'), lymph:new T.Color('#dfe3ae'), gut:new T.Color('#c99862') }
  const beam = glow(root,'#ffda92',2.95,.26)
  beam.position.z=-.8
  const pos=v3(), mark=v3()
  let pulse=0
  const show = (n:Nutrient, h:number, time:number, effort:number) => {
    const index = phaseIndex(n,h), keys:readonly string[]=endpoints[n], gut=n==='fibre'
    const intake=ramp(0,gut ? 5 : 1,h)
    const use=ramp(gut ? 4:.6,gut ? 9:3,h)
    const late=ramp(gut ? 8:3,gut ? 18:8,h)
    const burn=(n==='starch'||n==='fat') ? effort:0
    const favoured = index === 2 && burn<.5 ? 1 : index>=2 ? 2:0
    for (const [key,g] of stations) {
      const lane=keys.indexOf(key)
      g.visible=lane!==-1
      if (!g.visible) continue
      const start=lane===0 ? 1 : lane===1 ? use : Math.max(late, (n==='protein'||gut ? 0 : .5+.5*burn)*use)
      const demand = lane===1 && burn>0 ? burn*.26:0
      const beat=key==='muscle' ? (.024+.117*effort)*sin(pulse*turn):0
      const scale=(.76 + .24*start-demand)*(lane===favoured ? 1.07:1)
      g.scale.set(scale*(1-.64*beat),scale*(1+beat),scale*(1-.64*beat))
      g.rotation.y= key==='glycogen'|| key==='adipose'||key==='build' ? time*.25 : (lane ? .14:.06)*sin(time*.56+lane*2)
      g.position.y = [left,high,low][lane][1] + .02*sin(time*.87+lane*1.76)
      if (lane===favoured) {
        beam.position.x=g.position.x
        beam.position.y=g.position.y
      }
    }
    for(let lane=0;lane<rails.length;lane++){
      const {curve,wire,dots,cells}=rails[lane]
      const progress=lane===0 ? 1-ramp(gut ? 6:2,gut ? 15:6,h) : lane===1 ? use : use*(gut||n==='protein'?late:.59+.41*burn)
      const power=lane===1 ? progress*(1-.55*burn) : progress
      const vessel=!gut && (lane>0 || n!=='fat')
      wire.material.uniforms.tint.value.copy(gut ? walls.gut : lane ? walls.artery : n==='fat' ? walls.lymph : walls.portal)
      wire.material.uniforms.body.value=.1+.1*power
      cells.cloud.visible=vessel
      if(vessel) {
        for(let i=0;i<20;i++) {
          const u=loop((i+.3*sin(i*7))/20+time*(lane===2 ? .11+.1*burn:.11))
          curve.getPointAt(u,pos)
          const s=.05*ramp(0,.05,u)*(1-ramp(.95,1,u))
          cells.place(i,pos.x+.018*sin(i*5),pos.y+.018*cos(i*3),pos.z-.012,s,s,s,i+time*.4,i*2,time*.3+i)
        }
        cells.update()
      }
      for(let i=0;i<25;i++){
        const u=loop(i/25 + time*(lane===2 ? .32+.27*burn:.29))
        const r=(i%4 ? .024:.042)*power*ramp(0,.1,u)*(1-ramp(.85,1,u))
        curve.getPointAt(u,pos)
        dots.place(i,pos.x+.02*cos(i*3),pos.y+.026*sin(17*u+i),pos.z+.03+.02*sin(i*4),r)
      }
      dots.update()
    }
    stations.get('liver')?.userData.flow(time,(gut||n==='fat' ? 0:1)*Math.max(.25,1-ramp(3,8,h)),inks.color)
    const branch = favoured===0 ? intake : favoured===1 ? use : Math.max(late,use*burn)
    rails[favoured].curve.getPointAt(.09+.84*branch,mark)
    mark.z+=.14
  }
  return {
    root, shot:()=>({ eye:[.1,.42,6.75], look:[-.08,.02,.02], dive:[1.34,-.93,.17] }),
    frame(f) {
      pulse=pulseAt(f.age,f.work)
      inks.color.set(pigment[f.nutrient])
      inks.emissive.copy(inks.color)
      beam.material.color.copy(inks.color)
      show(f.nutrient,f.hours,f.time,f.effort)
    },
    marker(out) {out.copy(mark);return true},
  }
}
