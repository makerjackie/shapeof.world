import * as T from 'three'
import { pigment, type Lens, type Nutrient, type Vec } from './lens'
import { endpoints, phaseIndex, pulseAt, ramp } from './model'
import { field, glow, group, join, loop, part, random, relief, sheet, soft, specks, tube, turn, v3 } from './tissue'

const { sin, cos, sqrt, pow, abs, PI } = Math
const left: Vec = [-1.56,-.04,0], high: Vec = [1.58,1.05,0], low: Vec = [1.42,-1.02,0]
const positions = { liver:left, chyle:left, colon:left, glycogen:high, build:high, adipose:high, ferment:high, muscle:low, kidney:low, residue:low }

function liver(host:T.Group, grain:T.Texture) {
  const mesh=sheet(88,56,(u,v,p,c)=>{
    const a=u*turn, b=(v-.5)*PI, x=cos(b)*sin(a), z=cos(b)*cos(a)
    const y=sin(b), crease=Math.exp(-((x-.055)**2)*133)*ramp(.18,.85,z)
    const edge=.25*x-.17*x*x-.108*cos(x*2.3)
    p.set(1.14*x,.75*y*(.88-.34*x)+edge-.047*crease,.54*z-.09*crease-.11*x)
    c.setRGB(.89,.72,.68).multiplyScalar((.91+.08*y)*(1-.34*crease))
  })
  part(host,mesh,soft('#af5145',{vertexColors:true,bumpMap:grain,bumpScale:.057,roughness:.35}))
  const a=soft('#944139'), b=soft('#517792')
  for (const direction of [-1,1]) {
    const side=direction===1
    part(host,tube([[.05,-.9,.15],[.11,-.61,.2],[.13,-.29,.29],[.03,-.11,.53],
      [side?.29:-.27,.043,.51],[side?.63:-.67,side?.27:.1,.31]],side?.038:.042,26,9),side ? b:a)
  }
  const ligament = tube([[.044,.59,.009],[.033,.36,.4],[.083,-.06,.46],[.12,-.39,.33]],.017)
  part(host,ligament,soft('#e6ae91',{roughness:.7}))
  host.rotation.z=.14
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
  const sugars = field(host,new T.IcosahedronGeometry(1,1),soft('#ffb956',{emissive:'#784016',roughness:.32}),352,'glycogen')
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
  part(host,join(branches),soft('#fbd59a'))
}
function muscle(host:T.Group,noise:T.Texture) {
  const strand=sheet(24,83,(u,v,p,c)=>{
    const a=u*turn,r=.092*(.18+.82*pow(sin(v*PI),.54))
    p.set(r*sin(a),2.28*(v-.5),r*cos(a))
    const bands=.5+.5*sin(134*v)
    c.set('#b73a35').lerp(new T.Color('#ffe2c7'),.23*bands+pow(abs(v-.5)*2,4)*.73)
  })
  const bundle=field(host,strand,soft('#ffffff',{vertexColors:true,bumpMap:noise,bumpScale:.048,roughness:.43}),26)
  for(let i=0;i<26;i++) {
    const a=i*2.4,r=.093*sqrt(i)
    bundle.place(i,cos(a)*r,0,sin(a)*r,1.13,1-.023*sqrt(i),1.11,sin(a)*.08,.05,-cos(a)*.081)
  }
  bundle.update()
  const tip=new T.SphereGeometry(1,22,14)
  for(const sign of [-1,1]){
    const tendon=part(host,tip,soft('#e0c1ac'))
    tendon.position.y=1.029*sign
    tendon.scale.set(.385,.11,.388)
  }
  host.rotation.set(.64,.09,-1.13)
}

function protein(host:T.Group) {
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

function kidney(host:T.Group,noise:T.Texture) {
  const body=sheet(64,42,(u,v,p,c)=>{
    const a=turn*u,b=PI*(v-.5), x=cos(b)*sin(a),y=sin(b),dent=pow(Math.max(0,-x),4)
    p.set(.54*x+.34*dent,.77*y,.41*cos(b)*cos(a))
    c.setScalar(.88+.1*y-.26*dent)
  })
  part(host,body,soft('#b64e42',{vertexColors:true,bumpMap:noise,bumpScale:.052,roughness:.34}))
  const tubeColors=['#c74439','#5b8aa4','#fad79e']
  for(let i=0;i<3;i++){
    const y=i*.11-.15
    part(host,tube([[-.1,y,.03],[-.31,y,.05],[-.54,y-.07,.04],i===0?[-.88,.267,.08]:i===1?[-.82,.44,.016]:[-.63,-.86,.071]],.042,20,8),soft(tubeColors[i===2?2:1-i]))
  }
  host.rotation.z=-.19
}

function debris(host:T.Group,skin:T.Texture) {
  const strip=sheet(56,68,(u,v,p,c)=>{
    const a=turn*u, r=.496+.064*cos(10*PI*v)+.019*sin(15*a)
    const x=sin(a)*r, z=cos(a)*r*.77
    p.set(x+.12*sin(v*5),1.96*(v-.5),z)
    c.setRGB(1,.79,.59).multiplyScalar(.86+.14*cos(10*PI*v))
  })
  part(host,strip,soft('#d67e6a',{bumpMap:skin,bumpScale:.046,vertexColors:true,side:T.DoubleSide}))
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
  const bugs=field(host,new T.CapsuleGeometry(.076,.221,4,10),soft('#99deba'),13)
  const seed=random(1)
  for(let i=0;i<13;i++){
    const a=i*2.39996
    bugs.place(i,cos(a)*.51,sin(a)*.42,(seed()-.5)*.8,1,1,1,a,a,i)
    bugs.cloud.setColorAt(i,new T.Color(['#fff0b5','#8abeff','#eab687'][i%3]))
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
  const points=specks(root,5.6,345,'#96dfff',.32,.085)
  const runs = [
    [[-2.95,-1.16,.03],[-2.64,-.99,.14],[-1.97,-.935,.179],[-1.55,-.49,.19],[-1.42,-.06,.27]],
    [[-1.47,.04,.04],[-.76,.93,.26],[.08,1.24,.31],[.81,1.12,.13],[1.4,1.02,.05]],
    [[-1.47,-.14,.05],[-.71,-.56,.2],[-.13,-1.07,.32],[.66,-1.15,.16],[1.33,-1.01,.09]],
  ] satisfies Vec[][]
  const inks=soft('#ffcd76',{emissive:'#fdb43c',roughness:.31,emissiveIntensity:.77})
  const rails=runs.map(nodes=>{
    const curve=new T.CatmullRomCurve3(nodes.map(p=>v3(...p)))
    const wire = part(root,new T.TubeGeometry(curve,52,.012,6),new T.MeshBasicMaterial({transparent:true,opacity:.32,depthWrite:false}),'cargo')
    const dots=field(root,new T.IcosahedronGeometry(1,1),inks,25,'cargo')
    return {curve,wire,dots}
  })
  const beam = glow(root,'#ffda92',2.95,.44)
  beam.position.z=-.6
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
      const scale=(.53 + .47*start-demand)*(lane===favoured ? 1.065:1)
      g.scale.set(scale*(1-.64*beat),scale*(1+beat),scale*(1-.64*beat))
      g.rotation.y= key==='glycogen'|| key==='adipose'||key==='build' ? time*.25 : .14*sin(time*.56+lane*2)
      g.position.y = [left,high,low][lane][1] + .04*sin(time*.87+lane*1.76)
      if (lane===favoured) {
        beam.position.x=g.position.x
        beam.position.y=g.position.y
      }
    }
    for(let lane=0;lane<rails.length;lane++){
      const {curve,wire,dots}=rails[lane]
      const progress=lane===0 ? 1-ramp(gut ? 6:2,gut ? 15:6,h) : lane===1 ? use : use*(gut||n==='protein'?late:.59+.41*burn)
      const power=lane===1 ? progress*(1-.55*burn) : progress
      wire.material.color.copy(inks.color)
      wire.material.opacity=.098+.43*power
      for(let i=0;i<25;i++){
        const u=loop(i/25 + time*(lane===2 ? .32+.27*burn:.29))
        const r=(i%4 ? .027:.051)*power*ramp(0,.16,u)*(1-ramp(.85,1,u))
        curve.getPointAt(u,pos)
        dots.place(i,pos.x,pos.y+.031*sin(17*u+i),pos.z+.048*sin(i*4),r)
      }
      dots.update()
    }
    const branch = favoured===0 ? intake : favoured===1 ? use : Math.max(late,use*burn)
    rails[favoured].curve.getPointAt(.09+.84*branch,mark)
    mark.z+=.34
  }
  return {
    root, shot:()=>({ eye:[.18,.69,7.3], look:[-.16,0,.02], dive:[1.28,-.88,.17] }),
    frame(f) {
      points.rotation.y=f.time*.013
      pulse=pulseAt(f.age,f.work)
      inks.color.set(pigment[f.nutrient])
      inks.emissive.copy(inks.color)
      beam.material.color.copy(inks.color)
      show(f.nutrient,f.hours,f.time,f.effort)
    },
    marker(out) {out.copy(mark);return true},
  }
}
